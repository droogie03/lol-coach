import { getDb } from '../../db/sqlite.js';

export const settingsRepository = {
  get(key: string): string | null {
    const row = getDb()
      .prepare('SELECT value FROM app_settings WHERE key = ?')
      .get(key) as { value: string } | undefined;
    return row?.value ?? null;
  },

  set(key: string, value: string): void {
    getDb()
      .prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)')
      .run(key, value);
  },

  getAll(): Record<string, string> {
    const rows = getDb()
      .prepare('SELECT key, value FROM app_settings')
      .all() as { key: string; value: string }[];
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  },
};
