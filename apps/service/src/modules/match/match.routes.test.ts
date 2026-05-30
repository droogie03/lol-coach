import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock matchService before import
vi.mock('./match.service.js', () => ({
  matchService: {
    getTimelineEvents: vi.fn(),
  },
}));

import { matchService } from './match.service.js';
import { getTimelineEventsHandler } from './match.routes.js';

function makeReq(matchId: string, query: Record<string, string> = {}): unknown {
  return { params: { matchId }, query };
}

function makeRes() {
  const res = {
    _status: 200,
    _body: undefined as unknown,
    status(code: number) { this._status = code; return this; },
    json(body: unknown) { this._body = body; return this; },
  };
  return res;
}

describe('getTimelineEventsHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns events from matchService without participantId', () => {
    const mockResult = {
      matchId: 'LA1_999',
      events: [
        { type: 'CHAMPION_KILL' as const, timestampMs: 120000, positionX: 7435, positionY: 7435, participantId: null, creatorId: null, killerId: 1, victimId: 2, wardType: null },
      ],
    };
    vi.mocked(matchService.getTimelineEvents).mockReturnValue(mockResult);

    const req = makeReq('LA1_999');
    const res = makeRes();
    getTimelineEventsHandler(req as never, res as never);

    expect(res._body).toEqual(mockResult);
    expect(matchService.getTimelineEvents).toHaveBeenCalledWith('LA1_999', undefined);
  });

  it('passes participantId as number when provided in query', () => {
    vi.mocked(matchService.getTimelineEvents).mockReturnValue({ matchId: 'LA1_888', events: [] });

    const req = makeReq('LA1_888', { participantId: '3' });
    const res = makeRes();
    getTimelineEventsHandler(req as never, res as never);

    expect(matchService.getTimelineEvents).toHaveBeenCalledWith('LA1_888', 3);
  });
});
