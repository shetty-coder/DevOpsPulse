import { env } from '../config/env.js';
import { prisma } from '../database/client.js';
import { logger } from '../utils/logger.js';

let schedulerHandle: NodeJS.Timeout | null = null;

export async function ensureDefaultTargets() {
  const count = await prisma.monitoringTarget.count();
  if (count === 0) {
    await prisma.monitoringTarget.createMany({
      data: [
        {
          name: 'Backend API Health',
          url: env.MONITOR_BACKEND_URL,
          type: 'backend',
          enabled: true,
        },
        {
          name: 'Frontend Application',
          url: env.MONITOR_FRONTEND_URL,
          type: 'frontend',
          enabled: true,
        },
      ],
    });
  }
}

export async function checkSingleTarget(target: {
  name: string;
  url: string;
  type: string;
}) {
  const started = performance.now();
  let httpStatus: number | null = null;
  let success = false;
  let errorDetails: string | null = null;

  try {
    const response = await fetch(target.url, {
      method: 'GET',
      signal: AbortSignal.timeout(env.MONITOR_TIMEOUT_MS),
      headers: {
        'User-Agent': 'DevOpsPulse-Monitor/2.0',
      },
    });
    httpStatus = response.status;
    success = response.ok;
    if (!response.ok) {
      errorDetails = `HTTP ${response.status} ${response.statusText}`;
    }
  } catch (err) {
    success = false;
    errorDetails = err instanceof Error ? err.message : 'Request failed';
  }

  const responseTimeMs = Math.max(1, Math.round(performance.now() - started));

  const record = await prisma.monitoringCheck.create({
    data: {
      targetName: target.name,
      targetUrl: target.url,
      targetType: target.type,
      httpStatus,
      responseTimeMs,
      success,
      errorDetails,
    },
  });

  return record;
}

export async function runAllMonitoringChecks() {
  await ensureDefaultTargets();
  const targets = await prisma.monitoringTarget.findMany({
    where: { enabled: true },
    orderBy: { id: 'asc' },
  });

  const checks = await Promise.all(targets.map((t) => checkSingleTarget(t)));
  return checks;
}

export async function getMonitoringStatus() {
  await ensureDefaultTargets();
  const targets = await prisma.monitoringTarget.findMany({
    orderBy: { id: 'asc' },
  });

  const targetSummaries = await Promise.all(
    targets.map(async (target) => {
      const checks = await prisma.monitoringCheck.findMany({
        where: { targetName: target.name },
        orderBy: { checkedAt: 'desc' },
        take: 100,
      });

      const totalChecks = checks.length;
      const successfulChecks = checks.filter((c) => c.success).length;
      const failedChecks = totalChecks - successfulChecks;
      const uptimePercent =
        totalChecks > 0 ? Number(((successfulChecks / totalChecks) * 100).toFixed(2)) : null;
      const avgResponseTimeMs =
        totalChecks > 0
          ? Math.round(checks.reduce((sum, c) => sum + c.responseTimeMs, 0) / totalChecks)
          : null;

      const latest = checks[0] ?? null;
      const lastSuccess = checks.find((c) => c.success) ?? null;
      const lastFailure = checks.find((c) => !c.success) ?? null;

      return {
        target,
        totalChecks,
        successfulChecks,
        failedChecks,
        uptimePercent,
        avgResponseTimeMs,
        latestCheck: latest,
        lastSuccessfulCheck: lastSuccess,
        lastFailedCheck: lastFailure,
      };
    })
  );

  const recentErrors = await prisma.monitoringCheck.findMany({
    where: { success: false },
    orderBy: { checkedAt: 'desc' },
    take: 20,
  });

  return {
    targets: targetSummaries,
    recentErrors,
    intervalMs: env.MONITOR_INTERVAL_MS,
    hostMetricsAvailable: false,
    hostMetricsNote:
      'Host resource metrics unavailable: static/external targets such as GitHub Pages do not expose CPU or RAM telemetry.',
  };
}

export async function getMonitoringHistory(limit = 60, targetName?: string) {
  const where = targetName ? { targetName } : {};
  const records = await prisma.monitoringCheck.findMany({
    where,
    orderBy: { checkedAt: 'desc' },
    take: limit,
  });
  return records.reverse();
}

export async function upsertMonitoringTarget(input: {
  name: string;
  url: string;
  type: 'backend' | 'frontend' | 'external';
  enabled?: boolean;
}) {
  return prisma.monitoringTarget.upsert({
    where: { name: input.name },
    update: {
      url: input.url,
      type: input.type,
      enabled: input.enabled ?? true,
    },
    create: {
      name: input.name,
      url: input.url,
      type: input.type,
      enabled: input.enabled ?? true,
    },
  });
}

export function startMonitoringScheduler() {
  if (schedulerHandle || env.NODE_ENV === 'test') {
    return;
  }

  logger.info('Starting real HTTP monitoring scheduler', {
    intervalMs: env.MONITOR_INTERVAL_MS,
  });

  // Perform an initial check shortly after startup
  setTimeout(() => {
    runAllMonitoringChecks().catch((err) => {
      logger.warn('Initial monitoring check failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }, 1500);

  schedulerHandle = setInterval(() => {
    runAllMonitoringChecks().catch((err) => {
      logger.warn('Scheduled monitoring check failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }, env.MONITOR_INTERVAL_MS);
}

export function stopMonitoringScheduler() {
  if (schedulerHandle) {
    clearInterval(schedulerHandle);
    schedulerHandle = null;
  }
}
