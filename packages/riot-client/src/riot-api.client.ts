import type { Platform, Region } from '@lol-coach/domain';
import { RateLimiter } from './rate-limiter.js';
import type {
  RiotAccountDto,
  RiotLeagueEntryDto,
  RiotMatchDto,
  RiotSummonerDto,
  RiotTimelineDto,
} from './types.js';

const REGIONAL_ROUTING: Record<Region, string> = {
  NA: 'americas',
  BR: 'americas',
  LAN: 'americas',
  LAS: 'americas',
  EUW: 'europe',
  EUNE: 'europe',
  TR: 'europe',
  RU: 'europe',
  KR: 'asia',
  JP: 'asia',
  OCE: 'sea',
};

export class RiotApiClient {
  private readonly limiter = new RateLimiter();

  constructor(private readonly apiKey: string) {}

  async getAccountByRiotId(
    gameName: string,
    tagLine: string,
    region: Region,
  ): Promise<RiotAccountDto> {
    const routing = REGIONAL_ROUTING[region];
    return this.get<RiotAccountDto>(
      `https://${routing}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
    );
  }

  async getAccountByPuuid(puuid: string, region: Region): Promise<RiotAccountDto> {
    const routing = REGIONAL_ROUTING[region];
    return this.get<RiotAccountDto>(
      `https://${routing}.api.riotgames.com/riot/account/v1/accounts/by-puuid/${encodeURIComponent(puuid)}`,
    );
  }

  async getMatchIdsByPuuid(
    puuid: string,
    region: Region,
    options: { start?: number; count?: number; queue?: number } = {},
  ): Promise<string[]> {
    const routing = REGIONAL_ROUTING[region];
    const params = new URLSearchParams();
    if (options.start !== undefined) params.set('start', String(options.start));
    if (options.count !== undefined) params.set('count', String(options.count));
    if (options.queue !== undefined) params.set('queue', String(options.queue));
    return this.get<string[]>(
      `https://${routing}.api.riotgames.com/lol/match/v5/matches/by-puuid/${puuid}/ids?${params}`,
    );
  }

  async getMatch(matchId: string, region: Region): Promise<RiotMatchDto> {
    const routing = REGIONAL_ROUTING[region];
    return this.get<RiotMatchDto>(
      `https://${routing}.api.riotgames.com/lol/match/v5/matches/${matchId}`,
    );
  }

  async getSummonerByPuuid(puuid: string, platform: Platform): Promise<RiotSummonerDto> {
    return this.get<RiotSummonerDto>(
      `https://${platform.toLowerCase()}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`,
    );
  }

  async getLeagueEntries(summonerId: string, platform: Platform): Promise<RiotLeagueEntryDto[]> {
    return this.get<RiotLeagueEntryDto[]>(
      `https://${platform.toLowerCase()}.api.riotgames.com/lol/league/v4/entries/by-summoner/${encodeURIComponent(summonerId)}`,
    );
  }

  async getLeagueEntriesByPuuid(puuid: string, platform: Platform): Promise<RiotLeagueEntryDto[]> {
    return this.get<RiotLeagueEntryDto[]>(
      `https://${platform.toLowerCase()}.api.riotgames.com/lol/league/v4/entries/by-puuid/${encodeURIComponent(puuid)}`,
    );
  }

  async getMatchTimeline(matchId: string, region: Region): Promise<RiotTimelineDto> {
    const routing = REGIONAL_ROUTING[region];
    return this.get<RiotTimelineDto>(
      `https://${routing}.api.riotgames.com/lol/match/v5/matches/${matchId}/timeline`,
    );
  }

  private async get<T>(url: string): Promise<T> {
    await this.limiter.acquire();

    const res = await fetch(url, {
      headers: { 'X-Riot-Token': this.apiKey },
    });

    if (res.status === 429) {
      const retryAfter = Number(res.headers.get('Retry-After') ?? '1') * 1000;
      await new Promise((r) => setTimeout(r, retryAfter));
      return this.get<T>(url);
    }

    if (!res.ok) {
      throw new RiotApiError(res.status, await res.text(), url);
    }

    return res.json() as Promise<T>;
  }
}

export class RiotApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: string,
    public readonly url: string,
  ) {
    super(`Riot API ${status} at ${url}`);
    this.name = 'RiotApiError';
  }
}
