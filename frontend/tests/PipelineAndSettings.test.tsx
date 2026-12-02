import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '../src/api/client';
import { ToastProvider } from '../src/context/ToastContext';
import { PipelinePage } from '../src/pages/PipelinePage';
import { SettingsPage } from '../src/pages/SettingsPage';

vi.mock('../src/api/client', () => ({
  apiClient: {
    getWorkflowRuns: vi.fn(),
    getWorkflowRunDetails: vi.fn(),
    getRepository: vi.fn(),
    getBranches: vi.fn(),
    getReleases: vi.fn(),
    connectGithub: vi.fn(),
    disconnectGithub: vi.fn(),
  },
  getApiBaseUrl: vi.fn(() => ''),
  setApiBaseUrl: vi.fn(),
}));

describe('PipelinePage & SettingsPage', () => {
  it('maps real GitHub Actions run jobs onto pipeline stages', async () => {
    vi.mocked(apiClient.getWorkflowRuns).mockResolvedValueOnce({
      connected: true,
      source: 'github-live',
      runs: [
        {
          id: 1,
          githubRunId: '501',
          name: 'CI Pipeline',
          workflowId: '10',
          runNumber: 12,
          branch: 'main',
          commitSha: '1234567abcdef',
          commitMessage: 'test: pipeline mapping',
          actor: 'devuser',
          event: 'push',
          status: 'completed',
          conclusion: 'success',
          htmlUrl: 'https://github.com/octocat/repo/actions/runs/501',
          startedAt: '2026-12-01T10:00:00Z',
          completedAt: '2026-12-01T10:01:00Z',
          durationMs: 60000,
        },
      ],
    });

    vi.mocked(apiClient.getWorkflowRunDetails).mockResolvedValueOnce({
      run: {
        githubRunId: '501',
        name: 'CI Pipeline',
        runNumber: 12,
        branch: 'main',
        commitSha: '1234567abcdef',
        commitMessage: 'test: pipeline mapping',
        actor: 'devuser',
        event: 'push',
        status: 'completed',
        conclusion: 'success',
        htmlUrl: 'https://github.com/octocat/repo/actions/runs/501',
        startedAt: '2026-12-01T10:00:00Z',
        completedAt: '2026-12-01T10:01:00Z',
        durationMs: 60000,
      },
      jobs: [
        {
          id: 901,
          name: 'Build and Test',
          status: 'completed',
          conclusion: 'success',
          started_at: '2026-12-01T10:00:05Z',
          completed_at: '2026-12-01T10:00:55Z',
          html_url: 'https://github.com/octocat/repo/runs/901',
          steps: [
            {
              name: 'Run Vitest',
              status: 'completed',
              conclusion: 'success',
              number: 1,
              started_at: '2026-12-01T10:00:10Z',
              completed_at: '2026-12-01T10:00:50Z',
            },
          ],
        },
      ],
    });

    render(
      <MemoryRouter>
        <PipelinePage refreshSignal={0} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('CI Pipeline #12')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Test/i }));
    expect(screen.getByText('Build and Test')).toBeInTheDocument();
    expect(screen.getByText('1. Run Vitest')).toBeInTheDocument();
  });

  it('connects a repository on SettingsPage and clears the token input', async () => {
    vi.mocked(apiClient.getRepository).mockResolvedValue({ connected: false, repository: null });
    vi.mocked(apiClient.connectGithub).mockResolvedValueOnce({
      connected: true,
      authenticated: true,
      rateLimit: { limit: 5000, remaining: 4999, resetAt: null },
      repository: {
        id: 1,
        owner: 'octocat',
        name: 'hello-world',
        url: 'https://github.com/octocat/hello-world',
        defaultBranch: 'main',
        description: null,
        isPrivate: false,
        connectionStatus: 'connected',
        lastError: null,
        lastSyncedAt: new Date().toISOString(),
        rateLimitLimit: 5000,
        rateLimitRemaining: 4999,
        rateLimitResetAt: null,
      },
    });
    vi.mocked(apiClient.getBranches).mockResolvedValue({ connected: true, branches: [] });
    vi.mocked(apiClient.getReleases).mockResolvedValue({ connected: true, releases: [] });

    const onUpdated = vi.fn();
    render(
      <MemoryRouter>
        <ToastProvider>
          <SettingsPage onRepositoryUpdated={onUpdated} />
        </ToastProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/GitHub Owner/i), { target: { value: 'octocat' } });
    fireEvent.change(screen.getByLabelText(/Repository Name/i), { target: { value: 'hello-world' } });
    const tokenInput = screen.getByLabelText(/Personal Access Token/i) as HTMLInputElement;
    fireEvent.change(tokenInput, { target: { value: 'ghp_testtoken123456' } });

    fireEvent.click(screen.getByRole('button', { name: /Test & Connect Repository/i }));

    await waitFor(() => {
      expect(apiClient.connectGithub).toHaveBeenCalledWith({
        owner: 'octocat',
        name: 'hello-world',
        token: 'ghp_testtoken123456',
      });
      expect(onUpdated).toHaveBeenCalled();
      expect(tokenInput.value).toBe('');
    });
  });
});
