-- Migration: 009_item_id
-- Created: 2026-04-24
-- Purpose: Add item_id column to match_events for ITEM_PURCHASED events

-- Add item_id column if it doesn't exist
ALTER TABLE match_events ADD COLUMN item_id INTEGER;

-- Update item_id from raw_json for existing item events
UPDATE match_events
SET item_id = json_extract(raw_json, '$.itemId')
WHERE type IN ('ITEM_PURCHASED', 'ITEM_SOLD', 'ITEM_DESTROYED')
  AND raw_json IS NOT NULL
  AND item_id IS NULL;