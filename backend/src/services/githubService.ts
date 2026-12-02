import { prisma } from '../database/client.js';
import { getGithubToken, hasGithubToken, setRuntimeGithubToken } from '../config/env.js';
import { logger } from '../utils/logger.js';

export class GitHubApiError extends Error {
  public readonly statusCode: number;
  public readonly rateLimitRemaining?: number;
  public readonly rateLimitResetAt?: string;

  constructor(
    message: string,
    statusCode: number,
    rateLimitRemaining?: number,
    rateLimitResetAt?: string
  ) {
    super(message);
    this.name = 'GitHubApiError';
    this.statusCode = statusCode;
    this.rateLimitRemaining = rateLimitRemaining;
    this.rateLimitResetAt = rateLimitResetAt;
  }
}

export interface RateLimitInfo {
  limit: number | null;
  remaining: number | null;
  resetAt: string | null;
}

interface GitHubRequestResult<T> {
  data: T;
  rateLimit: RateLimitInfo;
}

const GITHUB_API_BASE = 'https://api.github.com';

function parseRateLimit(headers: Headers): RateLimitInfo {
  const limitRaw = headers.get('x-ratelimit-limit');
  const remainingRaw = headers.get('x-ratelimit-remaining');
  const resetRaw = headers.get('x-ratelimit-reset');

  return {
    limit: limitRaw ? Number(limitRaw) : null,
    remaining: remainingRaw ? Number(remainingRaw) : null,
    resetAt: resetRaw ? new Date(Number(resetRaw) * 1000).toISOString() : null,
  };
}

export async function githubRequest<T>(
  endpoint: string,
  tokenOverride?: string
): Promise<GitHubRequestResult<T>> {
  const token = tokenOverride !== undefined ? tokenOverride.trim() : getGithubToken();
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'DevOpsPulse/2.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
      headers,
      signal: AbortSignal.timeout(12000),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network error reaching GitHub API';
    throw new GitHubApiError(`GitHub API network failure: ${message}`, 503);
  }

  const rateLimit = parseRateLimit(response.headers);

  if (!response.ok) {
    let apiMessage = response.statusText || 'GitHub API error';
    try {
      const errBody = (await response.json()) as { message?: string };
      if (errBody?.message) {
        apiMessage = errBody.message;
      }
    } catch {
      // ignore non-JSON body
    }

    if (response.status === 403 && rateLimit.remaining === 0) {
      throw new GitHubApiError(
        `GitHub API rate limit exceeded. Resets at ${rateLimit.resetAt ?? 'unknown'}. Configure a Personal Access Token for 5,000 req/hr.`,
        429,
        rateLimit.remaining ?? undefined,
        rateLimit.resetAt ?? undefined
      );
    }

    throw new GitHubApiError(
      `GitHub API error (${response.status}): ${apiMessage}`,
      response.status,
      rateLimit.remaining ?? undefined,
      rateLimit.resetAt ?? undefined
    );
  }

  const data = (await response.json()) as T;
  return { data, rateLimit };
}

export async function getActiveRepository() {
  return prisma.repository.findFirst({
    orderBy: { updatedAt: 'desc' },
  });
}

export async function resolveRepoTarget(owner?: string, repo?: string) {
  if (owner && repo) {
    return { owner: owner.trim(), name: repo.trim() };
  }
  const active = await getActiveRepository();
  if (active && active.connectionStatus === 'connected') {
    return { owner: active.owner, name: active.name };
  }
  return null;
}

interface GitHubRepoPayload {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  default_branch: string;
  private: boolean;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  visibility?: string;
  pushed_at: string;
  updated_at: string;
  language: string | null;
}

