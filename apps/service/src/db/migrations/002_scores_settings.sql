-- Migration: 002_scores_settings

CREATE TABLE IF NOT EXISTS match_scores (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  player_puuid TEXT NOT NULL,
  farming INTEGER NOT NULL,
  vision INTEGER NOT NULL,
  fighting INTEGER NOT NULL,
  macro INTEGER NOT NULL,
  survivability INTEGER NOT NULL,
  overall INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(match_id, player_puuid)
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_match_scores_puuid ON match_scores(player_puuid);
