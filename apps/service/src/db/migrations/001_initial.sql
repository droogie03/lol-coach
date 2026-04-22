-- Migration: 001_initial
-- Created: 2024-04-19

CREATE TABLE IF NOT EXISTS player_accounts (
  id TEXT PRIMARY KEY,
  riot_game_name TEXT NOT NULL,
  riot_tag_line TEXT NOT NULL,
  puuid TEXT NOT NULL UNIQUE,
  region TEXT NOT NULL,
  platform TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL UNIQUE,
  queue_id INTEGER NOT NULL,
  platform TEXT NOT NULL,
  game_version TEXT,
  game_creation TEXT NOT NULL,
  game_duration_seconds INTEGER NOT NULL,
  map_id INTEGER,
  processed_status TEXT NOT NULL DEFAULT 'raw_synced',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  puuid TEXT NOT NULL,
  participant_id INTEGER NOT NULL,
  team_id INTEGER NOT NULL,
  champion_name TEXT NOT NULL,
  riot_role_derived TEXT,
  win INTEGER NOT NULL,
  kills INTEGER NOT NULL DEFAULT 0,
  deaths INTEGER NOT NULL DEFAULT 0,
  assists INTEGER NOT NULL DEFAULT 0,
  total_minions_killed INTEGER NOT NULL DEFAULT 0,
  neutral_minions_killed INTEGER NOT NULL DEFAULT 0,
  vision_score INTEGER,
  gold_earned INTEGER,
  damage_dealt_to_champions INTEGER,
  damage_taken INTEGER,
  wards_placed INTEGER,
  wards_killed INTEGER,
  summoner_spells_json TEXT,
  runes_json TEXT,
  items_json TEXT,
  FOREIGN KEY(match_id) REFERENCES matches(match_id)
);

CREATE TABLE IF NOT EXISTS timeline_frames (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  participant_id INTEGER NOT NULL,
  timestamp_ms INTEGER NOT NULL,
  xp INTEGER,
  total_gold INTEGER,
  level INTEGER,
  current_gold INTEGER,
  minions_killed INTEGER,
  jungle_minions_killed INTEGER,
  position_x INTEGER,
  position_y INTEGER,
  FOREIGN KEY(match_id) REFERENCES matches(match_id)
);

CREATE TABLE IF NOT EXISTS match_events (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  timestamp_ms INTEGER NOT NULL,
  type TEXT NOT NULL,
  participant_id INTEGER,
  killer_id INTEGER,
  victim_id INTEGER,
  assisting_participant_ids_json TEXT,
  ward_type TEXT,
  building_type TEXT,
  monster_type TEXT,
  position_x INTEGER,
  position_y INTEGER,
  raw_json TEXT,
  FOREIGN KEY(match_id) REFERENCES matches(match_id)
);

CREATE TABLE IF NOT EXISTS insights (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  player_puuid TEXT NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  explanation TEXT,
  recommended_action TEXT,
  evidence_json TEXT NOT NULL,
  source_type TEXT NOT NULL,
  timestamp_ms_start INTEGER,
  timestamp_ms_end INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS llm_generations (
  id TEXT PRIMARY KEY,
  match_id TEXT,
  player_puuid TEXT,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_hash TEXT NOT NULL,
  input_json TEXT NOT NULL,
  output_text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  payload_json TEXT NOT NULL,
  result_json TEXT,
  error_text TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  scheduled_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS benchmark_snapshots (
  id TEXT PRIMARY KEY,
  scope_type TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  p25 REAL,
  p50 REAL,
  p75 REAL,
  p90 REAL,
  sample_size INTEGER NOT NULL DEFAULT 0,
  version TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_participants_match_puuid ON participants(match_id, puuid);
CREATE INDEX IF NOT EXISTS idx_timeline_frames_match_participant ON timeline_frames(match_id, participant_id, timestamp_ms);
CREATE INDEX IF NOT EXISTS idx_match_events_match_ts ON match_events(match_id, timestamp_ms);
CREATE INDEX IF NOT EXISTS idx_insights_match_puuid ON insights(match_id, player_puuid);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, type, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_benchmark_scope ON benchmark_snapshots(scope_type, scope_key, metric_key);
