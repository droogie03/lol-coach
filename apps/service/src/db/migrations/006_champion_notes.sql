-- Migration: 006_champion_notes
-- Personal notes per player per champion

CREATE TABLE IF NOT EXISTS champion_notes (
  puuid        TEXT NOT NULL,
  champion_name TEXT NOT NULL,
  content      TEXT NOT NULL DEFAULT '',
  updated_at   TEXT NOT NULL,
  PRIMARY KEY (puuid, champion_name)
);
