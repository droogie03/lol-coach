import { Router, type IRouter } from 'express';
import { z } from 'zod';
import { RiotApiClient } from '@lol-coach/riot-client';
import type { Region } from '@lol-coach/domain';
import { playerRepository } from './player.repository.js';
import { SyncService } from '../sync/sync.service.js';
import { AnalysisService } from '../analysis/analysis.service.js';
import { getChampionPool, getProfileStats, getRankedEntries, getRankedHistory, getLpTimeline, getQueueStats, upsertRankedEntries } from './profile.service.js';
import { getDb } from '../../db/sqlite.js';
import { env } from '../../config/env.js';

export const playerRouter: IRouter = Router();

const lookupSchema = z.object({
  gameName: z.string().min(1),
  tagLine: z.string().min(1),
  region: z.string().min(1),
});

playerRouter.get('/', (_req, res) => {
  res.json(playerRepository.findAll());
});

playerRouter.post('/lookup', async (req, res) => {
  const parsed = lookupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { gameName, tagLine, region } = parsed.data;

  if (!env.RIOT_API_KEY) {
    res.status(400).json({ error: 'RIOT_API_KEY not configured' });
    return;
  }

  const client = new RiotApiClient(env.RIOT_API_KEY);
  const account = await client.getAccountByRiotId(gameName, tagLine, region as Region);
  const platform = regionToPlatform(region as Region) as import('@lol-coach/domain').Platform;

  let profileIconId: number | null = null;
  let summonerId: string | null = null;
  try {
    const summoner = await client.getSummonerByPuuid(account.puuid, platform);
    profileIconId = summoner.profileIconId;
    summonerId = summoner.id;
  } catch {
    // non-fatal — summoner endpoint optional
  }

  const player = playerRepository.upsert({
    riotGameName: account.gameName,
    riotTagLine: account.tagLine,
    puuid: account.puuid,
    region: region as Region,
    platform,
    profileIconId,
    summonerId,
  });

  // Fetch ranked entries immediately — use puuid endpoint (works for all account types)
  try {
    const entries = await client.getLeagueEntriesByPuuid(account.puuid, platform);
    const ranked = entries.filter(
      (e) => e.queueType === 'RANKED_SOLO_5x5' || e.queueType === 'RANKED_FLEX_SR',
    );
    if (ranked.length > 0) {
      upsertRankedEntries(account.puuid, ranked.map((e) => ({
        queueType: e.queueType,
        tier: e.tier,
        rank: e.rank,
        leaguePoints: e.leaguePoints,
        wins: e.wins,
        losses: e.losses,
      })));
    }
  } catch {
    // non-fatal
  }

  res.json(player);
});

playerRouter.post('/:puuid/sync', async (req, res) => {
  const { puuid } = req.params;
  const { region, riotGameName, riotTagLine, skipTimeline, count } = req.body as {
    region?: string; riotGameName?: string; riotTagLine?: string;
    skipTimeline?: boolean; count?: number;
  };
  
  let player = playerRepository.findByPuuid(puuid);
  
  // If player not found, register them first (if region provided)
  if (!player) {
    if (!region) {
      res.status(400).json({ error: 'Region required for unregistered players' });
      return;
    }
    // Register player with provided info
    const regionVal = region as Region;
    const platform = regionToPlatform(regionVal) as import('@lol-coach/domain').Platform;
    player = playerRepository.upsert({
      puuid,
      riotGameName: riotGameName ?? 'Unknown',
      riotTagLine: riotTagLine ?? '?',
      region: regionVal,
      platform,
      profileIconId: null,
      summonerId: null,
    });
  }

  if (!env.RIOT_API_KEY) {
    res.status(400).json({ error: 'RIOT_API_KEY not configured' });
    return;
  }

  const client = new RiotApiClient(env.RIOT_API_KEY);
  const syncService = new SyncService(client);
  const result = await syncService.syncAccount(puuid, player.region, count ?? 20, skipTimeline ?? false);
  res.json(result);
});

