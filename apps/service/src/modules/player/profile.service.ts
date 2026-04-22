import { randomUUID } from 'crypto';
import { getDb } from '../../db/sqlite.js';

type Row = Record<string, unknown>;

export type PerformanceTag = 'muy sólido' | 'estable' | 'inconsistente' | 'riesgoso';

export interface ChampionPoolEntry {
  championName: string;
  matches: number;
  wins: number;
  winRate: number;
  avgKills: number;
  avgDeaths: number;
  avgAssists: number;
  kda: number;
  avgCsPerMin: number;
  avgScore: number | null;
  performanceTag: PerformanceTag;
}

export interface ProfileStats {
  totalMatches: number;
  analyzedMatches: number;
  winRate: number;
  avgKda: number;
  avgCsPerMin: number;
  avgVisionScore: number;
  earlyDeathRate: number;
  mainRole: string;
  roleDistribution: Record<string, number>;
  strengths: string[];
  weaknesses: string[];
  recentForm: Array<{ win: boolean; champion: string; score: number | null }>;
}

export function getChampionPool(puuid: string, limit = 10): ChampionPoolEntry[] {
  const rows = getDb()
    .prepare(
      `SELECT
         p.champion_name,
         COUNT(*) as matches,
         SUM(CAST(p.win AS INTEGER)) as wins,
         AVG(CAST(p.kills AS REAL)) as avg_kills,
         AVG(CAST(p.deaths AS REAL)) as avg_deaths,
         AVG(CAST(p.assists AS REAL)) as avg_assists,
         AVG((CAST(p.total_minions_killed AS REAL) + CAST(p.neutral_minions_killed AS REAL))
             * 60.0 / NULLIF(m.game_duration_seconds, 0)) as avg_cs_per_min,
         AVG(ms.overall) as avg_score
       FROM participants p
       JOIN matches m ON m.match_id = p.match_id
       LEFT JOIN match_scores ms ON ms.match_id = p.match_id AND ms.player_puuid = p.puuid
       WHERE p.puuid = ?
       GROUP BY p.champion_name
       ORDER BY COUNT(*) DESC
       LIMIT ?`,
    )
    .all(puuid, limit) as Row[];

  return rows.map((r) => {
    const matches = r['matches'] as number;
    const wins = (r['wins'] as number) ?? 0;
    const winRate = matches > 0 ? Math.round((wins / matches) * 100) : 0;
    const avgDeaths = round((r['avg_deaths'] as number) ?? 0);
    const avgKills = round((r['avg_kills'] as number) ?? 0);
    const avgAssists = round((r['avg_assists'] as number) ?? 0);
    const kda = avgDeaths === 0
      ? round(avgKills + avgAssists)
      : round((avgKills + avgAssists) / avgDeaths);
    const avgScore = r['avg_score'] != null ? Math.round(r['avg_score'] as number) : null;

    return {
      championName: r['champion_name'] as string,
      matches,
      wins,
      winRate,
      avgKills,
      avgDeaths,
      avgAssists,
      kda,
      avgCsPerMin: round((r['avg_cs_per_min'] as number) ?? 0),
      avgScore,
      performanceTag: getPerformanceTag(winRate, avgScore),
    };
  });
}

