import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from '../src/pages/DashboardPage';
import { apiClient } from '../src/api/client';

vi.mock('../src/api/client', () => ({
  apiClient: {
    getDashboard: vi.fn(),
  },
}));

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays explicit empty state when no GitHub repository is connected', async () => {
    vi.mocked(apiClient.getDashboard).mockResolvedValueOnce({
      connected: false,
      repository: null,
      kpis: {
        totalWorkflowRuns: null,
        successfulWorkflowRuns: null,
        failedWorkflowRuns: null,
        successRate: null,
        latestDeployment: null,
        productionStatus: 'unknown',
        avgWorkflowDurationMs: null,
        latestSecurityFindings: null,
        securityScansExecuted: 0,
      },
      workflowChart: [],
      recentActivity: [],
      deployments: [],
      securitySummary: [],
      monitoringSummary: {
        targets: [],
        recentErrors: [],
        intervalMs: 60000,
        hostMetricsAvailable: false,
        hostMetricsNote: 'Host resource metrics unavailable',
      },
    });

    render(
      <MemoryRouter>
        <DashboardPage refreshSignal={0} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText(/No workflow runs found\. Connect a GitHub repository to begin\./i)
      ).toBeInTheDocument();
    });
  });

  it('renders real KPI values and recent activity when connected', async () => {
    vi.mocked(apiClient.getDashboard).mockResolvedValueOnce({
      connected: true,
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
        rateLimitLimit: 60,
        rateLimitRemaining: 58,
        rateLimitResetAt: null,
      },
      kpis: {
        totalWorkflowRuns: 10,
        successfulWorkflowRuns: 8,
        failedWorkflowRuns: 2,
        successRate: 80,
        latestDeployment: null,
        productionStatus: 'healthy',
        avgWorkflowDurationMs: 42000,
        latestSecurityFindings: 0,
        securityScansExecuted: 1,
      },
      workflowChart: [
        { date: '2026-12-01', success: 8, failure: 2, cancelled: 0, inProgress: 0 },
      ],
      recentActivity: [
        {
          id: 1,
          githubRunId: '999',
          name: 'CI Pipeline',
          workflowId: '1',
          runNumber: 42,
          branch: 'main',
          commitSha: 'abcdef1234567890',
          commitMessage: 'feat: add real monitoring checks',
          actor: 'octocat',
          event: 'push',
          status: 'completed',
          conclusion: 'success',
          htmlUrl: 'https://github.com/octocat/hello-world/actions/runs/999',
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
          durationMs: 42000,
        },
      ],
      deployments: [],
      securitySummary: [],
      monitoringSummary: {
        targets: [],
        recentErrors: [],
        intervalMs: 60000,
        hostMetricsAvailable: false,
        hostMetricsNote: 'Host resource metrics unavailable',
      },
    });

    render(
      <MemoryRouter>
        <DashboardPage refreshSignal={0} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('80%')).toBeInTheDocument();
      expect(screen.getByText('abcdef1')).toBeInTheDocument();
      expect(screen.getByText('feat: add real monitoring checks')).toBeInTheDocument();
    });
  });

  it('displays error banner when backend API fails', async () => {
    vi.mocked(apiClient.getDashboard).mockRejectedValueOnce(
      new Error('Backend API unreachable')
    );

    render(
      <MemoryRouter>
        <DashboardPage refreshSignal={0} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Backend API unreachable');
    });
  });
});
