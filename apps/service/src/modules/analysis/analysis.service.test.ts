import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'crypto';

// Patch getDb to use an in-memory DB for tests
let testDb: DatabaseSync;

vi.mock('../../db/sqlite.js', () => ({
  getDb: () => testDb,
}));

import { AnalysisService } from './analysis.service.js';

import { vi } from 'vitest';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL UNIQUE, queue_id INTEGER NOT NULL,
  platform TEXT NOT NULL, game_version TEXT, game_creation TEXT NOT NULL,
  game_duration_seconds INTEGER NOT NULL, map_id INTEGER,
  processed_status TEXT NOT NULL DEFAULT 'raw_synced', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, puuid TEXT NOT NULL,
  participant_id INTEGER NOT NULL, team_id INTEGER NOT NULL,
  champion_name TEXT NOT NULL, riot_role_derived TEXT,
  win INTEGER NOT NULL, kills INTEGER NOT NULL DEFAULT 0,
  deaths INTEGER NOT NULL DEFAULT 0, assists INTEGER NOT NULL DEFAULT 0,
  total_minions_killed INTEGER NOT NULL DEFAULT 0,
  neutral_minions_killed INTEGER NOT NULL DEFAULT 0,
  vision_score INTEGER, gold_earned INTEGER,
  damage_dealt_to_champions INTEGER, damage_taken INTEGER,
  wards_placed INTEGER, wards_killed INTEGER,
  summoner_spells_json TEXT, runes_json TEXT, items_json TEXT
);
CREATE TABLE IF NOT EXISTS timeline_frames (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, participant_id INTEGER NOT NULL,
  timestamp_ms INTEGER NOT NULL, xp INTEGER, total_gold INTEGER, level INTEGER,
  current_gold INTEGER, minions_killed INTEGER, jungle_minions_killed INTEGER,
  position_x INTEGER, position_y INTEGER
);
CREATE TABLE IF NOT EXISTS match_events (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, timestamp_ms INTEGER NOT NULL,
  type TEXT NOT NULL, participant_id INTEGER, killer_id INTEGER, victim_id INTEGER,
  assisting_participant_ids_json TEXT, ward_type TEXT, building_type TEXT,
  monster_type TEXT, position_x INTEGER, position_y INTEGER, raw_json TEXT
);
CREATE TABLE IF NOT EXISTS insights (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, player_puuid TEXT NOT NULL,
  category TEXT NOT NULL, severity TEXT NOT NULL, title TEXT NOT NULL,
  summary TEXT NOT NULL, explanation TEXT, recommended_action TEXT,
  evidence_json TEXT NOT NULL, source_type TEXT NOT NULL,
  timestamp_ms_start INTEGER, timestamp_ms_end INTEGER, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS match_scores (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, player_puuid TEXT NOT NULL,
  farming INTEGER NOT NULL, vision INTEGER NOT NULL, fighting INTEGER NOT NULL,
  macro INTEGER NOT NULL, survivability INTEGER NOT NULL, overall INTEGER NOT NULL,
  created_at TEXT NOT NULL, UNIQUE(match_id, player_puuid)
);
CREATE TABLE IF NOT EXISTS llm_generations (
  id TEXT PRIMARY KEY, match_id TEXT, player_puuid TEXT,
  provider TEXT NOT NULL, model TEXT NOT NULL, prompt_hash TEXT NOT NULL,
  input_json TEXT NOT NULL, output_text TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

function seedMatch(db: DatabaseSync, matchId: string, puuid: string) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO matches (id, match_id, queue_id, platform, game_creation, game_duration_seconds, processed_status, created_at)
     VALUES (?,?,?,?,?,?,?,?)`,
  ).run(randomUUID(), matchId, 420, 'EUW1', now, 1800, 'timeline_synced', now);

  db.prepare(
    `INSERT INTO participants
     (id, match_id, puuid, participant_id, team_id, champion_name, riot_role_derived, win,
      kills, deaths, assists, total_minions_killed, neutral_minions_killed,
      vision_score, gold_earned, damage_dealt_to_champions, damage_taken, wards_placed, wards_killed)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(randomUUID(), matchId, puuid, 1, 100, 'Jinx', 'BOTTOM', 1,
    8, 2, 10, 180, 0, 30, 12000, 22000, 14000, 10, 3);
}

describe('AnalysisService', () => {
  beforeEach(() => {
    testDb = new DatabaseSync(':memory:');
    testDb.exec(SCHEMA);
  });

  afterEach(() => {
    testDb.close();
  });

  it('analyzeMatch returns insights and scores', async () => {
    const matchId = 'EUW1_12345';
    const puuid = randomUUID();
    seedMatch(testDb, matchId, puuid);

    const svc = new AnalysisService();
    const { insights, scores } = await svc.analyzeMatch(matchId, puuid);

    expect(Array.isArray(insights)).toBe(true);
    expect(scores).toMatchObject({
      farming: expect.any(Number),
      vision: expect.any(Number),
      overall: expect.any(Number),
    });
    expect(scores.overall).toBeGreaterThanOrEqual(0);
    expect(scores.overall).toBeLessThanOrEqual(100);
  });

  it('findScores returns persisted scores after analysis', async () => {
    const matchId = 'EUW1_99999';
    const puuid = randomUUID();
    seedMatch(testDb, matchId, puuid);

    const svc = new AnalysisService();
    await svc.analyzeMatch(matchId, puuid);

    const scores = svc.findScores(matchId, puuid);
    expect(scores).not.toBeNull();
    expect(scores!.overall).toBeGreaterThan(0);
  });

  it('getPlayerTrends returns empty matches when none analyzed', () => {
    const svc = new AnalysisService();
    const trends = svc.getPlayerTrends('nonexistent-puuid', 20);
    expect(trends.matches).toHaveLength(0);
    expect(trends.averages.overall).toBe(0);
    expect(trends.recurringIssues).toHaveLength(0);
  });

  it('getPlayerTrends aggregates after multiple analyses', async () => {
    const puuid = randomUUID();
    const svc = new AnalysisService();

    for (let i = 0; i < 3; i++) {
      const matchId = `EUW1_${10000 + i}`;
      seedMatch(testDb, matchId, puuid);
      await svc.analyzeMatch(matchId, puuid);
    }

    const trends = svc.getPlayerTrends(puuid, 20);
    expect(trends.matches).toHaveLength(3);
    expect(trends.averages.overall).toBeGreaterThan(0);
  });

  it('findInsights returns empty array before analysis', () => {
    const svc = new AnalysisService();
    expect(svc.findInsights('UNKNOWN_1', 'some-puuid')).toHaveLength(0);
  });

  it('analyzeMatch throws when match does not exist', async () => {
    const svc = new AnalysisService();
    await expect(svc.analyzeMatch('MISSING_1', 'some-puuid')).rejects.toThrow();
  });
});
