import { Router, type IRouter, type Request, type Response } from 'express';
import { matchRepository } from './match.repository.js';
import { matchService } from './match.service.js';
import { AnalysisService } from '../analysis/analysis.service.js';
import { benchmarkService } from '../analysis/benchmark.service.js';
import { playerRepository } from '../player/player.repository.js';
import { RiotApiClient } from '@lol-coach/riot-client';
import type { Region } from '@lol-coach/domain';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { getDb } from '../../db/sqlite.js';

export const matchRouter: IRouter = Router();

const analysisService = new AnalysisService();

export function getTimelineEventsHandler(req: Request, res: Response): void {
  const matchId = req.params['matchId'] as string;
  const participantId = req.query['participantId'] !== undefined
    ? Number(req.query['participantId'])
    : undefined;
  const result = matchService.getTimelineEvents(matchId, participantId);
  res.json(result);
}

matchRouter.get('/:matchId/timeline-events', getTimelineEventsHandler);

matchRouter.get('/by-puuid/:puuid', (req, res) => {
  const { puuid } = req.params;
  const limit = Number(req.query['limit'] ?? 20);
  const matches = matchRepository.findRecentByPuuid(puuid, limit);
  res.json(matches);
});

matchRouter.get('/by-puuid/:puuid/summary', (req, res) => {
  const { puuid } = req.params;
  const limit = Math.min(Number(req.query['limit'] ?? 50), 100);
  res.json(matchRepository.findSummariesByPuuid(puuid, limit));
});

matchRouter.get('/:matchId/participants', (req, res) => {
  const { matchId } = req.params;
  const participants = matchRepository.findParticipantsByMatchId(matchId);
  res.json(participants);
});

matchRouter.get('/:matchId/timeline-frames', (req, res) => {
  const { matchId } = req.params;
  const participantId = req.query['participantId'] !== undefined
    ? Number(req.query['participantId'])
    : undefined;
  const frames = matchRepository.findTimelineFrames(matchId, participantId);
  res.json({ frames });
});

matchRouter.post('/:matchId/analyze-all', async (req, res) => {
  const { matchId } = req.params;
  const result = await analysisService.analyzeAllParticipants(matchId);
  res.json(result);
});

matchRouter.post('/:matchId/analyze', async (req, res) => {
  const { matchId } = req.params;
  const { puuid } = req.body as { puuid?: string };
  if (!puuid) {
    res.status(400).json({ error: 'puuid required' });
    return;
  }
  const result = await analysisService.analyzeMatch(matchId, puuid);
  res.json(result);
});

matchRouter.get('/:matchId/insights/:puuid', (req, res) => {
  const { matchId, puuid } = req.params;
  const insights = analysisService.findInsights(matchId, puuid);
  res.json(insights);
});

matchRouter.get('/:matchId/scores/:puuid', (req, res) => {
  const { matchId, puuid } = req.params;
  const scores = analysisService.findScores(matchId, puuid);
  if (!scores) {
    res.status(404).json({ error: 'No scores yet. Run analysis first.' });
    return;
  }
  res.json(scores);
});

matchRouter.post('/:matchId/enrich-llm', async (req, res) => {
  const { matchId } = req.params;
  const { puuid } = req.body as { puuid?: string };
  if (!puuid) {
    res.status(400).json({ error: 'puuid required' });
    return;
  }
  const result = await analysisService.enrichWithLlm(matchId, puuid);
  res.json(result);
});

matchRouter.get('/:matchId/llm/:puuid', (req, res) => {
  const { matchId, puuid } = req.params;
  const result = analysisService.findLlmGeneration(matchId, puuid);
  if (!result) {
    res.status(404).json({ error: 'No LLM generation found.' });
    return;
  }
  res.json(result);
});

matchRouter.get('/:matchId/scoreboard/:puuid', async (req, res) => {
  const { matchId, puuid } = req.params;

  // Auto-enrich missing names from Riot API (old matches pre-migration)
  if (matchRepository.hasUnnamedParticipants(matchId) && env.RIOT_API_KEY) {
    try {
      const player = playerRepository.findByPuuid(puuid);
      const region = (player?.region ?? 'EUW') as Region;
      const client = new RiotApiClient(env.RIOT_API_KEY);
      const rawMatch = await client.getMatch(matchId, region);
      const names = rawMatch.info.participants.map((p) => ({
        puuid: p.puuid,
        riotGameName: p.riotIdGameName ?? '',
        riotTagLine: p.riotIdTagline ?? '',
      }));
      matchRepository.bulkUpdateParticipantNames(matchId, names);
      logger.info('Backfilled participant names', { matchId, count: names.length });
    } catch (err) {
      logger.warn('Could not backfill participant names', { matchId, err });
    }
  }

  const rows = matchRepository.findScoreboard(matchId, puuid);
  if (rows.length === 0) {
    res.status(404).json({ error: 'Match not found or no participants' });
    return;
  }
  res.json(rows);
});

