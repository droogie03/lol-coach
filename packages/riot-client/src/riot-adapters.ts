import { randomUUID } from 'crypto';
import type { Match, MatchEvent, Participant, TimelineFrame } from '@lol-coach/domain';
import type { RiotMatchDto, RiotTimelineDto } from './types.js';

export function adaptRiotMatch(raw: RiotMatchDto, platform: string): { match: Match; participants: Participant[] } {
  const match: Match = {
    id: randomUUID(),
    matchId: raw.metadata.matchId,
    queueId: raw.info.queueId,
    platform,
    gameVersion: raw.info.gameVersion ?? null,
    gameCreation: new Date(raw.info.gameCreation).toISOString(),
    gameDurationSeconds: raw.info.gameDuration,
    mapId: raw.info.mapId ?? null,
    processedStatus: 'raw_synced',
    createdAt: new Date().toISOString(),
  };

  const participants: Participant[] = raw.info.participants.map((p) => ({
    id: randomUUID(),
    matchId: raw.metadata.matchId,
    puuid: p.puuid,
    participantId: p.participantId,
    teamId: p.teamId,
    championName: p.championName,
    championId: p.championId ?? null,
    riotGameName: p.riotIdGameName ?? null,
    riotTagLine: p.riotIdTagline ?? null,
    riotRoleDerived: deriveRole(p.teamPosition || p.individualPosition),
    win: p.win,
    kills: p.kills,
    deaths: p.deaths,
    assists: p.assists,
    totalMinionsKilled: p.totalMinionsKilled,
    neutralMinionsKilled: p.neutralMinionsKilled,
    visionScore: p.visionScore ?? null,
    goldEarned: p.goldEarned ?? null,
    damageDealtToChampions: p.totalDamageDealtToChampions ?? null,
    damageTaken: p.totalDamageTaken ?? null,
    wardsPlaced: p.wardsPlaced ?? null,
    wardsKilled: p.wardsKilled ?? null,
    summonerSpells: [String(p.summoner1Id), String(p.summoner2Id)],
    runes: p.perks ?? null,
    items: [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5, p.item6],
  }));

  return { match, participants };
}

export function adaptRiotTimeline(
  raw: RiotTimelineDto,
): { frames: TimelineFrame[]; events: MatchEvent[] } {
  const matchId = raw.metadata.matchId;
  const frames: TimelineFrame[] = [];
  const events: MatchEvent[] = [];

  for (const frame of raw.info.frames) {
    for (const [, pFrame] of Object.entries(frame.participantFrames)) {
      frames.push({
        id: randomUUID(),
        matchId,
        participantId: pFrame.participantId,
        timestampMs: frame.timestamp,
        xp: pFrame.xp,
        totalGold: pFrame.totalGold,
        level: pFrame.level,
        currentGold: pFrame.currentGold,
        minionsKilled: pFrame.minionsKilled,
        jungleMinionsKilled: pFrame.jungleMinionsKilled,
        positionX: pFrame.position?.x ?? null,
        positionY: pFrame.position?.y ?? null,
      });
    }

    for (const evt of frame.events) {
      events.push({
        id: randomUUID(),
        matchId,
        timestampMs: evt.timestamp,
        type: evt.type,
        participantId: evt.participantId ?? null,
        creatorId: evt.type === 'WARD_PLACED' || evt.type === 'WARD_KILL'
          ? (evt as { creatorId?: number }).creatorId ?? null
          : null,
        killerId: evt.killerId ?? null,
        victimId: evt.victimId ?? null,
        assistingParticipantIds: evt.assistingParticipantIds ?? null,
        wardType: evt.wardType ?? null,
        buildingType: evt.buildingType ?? null,
        monsterType: evt.monsterType ?? null,
        positionX: evt.position?.x ?? null,
        positionY: evt.position?.y ?? null,
        itemId: (evt as { itemId?: number }).itemId ?? null,
        rawJson: JSON.stringify(evt),
      });
    }
  }

  return { frames, events };
}

function deriveRole(position: string): Participant['riotRoleDerived'] {
  switch (position?.toUpperCase()) {
    case 'TOP': return 'TOP';
    case 'JUNGLE': return 'JUNGLE';
    case 'MIDDLE': return 'MIDDLE';
    case 'BOTTOM': return 'BOTTOM';
    case 'UTILITY': return 'UTILITY';
    default: return 'UNKNOWN';
  }
}
