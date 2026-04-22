import { RiotApiClient, adaptRiotMatch, adaptRiotTimeline } from '@lol-coach/riot-client';
import type { RiotMatchDto, RiotTimelineDto } from '@lol-coach/riot-client';
import type { Platform, Region } from '@lol-coach/domain';
import { matchRepository } from '../match/match.repository.js';
import { playerRepository } from '../player/player.repository.js';
import { upsertRankedEntries } from '../player/profile.service.js';
import { logger } from '../../config/logger.js';

export class SyncService {
  constructor(private readonly riotClient: RiotApiClient) {}

  async syncAccount(
    puuid: string,
    region: Region,
    count = 20,
    skipTimeline = false,
  ): Promise<{ synced: number; skipped: number }> {
    const matchIds = await this.riotClient.getMatchIdsByPuuid(puuid, region, { count });
    let synced = 0;
    let skipped = 0;

    const toFetch = matchIds.filter((id) => {
      if (matchRepository.existsByMatchId(id)) { skipped++; return false; }
      return true;
    });

    // Fetch network calls in parallel, then write to DB sequentially (SQLite single-writer)
    const fetched = await Promise.allSettled(
      toFetch.map((matchId) => this.fetchMatchData(matchId, region, skipTimeline)),
    );

    for (const result of fetched) {
      if (result.status === 'rejected') {
        logger.error('Failed to fetch match', { err: result.reason });
        continue;
      }
      try {
        this.persistMatchData(result.value, skipTimeline);
        synced++;
      } catch (err) {
        logger.error('Failed to persist match', { err });
      }
    }

    // Sync ranked entries and summoner icon
    await this.syncSummonerAndRanked(puuid).catch((err) =>
      logger.warn('Failed to sync summoner/ranked data', { puuid, err }),
    );

    logger.info('Sync complete', { puuid, synced, skipped });
    return { synced, skipped };
  }

  private async syncSummonerAndRanked(puuid: string): Promise<void> {
    const player = playerRepository.findByPuuid(puuid);
    if (!player) return;

    // Refresh summoner icon (non-fatal if id is empty — new Riot ID accounts)
    try {
      const summoner = await this.riotClient.getSummonerByPuuid(puuid, player.platform as Platform);
      playerRepository.upsert({
        ...player,
        profileIconId: summoner.profileIconId,
        summonerId: summoner.id || null,
      });
    } catch {
      // non-fatal
    }

    // Use puuid-based endpoint — works for all account types including new Riot ID accounts
    const entries = await this.riotClient.getLeagueEntriesByPuuid(puuid, player.platform as Platform);
    const ranked = entries.filter((e) =>
      e.queueType === 'RANKED_SOLO_5x5' || e.queueType === 'RANKED_FLEX_SR',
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
  }

  private async fetchMatchData(
    matchId: string,
    region: Region,
    skipTimeline: boolean,
  ): Promise<{ matchId: string; raw: RiotMatchDto; rawTimeline: RiotTimelineDto | null }> {
    if (skipTimeline) {
      const raw = await this.riotClient.getMatch(matchId, region);
      return { matchId, raw, rawTimeline: null };
    }
    const [raw, rawTimeline] = await Promise.all([
      this.riotClient.getMatch(matchId, region),
      this.riotClient.getMatchTimeline(matchId, region),
    ]);
    return { matchId, raw, rawTimeline };
  }

  private persistMatchData(
    data: { matchId: string; raw: RiotMatchDto; rawTimeline: RiotTimelineDto | null },
    skipTimeline: boolean,
  ): void {
    const { raw, rawTimeline } = data;
    const platform = raw.info.platformId;
    const { match, participants } = adaptRiotMatch(raw, platform);
    matchRepository.insertMatch(match);
    for (const p of participants) matchRepository.insertParticipant(p);
    if (!skipTimeline && rawTimeline) {
      const { frames, events } = adaptRiotTimeline(rawTimeline);
      matchRepository.insertTimelineFramesBatch(frames);
      matchRepository.insertEventsBatch(events);
      matchRepository.updateProcessedStatus(data.matchId, 'timeline_synced');
    } else {
      matchRepository.updateProcessedStatus(data.matchId, 'raw_synced');
    }
  }

  async syncMatch(matchId: string, region: Region, skipTimeline = false): Promise<void> {
    const data = await this.fetchMatchData(matchId, region, skipTimeline);
    this.persistMatchData(data, skipTimeline);
  }
}
