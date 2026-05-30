import type { DerivedRole, MatchProcessedStatus, QueueId } from '../enums.js';

export interface Match {
  id: string;
  matchId: string;
  queueId: QueueId;
  platform: string;
  gameVersion: string | null;
  gameCreation: string;
  gameDurationSeconds: number;
  mapId: number | null;
  processedStatus: MatchProcessedStatus;
  createdAt: string;
}

export interface Participant {
  id: string;
  matchId: string;
  puuid: string;
  participantId: number;
  teamId: number;
  championName: string;
  championId: number | null;
  riotGameName: string | null;
  riotTagLine: string | null;
  riotRoleDerived: DerivedRole | null;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  totalMinionsKilled: number;
  neutralMinionsKilled: number;
  visionScore: number | null;
  goldEarned: number | null;
  damageDealtToChampions: number | null;
  damageTaken: number | null;
  wardsPlaced: number | null;
  wardsKilled: number | null;
  summonerSpells: string[] | null;
  runes: unknown | null;
  items: number[] | null;
}

export interface TimelineFrame {
  id: string;
  matchId: string;
  participantId: number;
  timestampMs: number;
  xp: number | null;
  totalGold: number | null;
  level: number | null;
  currentGold: number | null;
  minionsKilled: number | null;
  jungleMinionsKilled: number | null;
  positionX: number | null;
  positionY: number | null;
}

export interface MatchEvent {
  id: string;
  matchId: string;
  timestampMs: number;
  type: string;
  participantId: number | null;
  creatorId: number | null;
  killerId: number | null;
  victimId: number | null;
  assistingParticipantIds: number[] | null;
  wardType: string | null;
  buildingType: string | null;
  monsterType: string | null;
  positionX: number | null;
  positionY: number | null;
  itemId: number | null;
  rawJson: string | null;
}
