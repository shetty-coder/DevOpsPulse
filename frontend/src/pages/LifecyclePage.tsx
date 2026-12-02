import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import { apiClient } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import type { DashboardResponse } from '../types/api';

interface LifecycleStageDef {
  id: number;
  name: string;
  zone: 'Dev / CI' | 'Ops / CD';
  purpose: string;
  tools: string[];
  implementation: string;
  inputs: string;
  outputs: string;
  handoff: string;
  moduleLink: string;
  moduleLabel: string;
}

const LIFECYCLE_STAGES: LifecycleStageDef[] = [
  {
    id: 1,
    name: 'Plan',
    zone: 'Dev / CI',
    purpose: 'Break product goals into small, testable, prioritized engineering tasks with explicit acceptance criteria.',
    tools: ['GitHub Issues', 'GitHub Projects', 'Jira'],
    implementation:
      'Defined the DevOpsPulse monorepo architecture, SQLite schema, REST API contracts, and CI/CD security gates before implementation.',
    inputs: 'User requirements, monitoring feedback, security advisories',
    outputs: 'Prioritized backlog, architecture spec, branch strategy',
    handoff: 'Code',
    moduleLink: '/',
    moduleLabel: 'View KPI Overview',
  },
  {
    id: 2,
    name: 'Code',
    zone: 'Dev / CI',
    purpose: 'Author modular, version-controlled changes using small commits, pull requests, and static linting.',
    tools: ['Git', 'VS Code', 'TypeScript', 'ESLint'],
    implementation:
      'Strict TypeScript across Express backend and React frontend, validated by ESLint and Zod schemas with secret masking.',
    inputs: 'Planned feature specs and local environment configuration',
    outputs: 'Reviewed Git commits and pull requests',
    handoff: 'Build',
    moduleLink: '/settings',
    moduleLabel: 'Inspect Repository & Branches',
  },
  {
    id: 3,
    name: 'Build',
    zone: 'Dev / CI',
    purpose: 'Compile source code and package repeatable, environment-independent artifacts.',
    tools: ['Vite', 'TypeScript Compiler (tsc)', 'Docker', 'GitHub Actions'],
    implementation:
      'Compiles backend TypeScript to dist/, bundles frontend React assets via Vite, and provides Dockerfiles for reproducible containers.',
    inputs: 'Versioned source code and locked npm dependencies',
    outputs: 'Compiled JS bundles, Docker images, GitHub Pages artifacts',
    handoff: 'Test',
    moduleLink: '/pipeline',
    moduleLabel: 'Inspect Build Jobs',
  },
  {
    id: 4,
    name: 'Test',
    zone: 'Dev / CI',
    purpose: 'Run automated quality and security gates to stop broken or vulnerable changes before release.',
    tools: ['Vitest', 'Supertest', 'Playwright', 'npm audit', 'Trivy', 'Gitleaks'],
    implementation:
      'Runs backend API tests, frontend component tests, E2E checks, and security scans (npm audit, Trivy, Gitleaks) as mandatory CI gates.',
    inputs: 'Built artifacts, test fixtures, and security policies',
    outputs: 'Test coverage reports, vulnerability reports, pass/fail exit codes',
    handoff: 'Release',
    moduleLink: '/security',
    moduleLabel: 'Open Security Center',
  },
  {
    id: 5,
    name: 'Release',
    zone: 'Ops / CD',
    purpose: 'Version verified artifacts and approve immutable packages for production rollout.',
    tools: ['Semantic Versioning', 'GitHub Releases', 'GitHub Actions Artifacts'],
    implementation:
      'Only commits passing CI and security gates upload deployable Pages artifacts and receive release metadata.',
    inputs: 'Validated build artifacts and passing QA/security gates',
    outputs: 'Signed/versioned release artifact ready for deployment',
    handoff: 'Deploy',
    moduleLink: '/pipeline',
    moduleLabel: 'View Release Stage',
  },
  {
    id: 6,
    name: 'Deploy',
    zone: 'Ops / CD',
    purpose: 'Ship verified releases to production automatically with zero manual file copying.',
    tools: ['GitHub Pages', 'actions/deploy-pages', 'Docker Compose'],
    implementation:
      'deploy.yml deploys the frontend automatically to GitHub Pages after quality gates pass, while backend deploys cleanly to a Node.js host.',
    inputs: 'Approved release artifact and environment configuration',
    outputs: 'Live production URL, commit SHA, and deployment status record',
    handoff: 'Operate',
    moduleLink: '/',
    moduleLabel: 'View Deployments',
  },
  {
    id: 7,
    name: 'Operate',
    zone: 'Ops / CD',
    purpose: 'Keep production services available, configured, rate-limited, and resilient under real traffic.',
    tools: ['SQLite / Prisma', 'Helmet', 'Express Rate Limit', 'Docker'],
    implementation:
      'Backend runs with Helmet security headers, CORS restrictions, API rate limiting, and SQLite persistence for telemetry.',
    inputs: 'Running production services and environment secrets',
    outputs: 'Stable API responses, persisted telemetry, health endpoints',
    handoff: 'Monitor',
    moduleLink: '/monitoring',
    moduleLabel: 'Check Service Health',
  },
  {
    id: 8,
    name: 'Monitor',
    zone: 'Ops / CD',
    purpose: 'Measure real availability, response latency, and failure signals to drive the next planning cycle.',
    tools: ['DevOpsPulse HTTP Monitor', 'Recharts', 'GitHub Actions Logs'],
    implementation:
      'Scheduled HTTP health checks measure actual status codes, response times, and uptime percentages stored in SQLite.',
    inputs: 'Live frontend/backend endpoints and CI workflow outcomes',
    outputs: 'Uptime %, latency charts, incident logs feeding back to Plan',
    handoff: 'Plan (Continuous Feedback Loop)',
    moduleLink: '/monitoring',
    moduleLabel: 'Open Monitoring Telemetry',
  },
];

