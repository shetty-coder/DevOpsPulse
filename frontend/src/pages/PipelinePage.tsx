import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, GitBranch, Terminal } from 'lucide-react';
import { apiClient } from '../api/client';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/StateFeedback';
import { StatusBadge } from '../components/StatusBadge';
import type { WorkflowJob, WorkflowRunDetailsResponse, WorkflowRunRecord } from '../types/api';
import { formatDateTime, formatDuration } from '../utils/format';

const PIPELINE_STAGES = [
  { key: 'source', label: 'Source', match: ['checkout', 'source', 'git'] },
  { key: 'code', label: 'Code', match: ['lint', 'format', 'typecheck', 'code'] },
  { key: 'build', label: 'Build', match: ['build', 'compile', 'package'] },
  { key: 'test', label: 'Test', match: ['test', 'vitest', 'playwright', 'qa', 'unit'] },
  { key: 'security', label: 'Security Scan', match: ['security', 'audit', 'trivy', 'gitleaks', 'scan'] },
  { key: 'release', label: 'Release', match: ['release', 'artifact', 'pages', 'tag'] },
  { key: 'deploy', label: 'Deploy', match: ['deploy', 'publish'] },
  { key: 'monitor', label: 'Monitor', match: ['monitor', 'health', 'verify'] },
];

function resolveStageState(stageKey: string, run: WorkflowRunDetailsResponse['run'] | null, jobs: WorkflowJob[]) {
  if (!run) {
    return { status: 'pending', startedAt: null, completedAt: null, durationMs: null, matchedJobs: [] as WorkflowJob[] };
  }

  if (stageKey === 'source') {
    return {
      status: 'success',
      startedAt: run.startedAt,
      completedAt: run.startedAt,
      durationMs: null,
      matchedJobs: [] as WorkflowJob[],
    };
  }

  const stageDef = PIPELINE_STAGES.find((s) => s.key === stageKey)!;
  const matchedJobs = jobs.filter((job) => {
    const jobText = `${job.name} ${(job.steps ?? []).map((st) => st.name).join(' ')}`.toLowerCase();
    return stageDef.match.some((kw) => jobText.includes(kw));
  });

  if (matchedJobs.length === 0) {
    return {
      status: run.status === 'completed' ? 'skipped' : 'pending',
      startedAt: null,
      completedAt: null,
      durationMs: null,
      matchedJobs,
    };
  }

  const hasFailure = matchedJobs.some((j) => j.conclusion === 'failure' || j.conclusion === 'timed_out');
  const hasRunning = matchedJobs.some((j) => j.status === 'in_progress');
  const hasQueued = matchedJobs.some((j) => j.status === 'queued');
  const hasCancelled = matchedJobs.some((j) => j.conclusion === 'cancelled');
  const allSuccess = matchedJobs.every((j) => j.conclusion === 'success');

  let status = 'pending';
  if (hasFailure) status = 'failure';
  else if (hasRunning) status = 'running';
  else if (hasQueued) status = 'queued';
  else if (hasCancelled) status = 'cancelled';
  else if (allSuccess) status = 'success';
  else status = matchedJobs[0].conclusion || matchedJobs[0].status;

  const starts = matchedJobs.map((j) => j.started_at).filter(Boolean) as string[];
  const ends = matchedJobs.map((j) => j.completed_at).filter(Boolean) as string[];
  const startedAt = starts.sort()[0] ?? null;
  const completedAt = ends.sort().reverse()[0] ?? null;
  const durationMs =
    startedAt && completedAt
      ? Math.max(0, new Date(completedAt).getTime() - new Date(startedAt).getTime())
      : null;

  return { status, startedAt, completedAt, durationMs, matchedJobs };
}