export async function connectRepository(input: {
  owner: string;
  name: string;
  token?: string;
}) {
  const owner = input.owner.trim();
  const name = input.name.trim();
  const tokenToUse = input.token !== undefined && input.token.trim() !== '' ? input.token.trim() : undefined;

  try {
    const { data: repoData, rateLimit } = await githubRequest<GitHubRepoPayload>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
      tokenToUse
    );

    if (tokenToUse) {
      setRuntimeGithubToken(tokenToUse);
    }

    const saved = await prisma.repository.upsert({
      where: { owner_name: { owner: repoData.full_name.split('/')[0], name: repoData.name } },
      update: {
        url: repoData.html_url,
        defaultBranch: repoData.default_branch,
        description: repoData.description,
        isPrivate: repoData.private,
        connectionStatus: 'connected',
        lastError: null,
        lastSyncedAt: new Date(),
        rateLimitLimit: rateLimit.limit,
        rateLimitRemaining: rateLimit.remaining,
        rateLimitResetAt: rateLimit.resetAt ? new Date(rateLimit.resetAt) : null,
      },
      create: {
        owner: repoData.full_name.split('/')[0],
        name: repoData.name,
        url: repoData.html_url,
        defaultBranch: repoData.default_branch,
        description: repoData.description,
        isPrivate: repoData.private,
        connectionStatus: 'connected',
        lastError: null,
        lastSyncedAt: new Date(),
        rateLimitLimit: rateLimit.limit,
        rateLimitRemaining: rateLimit.remaining,
        rateLimitResetAt: rateLimit.resetAt ? new Date(rateLimit.resetAt) : null,
      },
    });

    logger.info('Connected GitHub repository', {
      owner: saved.owner,
      name: saved.name,
      authenticated: hasGithubToken(),
    });

    return {
      repository: saved,
      githubDetails: repoData,
      rateLimit,
      authenticated: hasGithubToken(),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to connect repository';
    const existing = await prisma.repository.findUnique({
      where: { owner_name: { owner, name } },
    });

    if (existing) {
      await prisma.repository.update({
        where: { id: existing.id },
        data: {
          connectionStatus: 'error',
          lastError: message,
        },
      });
    }

    throw err;
  }
}

export async function disconnectRepository() {
  await prisma.repository.updateMany({
    where: { connectionStatus: 'connected' },
    data: { connectionStatus: 'disconnected' },
  });
}

async function updateRepoRateLimit(repoId: number, rateLimit: RateLimitInfo) {
  await prisma.repository.update({
    where: { id: repoId },
    data: {
      lastSyncedAt: new Date(),
      rateLimitLimit: rateLimit.limit,
      rateLimitRemaining: rateLimit.remaining,
      rateLimitResetAt: rateLimit.resetAt ? new Date(rateLimit.resetAt) : null,
    },
  });
}

export async function fetchRepositoryDetails() {
  const active = await getActiveRepository();
  if (!active || active.connectionStatus !== 'connected') {
    return null;
  }
  const { data, rateLimit } = await githubRequest<GitHubRepoPayload>(
    `/repos/${encodeURIComponent(active.owner)}/${encodeURIComponent(active.name)}`
  );
  await updateRepoRateLimit(active.id, rateLimit);
  return { repository: active, github: data, rateLimit, authenticated: hasGithubToken() };
}

export async function fetchBranches() {
  const active = await getActiveRepository();
  if (!active || active.connectionStatus !== 'connected') {
    return { connected: false, branches: [] };
  }
  const { data, rateLimit } = await githubRequest<
    Array<{ name: string; protected: boolean; commit: { sha: string; url: string } }>
  >(`/repos/${encodeURIComponent(active.owner)}/${encodeURIComponent(active.name)}/branches?per_page=30`);
  await updateRepoRateLimit(active.id, rateLimit);
  return { connected: true, branches: data, rateLimit };
}

interface GitHubCommitPayload {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: { name: string; email: string; date: string };
  };
  author: { login: string; avatar_url: string } | null;
}

export async function fetchCommits(limit = 20) {
  const active = await getActiveRepository();
  if (!active || active.connectionStatus !== 'connected') {
    return { connected: false, commits: [] };
  }
  const { data, rateLimit } = await githubRequest<GitHubCommitPayload[]>(
    `/repos/${encodeURIComponent(active.owner)}/${encodeURIComponent(active.name)}/commits?per_page=${limit}`
  );
  await updateRepoRateLimit(active.id, rateLimit);
  return {
    connected: true,
    rateLimit,
    commits: data.map((c) => ({
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      message: c.commit.message.split('\n')[0],
      fullMessage: c.commit.message,
      authorName: c.author?.login ?? c.commit.author.name,
      avatarUrl: c.author?.avatar_url ?? null,
      date: c.commit.author.date,
      htmlUrl: c.html_url,
    })),
  };
}

