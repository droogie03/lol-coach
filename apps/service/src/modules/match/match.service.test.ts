import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'crypto';
import { vi } from 'vitest';

let testDb: DatabaseSync;

vi.mock('../../db/sqlite.js', () => ({
  getDb: () => testDb,
}));

import { matchService } from './match.service.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL UNIQUE, queue_id INTEGER NOT NULL,
  platform TEXT NOT NULL, game_version TEXT, game_creation TEXT NOT NULL,
  game_duration_seconds INTEGER NOT NULL, map_id INTEGER,
  processed_status TEXT NOT NULL DEFAULT 'raw_synced', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS match_events (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, timestamp_ms INTEGER NOT NULL,
  type TEXT NOT NULL, participant_id INTEGER, killer_id INTEGER, victim_id INTEGER,
  assisting_participant_ids_json TEXT, ward_type TEXT, building_type TEXT,
  monster_type TEXT, position_x INTEGER, position_y INTEGER, raw_json TEXT
);
`;

function seedEvent(db: DatabaseSync, matchId: string, opts: {
  type: string;
  participantId?: number;
  killerId?: number;
  victimId?: number;
  positionX?: number;
  positionY?: number;
  wardType?: string;
}) {
  db.prepare(
    `INSERT INTO match_events (id, match_id, timestamp_ms, type, participant_id, killer_id, victim_id,
     assisting_participant_ids_json, ward_type, position_x, position_y)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    randomUUID(), matchId, 120000, opts.type,
    opts.participantId ?? null,
    opts.killerId ?? null,
    opts.victimId ?? null,
    '[]',
    opts.wardType ?? null,
    opts.positionX ?? 7435,
    opts.positionY ?? 7435,
  );
}

describe('matchService.getTimelineEvents', () => {
  beforeEach(() => {
    testDb = new DatabaseSync(':memory:');
    testDb.exec(SCHEMA);
  });

  afterEach(() => {
    testDb.close();
  });

  it('returns only CHAMPION_KILL, WARD_PLACED, WARD_KILL events', () => {
    const matchId = 'LA1_111';
    seedEvent(testDb, matchId, { type: 'CHAMPION_KILL', killerId: 1, victimId: 2 });
    seedEvent(testDb, matchId, { type: 'WARD_PLACED', participantId: 1, wardType: 'SIGHT_WARD' });
    seedEvent(testDb, matchId, { type: 'BUILDING_KILL' }); // should be filtered out

    const result = matchService.getTimelineEvents(matchId);

    expect(result.matchId).toBe(matchId);
    expect(result.events).toHaveLength(2);
    const types = result.events.map((e) => e.type);
    expect(types).toContain('CHAMPION_KILL');
    expect(types).toContain('WARD_PLACED');
    expect(types).not.toContain('BUILDING_KILL');
  });

  it('returns all events regardless of participantId (frontend handles filtering)', () => {
    const matchId = 'LA1_222';
    seedEvent(testDb, matchId, { type: 'WARD_PLACED', participantId: 1, wardType: 'SIGHT_WARD' });
    seedEvent(testDb, matchId, { type: 'WARD_PLACED', participantId: 2, wardType: 'SIGHT_WARD' });
    seedEvent(testDb, matchId, { type: 'CHAMPION_KILL', killerId: 1, victimId: 2 });

    // Service returns ALL events, frontend filters by participantId
    const result = matchService.getTimelineEvents(matchId, 1);

    expect(result.events).toHaveLength(3); // All 3 events returned
  });

  it('returns event shape with positionX, positionY, timestampMs', () => {
    const matchId = 'LA1_333';
    seedEvent(testDb, matchId, { type: 'CHAMPION_KILL', killerId: 3, victimId: 5, positionX: 7435, positionY: 7435 });

    const result = matchService.getTimelineEvents(matchId);

    expect(result.events).toHaveLength(1);
    const ev = result.events[0]!;
    expect(ev.positionX).toBe(7435);
    expect(ev.positionY).toBe(7435);
    expect(typeof ev.timestampMs).toBe('number');
    expect(ev.type).toBe('CHAMPION_KILL');
  });
});
