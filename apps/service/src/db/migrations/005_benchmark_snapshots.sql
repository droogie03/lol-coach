-- Migration: 005_benchmark_snapshots
-- Benchmark percentile tables for comparing player metrics against role/rank baselines

CREATE TABLE IF NOT EXISTS benchmark_snapshots (
  id TEXT PRIMARY KEY,
  scope_type TEXT NOT NULL, -- 'role_baseline' | 'personal'
  scope_key TEXT NOT NULL,  -- e.g. 'TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'
  metric_key TEXT NOT NULL, -- e.g. 'csPerMin', 'visionPerMin', 'kda', 'killParticipation', 'damageShare'
  p25 REAL,
  p50 REAL,
  p75 REAL,
  p90 REAL,
  sample_size INTEGER NOT NULL DEFAULT 0,
  version TEXT NOT NULL DEFAULT '1',
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_benchmark_unique
  ON benchmark_snapshots(scope_type, scope_key, metric_key, version);

CREATE INDEX IF NOT EXISTS idx_benchmark_scope
  ON benchmark_snapshots(scope_type, scope_key);
