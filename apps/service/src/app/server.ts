import 'dotenv/config';
import express from 'express';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { initDb } from '../db/sqlite.js';
import { runMigrations } from '../db/migrate.js';
import { healthRouter } from '../modules/health/health.routes.js';
import { playerRouter } from '../modules/player/player.routes.js';
import { matchRouter } from '../modules/match/match.routes.js';
import { settingsRouter } from '../modules/settings/settings.routes.js';
import { lcuRouter } from '../modules/lcu/lcu.routes.js';
import { startSyncScheduler, getSyncStatus } from '../modules/sync/sync-scheduler.js';

async function bootstrap() {
  const db = initDb();
  runMigrations(db);

  const app = express();
  app.use(express.json());

  app.use((req, _res, next) => {
    logger.debug(`${req.method} ${req.path}`);
    next();
  });

  app.use('/api', healthRouter);
  app.use('/api/players', playerRouter);
  app.use('/api/matches', matchRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/lcu', lcuRouter);

  app.get('/api/sync/status', (_req, res) => res.json(getSyncStatus()));

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error('Unhandled error', { err });
    res.status(500).json({ error: 'Internal server error' });
  });

  app.listen(env.PORT, '127.0.0.1', () => {
    logger.info(`Service running on http://127.0.0.1:${env.PORT}`);
    startSyncScheduler();
  });
}

bootstrap().catch((err) => {
  console.error('Fatal startup error', err);
  process.exit(1);
});