export function getProfileStats(puuid: string, limit = 20): ProfileStats {
  const db = getDb();

  // Recent matches with roles and scores
  const matchRows = db
    .prepare(
      `SELECT p.win, p.champion_name, p.riot_role_derived,
              p.kills, p.deaths, p.assists, p.vision_score,
              p.total_minions_killed, p.neutral_minions_killed,
              m.game_duration_seconds, ms.overall as score
       FROM participants p
       JOIN matches m ON m.match_id = p.match_id
       LEFT JOIN match_scores ms ON ms.match_id = p.match_id AND ms.player_puuid = p.puuid
       WHERE p.puuid = ?
       ORDER BY m.game_creation DESC
       LIMIT ?`,
    )
    .all(puuid, limit) as Row[];

  const totalMatches = matchRows.length;
  if (totalMatches === 0) {
    return emptyStats();
  }

  const wins = matchRows.filter((r) => r['win'] === 1).length;
  const winRate = Math.round((wins / totalMatches) * 100);

  const kdaValues = matchRows.map((r) => {
    const d = (r['deaths'] as number) || 1;
    return ((r['kills'] as number) + (r['assists'] as number)) / d;
  });
  const avgKda = round(avg(kdaValues));

  const csPerMinValues = matchRows
    .map((r) => {
      const dur = r['game_duration_seconds'] as number;
      if (!dur) return 0;
      return ((r['total_minions_killed'] as number) + (r['neutral_minions_killed'] as number)) * 60 / dur;
    });
  const avgCsPerMin = round(avg(csPerMinValues));

  const visionValues = matchRows
    .map((r) => r['vision_score'] as number)
    .filter((v) => v != null);
  const avgVisionScore = round(avg(visionValues));

  // Role distribution
  const roleCount: Record<string, number> = {};
  for (const r of matchRows) {
    const role = (r['riot_role_derived'] as string) ?? 'UNKNOWN';
    roleCount[role] = (roleCount[role] ?? 0) + 1;
  }
  const mainRole = Object.entries(roleCount).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'UNKNOWN';

  // Analyzed matches count
  const analyzedMatches = matchRows.filter((r) => r['score'] != null).length;

  // Recurring issues → weaknesses
  const issueRows = db
    .prepare(
      `SELECT category, COUNT(*) as cnt
       FROM insights WHERE player_puuid = ?
       GROUP BY category ORDER BY cnt DESC LIMIT 3`,
    )
    .all(puuid) as { category: string; cnt: number }[];

  const CATEGORY_WEAKNESS_MSGS: Record<string, string> = {
    vision: 'Visión deficiente — falta de control de mapa',
    farming: 'Farmeo por debajo de tu potencial',
    survivability: 'Muertes evitables que frenan tu impacto',
    macro: 'Decisiones de mapa que cuestan ventaja',
    fighting: 'Baja participación o daño en peleas',
    tempo: 'Gestión del tempo con oportunidades perdidas',
  };

  const weaknesses = issueRows.map((r) => CATEGORY_WEAKNESS_MSGS[r.category] ?? r.category);

  // Strengths from high-scoring categories
  const scoreRows = db
    .prepare(
      `SELECT
         AVG(farming) as farming, AVG(vision) as vision, AVG(fighting) as fighting,
         AVG(macro) as macro, AVG(survivability) as survivability
       FROM match_scores WHERE player_puuid = ?`,
    )
    .get(puuid) as Row | undefined;

  const CATEGORY_STRENGTH_MSGS: Record<string, string> = {
    vision: 'Buen control de visión y cobertura de mapa',
    farming: 'Farmeo consistente y eficiente',
    survivability: 'Buena gestión de riesgo personal',
    macro: 'Buenas decisiones de macro y objetivos',
    fighting: 'Alto impacto en peleas de equipo',
  };

  const strengths: string[] = [];
  if (scoreRows) {
    const categories = ['farming', 'vision', 'fighting', 'macro', 'survivability'] as const;
    const sorted = categories
      .filter((c) => (scoreRows[c] as number | null) != null)
      .map((c) => ({ c, v: scoreRows[c] as number }))
      .filter(({ v }) => v >= 60)
      .sort((a, b) => b.v - a.v)
      .slice(0, 3);
    for (const { c } of sorted) {
      const msg = CATEGORY_STRENGTH_MSGS[c];
      if (msg) strengths.push(msg);
    }
  }

  // Early death rate: deaths before minute 8 / total deaths
  const earlyDeathRows = db
    .prepare(
      `SELECT COUNT(DISTINCT e.match_id) as count
       FROM match_events e
       JOIN participants p ON p.match_id = e.match_id AND p.puuid = ?
       WHERE e.type = 'CHAMPION_KILL'
         AND e.victim_id = p.participant_id
         AND e.timestamp_ms < 480000`,
    )
    .get(puuid) as { count: number } | undefined;

  const earlyDeaths = earlyDeathRows?.count ?? 0;
  const earlyDeathRate = totalMatches > 0 ? Math.round((earlyDeaths / totalMatches) * 100) : 0;

  // Recent form: last 5 matches
  const recentForm = matchRows.slice(0, 5).map((r) => ({
    win: r['win'] === 1,
    champion: r['champion_name'] as string,
    score: r['score'] != null ? Math.round(r['score'] as number) : null,
  }));

  return {
    totalMatches,
    analyzedMatches,
    winRate,
    avgKda,
    avgCsPerMin,
    avgVisionScore,
    earlyDeathRate,
    mainRole,
    roleDistribution: roleCount,
    strengths,
    weaknesses,
    recentForm,
  };
}

export interface RankedEntry {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
  winRate: number;
  updatedAt: string;
}

export interface RankedHistoryPoint {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  totalLp: number;
  snappedAt: string;
}

const TIER_BASE: Record<string, number> = {
  IRON: 0, BRONZE: 400, SILVER: 800, GOLD: 1200,
  PLATINUM: 1600, EMERALD: 2000, DIAMOND: 2400,
  MASTER: 2800, GRANDMASTER: 2800, CHALLENGER: 2800,
};
const RANK_OFFSET: Record<string, number> = { IV: 0, III: 100, II: 200, I: 300 };