export function LifecyclePage() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [autoWalk, setAutoWalk] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);

  useEffect(() => {
    apiClient
      .getDashboard(30)
      .then(setDashboard)
      .catch(() => {
        // Educational page remains usable even if backend is offline
      });
  }, []);

  const step = useCallback((delta: number) => {
    setActiveIdx((prev) => (prev + delta + LIFECYCLE_STAGES.length) % LIFECYCLE_STAGES.length);
  }, []);

  useEffect(() => {
    if (!autoWalk) return;
    const id = setInterval(() => step(1), 3500);
    return () => clearInterval(id);
  }, [autoWalk, step]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        setAutoWalk(false);
        step(1);
      } else if (e.key === 'ArrowLeft') {
        setAutoWalk(false);
        step(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step]);

  const stage = LIFECYCLE_STAGES[activeIdx];
  const livePipelineRun = dashboard?.recentActivity?.[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            DevOps Lifecycle Explorer
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Interactive 8-stage infinity loop combining educational depth with DevOpsPulse&apos;s live implementation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAutoWalk(false);
              step(-1);
            }}
            aria-label="Previous Stage"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Previous
          </button>
          <button
            type="button"
            onClick={() => setAutoWalk((v) => !v)}
            aria-pressed={autoWalk}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              autoWalk
                ? 'bg-emerald-600 text-white'
                : 'bg-sky-600 text-white hover:bg-sky-500'
            }`}
          >
            {autoWalk ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoWalk ? 'Auto-Walk: ON' : 'Auto-Walk: OFF'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoWalk(false);
              step(1);
            }}
            aria-label="Next Stage"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            Next
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 8 Stage Selector Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="tablist" aria-label="DevOps lifecycle stages">
        {LIFECYCLE_STAGES.map((s, idx) => {
          const selected = idx === activeIdx;
          const isDev = s.zone === 'Dev / CI';
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setAutoWalk(false);
                setActiveIdx(idx);
              }}
              className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                selected
                  ? isDev
                    ? 'border-sky-500 bg-sky-500/15 ring-1 ring-sky-500/40'
                    : 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/40'
                  : 'border-slate-200 bg-white/80 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                  isDev
                    ? 'bg-sky-500/20 text-sky-600 dark:text-sky-400'
                    : 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-400'
                }`}
              >
                {s.id}
              </span>
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{s.name}</div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {s.zone}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Spotlight Detail Panel */}
      <section
        role="tabpanel"
        aria-live="polite"
        className="rounded-xl border border-slate-200 bg-white/90 p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/75"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <span className="font-mono text-xs uppercase tracking-wider text-sky-600 dark:text-sky-400">
              {stage.zone} • Stage {stage.id} of 8
            </span>
            <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {stage.id}. {stage.name}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {livePipelineRun && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                <span className="text-slate-500">Latest CI Run:</span>
                <StatusBadge status={livePipelineRun.status} conclusion={livePipelineRun.conclusion} />
              </div>
            )}
            <Link
              to={stage.moduleLink}
              className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
            >
              {stage.moduleLabel}
            </Link>
          </div>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Purpose
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {stage.purpose}
              </p>
            </div>

            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                Actual Implementation in DevOpsPulse
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {stage.implementation}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Real Tools Used
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {stage.tools.map((tool) => (
                  <span
                    key={tool}
                    className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <aside className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div>
              <div className="font-mono text-[11px] uppercase text-slate-500">Inputs</div>
              <div className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                {stage.inputs}
              </div>
            </div>
            <div>
              <div className="font-mono text-[11px] uppercase text-slate-500">Outputs</div>
              <div className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                {stage.outputs}
              </div>
            </div>
            <div>
              <div className="font-mono text-[11px] uppercase text-slate-500">Next Handoff</div>
              <div className="mt-1 text-sm font-semibold text-sky-600 dark:text-sky-400">
                → {stage.handoff}
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