matchRouter.get('/:matchId/curves/:puuid', (req, res) => {
  const { matchId, puuid } = req.params;
  const result = analysisService.getPerMinuteCurves(matchId, puuid);
  if (!result) {
    res.status(404).json({ error: 'No timeline data found.' });
    return;
  }
  res.json(result);
});

matchRouter.get('/:matchId/benchmark/:puuid', (req, res) => {
  const { matchId, puuid } = req.params;
  const participants = matchRepository.findParticipantsByMatchId(matchId);
  const p = participants.find((x) => x.puuid === puuid);
  if (!p) {
    res.status(404).json({ error: 'Participant not found' });
    return;
  }
  const scores = analysisService.findScores(matchId, puuid);
  if (!scores) {
    res.status(404).json({ error: 'No scores. Run analysis first.' });
    return;
  }

  // Compute player metrics from raw participant data
  const gameDuration = (() => {
    const row = matchRepository.findRecentByPuuid(puuid, 200).find((m) => m.matchId === matchId);
    return row?.gameDurationSeconds ?? 1800;
  })();
  const durationMin = gameDuration / 60;
  const cs = (p.totalMinionsKilled ?? 0) + (p.neutralMinionsKilled ?? 0);
  const deaths = p.deaths === 0 ? 1 : p.deaths;

  const teamParticipants = participants.filter((x) => x.teamId === p.teamId);
  const teamKills = teamParticipants.reduce((s, x) => s + (x.kills ?? 0), 0);
  const allDamage = participants.reduce((s, x) => s + (x.damageDealtToChampions ?? 0), 0);
  const teamDamage = teamParticipants.reduce((s, x) => s + (x.damageDealtToChampions ?? 0), 0);

  const metrics = {
    csPerMin: parseFloat((cs / durationMin).toFixed(2)),
    visionPerMin: parseFloat(((p.visionScore ?? 0) / durationMin).toFixed(3)),
    kda: parseFloat(((p.kills + p.assists) / deaths).toFixed(2)),
    killParticipation: teamKills === 0 ? 0 : parseFloat(((p.kills + p.assists) / teamKills).toFixed(3)),
    damageShare: allDamage === 0 ? 0 : parseFloat(((p.damageDealtToChampions ?? 0) / teamDamage).toFixed(3)),
  };

  benchmarkService.seedRoleBaselines();
  const report = benchmarkService.getBenchmarkReport(p.riotRoleDerived ?? 'UNKNOWN', metrics);
  res.json(report);
});

matchRouter.get('/:matchId/comparison/:puuid', (req, res) => {
  const { matchId, puuid } = req.params;
  const db = getDb();

  type ScoreRow = { farming: number; vision: number; fighting: number; macro: number; survivability: number; overall: number };

  const matchScores = db.prepare(
    `SELECT farming, vision, fighting, macro, survivability, overall
     FROM match_scores WHERE match_id = ? AND player_puuid = ?`,
  ).get(matchId, puuid) as ScoreRow | undefined;

  if (!matchScores) {
    res.status(404).json({ error: 'No scores for this match. Run analysis first.' });
    return;
  }

  const avgRow = db.prepare(
    `SELECT AVG(farming) as farming, AVG(vision) as vision, AVG(fighting) as fighting,
            AVG(macro) as macro, AVG(survivability) as survivability, AVG(overall) as overall
     FROM (SELECT farming, vision, fighting, macro, survivability, overall
           FROM match_scores WHERE player_puuid = ? AND match_id != ?
           ORDER BY match_id DESC LIMIT 20)`,
  ).get(puuid, matchId) as ScoreRow | undefined;

  if (!avgRow || avgRow.overall == null) {
    res.status(404).json({ error: 'Not enough history for comparison.' });
    return;
  }

  const CATEGORIES = ['farming', 'vision', 'fighting', 'macro', 'survivability', 'overall'] as const;
  const comparison = CATEGORIES.map((cat) => ({
    category: cat,
    matchScore: Math.round(matchScores[cat]),
    avgScore: Math.round(avgRow[cat]),
    delta: Math.round(matchScores[cat] - avgRow[cat]),
  }));

  res.json(comparison);
});

