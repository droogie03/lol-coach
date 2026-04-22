import { getLcuConnection, lcuRequest } from './lcu.client.js';
import { settingsRepository } from '../settings/settings.repository.js';
import { getDb } from '../../db/sqlite.js';

export type GamePhase =
  | 'Disconnected'
  | 'None'
  | 'Lobby'
  | 'Matchmaking'
  | 'ReadyCheck'
  | 'ChampSelect'
  | 'GameStart'
  | 'InProgress'
  | 'WaitingForStats'
  | 'PreEndOfGame'
  | 'EndOfGame';

export interface LcuState {
  connected: boolean;
  phase: GamePhase;
}

interface ChampSelectSession {
  localPlayerCellId: number;
  myTeam: Array<{
    cellId: number;
    championId: number;
    championPickIntent: number;
    assignedPosition: string;
    summonerId: number;
  }>;
  theirTeam: Array<{
    cellId: number;
    championId: number;
    championPickIntent: number;
  }>;
  actions: unknown[];
}

interface ChampPerformance {
  championId: number;
  championName: string | null;
  matches: number;
  wins: number;
  avgKills: number;
  avgDeaths: number;
  avgAssists: number;
  avgScore: number | null;
  categoryScores: { farming: number; vision: number; fighting: number; macro: number; survivability: number } | null;
}

export interface TopInsight {
  category: string;
  title: string;
  count: number;
}

export interface RolePickSuggestion {
  championName: string;
  matches: number;
  winRate: number;
  avgScore: number | null;
  kda: number;
}

export interface MatchupCounter {
  championName: string;
  matches: number;
  winRate: number;
  avgScore: number | null;
}

export interface MatchupSuggestion {
  enemyChampionId: number;
  enemyChampionName: string | null;
  myBestCounters: MatchupCounter[];
}

export interface ChampSelectContext {
  phase: 'ChampSelect';
  myChampionId: number;
  myPosition: string;
  performance: ChampPerformance | null;
  topInsights: TopInsight[];
  bestPicksForRole: RolePickSuggestion[];
  enemyChampionIds: number[];
  matchups: MatchupSuggestion[];
}

function getLockfilePath(): string | undefined {
  return settingsRepository.get('lcu.lockfilePath') ?? undefined;
}

export async function getGameState(): Promise<LcuState> {
  const conn = getLcuConnection(getLockfilePath());
  if (!conn) return { connected: false, phase: 'Disconnected' };

  try {
    const phase = await lcuRequest<string>(conn, '/lol-gameflow/v1/gameflow-phase');
    return { connected: true, phase: (phase as GamePhase) ?? 'None' };
  } catch {
    return { connected: false, phase: 'Disconnected' };
  }
}

export async function getChampSelectContext(
  playerPuuid: string,
): Promise<ChampSelectContext | null> {
  const conn = getLcuConnection(getLockfilePath());
  if (!conn) return null;

  let session: ChampSelectSession;
  try {
    session = await lcuRequest<ChampSelectSession>(conn, '/lol-champ-select/v1/session');
  } catch {
    return null;
  }

  const me = session.myTeam.find((p) => p.cellId === session.localPlayerCellId);
  if (!me) return null;

  const championId = me.championPickIntent || me.championId;
  const position = me.assignedPosition; // e.g. 'top', 'jungle', 'middle', 'bottom', 'utility'

  const performance = championId
    ? getChampionPerformance(playerPuuid, championId)
    : null;

  const topInsights = championId
    ? getTopInsightsForChampion(playerPuuid, championId)
    : [];

  const bestPicksForRole = position
    ? getBestPicksForRole(playerPuuid, position)
    : [];

  // Enemy champions that are locked or hovered
  const enemyChampionIds = (session.theirTeam ?? [])
    .map((p) => p.championId || p.championPickIntent)
    .filter((id): id is number => !!id);

  const matchups = enemyChampionIds.length > 0
    ? getMatchupSuggestions(playerPuuid, enemyChampionIds)
    : [];

  return {
    phase: 'ChampSelect',
    myChampionId: championId,
    myPosition: position,
    performance,
    topInsights,
    bestPicksForRole,
    enemyChampionIds,
    matchups,
  };
}

type Row = Record<string, unknown>;

function getChampionPerformance(
  playerPuuid: string,
  championId: number,
): ChampPerformance | null {
  const rows = getDb()
    .prepare(
      `SELECT p.champion_name, p.win, p.kills, p.deaths, p.assists,
              ms.overall
       FROM participants p
       LEFT JOIN match_scores ms ON ms.match_id = p.match_id AND ms.player_puuid = p.puuid
       WHERE p.puuid = ? AND p.champion_id = ?
       ORDER BY p.match_id DESC
       LIMIT 20`,
    )
    .all(playerPuuid, championId) as Row[];

  if (rows.length === 0) return null;

  const wins = rows.filter((r) => r['win'] === 1).length;
  const scores = rows.map((r) => r['overall'] as number | null).filter((s): s is number => s !== null);

  const catRow = getDb()
    .prepare(
      `SELECT AVG(ms.farming) as farming, AVG(ms.vision) as vision,
              AVG(ms.fighting) as fighting, AVG(ms.macro) as macro,
              AVG(ms.survivability) as survivability
       FROM match_scores ms
       JOIN participants p ON p.match_id = ms.match_id AND p.puuid = ms.player_puuid
       WHERE p.puuid = ? AND p.champion_id = ?`,
    )
    .get(playerPuuid, championId) as Row | undefined;

  const categoryScores =
    catRow && catRow['farming'] != null
      ? {
          farming: Math.round(catRow['farming'] as number),
          vision: Math.round(catRow['vision'] as number),
          fighting: Math.round(catRow['fighting'] as number),
          macro: Math.round(catRow['macro'] as number),
          survivability: Math.round(catRow['survivability'] as number),
        }
      : null;

  return {
    championId,
    championName: (rows[0]?.['champion_name'] as string) ?? null,
    matches: rows.length,
    wins,
    avgKills: round(avg(rows.map((r) => r['kills'] as number))),
    avgDeaths: round(avg(rows.map((r) => r['deaths'] as number))),
    avgAssists: round(avg(rows.map((r) => r['assists'] as number))),
    avgScore: scores.length > 0 ? Math.round(avg(scores)) : null,
    categoryScores,
  };
}