playerRouter.post('/:puuid/sync-ranked', async (req, res) => {
  const { puuid } = req.params;
  const player = playerRepository.findByPuuid(puuid);
  if (!player) {
    res.status(404).json({ error: 'Player not found' });
    return;
  }
  if (!env.RIOT_API_KEY) {
    res.status(400).json({ error: 'RIOT_API_KEY not configured' });
    return;
  }

  const client = new RiotApiClient(env.RIOT_API_KEY);
  const platform = player.platform as import('@lol-coach/domain').Platform;

  // Refresh summoner icon if possible (non-fatal — new Riot ID accounts may not return id)
  try {
    const summoner = await client.getSummonerByPuuid(puuid, platform);
    if (summoner.profileIconId) {
      playerRepository.upsert({ ...player, profileIconId: summoner.profileIconId, summonerId: summoner.id || null });
    }
  } catch {
    // non-fatal
  }

  // Use puuid-based endpoint — no summonerId needed, works for all account types
  try {
    const entries = await client.getLeagueEntriesByPuuid(puuid, platform);
    const ranked = entries.filter(
      (e) => e.queueType === 'RANKED_SOLO_5x5' || e.queueType === 'RANKED_FLEX_SR',
    );
    if (ranked.length > 0) {
      upsertRankedEntries(puuid, ranked.map((e) => ({
        queueType: e.queueType,
        tier: e.tier,
        rank: e.rank,
        leaguePoints: e.leaguePoints,
        wins: e.wins,
        losses: e.losses,
      })));
    }
    res.json({ updated: ranked.length, queues: ranked.map((e) => e.queueType) });
  } catch (err) {
    res.status(502).json({ error: `Riot API error: ${String(err)}` });
  }
});

