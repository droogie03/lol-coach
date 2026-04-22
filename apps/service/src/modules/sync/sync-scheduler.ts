import { RiotApiClient } from '@lol-coach/riot-client';
import type { Region } from '@lol-coach/domain';
import { playerRepository } from '../player/player.repository.js';
import { settingsRepository } from '../settings/settings.repository.js';
import { SyncService } from './sync.service.js';
import { AnalysisService } from '../analysis/analysis.service.js';
import { getDb } from '../../db/sqlite.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

const DEFAULT_INTERVAL_MINUTES = 15;
const MATCHES_PER_AUTO_SYNC = 5;

let timer: ReturnType<typeof setInterval> | null = null;
let isSyncing = false;
let lastSyncAt: Date | null = null;
let lastSyncResult: { synced: number; skipped: number; analyzed: number; players: number } | null = null;

const analysisService = new AnalysisService();

function findUnanalyzedMatchIds(puuid: string, limit = 10): string[] {
  return (getDb()
    .prepare(
      `SELECT m.match_id
       FROM matches m
       JOIN participants p ON p.match_id = m.match_id AND p.puuid = ?
       LEFT JOIN match_scores ms ON ms.match_id = m.match_id AND ms.player_puuid = ?
       WHERE ms.id IS NULL
       ORDER BY m.game_creation DESC
       LIMIT ?`,
    )
    .all(puuid, puuid, limit) as { match_id: string }[]).map((r) => r.match_id);
}

async function autoAnalyze(puuid: string): Promise<number> {
  const matchIds = findUnanalyzedMatchIds(puuid);
  let count = 0;
  for (const matchId of matchIds) {
    try {
      await analysisService.analyzeAllParticipants(matchId);
      count++;
    } catch (err) {
      logger.warn('Auto-analyze failed', { matchId, puuid, err });
    }
  }
  return count;
}

export function startSyncScheduler(): void {
  if (timer) return;

  const intervalMs = getIntervalMs();
  timer = setInterval(() => void runSync(), intervalMs);
  logger.info('Auto-sync scheduler started', { intervalMinutes: intervalMs / 60000 });

  // Run once 30s after startup so the first sync happens quickly
  setTimeout(() => void runSync(), 30_000);
}

export function stopSyncScheduler(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export function getSyncStatus(): {
  enabled: boolean;
  isSyncing: boolean;
  lastSyncAt: string | null;
  nextSyncAt: string | null;
  lastResult: typeof lastSyncResult;
  intervalMinutes: number;
} {
  const intervalMs = getIntervalMs();
  const nextSyncAt = lastSyncAt
    ? new Date(lastSyncAt.getTime() + intervalMs).toISOString()
    : null;

  return {
    enabled: timer !== null,
    isSyncing,
    lastSyncAt: lastSyncAt?.toISOString() ?? null,
    nextSyncAt,
    lastResult: lastSyncResult,
    intervalMinutes: intervalMs / 60000,
  };
}

async function runSync(): Promise<void> {
  if (isSyncing) return;
  const apiKey = settingsRepository.get('riot.apiKey') ?? env.RIOT_API_KEY;
  if (!apiKey) return;

  const players = playerRepository.findAll();
  if (players.length === 0) return;

  isSyncing = true;
  let totalSynced = 0;
  let totalSkipped = 0;
  let totalAnalyzed = 0;

  try {
    const client = new RiotApiClient(apiKey);
    const syncService = new SyncService(client);

    for (const player of players) {
      try {
        const result = await syncService.syncAccount(
          player.puuid,
          player.region as Region,
          MATCHES_PER_AUTO_SYNC,
        );
        totalSynced += result.synced;
        totalSkipped += result.skipped;
      } catch (err) {
        logger.warn('Auto-sync failed for player', { puuid: player.puuid, err });
      }

      // Analyze any unanalyzed matches for this player (new or previously missed)
      const autoAnalysisEnabled = settingsRepository.get('autoanalysis.enabled') !== 'false';
      if (autoAnalysisEnabled) {
        try {
          const analyzed = await autoAnalyze(player.puuid);
          totalAnalyzed += analyzed;
        } catch (err) {
          logger.warn('Auto-analyze step failed', { puuid: player.puuid, err });
        }
      }
    }

    lastSyncAt = new Date();
    lastSyncResult = { synced: totalSynced, skipped: totalSkipped, analyzed: totalAnalyzed, players: players.length };
    logger.info('Auto-sync+analyze complete', lastSyncResult);
  } finally {
    isSyncing = false;
  }
}

function getIntervalMs(): number {
  const stored = settingsRepository.get('autosync.intervalMinutes');
  const minutes = stored ? parseInt(stored, 10) : DEFAULT_INTERVAL_MINUTES;
  return (isNaN(minutes) || minutes < 5 ? DEFAULT_INTERVAL_MINUTES : minutes) * 60 * 1000;
}