export async function fetchWorkflows() {
  const active = await getActiveRepository();
  if (!active || active.connectionStatus !== 'connected') {
    return { connected: false, workflows: [] };
  }
  const { data, rateLimit } = await githubRequest<{
    total_count: number;
    workflows: Array<{
      id: number;
      name: string;
      path: string;
      state: string;
      html_url: string;
      created_at: string;
      updated_at: string;
    }>;
  }>(`/repos/${encodeURIComponent(active.owner)}/${encodeURIComponent(active.name)}/actions/workflows`);
  await updateRepoRateLimit(active.id, rateLimit);
  return { connected: true, workflows: data.workflows, totalCount: data.total_count, rateLimit };
}

interface GitHubWorkflowRunPayload {
  id: number;
  name: string;
  workflow_id: number;
  run_number: number;
  head_branch: string;
  head_sha: string;
  head_commit?: { message?: string } | null;
  actor?: { login?: string } | null;
  event: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  run_started_at?: string;
  created_at: string;
  updated_at: string;
}

export async function fetchWorkflowRuns(options?: {
  perPage?: number;
  status?: string;
  branch?: string;
  days?: number;
}) {
  const active = await getActiveRepository();
  if (!active || active.connectionStatus !== 'connected') {
    return { connected: false, runs: [], source: 'none' as const };
  }

  const perPage = options?.perPage ?? 30;
  const params = new URLSearchParams({ per_page: String(perPage) });
  if (options?.branch) params.set('branch', options.branch);

  try {
    const { data, rateLimit } = await githubRequest<{
      total_count: number;
      workflow_runs: GitHubWorkflowRunPayload[];
    }>(
      `/repos/${encodeURIComponent(active.owner)}/${encodeURIComponent(active.name)}/actions/runs?${params.toString()}`
    );
    await updateRepoRateLimit(active.id, rateLimit);

    const syncedRuns = [];
    for (const run of data.workflow_runs) {
      const startedAt = run.run_started_at ? new Date(run.run_started_at) : new Date(run.created_at);
      const completedAt = run.status === 'completed' ? new Date(run.updated_at) : null;
      const durationMs =
        completedAt && startedAt
          ? Math.max(0, completedAt.getTime() - startedAt.getTime())
          : null;

      const record = await prisma.workflowRun.upsert({
        where: { githubRunId: String(run.id) },
        update: {
          name: run.name || 'Workflow',
          workflowId: String(run.workflow_id),
          runNumber: run.run_number,
          branch: run.head_branch || 'unknown',
          commitSha: run.head_sha,
          commitMessage: run.head_commit?.message?.split('\n')[0] ?? null,
          actor: run.actor?.login ?? null,
          event: run.event,
          status: run.status,
          conclusion: run.conclusion,
          htmlUrl: run.html_url,
          startedAt,
          completedAt,
          durationMs,
        },
        create: {
          githubRunId: String(run.id),
          repositoryId: active.id,
          name: run.name || 'Workflow',
          workflowId: String(run.workflow_id),
          runNumber: run.run_number,
          branch: run.head_branch || 'unknown',
          commitSha: run.head_sha,
          commitMessage: run.head_commit?.message?.split('\n')[0] ?? null,
          actor: run.actor?.login ?? null,
          event: run.event,
          status: run.status,
          conclusion: run.conclusion,
          htmlUrl: run.html_url,
          startedAt,
          completedAt,
          durationMs,
        },
      });
      syncedRuns.push(record);
    }

    const filtered = filterRuns(syncedRuns, options);
    return {
      connected: true,
      runs: filtered,
      totalCount: data.total_count,
      rateLimit,
      source: 'github-live' as const,
    };
  } catch (err) {
    logger.warn('Falling back to cached SQLite workflow runs after GitHub error', {
      error: err instanceof Error ? err.message : String(err),
    });
    const cached = await prisma.workflowRun.findMany({
      where: { repositoryId: active.id },
      orderBy: { startedAt: 'desc' },
      take: perPage,
    });
    return {
      connected: true,
      runs: filterRuns(cached, options),
      totalCount: cached.length,
      source: 'sqlite-cache' as const,
      warning: err instanceof Error ? err.message : 'GitHub API unavailable',
    };
  }
}

