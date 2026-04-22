// Stub for node:sqlite used by Vitest — real module only available in Node 22.5+
// Tests that need SQLite create a DatabaseSync directly via vi.mock('../../db/sqlite.js')
export class DatabaseSync {
  constructor(_path: string, _opts?: unknown) {}
  prepare(_sql: string) {
    return {
      run: (..._args: unknown[]) => ({ changes: 0, lastInsertRowid: 0 }),
      get: (..._args: unknown[]) => undefined,
      all: (..._args: unknown[]) => [],
    };
  }
  exec(_sql: string) {}
  close() {}
}