function getTopInsightsForChampion(playerPuuid: string, championId: number): TopInsight[] {
  return getDb()
    .prepare(
      `SELECT i.category, i.title, COUNT(*) as count
       FROM insights i
       JOIN participants p ON p.match_id = i.match_id AND p.puuid = i.player_puuid
       WHERE i.player_puuid = ? AND p.champion_id = ?
       GROUP BY i.category, i.title
       ORDER BY count DESC
       LIMIT 4`,
    )
    .all(playerPuuid, championId) as unknown as TopInsight[];
}

const POSITION_TO_ROLE: Record<string, string> = {
  top: 'TOP', jungle: 'JUNGLE', middle: 'MIDDLE', bottom: 'BOTTOM', utility: 'UTILITY',
};

function getBestPicksForRole(playerPuuid: string, position: string): RolePickSuggestion[] {
  const role = POSITION_TO_ROLE[position.toLowerCase()];
  if (!role) return [];

  const rows = getDb()
    .prepare(
      `SELECT p.champion_name,
              COUNT(*) as matches,
              SUM(CAST(p.win AS INTEGER)) as wins,
              AVG(ms.overall) as avg_score,
              AVG(CAST(p.kills AS REAL)) as avg_kills,
              AVG(CAST(p.deaths AS REAL)) as avg_deaths,
              AVG(CAST(p.assists AS REAL)) as avg_assists
       FROM participants p
       LEFT JOIN match_scores ms ON ms.match_id = p.match_id AND ms.player_puuid = p.puuid
       WHERE p.puuid = ? AND p.riot_role_derived = ?
       GROUP BY p.champion_name
       HAVING COUNT(*) >= 2
       ORDER BY AVG(ms.overall) DESC, COUNT(*) DESC
       LIMIT 5`,
    )
    .all(playerPuuid, role) as Row[];

  return rows.map((r) => {
    const matches = r['matches'] as number;
    const wins = (r['wins'] as number) ?? 0;
    const avgDeaths = round((r['avg_deaths'] as number) ?? 0);
    const avgKills = round((r['avg_kills'] as number) ?? 0);
    const avgAssists = round((r['avg_assists'] as number) ?? 0);
    const kda = avgDeaths === 0 ? round(avgKills + avgAssists) : round((avgKills + avgAssists) / avgDeaths);
    return {
      championName: r['champion_name'] as string,
      matches,
      winRate: Math.round((wins / matches) * 100),
      avgScore: r['avg_score'] != null ? Math.round(r['avg_score'] as number) : null,
      kda,
    };
  });
}

function getMatchupSuggestions(playerPuuid: string, enemyChampionIds: number[]): MatchupSuggestion[] {
  return enemyChampionIds.map((enemyId) => {
    // Resolve enemy champion name from local DB
    const nameRow = getDb()
      .prepare('SELECT champion_name FROM participants WHERE champion_id = ? AND champion_name IS NOT NULL LIMIT 1')
      .get(enemyId) as { champion_name: string } | undefined;

    // My best champions against this enemy
    const counters = getDb()
      .prepare(
        `SELECT my_p.champion_name,
                COUNT(*) as matches,
                SUM(CAST(my_p.win AS INTEGER)) as wins,
                AVG(ms.overall) as avg_score
         FROM participants my_p
         JOIN participants enemy_p
           ON enemy_p.match_id = my_p.match_id
          AND enemy_p.team_id != my_p.team_id
          AND enemy_p.champion_id = ?
         LEFT JOIN match_scores ms ON ms.match_id = my_p.match_id AND ms.player_puuid = my_p.puuid
         WHERE my_p.puuid = ?
         GROUP BY my_p.champion_name
         HAVING COUNT(*) >= 1
         ORDER BY (SUM(CAST(my_p.win AS INTEGER)) * 100.0 / COUNT(*)) DESC, COUNT(*) DESC
         LIMIT 3`,
      )
      .all(enemyId, playerPuuid) as Row[];

    return {
      enemyChampionId: enemyId,
      enemyChampionName: nameRow?.champion_name ?? null,
      myBestCounters: counters.map((r) => {
        const matches = r['matches'] as number;
        const wins = (r['wins'] as number) ?? 0;
        return {
          championName: r['champion_name'] as string,
          matches,
          winRate: Math.round((wins / matches) * 100),
          avgScore: r['avg_score'] != null ? Math.round(r['avg_score'] as number) : null,
        };
      }),
    };
  });
}

function avg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, n) => s + n, 0) / arr.length;
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