function filterRuns<
  T extends { status: string; conclusion: string | null; branch: string; startedAt: Date | null }
>(
  runs: T[],
  options?: { status?: string; branch?: string; days?: number }
): T[] {
  let result = runs;
  if (options?.branch) {
    result = result.filter((r) => r.branch === options.branch);
  }
  if (options?.status && options.status !== 'all') {
    result = result.filter((r) => {
      if (options.status === 'in_progress') {
        return r.status === 'in_progress' || r.status === 'queued';
      }
      return r.conclusion === options.status;
    });
  }
  if (options?.days && options.days > 0) {
    const cutoff = Date.now() - options.days * 24 * 60 * 60 * 1000;
    result = result.filter((r) => (r.startedAt ? r.startedAt.getTime() >= cutoff : true));
  }
  return result;
}

export interface WorkflowJobPayload {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  started_at: string | null;
  completed_at: string | null;
  html_url: string;
  steps?: Array<{
    name: string;
    status: string;
    conclusion: string | null;
    number: number;
    started_at: string | null;
    completed_at: string | null;
  }>;
}

export async function fetchWorkflowRunDetails(runId: string) {
  const active = await getActiveRepository();
  if (!active || active.connectionStatus !== 'connected') {
    throw new GitHubApiError('No GitHub repository connected', 400);
  }

  const cachedRun = await prisma.workflowRun.findUnique({
    where: { githubRunId: runId },
  });
  if (cachedRun && cachedRun.status === 'completed' && cachedRun.jobsJson) {
    return {
      run: {
        githubRunId: cachedRun.githubRunId,
        name: cachedRun.name,
        runNumber: cachedRun.runNumber,
        branch: cachedRun.branch,
        commitSha: cachedRun.commitSha,
        commitMessage: cachedRun.commitMessage,
        actor: cachedRun.actor,
        event: cachedRun.event,
        status: cachedRun.status,
        conclusion: cachedRun.conclusion,
        htmlUrl: cachedRun.htmlUrl,
        startedAt: (cachedRun.startedAt ?? cachedRun.createdAt).toISOString(),
        completedAt: cachedRun.completedAt?.toISOString() ?? null,
        durationMs: cachedRun.durationMs,
      },
      jobs: JSON.parse(cachedRun.jobsJson) as WorkflowJobPayload[],
    };
  }

  const [{ data: run, rateLimit }, { data: jobsData }] = await Promise.all([
    githubRequest<GitHubWorkflowRunPayload>(
      `/repos/${encodeURIComponent(active.owner)}/${encodeURIComponent(active.name)}/actions/runs/${encodeURIComponent(runId)}`
    ),
    githubRequest<{ total_count: number; jobs: WorkflowJobPayload[] }>(
      `/repos/${encodeURIComponent(active.owner)}/${encodeURIComponent(active.name)}/actions/runs/${encodeURIComponent(runId)}/jobs`
    ),
  ]);

  await updateRepoRateLimit(active.id, rateLimit);

  const startedAt = run.run_started_at ? new Date(run.run_started_at) : new Date(run.created_at);
  const completedAt = run.status === 'completed' ? new Date(run.updated_at) : null;
  const durationMs =
    completedAt && startedAt ? Math.max(0, completedAt.getTime() - startedAt.getTime()) : null;

  await prisma.workflowRun.upsert({
    where: { githubRunId: String(run.id) },
    update: {
      status: run.status,
      conclusion: run.conclusion,
      startedAt,
      completedAt,
      durationMs,
      jobsJson: JSON.stringify(jobsData.jobs),
    },
    create: {
      githubRunId: String(run.id),
      repositoryId: active.id,
      name: run.name || 'Workflow',
      workflowId: String(run.workflow_id),
      runNumber: run.run_number,
      branch: run.head_branch || 'unknown',
      commitSha: run.head_sha,
      commitMessage: run.head_commit?.message?.split('\n')[0] ?? null,
      actor: run.actor?.login ?? null,
      event: run.event,
      status: run.status,
      conclusion: run.conclusion,
      htmlUrl: run.html_url,
      startedAt,
      completedAt,
      durationMs,
      jobsJson: JSON.stringify(jobsData.jobs),
    },
  });

  return {
    run: {
      githubRunId: String(run.id),
      name: run.name,
      runNumber: run.run_number,
      branch: run.head_branch,
      commitSha: run.head_sha,
      commitMessage: run.head_commit?.message ?? null,
      actor: run.actor?.login ?? null,
      event: run.event,
      status: run.status,
      conclusion: run.conclusion,
      htmlUrl: run.html_url,
      startedAt: startedAt.toISOString(),
      completedAt: completedAt?.toISOString() ?? null,
      durationMs,
    },
    jobs: jobsData.jobs,
    rateLimit,
  };
}

