import type { Platform, Region } from '../enums.js';

export interface PlayerAccount {
  id: string;
  riotGameName: string;
  riotTagLine: string;
  puuid: string;
  region: Region;
  platform: Platform;
  profileIconId: number | null;
  summonerId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePlayerAccountInput {
  riotGameName: string;
  riotTagLine: string;
  puuid: string;
  region: Region;
  platform: Platform;
  profileIconId?: number | null;
  summonerId?: string | null;
}