playerRouter.get('/:puuid/session', (req, res) => {
  const { puuid } = req.params;
  const hoursBack = Math.min(Number(req.query['hours'] ?? 12), 24);
  const since = new Date(Date.now() - hoursBack * 60 * 60 * 1000).toISOString();
  const db = getDb();

  type SessionRow = {
    match_id: string; game_creation: string; game_duration_seconds: number;
    win: number; champion_name: string; overall: number | null;
    farming: number | null; vision: number | null; fighting: number | null;
    macro: number | null; survivability: number | null;
  };

  const rows = db.prepare(
    `SELECT p.match_id, m.game_creation, m.game_duration_seconds,
            p.win, p.champion_name,
            ms.overall, ms.farming, ms.vision, ms.fighting, ms.macro, ms.survivability
     FROM participants p
     JOIN matches m ON m.match_id = p.match_id
     LEFT JOIN match_scores ms ON ms.match_id = p.match_id AND ms.player_puuid = p.puuid
     WHERE p.puuid = ? AND m.game_creation >= ?
     ORDER BY m.game_creation ASC`,
  ).all(puuid, since) as SessionRow[];

  if (rows.length === 0) {
    res.json({ hasSession: false });
    return;
  }

  const wins = rows.filter((r) => r.win === 1).length;
  const losses = rows.length - wins;
  const scored = rows.filter((r) => r.overall != null);
  const avgScore = scored.length > 0
    ? Math.round(scored.reduce((s, r) => s + (r.overall ?? 0), 0) / scored.length)
    : null;

  // Score trend: compare first half vs second half
  let scoreTrend: 'improving' | 'declining' | 'stable' | null = null;
  if (scored.length >= 4) {
    const half = Math.floor(scored.length / 2);
    const firstAvg = scored.slice(0, half).reduce((s, r) => s + (r.overall ?? 0), 0) / half;
    const secondAvg = scored.slice(half).reduce((s, r) => s + (r.overall ?? 0), 0) / (scored.length - half);
    const diff = secondAvg - firstAvg;
    scoreTrend = diff > 4 ? 'improving' : diff < -4 ? 'declining' : 'stable';
  }

  // Tilt detection
  let tiltRisk: 'none' | 'warning' | 'high' = 'none';
  let tiltReason: string | null = null;
  const lastResults = rows.map((r) => r.win === 1);
  const lastThree = lastResults.slice(-3);
  const lastFour = lastResults.slice(-4);
  if (lastFour.length === 4 && lastFour.every((w) => !w)) {
    tiltRisk = 'high';
    tiltReason = '4 derrotas seguidas — considera tomar un descanso';
  } else if (lastThree.length === 3 && lastThree.every((w) => !w)) {
    tiltRisk = 'warning';
    tiltReason = '3 derrotas seguidas — mantén la calma o para un momento';
  } else if (scoreTrend === 'declining' && losses > wins) {
    tiltRisk = 'warning';
    tiltReason = 'Tu rendimiento está bajando a lo largo de la sesión';
  }

  // Dominant champion
  const champCounts: Record<string, number> = {};
  for (const r of rows) { champCounts[r.champion_name] = (champCounts[r.champion_name] ?? 0) + 1; }
  const dominantChampion = Object.entries(champCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  // Session duration in minutes
  const firstGame = new Date(rows[0]!.game_creation).getTime();
  const lastGame = new Date(rows[rows.length - 1]!.game_creation).getTime();
  const lastDuration = (rows[rows.length - 1]!.game_duration_seconds ?? 0) * 1000;
  const sessionDurationMinutes = Math.round((lastGame + lastDuration - firstGame) / 60000);

  res.json({
    hasSession: true,
    matchCount: rows.length,
    wins,
    losses,
    avgScore,
    scoreTrend,
    tiltRisk,
    tiltReason,
    dominantChampion,
    sessionDurationMinutes,
  });
});

playerRouter.get('/:puuid/focus-plan', (req, res) => {
  const { puuid } = req.params;
  const limit = Math.min(Number(req.query['limit'] ?? 20), 50);
  const player = playerRepository.findByPuuid(puuid);
  if (!player) {
    res.status(404).json({ error: 'Player not found' });
    return;
  }
  const svc = new AnalysisService();
  res.json(svc.getPlayerFocusPlan(puuid, limit));
});

playerRouter.get('/:puuid/trends', (req, res) => {
  const { puuid } = req.params;
  const limit = Math.min(Number(req.query['limit'] ?? 20), 50);
  const player = playerRepository.findByPuuid(puuid);
  if (!player) {
    res.status(404).json({ error: 'Player not found' });
    return;
  }
  const svc = new AnalysisService();
  res.json(svc.getPlayerTrends(puuid, limit));
});

playerRouter.get('/:puuid/champion-pool', (req, res) => {
  const { puuid } = req.params;
  const limit = Math.min(Number(req.query['limit'] ?? 10), 20);
  res.json(getChampionPool(puuid, limit));
});

playerRouter.get('/:puuid/profile-stats', (req, res) => {
  const { puuid } = req.params;
  const limit = Math.min(Number(req.query['limit'] ?? 20), 50);
  res.json(getProfileStats(puuid, limit));
});

// Identity for any PUUID — checks player_accounts first, falls back to participant rows
playerRouter.get('/:puuid/identity', (req, res) => {
  const { puuid } = req.params;
  const known = playerRepository.findByPuuid(puuid);
  if (known) {
    res.json({
      puuid,
      riotGameName: known.riotGameName,
      riotTagLine: known.riotTagLine,
      region: known.region,
      profileIconId: known.profileIconId ?? null,
      isRegistered: true,
    });
    return;
  }
  // Fall back to most recent participant row for this puuid
  const row = getDb()
    .prepare(
      `SELECT p.riot_game_name, p.riot_tag_line, p.profile_icon_id, m.game_creation
       FROM participants p
       JOIN matches m ON m.match_id = p.match_id
       WHERE p.puuid = ?
         AND p.riot_game_name IS NOT NULL
       ORDER BY m.game_creation DESC
       LIMIT 1`,
    )
    .get(puuid) as { riot_game_name: string; riot_tag_line: string; profile_icon_id: number | null; game_creation: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Unknown player' });
    return;
  }
  res.json({
    puuid,
    riotGameName: row.riot_game_name,
    riotTagLine: row.riot_tag_line,
    region: null,
    profileIconId: row.profile_icon_id ?? null,
    isRegistered: false,
  });
});

// Register a player without making them active — allows viewing their profile
playerRouter.put('/:puuid/register', async (req, res) => {
  const { puuid } = req.params;
  const { riotGameName, riotTagLine, region } = req.body as { riotGameName?: string; riotTagLine?: string; region?: string };
  
  if (!riotGameName || !riotTagLine || !region) {
    res.status(400).json({ error: 'Missing riotGameName, riotTagLine, or region' });
    return;
  }

  // Upsert without making active
  const regionVal = region as Region;
  const platform = regionToPlatform(regionVal) as import('@lol-coach/domain').Platform;
  const player = playerRepository.upsert({
    puuid,
    riotGameName,
    riotTagLine,
    region: regionVal,
    platform,
    profileIconId: null,
    summonerId: null,
  });

  res.json(player);
});

playerRouter.get('/:puuid/summoner-debug', async (req, res) => {
  const { puuid } = req.params;
  const player = playerRepository.findByPuuid(puuid);
  if (!player) { res.status(404).json({ error: 'Player not found' }); return; }
  if (!env.RIOT_API_KEY) { res.status(400).json({ error: 'No API key' }); return; }
  const client = new RiotApiClient(env.RIOT_API_KEY);
  try {
    const raw = await client.getSummonerByPuuid(puuid, player.platform as import('@lol-coach/domain').Platform);
    res.json({ raw, platform: player.platform });
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
});

playerRouter.get('/:puuid/ranked', (req, res) => {
  const { puuid } = req.params;
  res.json(getRankedEntries(puuid));
});

playerRouter.get('/:puuid/ranked-history', (req, res) => {
  const { puuid } = req.params;
  res.json(getRankedHistory(puuid));
});

playerRouter.get('/:puuid/shared-matches', (req, res) => {
  const { puuid } = req.params;
  const withPuuid = req.query['with'] as string | undefined;

  // Find matches where BOTH players participated
  const rows = getDb()
    .prepare(
      `SELECT DISTINCT
         m.match_id, m.game_creation, m.game_duration_seconds, m.queue_id,
         p.win, p.champion_name, p.kills, p.deaths, p.assists,
         p.total_minions_killed, p.neutral_minions_killed,
         p.vision_score, p.gold_earned,
         p.items_json, p.summoner_spells_json
       FROM matches m
       JOIN participants p ON p.match_id = m.match_id AND p.puuid = ?
       JOIN participants p2 ON p2.match_id = m.match_id AND p2.puuid = ?
       ORDER BY m.game_creation DESC
       LIMIT 50`,
    )
    .all(puuid, withPuuid ?? puuid) as Record<string, unknown>[];

  res.json(rows.map((r) => ({
    matchId: r['match_id'],
    gameCreation: r['game_creation'],
    gameDurationSeconds: r['game_duration_seconds'],
    queueId: r['queue_id'],
    win: (r['win'] as number) === 1,
    championName: r['champion_name'],
    kills: r['kills'],
    deaths: r['deaths'],
    assists: r['assists'],
    cs: ((r['total_minions_killed'] as number) ?? 0) + ((r['neutral_minions_killed'] as number) ?? 0),
    visionScore: r['vision_score'] ?? null,
    goldEarned: r['gold_earned'] ?? null,
    items: r['items_json'] ? JSON.parse(r['items_json'] as string) : null,
    summonerSpells: r['summoner_spells_json'] ? JSON.parse(r['summoner_spells_json'] as string) : null,
    score: null,
  })));
});

playerRouter.get('/:puuid/lp-timeline', (req, res) => {
  const { puuid } = req.params;
  res.json(getLpTimeline(puuid));
});

playerRouter.get('/:puuid/queue-stats', (req, res) => {
  const { puuid } = req.params;
  res.json(getQueueStats(puuid));
});

// ── Session goals ───────────────────────────────────────────────────────────

playerRouter.get('/:puuid/session-goal', (req, res) => {
  const { puuid } = req.params;
  const today = new Date().toISOString().slice(0, 10);
  const row = getDb()
    .prepare('SELECT goal_type, target, custom_text FROM session_goals WHERE puuid = ? AND date = ?')
    .get(puuid, today) as { goal_type: string; target: number | null; custom_text: string | null } | undefined;
  res.json(row ?? null);
});

playerRouter.put('/:puuid/session-goal', (req, res) => {
  const { puuid } = req.params;
  const { goal_type, target, custom_text } = req.body as { goal_type: string; target?: number; custom_text?: string };
  const today = new Date().toISOString().slice(0, 10);
  getDb()
    .prepare(`
      INSERT INTO session_goals (puuid, date, goal_type, target, custom_text, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (puuid, date)
      DO UPDATE SET goal_type = excluded.goal_type, target = excluded.target, custom_text = excluded.custom_text
    `)
    .run(puuid, today, goal_type ?? 'custom', target ?? null, custom_text ?? null, new Date().toISOString());
  res.json({ ok: true });
});

playerRouter.delete('/:puuid/session-goal', (req, res) => {
  const { puuid } = req.params;
  const today = new Date().toISOString().slice(0, 10);
  getDb().prepare('DELETE FROM session_goals WHERE puuid = ? AND date = ?').run(puuid, today);
  res.json({ ok: true });
});

// ── Champion notes ──────────────────────────────────────────────────────────

playerRouter.get('/:puuid/notes/:champion', (req, res) => {
  const { puuid, champion } = req.params;
  const row = getDb()
    .prepare('SELECT content, updated_at FROM champion_notes WHERE puuid = ? AND champion_name = ?')
    .get(puuid, champion) as { content: string; updated_at: string } | undefined;
  res.json(row ?? { content: '', updated_at: null });
});

playerRouter.put('/:puuid/notes/:champion', (req, res) => {
  const { puuid, champion } = req.params;
  const content = typeof (req.body as Record<string, unknown>).content === 'string'
    ? (req.body as Record<string, unknown>).content as string
    : '';
  getDb()
    .prepare(`
      INSERT INTO champion_notes (puuid, champion_name, content, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT (puuid, champion_name)
      DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at
    `)
    .run(puuid, champion, content, new Date().toISOString());
  res.json({ ok: true });
});

function regionToPlatform(region: Region): string {
  const map: Record<string, string> = {
    NA: 'NA1', EUW: 'EUW1', EUNE: 'EUN1', KR: 'KR', BR: 'BR1',
    LAN: 'LA1', LAS: 'LA2', OCE: 'OC1', JP: 'JP1', TR: 'TR1', RU: 'RU',
  };
  return map[region] ?? region;
}
