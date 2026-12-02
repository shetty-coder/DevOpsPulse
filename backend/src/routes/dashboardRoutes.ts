import { Router } from 'express';
import { getDashboardData } from '../services/dashboardService.js';

export const dashboardRouter = Router();

dashboardRouter.get('/', async (req, res, next) => {
  try {
    const days = req.query.days ? Math.max(0, Number(req.query.days) || 0) : 30;
    const data = await getDashboardData(days);
    res.json(data);
  } catch (err) {
    next(err);
  }
});
