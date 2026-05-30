import { matchRepository } from './match.repository.js';

export type TimelineEvent = {
  type: 'CHAMPION_KILL' | 'WARD_PLACED' | 'WARD_KILL' | 'ITEM_PURCHASED' | 'ITEM_SOLD' | 'ITEM_DESTROYED';
  timestampMs: number;
  positionX: number;
  positionY: number;
  participantId: number | null;
  creatorId: number | null;
  killerId?: number | null;
  victimId?: number | null;
  assistingParticipantIds?: number[] | null;
  wardType?: string | null;
  itemId?: number | null;
};

export type TimelineEventsResult = {
  matchId: string;
  events: TimelineEvent[];
};

const ALLOWED_TYPES = new Set(['CHAMPION_KILL', 'WARD_PLACED', 'WARD_KILL', 'ITEM_PURCHASED', 'ITEM_SOLD', 'ITEM_DESTROYED']);

function isAllowedType(type: string): type is TimelineEvent['type'] {
  return ALLOWED_TYPES.has(type);
}

function eventMatchesParticipant(event: ReturnType<typeof matchRepository.findEvents>[number], participantId: number): boolean {
  return (
    event.participantId === participantId ||
    event.killerId === participantId ||
    event.victimId === participantId
  );
}

export const matchService = {
  getTimelineEvents(matchId: string, participantId?: number): TimelineEventsResult {
    const allEvents = matchRepository.findEvents(matchId);

    // Don't filter by participantId - return ALL events, let frontend filter
    const filtered = allEvents.filter((e) => {
      if (!isAllowedType(e.type)) return false;
      return true;
    });

    const events: TimelineEvent[] = filtered.map((e) => {
      // Try to get itemId from the column, or extract from rawJson
      let itemId = (e as any).itemId;
      if (!itemId && e.rawJson) {
        try {
          const raw = JSON.parse(e.rawJson);
          itemId = raw.itemId ?? null;
        } catch {
          itemId = null;
        }
      }
      
      return {
        type: e.type as TimelineEvent['type'],
        timestampMs: e.timestampMs,
        positionX: e.positionX ?? 0,
        positionY: e.positionY ?? 0,
        participantId: e.participantId,
        creatorId: e.creatorId,
        killerId: e.killerId,
        victimId: e.victimId,
        assistingParticipantIds: e.assistingParticipantIds,
        wardType: e.wardType,
        itemId: itemId ?? null,
      };
    });

    return { matchId, events };
  },
};
