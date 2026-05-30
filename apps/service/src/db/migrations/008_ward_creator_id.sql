-- Migration: 008_ward_creator_id
-- Created: 2026-04-24
-- Purpose: Update creator_id from raw_json for existing WARD_PLACED/WARD_KILL events

-- Update creator_id from raw_json for existing ward events
UPDATE match_events
SET creator_id = json_extract(raw_json, '$.creatorId')
WHERE type IN ('WARD_PLACED', 'WARD_KILL')
  AND raw_json IS NOT NULL
  AND creator_id IS NULL;