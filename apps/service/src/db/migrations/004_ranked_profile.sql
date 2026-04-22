-- Migration: 004_ranked_profile
-- Add summoner identity fields and ranked data tables

ALTER TABLE player_accounts ADD COLUMN profile_icon_id INTEGER;
ALTER TABLE player_accounts ADD COLUMN summoner_id TEXT;

CREATE TABLE IF NOT EXISTS ranked_entries (
  id TEXT PRIMARY KEY,
  player_puuid TEXT NOT NULL,
  queue_type TEXT NOT NULL,
  tier TEXT NOT NULL,
  rank TEXT NOT NULL,
  league_points INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE(player_puuid, queue_type)
);

CREATE TABLE IF NOT EXISTS ranked_history (
  id TEXT PRIMARY KEY,
  player_puuid TEXT NOT NULL,
  queue_type TEXT NOT NULL,
  tier TEXT NOT NULL,
  rank TEXT NOT NULL,
  league_points INTEGER NOT NULL DEFAULT 0,
  snapped_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ranked_entries_puuid ON ranked_entries(player_puuid);
CREATE INDEX IF NOT EXISTS idx_ranked_history_puuid ON ranked_history(player_puuid, queue_type, snapped_at);
