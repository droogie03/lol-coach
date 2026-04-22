import { extractMatchFeatures, buildDefaultRuleset, buildAramRuleset, NON_SUMMONERS_RIFT_QUEUES, calculateScores, applyWithinGameNormalization } from '@lol-coach/analyzer';
import type { CategoryScores } from '@lol-coach/analyzer';
import {
  DefaultLlmOrchestrator,
  MockLlmProvider,
  OpenAICompatibleProvider,
} from '@lol-coach/llm';
import type { MatchSummaryOutput } from '@lol-coach/llm';
import type { Insight, InsightBundleForLlm } from '@lol-coach/domain';
import { randomUUID } from 'crypto';
import { matchRepository } from '../match/match.repository.js';
import { settingsRepository } from '../settings/settings.repository.js';
import { getDb } from '../../db/sqlite.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

type Row = Record<string, unknown>;

export class AnalysisService {
  async analyzeMatch(
    matchId: string,
    playerPuuid: string,
  ): Promise<{ insights: Insight[]; scores: CategoryScores }> {
    const participants = matchRepository.findParticipantsByMatchId(matchId);
    const participant = participants.find((p) => p.puuid === playerPuuid);
    if (!participant) throw new Error(`Participant ${playerPuuid} not found in match ${matchId}`);

    const matchRow = getDb()
      .prepare('SELECT * FROM matches WHERE match_id = ?')
      .get(matchId) as Row | undefined;
    if (!matchRow) throw new Error(`Match ${matchId} not found`);

    const frames = matchRepository.findTimelineFrames(matchId);
    const events = matchRepository.findEvents(matchId);

    const features = extractMatchFeatures({
      matchId,
      playerPuuid,
      gameDurationSeconds: (matchRow['game_duration_seconds'] ?? matchRow['gameDurationSeconds']) as number,
      participant,
      allParticipants: participants,
      frames,
      events,
    });

    const queueId = matchRow['queue_id'] as number;
    const rules = NON_SUMMONERS_RIFT_QUEUES.has(queueId) ? buildAramRuleset() : buildDefaultRuleset();
    const ruleResults = rules
      .map((rule) =>
        rule.evaluate({
          matchId,
          playerPuuid,
          features,
          participant: {
            championName: participant.championName,
            role: features.derivedRole,
            win: participant.win,
            kills: participant.kills,
            deaths: participant.deaths,
            assists: participant.assists,
          },
        }),
      )
      .filter((r): r is NonNullable<typeof r> => r !== null && r.triggered);

    const scores = calculateScores(
      ruleResults,
      features.summaryMetrics.csPerMin,
      features.summaryMetrics.visionPerMin,
      features.summaryMetrics.killParticipation,
      features.summaryMetrics.damageShare,
      features.derivedRole,
      {
        kills: participant.kills,
        deaths: participant.deaths,
        assists: participant.assists,
        goldEarned: participant.goldEarned ?? 0,
        gameDurationSeconds: (matchRow['game_duration_seconds'] as number),
        deathsBefore10: features.summaryMetrics.deathsBefore10,
        controlWardsPlaced: features.summaryMetrics.controlWardsPlaced,
        win: participant.win,
      },
    );

    const now = new Date().toISOString();
    const insights: Insight[] = ruleResults.map((r) => ({
      id: randomUUID(),
      matchId,
      playerPuuid,
      category: r.category,
      severity: r.severity,
      title: r.title,
      summary: r.summary,
      explanation: null,
      recommendedAction: r.recommendedAction ?? null,
      evidenceJson: r.evidence,
      sourceType: 'rule' as const,
      timestampMsStart: r.timestampMs ?? null,
      timestampMsEnd: null,
      createdAt: now,
    }));

    const db = getDb();

    // Clear previous results before re-inserting to avoid duplicates
    db.prepare('DELETE FROM insights WHERE match_id = ? AND player_puuid = ?').run(matchId, playerPuuid);
    db.prepare('DELETE FROM match_scores WHERE match_id = ? AND player_puuid = ?').run(matchId, playerPuuid);

    const insightStmt = db.prepare(
      `INSERT INTO insights
       (id, match_id, player_puuid, category, severity, title, summary, explanation, recommended_action, evidence_json, source_type, timestamp_ms_start, timestamp_ms_end, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    );
    db.exec('BEGIN');
    try {
      for (const ins of insights) {
        insightStmt.run(
          ins.id, ins.matchId, ins.playerPuuid, ins.category, ins.severity,
          ins.title, ins.summary, ins.explanation, ins.recommendedAction,
          JSON.stringify(ins.evidenceJson), ins.sourceType,
          ins.timestampMsStart, ins.timestampMsEnd, ins.createdAt,
        );
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    db.prepare(
      `INSERT INTO match_scores
       (id, match_id, player_puuid, farming, vision, fighting, macro, survivability, overall, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      randomUUID(), matchId, playerPuuid,
      scores.farming, scores.vision, scores.fighting,
      scores.macro, scores.survivability, scores.overall,
      now,
    );

    matchRepository.updateProcessedStatus(matchId, 'insights_ready');
    logger.info('Analysis complete', { matchId, playerPuuid, insightsCount: insights.length, scores });

    return { insights, scores };
  }

  async analyzeAllParticipants(
    matchId: string,
  ): Promise<{ analyzed: number; failed: number; scores: Record<string, CategoryScores> }> {
    const participants = matchRepository.findParticipantsByMatchId(matchId);
    const matchRow = getDb()
      .prepare('SELECT * FROM matches WHERE match_id = ?')
      .get(matchId) as Row | undefined;
    if (!matchRow) throw new Error(`Match ${matchId} not found`);

    const frames = matchRepository.findTimelineFrames(matchId);
    const events = matchRepository.findEvents(matchId);
    const gameDurationSeconds = (matchRow['game_duration_seconds'] as number);
    const queueId = matchRow['queue_id'] as number;
    const rules = NON_SUMMONERS_RIFT_QUEUES.has(queueId) ? buildAramRuleset() : buildDefaultRuleset();
    const now = new Date().toISOString();

    let analyzed = 0;
    let failed = 0;
    const scores: Record<string, CategoryScores> = {};

    const db = getDb();

    // Wipe all existing insights/scores for this match before re-analyzing
    db.prepare('DELETE FROM insights WHERE match_id = ?').run(matchId);
    db.prepare('DELETE FROM match_scores WHERE match_id = ?').run(matchId);

    const insightStmt = db.prepare(
      `INSERT INTO insights
       (id, match_id, player_puuid, category, severity, title, summary, explanation, recommended_action, evidence_json, source_type, timestamp_ms_start, timestamp_ms_end, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    );
    const scoreStmt = db.prepare(
      `INSERT INTO match_scores
       (id, match_id, player_puuid, farming, vision, fighting, macro, survivability, overall, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
    );

    for (const participant of participants) {
      try {
        const features = extractMatchFeatures({
          matchId,
          playerPuuid: participant.puuid,
          gameDurationSeconds,
          participant,
          allParticipants: participants,
          frames,
          events,
        });

        const ruleResults = rules
          .map((rule) =>
            rule.evaluate({
              matchId,
              playerPuuid: participant.puuid,
              features,
              participant: {
                championName: participant.championName,
                role: features.derivedRole,
                win: participant.win,
                kills: participant.kills,
                deaths: participant.deaths,
                assists: participant.assists,
              },
            }),
          )
          .filter((r): r is NonNullable<typeof r> => r !== null && r.triggered);

        const participantScores = calculateScores(
          ruleResults,
          features.summaryMetrics.csPerMin,
          features.summaryMetrics.visionPerMin,
          features.summaryMetrics.killParticipation,
          features.summaryMetrics.damageShare,
          features.derivedRole,
          {
            kills: participant.kills,
            deaths: participant.deaths,
            assists: participant.assists,
            goldEarned: participant.goldEarned ?? 0,
            gameDurationSeconds,
            deathsBefore10: features.summaryMetrics.deathsBefore10,
            controlWardsPlaced: features.summaryMetrics.controlWardsPlaced,
            win: participant.win,
          },
        );

        const { randomUUID } = await import('crypto');
        db.exec('BEGIN');
        try {
          for (const r of ruleResults) {
            insightStmt.run(
              randomUUID(), matchId, participant.puuid, r.category, r.severity,
              r.title, r.summary, null, r.recommendedAction ?? null,
              JSON.stringify(r.evidence), 'rule', r.timestampMs ?? null, null, now,
            );
          }
          scoreStmt.run(
            randomUUID(), matchId, participant.puuid,
            participantScores.farming, participantScores.vision, participantScores.fighting,
            participantScores.macro, participantScores.survivability, participantScores.overall,
            now,
          );
          db.exec('COMMIT');
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }

        scores[participant.puuid] = participantScores;
        analyzed++;
      } catch (err) {
        logger.warn('Failed to analyze participant', { matchId, puuid: participant.puuid, err });
        failed++;
      }
    }

    // Normalize overall scores relative to the game (±8 based on rank within the match)
    // This helps identify the "best player" without distorting per-category scores
    applyWithinGameNormalization(scores);

    // Persist updated overall scores back to DB
    const updateStmt = db.prepare(
      'UPDATE match_scores SET overall = ? WHERE match_id = ? AND player_puuid = ?',
    );
    db.exec('BEGIN');
    try {
      for (const [puuid, s] of Object.entries(scores)) {
        updateStmt.run(s.overall, matchId, puuid);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    matchRepository.updateProcessedStatus(matchId, 'insights_ready');
    logger.info('Analyze-all complete', { matchId, analyzed, failed });
    return { analyzed, failed, scores };
  }

  findInsights(matchId: string, playerPuuid: string): Insight[] {
    return (
      getDb()
        .prepare('SELECT * FROM insights WHERE match_id = ? AND player_puuid = ? ORDER BY created_at DESC')
        .all(matchId, playerPuuid) as Row[]
    ).map(rowToInsight);
  }

  findScores(matchId: string, playerPuuid: string): CategoryScores | null {
    const row = getDb()
      .prepare('SELECT * FROM match_scores WHERE match_id = ? AND player_puuid = ?')
      .get(matchId, playerPuuid) as Row | undefined;
    if (!row) return null;
    return rowToScores(row);
  }

  async enrichWithLlm(matchId: string, playerPuuid: string): Promise<MatchSummaryOutput> {
    const participants = matchRepository.findParticipantsByMatchId(matchId);
    const participant = participants.find((p) => p.puuid === playerPuuid);
    if (!participant) throw new Error(`Participant ${playerPuuid} not found`);

    const insights = this.findInsights(matchId, playerPuuid);
    const scores = this.findScores(matchId, playerPuuid);

    const recentInsightRows = getDb()
      .prepare(
        `SELECT i.category, COUNT(*) as cnt
         FROM insights i
         WHERE i.player_puuid = ? AND i.match_id != ?
         GROUP BY i.category
         ORDER BY cnt DESC
         LIMIT 5`,
      )
      .all(playerPuuid, matchId) as { category: string; cnt: number }[];

    const bundle: InsightBundleForLlm = {
      matchId,
      playerContext: {
        role: participant.riotRoleDerived ?? 'UNKNOWN',
        champion: participant.championName,
        result: participant.win ? 'win' : 'loss',
      },
      scores: scores
        ? { farming: scores.farming, vision: scores.vision, fighting: scores.fighting, macro: scores.macro, survivability: scores.survivability, overall: scores.overall }
        : {},
      topInsights: insights.slice(0, 5).map((ins) => ({
        category: ins.category as string,
        severity: ins.severity as string,
        title: ins.title,
        summary: ins.summary,
        ...(ins.recommendedAction ? { recommendedAction: ins.recommendedAction } : {}),
        evidence: ins.evidenceJson,
      })),
      historicalPatterns: recentInsightRows.map((r) => ({
        pattern: r.category,
        frequency: r.cnt,
      })),
    };

    const orchestrator = buildOrchestrator();
    const output = await orchestrator.summarizeMatch(bundle);

    const { createHash } = await import('crypto');
    const hash = createHash('sha256').update(JSON.stringify(bundle)).digest('hex');

    getDb()
      .prepare(
        `INSERT OR REPLACE INTO llm_generations
         (id, match_id, player_puuid, provider, model, prompt_hash, input_json, output_text, created_at)
         VALUES (?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        randomUUID(), matchId, playerPuuid,
        getEffectiveLlmProvider(),
        getEffectiveLlmModel(),
        hash,
        JSON.stringify(bundle),
        JSON.stringify(output),
        new Date().toISOString(),
      );

    matchRepository.updateProcessedStatus(matchId, 'llm_enriched');
    logger.info('LLM enrichment complete', { matchId, playerPuuid, provider: getEffectiveLlmProvider() });

    return output;
  }

  findLlmGeneration(matchId: string, playerPuuid: string): MatchSummaryOutput | null {
    const row = getDb()
      .prepare(
        'SELECT output_text FROM llm_generations WHERE match_id = ? AND player_puuid = ? ORDER BY created_at DESC LIMIT 1',
      )
      .get(matchId, playerPuuid) as { output_text: string } | undefined;
    if (!row) return null;
    return JSON.parse(row.output_text) as MatchSummaryOutput;
  }

  getPlayerTrends(
    playerPuuid: string,
    limit: number,
  ): {
    matches: Array<{
      matchId: string;
      gameCreation: string;
      win: boolean;
      champion: string;
      scores: CategoryScores;
    }>;
    averages: CategoryScores;
    recurringIssues: Array<{ category: string; count: number }>;
  } {
    const rows = getDb()
      .prepare(
        `SELECT m.match_id, m.game_creation, p.win, p.champion_name,
                ms.farming, ms.vision, ms.fighting, ms.macro, ms.survivability, ms.overall
         FROM match_scores ms
         JOIN matches m ON m.match_id = ms.match_id
         JOIN participants p ON p.match_id = ms.match_id AND p.puuid = ms.player_puuid
         WHERE ms.player_puuid = ?
         ORDER BY m.game_creation DESC
         LIMIT ?`,
      )
      .all(playerPuuid, limit) as Row[];

    const matches = rows.map((r) => ({
      matchId: r['match_id'] as string,
      gameCreation: r['game_creation'] as string,
      win: r['win'] === 1,
      champion: r['champion_name'] as string,
      scores: {
        farming: r['farming'] as number,
        vision: r['vision'] as number,
        fighting: r['fighting'] as number,
        macro: r['macro'] as number,
        survivability: r['survivability'] as number,
        overall: r['overall'] as number,
      },
    }));

    const avg = (key: keyof CategoryScores) =>
      matches.length === 0
        ? 0
        : Math.round(matches.reduce((s, m) => s + m.scores[key], 0) / matches.length);

    const averages: CategoryScores = {
      farming: avg('farming'),
      vision: avg('vision'),
      fighting: avg('fighting'),
      macro: avg('macro'),
      survivability: avg('survivability'),
      overall: avg('overall'),
    };

    const issueRows = getDb()
      .prepare(
        `SELECT category, COUNT(*) as cnt
         FROM insights
         WHERE player_puuid = ?
         GROUP BY category
         ORDER BY cnt DESC
         LIMIT 5`,
      )
      .all(playerPuuid) as { category: string; cnt: number }[];

    return {
      matches,
      averages,
      recurringIssues: issueRows.map((r) => ({ category: r.category, count: r.cnt })),
    };
  }

  getPerMinuteCurves(
    matchId: string,
    playerPuuid: string,
  ): {
    role: string;
    minutes: number[];
    cs: Array<number | null>;
    gold: Array<number | null>;
    xp: Array<number | null>;
    csBaseline: Array<number>;
    goldBaseline: Array<number>;
  } | null {
    const participants = matchRepository.findParticipantsByMatchId(matchId);
    const participant = participants.find((p) => p.puuid === playerPuuid);
    if (!participant) return null;

    const frames = matchRepository.findTimelineFrames(matchId, participant.participantId);
    if (frames.length === 0) return null;

    const role = participant.riotRoleDerived ?? 'UNKNOWN';
    const checkpoints = [0, 5, 10, 14, 20, 25, 30];

    const cs: Array<number | null> = [];
    const gold: Array<number | null> = [];
    const xp: Array<number | null> = [];

    for (const min of checkpoints) {
      const targetMs = min * 60_000;
      const frame = frames.reduce<typeof frames[0] | undefined>((closest, f) => {
        if (!closest) return f;
        return Math.abs(f.timestampMs - targetMs) < Math.abs(closest.timestampMs - targetMs) ? f : closest;
      }, undefined);

      if (!frame || Math.abs(frame.timestampMs - targetMs) > 3 * 60_000) {
        cs.push(null); gold.push(null); xp.push(null);
      } else {
        cs.push((frame.minionsKilled ?? 0) + (frame.jungleMinionsKilled ?? 0));
        gold.push(frame.totalGold ?? null);
        xp.push(frame.xp ?? null);
      }
    }

    return {
      role,
      minutes: checkpoints,
      cs,
      gold,
      xp,
      csBaseline: checkpoints.map((m) => getCsBaseline(role, m)),
      goldBaseline: checkpoints.map((m) => getGoldBaseline(role, m)),
    };
  }

  getPlayerFocusPlan(
    playerPuuid: string,
    limit = 20,
  ): {
    analyzedMatches: number;
    topIssues: Array<{
      category: string;
      title: string;
      count: number;
      matchesAffected: number;
      severity: string;
      action: string;
    }>;
    weeklyGoals: string[];
    heroCategory: { category: string; avgScore: number; label: string } | null;
  } {
    const db = getDb();

    const issueRows = db
      .prepare(
        `SELECT category, title, severity, recommended_action,
                COUNT(*) as cnt,
                COUNT(DISTINCT match_id) as matches_affected
         FROM insights
         WHERE player_puuid = ?
         GROUP BY category, title
         ORDER BY cnt DESC
         LIMIT 5`,
      )
      .all(playerPuuid) as {
        category: string;
        title: string;
        severity: string;
        recommended_action: string | null;
        cnt: number;
        matches_affected: number;
      }[];

    const matchCount = (db
      .prepare(
        `SELECT COUNT(DISTINCT match_id) as n FROM insights WHERE player_puuid = ?`,
      )
      .get(playerPuuid) as { n: number } | undefined)?.n ?? 0;

    // Worst category by average score across last N matches
    const catAvg = db
      .prepare(
        `SELECT AVG(farming) as farming, AVG(vision) as vision,
                AVG(fighting) as fighting, AVG(macro) as macro,
                AVG(survivability) as survivability
         FROM (SELECT farming, vision, fighting, macro, survivability
               FROM match_scores WHERE player_puuid = ?
               ORDER BY match_id DESC LIMIT ?)`,
      )
      .get(playerPuuid, limit) as Record<string, number | null> | undefined;

    const CATEGORY_LABEL_MAP: Record<string, string> = {
      farming: 'Farmeo', vision: 'Visión', fighting: 'Peleas',
      macro: 'Macro', survivability: 'Supervivencia',
    };

    let heroCategory: { category: string; avgScore: number; label: string } | null = null;
    if (catAvg) {
      let worstCat = '';
      let worstScore = Infinity;
      for (const cat of ['farming', 'vision', 'fighting', 'macro', 'survivability']) {
        const val = catAvg[cat];
        if (val != null && val < worstScore) {
          worstScore = val;
          worstCat = cat;
        }
      }
      if (worstCat) {
        heroCategory = { category: worstCat, avgScore: Math.round(worstScore), label: CATEGORY_LABEL_MAP[worstCat] ?? worstCat };
      }
    }

    const topIssues = issueRows.slice(0, 3).map((r) => ({
      category: r.category,
      title: r.title,
      count: r.cnt,
      matchesAffected: r.matches_affected,
      severity: r.severity,
      action: r.recommended_action ?? '',
    }));

    const weeklyGoals = topIssues.map((issue, i) => {
      const prefix = ['En tus próximas partidas', 'Además', 'Por último'][i] ?? 'También';
      return `${prefix}: ${issue.action}`;
    });

    if (weeklyGoals.length === 0) {
      weeklyGoals.push('Analiza más partidas para generar un plan personalizado.');
    }

    return { analyzedMatches: matchCount, topIssues, weeklyGoals, heroCategory };
  }
}

// Heuristic CS baselines per role at each minute checkpoint
const CS_BASELINE: Record<string, Record<number, number>> = {
  TOP:     { 0: 0, 5: 25, 10: 60, 14: 90, 20: 130, 25: 165, 30: 195 },
  JUNGLE:  { 0: 0, 5: 30, 10: 55, 14: 80, 20: 115, 25: 145, 30: 170 },
  MIDDLE:  { 0: 0, 5: 26, 10: 62, 14: 92, 20: 135, 25: 170, 30: 200 },
  BOTTOM:  { 0: 0, 5: 28, 10: 68, 14: 98, 20: 145, 25: 180, 30: 210 },
  UTILITY: { 0: 0, 5:  5, 10: 10, 14: 15, 20:  20, 25:  25, 30:  30 },
  UNKNOWN: { 0: 0, 5: 25, 10: 62, 14: 90, 20: 130, 25: 165, 30: 195 },
};

const GOLD_BASELINE: Record<string, Record<number, number>> = {
  TOP:     { 0: 500, 5: 1800, 10: 3600, 14: 5200, 20: 7500, 25: 9500, 30: 11500 },
  JUNGLE:  { 0: 500, 5: 1900, 10: 3700, 14: 5300, 20: 7600, 25: 9600, 30: 11600 },
  MIDDLE:  { 0: 500, 5: 1850, 10: 3700, 14: 5300, 20: 7700, 25: 9700, 30: 11800 },
  BOTTOM:  { 0: 500, 5: 1900, 10: 3800, 14: 5500, 20: 8000, 25: 10200, 30: 12500 },
  UTILITY: { 0: 500, 5: 1500, 10: 2800, 14: 3900, 20: 5600, 25: 6900, 30:  8200 },
  UNKNOWN: { 0: 500, 5: 1800, 10: 3600, 14: 5200, 20: 7500, 25: 9500, 30: 11500 },
};

function getCsBaseline(role: string, minute: number): number {
  const table = CS_BASELINE[role] ?? CS_BASELINE['UNKNOWN']!;
  const checkpoints = Object.keys(table).map(Number).sort((a, b) => a - b);
  const nearest = checkpoints.reduce((prev, cur) =>
    Math.abs(cur - minute) < Math.abs(prev - minute) ? cur : prev,
  );
  return table[nearest] ?? 0;
}

function getGoldBaseline(role: string, minute: number): number {
  const table = GOLD_BASELINE[role] ?? GOLD_BASELINE['UNKNOWN']!;
  const checkpoints = Object.keys(table).map(Number).sort((a, b) => a - b);
  const nearest = checkpoints.reduce((prev, cur) =>
    Math.abs(cur - minute) < Math.abs(prev - minute) ? cur : prev,
  );
  return table[nearest] ?? 500;
}

function getEffectiveLlmProvider(): string {
  return settingsRepository.get('llm.provider') ?? env.LLM_PROVIDER;
}

function getEffectiveLlmModel(): string {
  return settingsRepository.get('llm.model') ?? env.LLM_MODEL;
}

function buildOrchestrator() {
  const provider = getEffectiveLlmProvider();
  const apiKey = settingsRepository.get('llm.apiKey') ?? env.LLM_API_KEY;
  const model = getEffectiveLlmModel();
  const baseUrl = settingsRepository.get('llm.baseUrl') ?? env.LLM_BASE_URL;

  if (provider === 'mock' || !apiKey) {
    return new DefaultLlmOrchestrator(new MockLlmProvider());
  }

  const BASE_URLS: Record<string, string | undefined> = {
    openrouter: 'https://openrouter.ai/api/v1',
    minimax: 'https://api.minimax.chat/v1',
    openai: undefined,
  };

  // Only OpenAI guarantees response_format: json_object — others rely on prompt instruction
  const useResponseFormat = provider === 'openai';

  const effectiveBaseUrl = baseUrl ?? BASE_URLS[provider];
  const providerConfig: import('@lol-coach/llm').LlmProviderConfig = {
    apiKey,
    model,
    timeoutMs: 30000,
    ...(effectiveBaseUrl ? { baseUrl: effectiveBaseUrl } : {}),
  };

  return new DefaultLlmOrchestrator(
    new OpenAICompatibleProvider(providerConfig, provider, useResponseFormat),
  );
}

function rowToInsight(row: Row): Insight {
  return {
    id: row['id'] as string,
    matchId: row['match_id'] as string,
    playerPuuid: row['player_puuid'] as string,
    category: row['category'] as Insight['category'],
    severity: row['severity'] as Insight['severity'],
    title: row['title'] as string,
    summary: row['summary'] as string,
    explanation: (row['explanation'] as string) ?? null,
    recommendedAction: (row['recommended_action'] as string) ?? null,
    evidenceJson: row['evidence_json'] ? JSON.parse(row['evidence_json'] as string) : {},
    sourceType: row['source_type'] as Insight['sourceType'],
    timestampMsStart: (row['timestamp_ms_start'] as number) ?? null,
    timestampMsEnd: (row['timestamp_ms_end'] as number) ?? null,
    createdAt: row['created_at'] as string,
  };
}

function rowToScores(row: Row): CategoryScores {
  return {
    farming: row['farming'] as number,
    vision: row['vision'] as number,
    fighting: row['fighting'] as number,
    macro: row['macro'] as number,
    survivability: row['survivability'] as number,
    overall: row['overall'] as number,
  };
}
