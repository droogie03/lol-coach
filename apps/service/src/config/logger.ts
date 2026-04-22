import { env } from './env.js';

const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLevel = LEVELS[env.LOG_LEVEL];

function log(level: keyof typeof LEVELS, msg: string, meta?: unknown): void {
  if (LEVELS[level] < currentLevel) return;
  const entry = { ts: new Date().toISOString(), level, msg, ...(meta ? { meta } : {}) };
  const fn = level === 'error' || level === 'warn' ? console.error : console.log;
  fn(JSON.stringify(entry));
}

export const logger = {
  debug: (msg: string, meta?: unknown) => log('debug', msg, meta),
  info: (msg: string, meta?: unknown) => log('info', msg, meta),
  warn: (msg: string, meta?: unknown) => log('warn', msg, meta),
  error: (msg: string, meta?: unknown) => log('error', msg, meta),
};
