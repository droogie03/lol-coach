import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

let db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db;
}

export function initDb(): DatabaseSync {
  const dbDir = path.dirname(env.DB_PATH);
  fs.mkdirSync(dbDir, { recursive: true });

  db = new DatabaseSync(env.DB_PATH);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA synchronous = NORMAL');

  // integrity check — on corruption, rename and start fresh
  try {
    const result = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    if (result.integrity_check !== 'ok') {
      logger.warn('DB integrity check failed — backing up and starting fresh', { result: result.integrity_check });
      db.close();
      db = null;
      const backup = `${env.DB_PATH}.corrupt.${Date.now()}`;
      fs.renameSync(env.DB_PATH, backup);
      db = new DatabaseSync(env.DB_PATH);
      db.exec('PRAGMA journal_mode = WAL');
      db.exec('PRAGMA foreign_keys = ON');
      db.exec('PRAGMA synchronous = NORMAL');
    }
  } catch (e) {
    logger.error('DB integrity check threw — proceeding with caution', { e });
  }

  logger.info('Database initialized', { path: env.DB_PATH });
  return db!;
}

export function closeDb(): void {
  db?.close();
  db = null;
}
