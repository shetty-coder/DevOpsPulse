import { createApp } from './app.js';
import { env, hasGithubToken } from './config/env.js';
import { prisma } from './database/client.js';
import { connectRepository } from './services/githubService.js';
import { startMonitoringScheduler, stopMonitoringScheduler } from './services/monitoringService.js';
import { logger } from './utils/logger.js';

const app = createApp();

async function bootstrap() {
  try {
    await prisma.$connect();
    logger.info('SQLite database connected via Prisma');

    if (env.GITHUB_OWNER && env.GITHUB_REPO) {
      try {
        await connectRepository({
          owner: env.GITHUB_OWNER,
          name: env.GITHUB_REPO,
        });
      } catch (err) {
        logger.warn('Auto-connect for configured GITHUB_OWNER/GITHUB_REPO failed', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const server = app.listen(env.PORT, () => {
      logger.info(`DevOpsPulse backend listening on http://localhost:${env.PORT}`, {
        nodeEnv: env.NODE_ENV,
        githubTokenConfigured: hasGithubToken(),
      });
    });

    startMonitoringScheduler();

    const shutdown = async () => {
      logger.info('Shutting down DevOpsPulse backend');
      stopMonitoringScheduler();
      server.close();
      await prisma.$disconnect();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    logger.error('Failed to start backend server', {
      error: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  }
}

bootstrap();