export function PipelinePage({ refreshSignal }: { refreshSignal: number }) {
  const [runs, setRuns] = useState<WorkflowRunRecord[]>([]);
  const [connected, setConnected] = useState<boolean>(false);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [details, setDetails] = useState<WorkflowRunDetailsResponse | null>(null);
  const [selectedStageKey, setSelectedStageKey] = useState<string>('source');
  const [loading, setLoading] = useState<boolean>(true);
  const [detailsLoading, setDetailsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getWorkflowRuns();
      setConnected(res.connected);
      setRuns(res.runs);
      if (res.runs.length > 0) {
        setSelectedRunId((prev) => prev || res.runs[0].githubRunId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workflow runs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRuns();
  }, [loadRuns, refreshSignal]);

  useEffect(() => {
    if (!selectedRunId) return;
    let active = true;
    setDetailsLoading(true);
    apiClient
      .getWorkflowRunDetails(selectedRunId)
      .then((res) => {
        if (active) setDetails(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load run details');
      })
      .finally(() => {
        if (active) setDetailsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedRunId]);

  const stageStates = useMemo(
    () =>
      PIPELINE_STAGES.map((stage) => ({
        ...stage,
        ...resolveStageState(stage.key, details?.run ?? null, details?.jobs ?? []),
      })),
    [details]
  );

  const activeStage = stageStates.find((s) => s.key === selectedStageKey) ?? stageStates[0];

  if (loading && runs.length === 0) {
    return <LoadingSkeleton cards={4} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Live Pipeline Visualization
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Real GitHub Actions workflow runs mapped across Source → Code → Build → Test → Security Scan → Release → Deploy → Monitor.
          </p>
        </div>

        {runs.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="run-selector" className="text-xs font-medium text-slate-500">
              Workflow Run:
            </label>
            <select
              id="run-selector"
              value={selectedRunId || ''}
              onChange={(e) => setSelectedRunId(e.target.value)}
              className="max-w-xs rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              {runs.map((r) => (
                <option key={r.githubRunId} value={r.githubRunId}>
                  #{r.runNumber ?? r.githubRunId} • {r.name} ({r.conclusion || r.status})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadRuns} />}

      {!connected ? (
        <EmptyState
          title="No GitHub repository connected"
          description="Connect a GitHub repository in Settings to visualize live workflow runs, jobs, durations, and logs."
          action={
            <Link
              to="/settings"
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500"
            >
              Configure GitHub Integration
            </Link>
          }
        />
      ) : runs.length === 0 ? (
        <EmptyState
          title="No workflow runs available"
          description="This repository has no recorded GitHub Actions runs yet."
        />
      ) : (
        <>
          {/* Selected Run Header */}
          {details && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-base font-semibold text-slate-900 dark:text-white">
                    {details.run.name} #{details.run.runNumber}
                  </span>
                  <StatusBadge status={details.run.status} conclusion={details.run.conclusion} />
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <GitBranch className="h-3.5 w-3.5" />
                    {details.run.branch}
                  </span>
                  <span className="font-mono">{details.run.commitSha.slice(0, 7)}</span>
                  <span>Actor: {details.run.actor || '—'}</span>
                  <span>Duration: {formatDuration(details.run.durationMs)}</span>
                </div>
              </div>
              <a
                href={details.run.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Open GitHub Run Logs
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {/* 8-Stage Interactive Pipeline Track */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
            {stageStates.map((stage, idx) => (
              <button
                key={stage.key}
                type="button"
                onClick={() => setSelectedStageKey(stage.key)}
                className={`relative flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                  selectedStageKey === stage.key
                    ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500/40'
                    : 'border-slate-200 bg-white/90 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] text-slate-500">0{idx + 1}</span>
                  {idx < stageStates.length - 1 && (
                    <ArrowRight className="hidden h-3 w-3 text-slate-400 xl:block" />
                  )}
                </div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                  {stage.label}
                </div>
                <div className="mt-2.5">
                  <StatusBadge status={stage.status} />
                </div>
              </button>
            ))}
          </div>

          {/* Stage Inspection Panel */}
          <section className="rounded-xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/70">
            {detailsLoading ? (
              <LoadingSkeleton cards={2} />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      Stage: {activeStage.label}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Started: {formatDateTime(activeStage.startedAt)} • Completed:{' '}
                      {formatDateTime(activeStage.completedAt)} • Duration:{' '}
                      {formatDuration(activeStage.durationMs)}
                    </p>
                  </div>
                  <StatusBadge status={activeStage.status} />
                </div>

                {activeStage.matchedJobs.length === 0 ? (
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {activeStage.key === 'source'
                      ? `Triggered by commit ${details?.run.commitSha.slice(0, 7) ?? ''} on branch ${details?.run.branch ?? ''}: "${details?.run.commitMessage ?? 'No commit message'}".`
                      : 'No separate GitHub Actions job matched this stage keyword in the selected run. Inspect all jobs below.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {activeStage.matchedJobs.map((job) => (
                      <div
                        key={job.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/70"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Terminal className="h-4 w-4 text-sky-500" />
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {job.name}
                            </span>
                            <StatusBadge status={job.status} conclusion={job.conclusion} />
                          </div>
                          <a
                            href={job.html_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                          >
                            View Job Logs <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>

                        {job.steps && job.steps.length > 0 && (
                          <ul className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 font-mono text-xs dark:border-slate-800">
                            {job.steps.map((step) => (
                              <li
                                key={step.number}
                                className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300"
                              >
                                <span className="truncate">
                                  {step.number}. {step.name}
                                </span>
                                <StatusBadge status={step.status} conclusion={step.conclusion} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
