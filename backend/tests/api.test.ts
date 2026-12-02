import http from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/database/client.js';

const app = createApp();

describe('DevOpsPulse Backend API & Database Persistence', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await prisma.workflowRun.deleteMany();
    await prisma.deployment.deleteMany();
    await prisma.repository.deleteMany();
    await prisma.monitoringCheck.deleteMany();
    await prisma.monitoringTarget.deleteMany();
    await prisma.securityScan.deleteMany();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.workflowRun.deleteMany();
    await prisma.deployment.deleteMany();
    await prisma.repository.deleteMany();
    await prisma.monitoringCheck.deleteMany();
    await prisma.monitoringTarget.deleteMany();
    await prisma.securityScan.deleteMany();
    await prisma.$disconnect();
  });

  it('GET /api/health returns healthy status and connected SQLite database', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
    expect(typeof res.body.uptimeSeconds).toBe('number');
  });

  it('GET /api/dashboard returns explicit empty/unconnected state when no repo is connected', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.connected).toBe(false);
    expect(res.body.kpis.totalWorkflowRuns).toBeNull();
    expect(res.body.kpis.successRate).toBeNull();
    expect(res.body.recentActivity).toEqual([]);
  });

  it('POST /api/github/connect validates invalid repository input', async () => {
    const res = await request(app).post('/api/github/connect').send({
      owner: 'invalid owner with spaces!',
      name: '',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation error');
  });

  it('POST /api/github/connect does not claim connected when GitHub API fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Not Found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const res = await request(app).post('/api/github/connect').send({
      owner: 'nonexistent-owner',
      name: 'nonexistent-repo',
    });

    expect(res.status).toBe(404);
    expect(res.body.error).toContain('Not Found');
    const repos = await prisma.repository.findMany();
    expect(repos).toHaveLength(0);
  });

  it('POST /api/github/connect persists repo in SQLite and never exposes token', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 101,
          name: 'demo-repo',
          full_name: 'octocat/demo-repo',
          html_url: 'https://github.com/octocat/demo-repo',
          description: 'Test repo',
          default_branch: 'main',
          private: false,
          stargazers_count: 5,
          forks_count: 1,
          open_issues_count: 0,
          pushed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          language: 'TypeScript',
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'x-ratelimit-limit': '5000',
            'x-ratelimit-remaining': '4999',
          },
        }
      )
    );

    const res = await request(app).post('/api/github/connect').send({
      owner: 'octocat',
      name: 'demo-repo',
      token: 'ghp_super_secret_token_should_never_leak',
    });

    expect(res.status).toBe(200);
    expect(res.body.connected).toBe(true);
    expect(res.body.repository.owner).toBe('octocat');
    expect(res.body.repository.name).toBe('demo-repo');
    expect(JSON.stringify(res.body)).not.toContain('ghp_super_secret_token_should_never_leak');
  });

  it('calculates real monitoring uptime and persists HTTP check results against a live endpoint', async () => {
    let requestCount = 0;
    const probeServer = http.createServer((_req, res) => {
      requestCount += 1;
      if (requestCount === 1) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } else {
        res.writeHead(503, { 'Content-Type': 'text/plain' });
        res.end('Service Unavailable');
      }
    });

    await new Promise<void>((resolve) => probeServer.listen(0, '127.0.0.1', resolve));
    const address = probeServer.address() as { port: number };
    const targetUrl = `http://127.0.0.1:${address.port}/health`;

    try {
      const targetRes = await request(app).post('/api/monitoring/targets').send({
        name: 'Local Probe Service',
        url: targetUrl,
        type: 'backend',
      });
      expect(targetRes.status).toBe(200);

      // Run 2 checks: 1st returns 200, 2nd returns 503
      await request(app).post('/api/monitoring/check');
      await request(app).post('/api/monitoring/check');

      const statusRes = await request(app).get('/api/monitoring/status');
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.hostMetricsAvailable).toBe(false);

      const summary = statusRes.body.targets.find(
        (t: { target: { name: string } }) => t.target.name === 'Local Probe Service'
      );
      expect(summary).toBeDefined();
      expect(summary.totalChecks).toBe(2);
      expect(summary.successfulChecks).toBe(1);
      expect(summary.failedChecks).toBe(1);
      expect(summary.uptimePercent).toBe(50);

      const historyRes = await request(app).get(
        '/api/monitoring/history?target=Local%20Probe%20Service'
      );
      expect(historyRes.status).toBe(200);
      expect(historyRes.body.history).toHaveLength(2);
    } finally {
      probeServer.close();
    }
  });

  it('rejects invalid monitoring target URLs', async () => {
    const res = await request(app).post('/api/monitoring/targets').send({
      name: 'Bad Target',
      url: 'ftp://invalid-scheme',
      type: 'external',
    });
    expect(res.status).toBe(400);
  });

  it('persists security scan records and serves downloadable JSON report', async () => {
    const created = await prisma.securityScan.create({
      data: {
        scanner: 'trivy',
        target: 'filesystem',
        status: 'not_executed',
        summary: 'Trivy CLI unavailable in test',
        findingsJson: JSON.stringify([]),
      },
    });

    const listRes = await request(app).get('/api/security/scans');
    expect(listRes.status).toBe(200);
    expect(listRes.body.scans).toHaveLength(1);
    expect(listRes.body.scans[0].status).toBe('not_executed');

    const dlRes = await request(app).get(`/api/security/scans/${created.id}/report`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-type']).toContain('application/json');
    expect(dlRes.text).toContain('not_executed');
  });

  it('syncs workflow runs and computes real dashboard KPIs and chart buckets', async () => {
    const repo = await prisma.repository.create({
      data: {
        owner: 'octocat',
        name: 'pulse-demo',
        url: 'https://github.com/octocat/pulse-demo',
        connectionStatus: 'connected',
      },
    });

    const started = new Date(Date.now() - 60_000).toISOString();
    const completed = new Date().toISOString();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/actions/runs')) {
        return new Response(
          JSON.stringify({
            total_count: 2,
            workflow_runs: [
              {
                id: 7001,
                name: 'CI',
                workflow_id: 1,
                run_number: 10,
                head_branch: 'main',
                head_sha: 'aaaa1111bbbb2222',
                head_commit: { message: 'feat: initial release' },
                actor: { login: 'octocat' },
                event: 'push',
                status: 'completed',
                conclusion: 'success',
                html_url: 'https://github.com/octocat/pulse-demo/actions/runs/7001',
                run_started_at: started,
                created_at: started,
                updated_at: completed,
              },
              {
                id: 7002,
                name: 'CI',
                workflow_id: 1,
                run_number: 11,
                head_branch: 'main',
                head_sha: 'cccc3333dddd4444',
                head_commit: { message: 'fix: broken test' },
                actor: { login: 'octocat' },
                event: 'push',
                status: 'completed',
                conclusion: 'failure',
                html_url: 'https://github.com/octocat/pulse-demo/actions/runs/7002',
                run_started_at: started,
                created_at: started,
                updated_at: completed,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/deployments')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const dashRes = await request(app).get('/api/dashboard?days=30');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.connected).toBe(true);
    expect(dashRes.body.kpis.totalWorkflowRuns).toBe(2);
    expect(dashRes.body.kpis.successfulWorkflowRuns).toBe(1);
    expect(dashRes.body.kpis.failedWorkflowRuns).toBe(1);
    expect(dashRes.body.kpis.successRate).toBe(50);
    expect(dashRes.body.workflowChart).toHaveLength(1);
    expect(dashRes.body.workflowChart[0].success).toBe(1);
    expect(dashRes.body.workflowChart[0].failure).toBe(1);

    const persistedRuns = await prisma.workflowRun.findMany({ where: { repositoryId: repo.id } });
    expect(persistedRuns).toHaveLength(2);
  });

  it('skips GitHub status calls for already-cached terminal deployments', async () => {
    const repo = await prisma.repository.create({
      data: {
        owner: 'octocat',
        name: 'cache-demo',
        url: 'https://github.com/octocat/cache-demo',
        connectionStatus: 'connected',
      },
    });

    await prisma.deployment.create({
      data: {
        githubDeploymentId: '8888',
        repositoryId: repo.id,
        environment: 'github-pages',
        version: 'main',
        commitSha: '1111222233334444',
        workflowName: 'GitHub Deployment',
        url: 'https://octocat.github.io/cache-demo/',
        status: 'success',
        deployedAt: new Date(),
      },
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            id: 8888,
            sha: '1111222233334444',
            ref: 'main',
            environment: 'github-pages',
            description: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await request(app).get('/api/github/deployments');
    expect(res.status).toBe(200);
    expect(res.body.deployments).toHaveLength(1);
    expect(res.body.deployments[0].status).toBe('success');
    // Only 1 call (/deployments?per_page=5) — zero extra /statuses calls!
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
