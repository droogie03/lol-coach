import './setup.js'; // MUST be first — sets DB_PATH=:memory: before any other import

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { initDb, closeDb } from '../db/sqlite.js';
import { runMigrations } from '../db/migrate.js';
import { AnalysisService } from '../modules/analysis/analysis.service.js';

// ── Schema & helpers ─────────────────────────────────────────────────────────

const EXTRA_TABLES = `
CREATE TABLE IF NOT EXISTS benchmark_snapshots (
  id TEXT PRIMARY KEY, scope_type TEXT NOT NULL, scope_key TEXT NOT NULL,
  metric_key TEXT NOT NULL, p25 REAL, p50 REAL, p75 REAL, p90 REAL,
  sample_size INTEGER NOT NULL DEFAULT 0, version TEXT NOT NULL DEFAULT '1', created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_benchmark_unique
  ON benchmark_snapshots(scope_type, scope_key, metric_key, version);
`;

function seedMatch(db: DatabaseSync, matchId: string, puuid: string, opts: {
  queueId?: number; win?: boolean; kills?: number; deaths?: number;
  csMinions?: number; visionScore?: number;
} = {}) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO matches (id, match_id, queue_id, platform, game_creation, game_duration_seconds, processed_status, created_at)
     VALUES (?,?,?,?,?,?,?,?)`,
  ).run(randomUUID(), matchId, opts.queueId ?? 420, 'EUW1', now, 1800, 'timeline_synced', now);

  db.prepare(
    `INSERT INTO participants
     (id, match_id, puuid, participant_id, team_id, champion_name, riot_role_derived, win,
      kills, deaths, assists, total_minions_killed, neutral_minions_killed,
      vision_score, gold_earned, damage_dealt_to_champions, damage_taken, wards_placed, wards_killed)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(randomUUID(), matchId, puuid, 1, 100, 'Jinx', 'BOTTOM', opts.win ? 1 : 1,
    opts.kills ?? 8, opts.deaths ?? 2, 10, opts.csMinions ?? 180, 0,
    opts.visionScore ?? 30, 12000, 22000, 14000, 10, 3);
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe('Pipeline: analyze → scores → findScores', () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = initDb();
    runMigrations(db);
    db.exec(EXTRA_TABLES);
  });

  afterEach(() => {
    closeDb();
  });

  test('analyzeMatch produces scores in 0-100 range', async () => {
    const matchId = 'EUW1_100';
    const puuid = randomUUID();
    seedMatch(db, matchId, puuid);

    const svc = new AnalysisService();
    const { insights, scores } = await svc.analyzeMatch(matchId, puuid);

    assert.ok(Array.isArray(insights), 'insights should be array');
    assert.ok(scores.overall >= 0 && scores.overall <= 100, `overall ${scores.overall} out of range`);
    assert.ok(scores.farming >= 0 && scores.farming <= 100);
    assert.ok(scores.vision >= 0 && scores.vision <= 100);
  });

  test('analyzeMatch persists scores — findScores returns them', async () => {
    const matchId = 'EUW1_101';
    const puuid = randomUUID();
    seedMatch(db, matchId, puuid);

    const svc = new AnalysisService();
    await svc.analyzeMatch(matchId, puuid);
    const scores = svc.findScores(matchId, puuid);

    assert.notEqual(scores, null);
    assert.ok(scores!.overall > 0, 'persisted scores should be > 0');
  });

  test('ARAM match (queue 450) uses reduced ruleset — no farming insights', async () => {
    const matchId = 'EUW1_ARAM';
    const puuid = randomUUID();
    // Low CS (0) — would trigger LowCsByRole in normal game, but not in ARAM
    seedMatch(db, matchId, puuid, { queueId: 450, csMinions: 0 });

    const svc = new AnalysisService();
    const { insights } = await svc.analyzeMatch(matchId, puuid);

    const farmingInsights = insights.filter((i) => i.category === 'farming');
    assert.equal(farmingInsights.length, 0, 'ARAM should have no farming insights');
  });

  test('Ranked match with low CS triggers farming insight', async () => {
    const matchId = 'EUW1_RANKED';
    const puuid = randomUUID();
    seedMatch(db, matchId, puuid, { queueId: 420, csMinions: 0 });

    // Add timeline frames so csAt10 is 0 (triggers LowCsByRole)
    db.prepare(
      `INSERT INTO timeline_frames (id, match_id, participant_id, timestamp_ms, total_gold, minions_killed, jungle_minions_killed)
       VALUES (?,?,?,?,?,?,?)`,
    ).run(randomUUID(), matchId, 1, 10 * 60_000, 3000, 0, 0);

    const svc = new AnalysisService();
    const { insights } = await svc.analyzeMatch(matchId, puuid);

    const farmingInsights = insights.filter((i) => i.category === 'farming');
    assert.ok(farmingInsights.length > 0, 'low CS ranked match should have farming insight');
  });

  test('analyzeAllParticipants produces scores for all team members', async () => {
    const matchId = 'EUW1_ALL';
    const puuid1 = randomUUID();
    const puuid2 = randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO matches (id, match_id, queue_id, platform, game_creation, game_duration_seconds, processed_status, created_at)
       VALUES (?,?,?,?,?,?,?,?)`,
    ).run(randomUUID(), matchId, 420, 'EUW1', now, 1800, 'timeline_synced', now);

    for (const [puuid, pid, tid] of [[puuid1, 1, 100], [puuid2, 2, 100]] as [string, number, number][]) {
      db.prepare(
        `INSERT INTO participants
         (id, match_id, puuid, participant_id, team_id, champion_name, riot_role_derived, win,
          kills, deaths, assists, total_minions_killed, neutral_minions_killed,
          vision_score, gold_earned, damage_dealt_to_champions, damage_taken, wards_placed, wards_killed)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(randomUUID(), matchId, puuid, pid, tid, 'Jinx', 'BOTTOM', 1,
        5, 3, 8, 150, 0, 25, 11000, 20000, 12000, 8, 2);
    }

    const svc = new AnalysisService();
    const result = await svc.analyzeAllParticipants(matchId);

    assert.equal(result.analyzed, 2, 'both participants should be analyzed');
    assert.equal(result.failed, 0);
    assert.ok(result.scores[puuid1] !== undefined);
    assert.ok(result.scores[puuid2] !== undefined);
  });

  test('getPlayerTrends aggregates multiple analyzed matches', async () => {
    const puuid = randomUUID();
    const svc = new AnalysisService();

    for (let i = 0; i < 3; i++) {
      const matchId = `EUW1_TREND_${i}`;
      seedMatch(db, matchId, puuid);
      await svc.analyzeMatch(matchId, puuid);
    }

    const trends = svc.getPlayerTrends(puuid, 20);
    assert.equal(trends.matches.length, 3);
    assert.ok(trends.averages.overall > 0);
  });

  test('getPlayerFocusPlan returns goals after multiple analyses', async () => {
    const puuid = randomUUID();
    const svc = new AnalysisService();

    for (let i = 0; i < 5; i++) {
      const matchId = `EUW1_PLAN_${i}`;
      seedMatch(db, matchId, puuid, { deaths: 5, csMinions: 20, visionScore: 5 });
      await svc.analyzeMatch(matchId, puuid);
    }

    const plan = svc.getPlayerFocusPlan(puuid, 20);
    assert.ok(plan.analyzedMatches >= 5);
    assert.ok(plan.weeklyGoals.length > 0, 'should have actionable goals');
  });

  test('analyzeMatch throws on missing match', async () => {
    const svc = new AnalysisService();
    await assert.rejects(() => svc.analyzeMatch('MISSING', randomUUID()));
  });

  test('findScores returns null before analysis', () => {
    const svc = new AnalysisService();
    assert.equal(svc.findScores('UNKNOWN', randomUUID()), null);
  });
});
