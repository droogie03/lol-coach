-- Migration: 003_participant_identity
-- Add Riot ID and champion ID to participants for scoreboard display

ALTER TABLE participants ADD COLUMN riot_game_name TEXT;
ALTER TABLE participants ADD COLUMN riot_tag_line TEXT;
ALTER TABLE participants ADD COLUMN champion_id INTEGER;