interface GitHubDeploymentPayload {
  id: number;
  sha: string;
  ref: string;
  environment: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

interface GitHubDeploymentStatusPayload {
  state: string;
  environment_url?: string;
  target_url?: string;
  description?: string;
  created_at: string;
}

const TERMINAL_DEPLOYMENT_STATES = new Set(['success', 'failure', 'error', 'inactive']);

export async function fetchDeployments() {
  const active = await getActiveRepository();
  if (!active || active.connectionStatus !== 'connected') {
    return { connected: false, deployments: [] };
  }

  try {
    const { data, rateLimit } = await githubRequest<GitHubDeploymentPayload[]>(
      `/repos/${encodeURIComponent(active.owner)}/${encodeURIComponent(active.name)}/deployments?per_page=5`
    );
    await updateRepoRateLimit(active.id, rateLimit);

    const existingList = await prisma.deployment.findMany({
      where: { githubDeploymentId: { in: data.map((d) => String(d.id)) } },
    });
    const existingById = new Map(existingList.map((d) => [d.githubDeploymentId, d]));

    const results = [];
    for (const dep of data) {
      const existing = existingById.get(String(dep.id));
      if (existing && TERMINAL_DEPLOYMENT_STATES.has(existing.status)) {
        results.push(existing);
        continue;
      }

      let latestStatus: GitHubDeploymentStatusPayload | null = null;
      try {
        const { data: statuses } = await githubRequest<GitHubDeploymentStatusPayload[]>(
          `/repos/${encodeURIComponent(active.owner)}/${encodeURIComponent(active.name)}/deployments/${dep.id}/statuses?per_page=1`
        );
        latestStatus = statuses[0] ?? null;
      } catch {
        // leave latestStatus null if statuses request fails
      }

      const saved = await prisma.deployment.upsert({
        where: { githubDeploymentId: String(dep.id) },
        update: {
          environment: dep.environment,
          version: dep.ref,
          commitSha: dep.sha,
          url: latestStatus?.environment_url || latestStatus?.target_url || null,
          status: latestStatus?.state || 'pending',
          description: latestStatus?.description || dep.description,
          deployedAt: new Date(latestStatus?.created_at || dep.updated_at),
        },
        create: {
          githubDeploymentId: String(dep.id),
          repositoryId: active.id,
          environment: dep.environment,
          version: dep.ref,
          commitSha: dep.sha,
          workflowName: 'GitHub Deployment',
          url: latestStatus?.environment_url || latestStatus?.target_url || null,
          status: latestStatus?.state || 'pending',
          description: latestStatus?.description || dep.description,
          deployedAt: new Date(latestStatus?.created_at || dep.updated_at),
        },
      });
      results.push(saved);
    }

    return { connected: true, deployments: results, rateLimit };
  } catch (err) {
    const cached = await prisma.deployment.findMany({
      where: { repositoryId: active.id },
      orderBy: { deployedAt: 'desc' },
      take: 5,
    });
    return {
      connected: true,
      deployments: cached,
      warning: err instanceof Error ? err.message : 'Unable to refresh deployments',
    };
  }
}

export async function fetchReleases() {
  const active = await getActiveRepository();
  if (!active || active.connectionStatus !== 'connected') {
    return { connected: false, releases: [] };
  }
  const { data, rateLimit } = await githubRequest<
    Array<{
      id: number;
      tag_name: string;
      name: string | null;
      draft: boolean;
      prerelease: boolean;
      published_at: string;
      html_url: string;
    }>
  >(`/repos/${encodeURIComponent(active.owner)}/${encodeURIComponent(active.name)}/releases?per_page=15`);
  await updateRepoRateLimit(active.id, rateLimit);
  return { connected: true, releases: data, rateLimit };
}
