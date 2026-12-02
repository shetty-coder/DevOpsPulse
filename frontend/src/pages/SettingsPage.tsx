import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, GitBranch, KeyRound, Link2, Server, Tag, Unplug } from 'lucide-react';
import { apiClient, getApiBaseUrl, setApiBaseUrl } from '../api/client';
import { EmptyState, ErrorBanner } from '../components/StateFeedback';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../context/ToastContext';
import type { GitHubBranch, GitHubRelease, RateLimitInfo, RepositoryRecord } from '../types/api';
import { formatDateTime } from '../utils/format';

export function SettingsPage({ onRepositoryUpdated }: { onRepositoryUpdated: () => void }) {
  const { addToast } = useToast();
  const [owner, setOwner] = useState('');
  const [repoName, setRepoName] = useState('');
  const [token, setToken] = useState('');
  const [apiBaseInput, setApiBaseInput] = useState(() => getApiBaseUrl());

  const [connectedRepo, setConnectedRepo] = useState<RepositoryRecord | null>(null);
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [branches, setBranches] = useState<GitHubBranch[]>([]);
  const [releases, setReleases] = useState<GitHubRelease[]>([]);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRepositoryState = useCallback(async () => {
    setError(null);
    try {
      const repoRes = await apiClient.getRepository();
      if (repoRes.connected && repoRes.repository) {
        setConnectedRepo(repoRes.repository);
        setOwner(repoRes.repository.owner);
        setRepoName(repoRes.repository.name);
        setRateLimit(repoRes.rateLimit ?? null);
        setAuthenticated(Boolean(repoRes.authenticated));

        const [bRes, rRes] = await Promise.all([
          apiClient.getBranches(),
          apiClient.getReleases(),
        ]);
        setBranches(bRes.branches);
        setReleases(rRes.releases);
      } else {
        setConnectedRepo(null);
        setBranches([]);
        setReleases([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query repository state');
    }
  }, []);

  useEffect(() => {
    loadRepositoryState();
  }, [loadRepositoryState]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    setError(null);
    try {
      const res = await apiClient.connectGithub({
        owner: owner.trim(),
        name: repoName.trim(),
        token: token.trim() || undefined,
      });
      setToken('');
      setConnectedRepo(res.repository);
      setRateLimit(res.rateLimit);
      setAuthenticated(res.authenticated);
      addToast('success', `Connected to ${res.repository.owner}/${res.repository.name}`);
      onRepositoryUpdated();
      await loadRepositoryState();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub connection test failed';
      setError(msg);
      addToast('error', msg);
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await apiClient.disconnectGithub();
      setConnectedRepo(null);
      setBranches([]);
      setReleases([]);
      addToast('info', 'Disconnected repository.');
      onRepositoryUpdated();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Disconnect failed');
    }
  };

  const handleSaveApiBase = (e: React.FormEvent) => {
    e.preventDefault();
    setApiBaseUrl(apiBaseInput);
    addToast('success', 'Backend API URL updated. Refreshing connection...');
    loadRepositoryState();
    onRepositoryUpdated();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          GitHub Integration & Platform Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Connect any GitHub repository to stream real workflow runs, commits, jobs, deployments, and releases.
        </p>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* GitHub Connection Form */}
        <section className="rounded-xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              GitHub Repository Connection
            </h2>
            {connectedRepo && <StatusBadge status={connectedRepo.connectionStatus} />}
          </div>

          <form onSubmit={handleConnect} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="gh-owner" className="block text-xs font-medium text-slate-500">
                  GitHub Owner / Org
                </label>
                <input
                  id="gh-owner"
                  type="text"
                  required
                  placeholder="e.g. facebook"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="gh-repo" className="block text-xs font-medium text-slate-500">
                  Repository Name
                </label>
                <input
                  id="gh-repo"
                  type="text"
                  required
                  placeholder="e.g. react"
                  value={repoName}
                  onChange={(e) => setRepoName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label htmlFor="gh-token" className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <KeyRound className="h-3.5 w-3.5" />
                Personal Access Token (Optional, held server-side in memory only)
              </label>
              <input
                id="gh-token"
                type="password"
                autoComplete="off"
                placeholder="ghp_... or github_pat_... (leave blank for unauthenticated public API)"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Tokens are never stored in browser storage, never returned by the API, and never written to Git.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={testing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
              >
                <Link2 className="h-3.5 w-3.5" />
                {testing ? 'Testing GitHub API...' : 'Test & Connect Repository'}
              </button>

              {connectedRepo && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Backend Endpoint & Rate Limit */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="mb-3 flex items-center gap-2">
              <Server className="h-4 w-4 text-sky-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Backend API Base URL
              </h2>
            </div>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Leave blank in local Vite dev (uses `/api` proxy). When viewing the frontend on GitHub Pages, enter your deployed Node.js backend URL.
            </p>
            <form onSubmit={handleSaveApiBase} className="flex gap-2">
              <input
                type="url"
                placeholder="https://your-devopspulse-backend.onrender.com"
                value={apiBaseInput}
                onChange={(e) => setApiBaseInput(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                className="rounded-lg border border-slate-200 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:border-slate-700"
              >
                Save URL
              </button>
            </form>
          </section>

          {connectedRepo && (
            <section className="rounded-xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/70">
              <h2 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
                Connection & Rate-Limit Telemetry
              </h2>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-500">Repository</dt>
                  <dd className="mt-0.5 font-mono font-semibold">
                    <a
                      href={connectedRepo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sky-500 hover:underline"
                    >
                      {connectedRepo.owner}/{connectedRepo.name}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Auth Mode</dt>
                  <dd className="mt-0.5 inline-flex items-center gap-1 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    {authenticated ? 'Authenticated (PAT)' : 'Unauthenticated (60 req/hr)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">API Rate Limit Remaining</dt>
                  <dd className="mt-0.5 font-mono font-semibold">
                    {rateLimit?.remaining ?? connectedRepo.rateLimitRemaining ?? '—'} /{' '}
                    {rateLimit?.limit ?? connectedRepo.rateLimitLimit ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Default Branch</dt>
                  <dd className="mt-0.5 font-mono">{connectedRepo.defaultBranch}</dd>
                </div>
              </dl>
            </section>
          )}
        </div>
      </div>

      {/* Branches & Releases */}
      {connectedRepo && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/70">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <GitBranch className="h-4 w-4 text-sky-500" />
              Branches ({branches.length})
            </h2>
            {branches.length === 0 ? (
              <EmptyState title="No branches returned" description="GitHub API returned an empty branch list." />
            ) : (
              <ul className="divide-y divide-slate-200 text-xs dark:divide-slate-800">
                {branches.slice(0, 10).map((b) => (
                  <li key={b.name} className="flex items-center justify-between py-2.5">
                    <span className="font-mono font-medium">{b.name}</span>
                    <div className="flex items-center gap-2">
                      {b.protected && (
                        <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400">
                          Protected
                        </span>
                      )}
                      <span className="font-mono text-slate-500">{b.commit.sha.slice(0, 7)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/70">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <Tag className="h-4 w-4 text-indigo-500" />
              Releases ({releases.length})
            </h2>
            {releases.length === 0 ? (
              <EmptyState
                title="No GitHub releases published"
                description="Create a tag/release on GitHub to track versioned releases here."
              />
            ) : (
              <ul className="divide-y divide-slate-200 text-xs dark:divide-slate-800">
                {releases.slice(0, 10).map((rel) => (
                  <li key={rel.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <a
                        href={rel.html_url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono font-semibold text-sky-500 hover:underline"
                      >
                        {rel.tag_name}
                      </a>
                      {rel.name && <span className="ml-2 text-slate-500">{rel.name}</span>}
                    </div>
                    <span className="text-slate-500">{formatDateTime(rel.published_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
