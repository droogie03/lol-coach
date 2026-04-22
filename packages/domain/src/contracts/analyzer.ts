import type { InsightCategory, InsightSeverity } from '../enums.js';

export interface DerivedMatchFeatures {
  matchId: string;
  playerPuuid: string;
  summaryMetrics: {
    kda: number;
    killParticipation: number;
    csPerMin: number;
    goldPerMin: number;
    visionPerMin: number;
    damageShare: number;
    objectiveParticipation: number;
    csAt10: number | null;
    csAt15: number | null;
    goldAt14: number | null;
    xpAt10: number | null;
    deathsBefore10: number;
    deathsBefore15: number;
    wardsPerMin: number;
    controlWardsPlaced: number;
  };
  temporalMetrics: Record<string, number | null>;
  eventSummaries: Array<Record<string, unknown>>;
  derivedRole: string;
}

export interface RuleContext {
  matchId: string;
  playerPuuid: string;
  features: DerivedMatchFeatures;
  participant: {
    championName: string;
    role: string;
    win: boolean;
    kills: number;
    deaths: number;
    assists: number;
  };
}

export interface RuleResult {
  triggered: boolean;
  category: InsightCategory;
  severity: InsightSeverity;
  title: string;
  summary: string;
  evidence: Record<string, unknown>;
  recommendedAction?: string;
  timestampMs?: number;
  confidence: number;
}

export interface InsightBundleForLlm {
  matchId: string;
  playerContext: {
    role: string;
    champion: string;
    result: 'win' | 'loss';
  };
  scores: Record<string, number>;
  topInsights: Array<{
    category: string;
    severity: string;
    title: string;
    summary: string;
    recommendedAction?: string;
    evidence: Record<string, unknown>;
  }>;
  historicalPatterns?: Array<{ pattern: string; frequency: number }>;
}
