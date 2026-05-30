import type { Match, MatchEvent, Participant, TimelineFrame } from '@lol-coach/domain';
import { getDb } from '../../db/sqlite.js';

type Row = Record<string, unknown>;

export const matchRepository = {
  existsByMatchId(matchId: string): boolean {
    return !!getDb().prepare('SELECT id FROM matches WHERE match_id = ?').get(matchId);
  },

  insertMatch(match: Match): void {
    getDb()
      .prepare(
        `INSERT OR IGNORE INTO matches (id, match_id, queue_id, platform, game_version, game_creation, game_duration_seconds, map_id, processed_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(match.id, match.matchId, match.queueId, match.platform, match.gameVersion, match.gameCreation, match.gameDurationSeconds, match.mapId, match.processedStatus, match.createdAt);
  },

  insertParticipant(p: Participant): void {
    getDb()
      .prepare(
        `INSERT OR IGNORE INTO participants
         (id, match_id, puuid, participant_id, team_id, champion_name, champion_id,
          riot_game_name, riot_tag_line, riot_role_derived, win, kills, deaths, assists,
          total_minions_killed, neutral_minions_killed, vision_score, gold_earned, damage_dealt_to_champions, damage_taken,
          wards_placed, wards_killed, summoner_spells_json, runes_json, items_json)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        p.id, p.matchId, p.puuid, p.participantId, p.teamId, p.championName, p.championId ?? null,
        p.riotGameName ?? null, p.riotTagLine ?? null, p.riotRoleDerived,
        p.win ? 1 : 0, p.kills, p.deaths, p.assists,
        p.totalMinionsKilled, p.neutralMinionsKilled, p.visionScore, p.goldEarned,
        p.damageDealtToChampions, p.damageTaken, p.wardsPlaced, p.wardsKilled,
        JSON.stringify(p.summonerSpells), JSON.stringify(p.runes), JSON.stringify(p.items),
      );
  },

  findScoreboard(matchId: string, queriedPuuid: string) {
    const db = getDb();

    const rows = db
      .prepare(
        `SELECT
           p.puuid, p.team_id, p.champion_name, p.champion_id,
           p.riot_game_name, p.riot_tag_line, p.riot_role_derived,
           p.win, p.kills, p.deaths, p.assists,
           p.total_minions_killed, p.neutral_minions_killed,
           p.vision_score, p.gold_earned, p.damage_dealt_to_champions,
           p.items_json, p.summoner_spells_json, p.runes_json,
           m.game_duration_seconds,
           ms.overall as score,
           (SELECT COUNT(*) FROM participants p2 WHERE p2.puuid = p.puuid) as local_matches,
           rs.tier as solo_tier, rs.rank as solo_rank, rs.league_points as solo_lp,
           rf.tier as flex_tier, rf.rank as flex_rank, rf.league_points as flex_lp
         FROM participants p
         JOIN matches m ON m.match_id = p.match_id
         LEFT JOIN match_scores ms ON ms.match_id = p.match_id AND ms.player_puuid = p.puuid
         LEFT JOIN ranked_entries rs ON rs.player_puuid = p.puuid AND rs.queue_type = 'RANKED_SOLO_5x5'
         LEFT JOIN ranked_entries rf ON rf.player_puuid = p.puuid AND rf.queue_type = 'RANKED_FLEX_SR'
         WHERE p.match_id = ?
         ORDER BY p.team_id, p.participant_id`,
      )
      .all(matchId) as Row[];

    return rows.map((r) => ({
      puuid: r['puuid'] as string,
      teamId: r['team_id'] as number,
      championName: r['champion_name'] as string,
      championId: (r['champion_id'] as number) ?? null,
      riotGameName: (r['riot_game_name'] as string) ?? null,
      riotTagLine: (r['riot_tag_line'] as string) ?? null,
      role: (r['riot_role_derived'] as string) ?? null,
      win: (r['win'] as number) === 1,
      kills: r['kills'] as number,
      deaths: r['deaths'] as number,
      assists: r['assists'] as number,
      cs: ((r['total_minions_killed'] as number) ?? 0) + ((r['neutral_minions_killed'] as number) ?? 0),
      csPerMin: (() => {
        const dur = r['game_duration_seconds'] as number;
        const cs = ((r['total_minions_killed'] as number) ?? 0) + ((r['neutral_minions_killed'] as number) ?? 0);
        return dur > 0 ? Math.round((cs / (dur / 60)) * 10) / 10 : 0;
      })(),
      visionScore: (r['vision_score'] as number) ?? null,
      goldEarned: (r['gold_earned'] as number) ?? null,
      damageDealt: (r['damage_dealt_to_champions'] as number) ?? null,
      items: r['items_json'] ? JSON.parse(r['items_json'] as string) as number[] : null,
      summonerSpells: r['summoner_spells_json'] ? JSON.parse(r['summoner_spells_json'] as string) as string[] : null,
      runes: r['runes_json'] ? JSON.parse(r['runes_json'] as string) : null,
      score: (r['score'] as number) ?? null,
      isQueried: (r['puuid'] as string) === queriedPuuid,
      localMatches: (r['local_matches'] as number) ?? 0,
      soloTier: (r['solo_tier'] as string) ?? null,
      soloRank: (r['solo_rank'] as string) ?? null,
      soloLp: (r['solo_lp'] as number) ?? null,
      flexTier: (r['flex_tier'] as string) ?? null,
      flexRank: (r['flex_rank'] as string) ?? null,
      flexLp: (r['flex_lp'] as number) ?? null,
    }));
  },

  insertTimelineFramesBatch(frames: TimelineFrame[]): void {
    const db = getDb();
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO timeline_frames
       (id, match_id, participant_id, timestamp_ms, xp, total_gold, level, current_gold, minions_killed, jungle_minions_killed, position_x, position_y)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    );
    db.exec('BEGIN');
    try {
      for (const f of frames) {
        stmt.run(f.id, f.matchId, f.participantId, f.timestampMs, f.xp, f.totalGold, f.level, f.currentGold, f.minionsKilled, f.jungleMinionsKilled, f.positionX, f.positionY);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  insertEventsBatch(events: MatchEvent[]): void {
    const db = getDb();
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO match_events
       (id, match_id, timestamp_ms, type, participant_id, creator_id, killer_id, victim_id, assisting_participant_ids_json, ward_type, building_type, monster_type, position_x, position_y, item_id, raw_json)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    );
    db.exec('BEGIN');
    try {
      for (const e of events) {
        stmt.run(e.id, e.matchId, e.timestampMs, e.type, e.participantId, e.creatorId ?? null, e.killerId, e.victimId, JSON.stringify(e.assistingParticipantIds), e.wardType, e.buildingType, e.monsterType, e.positionX, e.positionY, e.itemId, e.rawJson);
      }
      db.exec('COMMIT');
    } catch (ex) {
      db.exec('ROLLBACK');
      throw ex;
    }
  },

  updateProcessedStatus(matchId: string, status: Match['processedStatus']): void {
    getDb().prepare('UPDATE matches SET processed_status = ? WHERE match_id = ?').run(status, matchId);
  },

  findRecentByPuuid(puuid: string, limit = 20): Match[] {
    return (getDb()
      .prepare(
        `SELECT m.* FROM matches m
         JOIN participants p ON p.match_id = m.match_id
         WHERE p.puuid = ?
         ORDER BY m.game_creation DESC
         LIMIT ?`,
      )
      .all(puuid, limit) as unknown as Row[]).map(rowToMatch);
  },

  findParticipantsByMatchId(matchId: string): Participant[] {
    return (getDb().prepare('SELECT * FROM participants WHERE match_id = ?').all(matchId) as unknown as Row[]).map(rowToParticipant);
  },

  findTimelineFrames(matchId: string, participantId?: number): TimelineFrame[] {
    const sql = participantId !== undefined
      ? 'SELECT * FROM timeline_frames WHERE match_id = ? AND participant_id = ? ORDER BY timestamp_ms'
      : 'SELECT * FROM timeline_frames WHERE match_id = ? ORDER BY timestamp_ms';
    const rows = (participantId !== undefined
      ? getDb().prepare(sql).all(matchId, participantId)
      : getDb().prepare(sql).all(matchId)) as unknown as Row[];
    return rows.map(rowToFrame);
  },

  findEvents(matchId: string): MatchEvent[] {
    return (getDb().prepare('SELECT * FROM match_events WHERE match_id = ? ORDER BY timestamp_ms').all(matchId) as unknown as Row[]).map(rowToEvent);
  },

  hasUnnamedParticipants(matchId: string): boolean {
    const row = getDb()
      .prepare('SELECT COUNT(*) as n FROM participants WHERE match_id = ? AND riot_game_name IS NULL')
      .get(matchId) as { n: number };
    return row.n > 0;
  },

  bulkUpdateParticipantNames(
    matchId: string,
    names: Array<{ puuid: string; riotGameName: string; riotTagLine: string }>,
  ): void {
    const db = getDb();
    const stmt = db.prepare(
      'UPDATE participants SET riot_game_name = ?, riot_tag_line = ? WHERE match_id = ? AND puuid = ?',
    );
    db.exec('BEGIN');
    try {
      for (const n of names) {
        stmt.run(n.riotGameName, n.riotTagLine, matchId, n.puuid);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },

  findSummariesByPuuid(
    puuid: string,
    limit = 50,
  ): Array<{
    matchId: string;
    gameCreation: string;
    gameDurationSeconds: number;
    queueId: number;
    processedStatus: string;
    championName: string;
    win: boolean;
    kills: number;
    deaths: number;
    assists: number;
    cs: number;
    visionScore: number | null;
    goldEarned: number | null;
    damageDealt: number | null;
    items: number[] | null;
    summonerSpells: string[] | null;
    runes: unknown | null;
    scores: {
      farming: number;
      vision: number;
      fighting: number;
      macro: number;
      survivability: number;
      overall: number;
    } | null;
  }> {
    const rows = getDb()
      .prepare(
        `SELECT
           m.match_id, m.game_creation, m.game_duration_seconds, m.queue_id, m.processed_status,
           p.champion_name, p.win, p.kills, p.deaths, p.assists,
           p.total_minions_killed, p.neutral_minions_killed,
p.vision_score, p.gold_earned, p.damage_dealt_to_champions,
            p.items_json, p.summoner_spells_json, p.runes_json,
            ms.farming, ms.vision, ms.fighting, ms.macro, ms.survivability, ms.overall
          FROM matches m
          JOIN participants p ON p.match_id = m.match_id AND p.puuid = ?
          LEFT JOIN match_scores ms ON ms.match_id = m.match_id AND ms.player_puuid = ?
         ORDER BY m.game_creation DESC
         LIMIT ?`,
      )
      .all(puuid, puuid, limit) as unknown as Row[];

    return rows.map((r) => ({
      matchId: r['match_id'] as string,
      gameCreation: r['game_creation'] as string,
      gameDurationSeconds: r['game_duration_seconds'] as number,
      queueId: r['queue_id'] as number,
      processedStatus: r['processed_status'] as string,
      championName: r['champion_name'] as string,
      win: (r['win'] as number) === 1,
      kills: r['kills'] as number,
      deaths: r['deaths'] as number,
      assists: r['assists'] as number,
      cs: ((r['total_minions_killed'] as number) ?? 0) + ((r['neutral_minions_killed'] as number) ?? 0),
      visionScore: (r['vision_score'] as number) ?? null,
      goldEarned: (r['gold_earned'] as number) ?? null,
      damageDealt: (r['damage_dealt_to_champions'] as number) ?? null,
      items: r['items_json'] ? JSON.parse(r['items_json'] as string) as number[] : null,
      summonerSpells: r['summoner_spells_json'] ? JSON.parse(r['summoner_spells_json'] as string) as string[] : null,
      runes: r['runes_json'] ? JSON.parse(r['runes_json'] as string) : null,
      scores:
        r['overall'] != null
          ? {
              farming: r['farming'] as number,
              vision: r['vision'] as number,
              fighting: r['fighting'] as number,
              macro: r['macro'] as number,
              survivability: r['survivability'] as number,
              overall: r['overall'] as number,
            }
          : null,
    }));
  },
};

function rowToMatch(row: Row): Match {
  return {
    id: row['id'] as string,
    matchId: row['match_id'] as string,
    queueId: row['queue_id'] as number,
    platform: row['platform'] as string,
    gameVersion: (row['game_version'] as string) ?? null,
    gameCreation: row['game_creation'] as string,
    gameDurationSeconds: row['game_duration_seconds'] as number,
    mapId: (row['map_id'] as number) ?? null,
    processedStatus: row['processed_status'] as Match['processedStatus'],
    createdAt: row['created_at'] as string,
  };
}

function rowToParticipant(row: Row): Participant {
  return {
    id: row['id'] as string,
    matchId: row['match_id'] as string,
    puuid: row['puuid'] as string,
    participantId: row['participant_id'] as number,
    teamId: row['team_id'] as number,
    championName: row['champion_name'] as string,
    championId: (row['champion_id'] as number) ?? null,
    riotGameName: (row['riot_game_name'] as string) ?? null,
    riotTagLine: (row['riot_tag_line'] as string) ?? null,
    riotRoleDerived: (row['riot_role_derived'] as Participant['riotRoleDerived']) ?? null,
    win: row['win'] === 1,
    kills: row['kills'] as number,
    deaths: row['deaths'] as number,
    assists: row['assists'] as number,
    totalMinionsKilled: row['total_minions_killed'] as number,
    neutralMinionsKilled: row['neutral_minions_killed'] as number,
    visionScore: (row['vision_score'] as number) ?? null,
    goldEarned: (row['gold_earned'] as number) ?? null,
    damageDealtToChampions: (row['damage_dealt_to_champions'] as number) ?? null,
    damageTaken: (row['damage_taken'] as number) ?? null,
    wardsPlaced: (row['wards_placed'] as number) ?? null,
    wardsKilled: (row['wards_killed'] as number) ?? null,
    summonerSpells: row['summoner_spells_json'] ? JSON.parse(row['summoner_spells_json'] as string) : null,
    runes: row['runes_json'] ? JSON.parse(row['runes_json'] as string) : null,
    items: row['items_json'] ? JSON.parse(row['items_json'] as string) : null,
  };
}

function rowToFrame(row: Row): TimelineFrame {
  return {
    id: row['id'] as string,
    matchId: row['match_id'] as string,
    participantId: row['participant_id'] as number,
    timestampMs: row['timestamp_ms'] as number,
    xp: (row['xp'] as number) ?? null,
    totalGold: (row['total_gold'] as number) ?? null,
    level: (row['level'] as number) ?? null,
    currentGold: (row['current_gold'] as number) ?? null,
    minionsKilled: (row['minions_killed'] as number) ?? null,
    jungleMinionsKilled: (row['jungle_minions_killed'] as number) ?? null,
    positionX: (row['position_x'] as number) ?? null,
    positionY: (row['position_y'] as number) ?? null,
  };
}

function rowToEvent(row: Row): MatchEvent {
  return {
    id: row['id'] as string,
    matchId: row['match_id'] as string,
    timestampMs: row['timestamp_ms'] as number,
    type: row['type'] as string,
    participantId: (row['participant_id'] as number) ?? null,
    creatorId: (row['creator_id'] as number) ?? null,
    killerId: (row['killer_id'] as number) ?? null,
    victimId: (row['victim_id'] as number) ?? null,
    assistingParticipantIds: row['assisting_participant_ids_json'] ? JSON.parse(row['assisting_participant_ids_json'] as string) : null,
    wardType: (row['ward_type'] as string) ?? null,
    buildingType: (row['building_type'] as string) ?? null,
    monsterType: (row['monster_type'] as string) ?? null,
    positionX: (row['position_x'] as number) ?? null,
    positionY: (row['position_y'] as number) ?? null,
    itemId: (row['item_id'] as number) ?? null,
    rawJson: (row['raw_json'] as string) ?? null,
  };
}
