-- Migration: 007_session_goals
-- Daily session goals for the player

CREATE TABLE IF NOT EXISTS session_goals (
  puuid       TEXT NOT NULL,
  date        TEXT NOT NULL,            -- ISO date YYYY-MM-DD
  goal_type   TEXT NOT NULL,            -- 'cs' | 'vision' | 'wins' | 'no_early_death' | 'custom'
  target      INTEGER,                  -- numeric target (N wins, N cs/min×10, etc.)
  custom_text TEXT,                     -- free text for custom goals
  created_at  TEXT NOT NULL,
  PRIMARY KEY (puuid, date)
);
