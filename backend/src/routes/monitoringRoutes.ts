import { Router } from 'express';
import { z } from 'zod';
import {
  getMonitoringHistory,
  getMonitoringStatus,
  runAllMonitoringChecks,
  upsertMonitoringTarget,
} from '../services/monitoringService.js';

export const monitoringRouter = Router();

monitoringRouter.get('/status', async (_req, res, next) => {
  try {
    const status = await getMonitoringStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
});

monitoringRouter.get('/history', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 60));
    const targetName =
      typeof req.query.target === 'string' && req.query.target.trim() !== ''
        ? req.query.target.trim()
        : undefined;
    const history = await getMonitoringHistory(limit, targetName);
    res.json({ history });
  } catch (err) {
    next(err);
  }
});

monitoringRouter.post('/check', async (_req, res, next) => {
  try {
    const checks = await runAllMonitoringChecks();
    res.json({ checks });
  } catch (err) {
    next(err);
  }
});

const targetSchema = z.object({
  name: z.string().trim().min(1).max(80),
  url: z
    .string()
    .trim()
    .url('Target URL must be a valid http/https URL')
    .refine((u) => u.startsWith('http://') || u.startsWith('https://'), {
      message: 'Only HTTP/HTTPS URLs are allowed',
    }),
  type: z.enum(['backend', 'frontend', 'external']).default('external'),
  enabled: z.boolean().optional().default(true),
});

monitoringRouter.post('/targets', async (req, res, next) => {
  try {
    const parsed = targetSchema.parse(req.body);
    const target = await upsertMonitoringTarget(parsed);
    res.json({ target });
  } catch (err) {
    next(err);
  }
});
