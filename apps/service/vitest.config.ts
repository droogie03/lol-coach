import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';

const externalizeNodeSqlite: Plugin = {
  name: 'externalize-node-sqlite',
  enforce: 'pre',
  resolveId(source) {
    if (source === 'node:sqlite' || source === 'sqlite') {
      return '\0virtual:node-sqlite';
    }
  },
  load(id) {
    if (id === '\0virtual:node-sqlite') {
      // Use createRequire so Vite doesn't try to resolve node:sqlite as a file URL.
      // The require call happens at runtime in the forked Node process.
      return `
import { createRequire } from 'module';
const _require = createRequire(import.meta.url);
const _m = _require('node:sqlite');
export const DatabaseSync = _m.DatabaseSync;
export const StatementSync = _m.StatementSync;
export default _m;
`;
    }
  },
};

export default defineConfig({
  plugins: [externalizeNodeSqlite],
  ssr: {
    external: ['node:sqlite'],
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.integration.ts', 'src/integration/**', 'node_modules'],
    poolOptions: {
      forks: { singleFork: true },
    },
  },
});