function computeTotalLp(tier: string, rank: string, lp: number): number {
  const base = TIER_BASE[tier.toUpperCase()] ?? 0;
  const offset = RANK_OFFSET[rank.toUpperCase()] ?? 0;
  return base + offset + lp;
}

export function upsertRankedEntries(
  puuid: string,
  entries: Array<{ queueType: string; tier: string; rank: string; leaguePoints: number; wins: number; losses: number }>,
): void {
  const db = getDb();
  const now = new Date().toISOString();
  for (const e of entries) {
    db.prepare(
      `INSERT INTO ranked_entries (id, player_puuid, queue_type, tier, rank, league_points, wins, losses, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(player_puuid, queue_type) DO UPDATE SET
         tier=excluded.tier, rank=excluded.rank, league_points=excluded.league_points,
         wins=excluded.wins, losses=excluded.losses, updated_at=excluded.updated_at`,
    ).run(randomUUID(), puuid, e.queueType, e.tier, e.rank, e.leaguePoints, e.wins, e.losses, now);
    db.prepare(
      `INSERT INTO ranked_history (id, player_puuid, queue_type, tier, rank, league_points, snapped_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(randomUUID(), puuid, e.queueType, e.tier, e.rank, e.leaguePoints, now);
  }
}

export function getRankedEntries(puuid: string): RankedEntry[] {
  const rows = getDb()
    .prepare('SELECT * FROM ranked_entries WHERE player_puuid = ?')
    .all(puuid) as Row[];
  return rows.map((r) => {
    const wins = r['wins'] as number;
    const losses = r['losses'] as number;
    return {
      queueType: r['queue_type'] as string,
      tier: r['tier'] as string,
      rank: r['rank'] as string,
      leaguePoints: r['league_points'] as number,
      wins,
      losses,
      winRate: wins + losses > 0 ? Math.round((wins / (wins + losses)) * 100) : 0,
      updatedAt: r['updated_at'] as string,
    };
  });
}

export function getRankedHistory(puuid: string): RankedHistoryPoint[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM ranked_history WHERE player_puuid = ?
       ORDER BY queue_type, snapped_at ASC`,
    )
    .all(puuid) as Row[];
  return rows.map((r) => ({
    queueType: r['queue_type'] as string,
    tier: r['tier'] as string,
    rank: r['rank'] as string,
    leaguePoints: r['league_points'] as number,
    totalLp: computeTotalLp(r['tier'] as string, r['rank'] as string, r['league_points'] as number),
    snappedAt: r['snapped_at'] as string,
  }));
}

export interface LpTimelinePoint {
  queueType: string;
  timestamp: string;
  win: boolean;
  estimatedTotalLp: number;
  championName: string;
}

const LP_ESTIMATE_PER_GAME = 20;

export function getLpTimeline(puuid: string): LpTimelinePoint[] {
  const db = getDb();

  const QUEUE_MAP: Record<number, string> = {
    420: 'RANKED_SOLO_5x5',
    440: 'RANKED_FLEX_SR',
  };

  const result: LpTimelinePoint[] = [];

  for (const [queueId, queueType] of Object.entries(QUEUE_MAP)) {
    const entry = db
      .prepare('SELECT * FROM ranked_entries WHERE player_puuid = ? AND queue_type = ?')
      .get(puuid, queueType) as Row | undefined;

    if (!entry) continue;

    const currentTotalLp = computeTotalLp(
      entry['tier'] as string,
      entry['rank'] as string,
      entry['league_points'] as number,
    );

    // All ranked matches for this queue, newest first
    const matches = db
      .prepare(
        `SELECT p.win, m.game_creation, m.match_id, p.champion_name
         FROM participants p
         JOIN matches m ON m.match_id = p.match_id
         WHERE p.puuid = ? AND m.queue_id = ?
         ORDER BY m.game_creation DESC`,
      )
      .all(puuid, Number(queueId)) as { win: number; game_creation: string; match_id: string; champion_name: string }[];

    if (matches.length === 0) continue;

    // Reconstruct LP backwards from current known value.
    // Each game: win = player gained ~20 LP, loss = lost ~20 LP.
    // Walking backwards: undo each game's LP change to get LP before that game.
    let lp = currentTotalLp;
    const points: LpTimelinePoint[] = [];

    for (const m of matches) {
      // 'lp' is the LP AFTER this match
      points.push({
        queueType,
        timestamp: m.game_creation,
        win: m.win === 1,
        estimatedTotalLp: Math.max(0, lp),
        championName: m.champion_name,
      });

      // Walk back: undo this game's LP delta
      lp = m.win === 1
        ? lp - LP_ESTIMATE_PER_GAME   // was a win → before win, had less LP
        : lp + LP_ESTIMATE_PER_GAME;  // was a loss → before loss, had more LP
    }

    // Reverse to chronological order (oldest first)
    points.reverse();
    result.push(...points);
  }

  return result.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

export interface QueueStat {
  queueId: number;
  label: string;
  wins: number;
  losses: number;
  winRate: number;
  totalMatches: number;
  champions: ChampionPoolEntry[];
}

export function getQueueStats(puuid: string): QueueStat[] {
  const db = getDb();
  const QUEUES = [
    { queueId: 420, label: 'Ranked Solo' },
    { queueId: 440, label: 'Ranked Flex' },
    { queueId: 400, label: 'Normal Draft' },
    { queueId: 430, label: 'Normal Blind' },
  ];

  return QUEUES.flatMap(({ queueId, label }) => {
    const rows = db.prepare(
      `SELECT p.win, p.champion_name,
              p.kills, p.deaths, p.assists,
              p.total_minions_killed, p.neutral_minions_killed,
              m.game_duration_seconds, ms.overall as score
       FROM participants p
       JOIN matches m ON m.match_id = p.match_id
       LEFT JOIN match_scores ms ON ms.match_id = p.match_id AND ms.player_puuid = p.puuid
       WHERE p.puuid = ? AND m.queue_id = ?
       ORDER BY m.game_creation DESC`,
    ).all(puuid, queueId) as Row[];

    if (rows.length === 0) return [];

    const wins = rows.filter((r) => r['win'] === 1).length;
    const losses = rows.length - wins;

    // champion pool for this queue
    const champMap = new Map<string, { wins: number; matches: number; kills: number; deaths: number; assists: number; csPerMinSum: number; scoreSum: number; scoreCount: number }>();
    for (const r of rows) {
      const name = r['champion_name'] as string;
      const entry = champMap.get(name) ?? { wins: 0, matches: 0, kills: 0, deaths: 0, assists: 0, csPerMinSum: 0, scoreSum: 0, scoreCount: 0 };
      entry.matches++;
      if (r['win'] === 1) entry.wins++;
      entry.kills += r['kills'] as number;
      entry.deaths += r['deaths'] as number;
      entry.assists += r['assists'] as number;
      const dur = r['game_duration_seconds'] as number;
      const cs = ((r['total_minions_killed'] as number) ?? 0) + ((r['neutral_minions_killed'] as number) ?? 0);
      if (dur > 0) entry.csPerMinSum += cs * 60 / dur;
      if (r['score'] != null) { entry.scoreSum += r['score'] as number; entry.scoreCount++; }
      champMap.set(name, entry);
    }

    const champions: ChampionPoolEntry[] = Array.from(champMap.entries())
      .sort((a, b) => b[1].matches - a[1].matches)
      .slice(0, 6)
      .map(([championName, e]) => {
        const wr = Math.round((e.wins / e.matches) * 100);
        const avgDeaths = round(e.deaths / e.matches);
        const avgKills = round(e.kills / e.matches);
        const avgAssists = round(e.assists / e.matches);
        const kda = avgDeaths === 0 ? round(avgKills + avgAssists) : round((avgKills + avgAssists) / avgDeaths);
        const avgScore = e.scoreCount > 0 ? Math.round(e.scoreSum / e.scoreCount) : null;
        return {
          championName,
          matches: e.matches,
          wins: e.wins,
          winRate: wr,
          avgKills,
          avgDeaths,
          avgAssists,
          kda,
          avgCsPerMin: round(e.csPerMinSum / e.matches),
          avgScore,
          performanceTag: getPerformanceTag(wr, avgScore),
        };
      });

    return [{
      queueId,
      label,
      wins,
      losses,
      winRate: Math.round((wins / rows.length) * 100),
      totalMatches: rows.length,
      champions,
    }];
  });
}

function getPerformanceTag(winRate: number, score: number | null): PerformanceTag {
  if (winRate >= 60 && (score == null || score >= 60)) return 'muy sólido';
  if (winRate >= 50 || (score != null && score >= 50)) return 'estable';
  if (winRate >= 40) return 'inconsistente';
  return 'riesgoso';
}

function emptyStats(): ProfileStats {
  return {
    totalMatches: 0, analyzedMatches: 0, winRate: 0, avgKda: 0,
    avgCsPerMin: 0, avgVisionScore: 0, earlyDeathRate: 0,
    mainRole: 'UNKNOWN', roleDistribution: {}, strengths: [], weaknesses: [], recentForm: [],
  };
}

function avg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, n) => s + n, 0) / arr.length;
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
