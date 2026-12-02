import { Router } from 'express';
import { z } from 'zod';
import {
  connectRepository,
  disconnectRepository,
  fetchBranches,
  fetchCommits,
  fetchDeployments,
  fetchReleases,
  fetchRepositoryDetails,
  fetchWorkflowRunDetails,
  fetchWorkflowRuns,
  fetchWorkflows,
} from '../services/githubService.js';

export const githubRouter = Router();

const connectSchema = z.object({
  owner: z
    .string()
    .trim()
    .min(1, 'GitHub owner is required')
    .max(100)
    .regex(/^[a-zA-Z0-9-]+$/, 'Invalid GitHub owner format'),
  name: z
    .string()
    .trim()
    .min(1, 'Repository name is required')
    .max(100)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Invalid repository name format'),
  token: z.string().trim().optional(),
});

githubRouter.post('/connect', async (req, res, next) => {
  try {
    const parsed = connectSchema.parse(req.body);
    const result = await connectRepository(parsed);
    res.json({
      connected: true,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

githubRouter.post('/disconnect', async (_req, res, next) => {
  try {
    await disconnectRepository();
    res.json({ connected: false });
  } catch (err) {
    next(err);
  }
});

githubRouter.get('/repository', async (_req, res, next) => {
  try {
    const details = await fetchRepositoryDetails();
    if (!details) {
      res.json({ connected: false, repository: null });
      return;
    }
    res.json({ connected: true, ...details });
  } catch (err) {
    next(err);
  }
});

githubRouter.get('/branches', async (_req, res, next) => {
  try {
    const data = await fetchBranches();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

githubRouter.get('/commits', async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const data = await fetchCommits(limit);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

githubRouter.get('/workflows', async (_req, res, next) => {
  try {
    const data = await fetchWorkflows();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

githubRouter.get('/workflow-runs', async (req, res, next) => {
  try {
    const perPage = Math.min(100, Math.max(1, Number(req.query.perPage) || 30));
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const branch = typeof req.query.branch === 'string' ? req.query.branch : undefined;
    const days = req.query.days ? Number(req.query.days) : undefined;
    const data = await fetchWorkflowRuns({ perPage, status, branch, days });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

githubRouter.get('/workflow-runs/:id', async (req, res, next) => {
  try {
    const runIdSchema = z.string().regex(/^\d+$/, 'Workflow run ID must be numeric');
    const id = runIdSchema.parse(req.params.id);
    const data = await fetchWorkflowRunDetails(id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

githubRouter.get('/deployments', async (_req, res, next) => {
  try {
    const data = await fetchDeployments();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

githubRouter.get('/releases', async (_req, res, next) => {
  try {
    const data = await fetchReleases();
    res.json(data);
  } catch (err) {
    next(err);
  }
});
