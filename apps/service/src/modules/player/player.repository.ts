import { randomUUID } from 'crypto';
import type { CreatePlayerAccountInput, PlayerAccount } from '@lol-coach/domain';
import { getDb } from '../../db/sqlite.js';

type PlayerRow = Record<string, unknown>;

function rowToEntity(row: PlayerRow): PlayerAccount {
  return {
    id: row['id'] as string,
    riotGameName: row['riot_game_name'] as string,
    riotTagLine: row['riot_tag_line'] as string,
    puuid: row['puuid'] as string,
    region: row['region'] as PlayerAccount['region'],
    platform: row['platform'] as PlayerAccount['platform'],
    profileIconId: (row['profile_icon_id'] as number) ?? null,
    summonerId: (row['summoner_id'] as string) ?? null,
    createdAt: row['created_at'] as string,
    updatedAt: row['updated_at'] as string,
  };
}

export const playerRepository = {
  findAll(): PlayerAccount[] {
    const rows = getDb().prepare('SELECT * FROM player_accounts').all() as PlayerRow[];
    return rows.map(rowToEntity);
  },

  findByPuuid(puuid: string): PlayerAccount | null {
    const row = getDb()
      .prepare('SELECT * FROM player_accounts WHERE puuid = ?')
      .get(puuid) as PlayerRow | undefined;
    return row ? rowToEntity(row) : null;
  },

  findById(id: string): PlayerAccount | null {
    const row = getDb()
      .prepare('SELECT * FROM player_accounts WHERE id = ?')
      .get(id) as PlayerRow | undefined;
    return row ? rowToEntity(row) : null;
  },

  upsert(input: CreatePlayerAccountInput): PlayerAccount {
    const now = new Date().toISOString();
    const existing = playerRepository.findByPuuid(input.puuid);

    if (existing) {
      getDb()
        .prepare(
          `UPDATE player_accounts SET riot_game_name=?, riot_tag_line=?, region=?, platform=?,
           profile_icon_id=COALESCE(?, profile_icon_id),
           summoner_id=COALESCE(?, summoner_id),
           updated_at=? WHERE puuid=?`,
        )
        .run(
          input.riotGameName, input.riotTagLine, input.region, input.platform,
          input.profileIconId ?? null, input.summonerId ?? null,
          now, input.puuid,
        );
      return playerRepository.findByPuuid(input.puuid)!;
    }

    const id = randomUUID();
    getDb()
      .prepare(
        `INSERT INTO player_accounts (id, riot_game_name, riot_tag_line, puuid, region, platform, profile_icon_id, summoner_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.riotGameName, input.riotTagLine, input.puuid, input.region, input.platform, input.profileIconId ?? null, input.summonerId ?? null, now, now);

    return playerRepository.findById(id)!;
  },
};
