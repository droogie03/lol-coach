import type { InsightCategory, InsightSeverity, InsightSourceType } from '../enums.js';

export interface Insight {
  id: string;
  matchId: string;
  playerPuuid: string;
  category: InsightCategory;
  severity: InsightSeverity;
  title: string;
  summary: string;
  explanation: string | null;
  recommendedAction: string | null;
  evidenceJson: Record<string, unknown>;
  sourceType: InsightSourceType;
  timestampMsStart: number | null;
  timestampMsEnd: number | null;
  createdAt: string;
}

export interface MatchInsight {
  id: string;
  category: InsightCategory;
  severity: InsightSeverity;
  timestampMs?: number;
  title: string;
  summary: string;
  whyItMatters: string;
  recommendation: string;
  evidence: Record<string, unknown>;
  confidence: number;
}

export interface PostGameReport {
  matchId: string;
  playerPuuid: string;
  overallScore: number;
  categoryScores: {
    farming: number;
    vision: number;
    fighting: number;
    macro: number;
    tempo: number;
  };
  topMistakes: MatchInsight[];
  topStrengths: MatchInsight[];
  benchmarkSummary: {
    csAt10Percentile?: number;
    deathsPre15Percentile?: number;
    visionPercentile?: number;
    objectiveParticipationPercentile?: number;
  };
  coachSummary?: string;
  nextGameFocus: string[];
}

export interface ImprovementPlan {
  id: string;
  playerId: string;
  periodStart: string;
  periodEnd: string;
  focusAreas: string[];
  goals: Array<{ area: string; target: string; current: number }>;
  createdAt: string;
}
