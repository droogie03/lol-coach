import type { RuleResult } from '@lol-coach/domain';

export interface CategoryScores {
  farming: number;
  vision: number;
  fighting: number;
  macro: number;
  survivability: number;
  overall: number;
}

export interface ScoreContext {
  kills: number;
  deaths: number;
  assists: number;
  goldEarned: number;
  gameDurationSeconds: number;
  deathsBefore10: number;
  controlWardsPlaced: number;
  win: boolean;
}

// Penalty applied to the category score when a rule triggers
const SEVERITY_PENALTY: Record<string, number> = {
  critical: 22,
  high:     14,
  medium:    7,
  low:       3,
};

// Per-role weights for the overall score
const CATEGORY_WEIGHTS: Record<string, Record<string, number>> = {
  TOP:     { farming: 0.22, vision: 0.15, fighting: 0.22, macro: 0.20, survivability: 0.21 },
  JUNGLE:  { farming: 0.10, vision: 0.18, fighting: 0.20, macro: 0.35, survivability: 0.17 },
  MIDDLE:  { farming: 0.20, vision: 0.14, fighting: 0.28, macro: 0.22, survivability: 0.16 },
  BOTTOM:  { farming: 0.26, vision: 0.13, fighting: 0.28, macro: 0.18, survivability: 0.15 },
  UTILITY: { farming: 0.04, vision: 0.32, fighting: 0.24, macro: 0.20, survivability: 0.20 },
  UNKNOWN: { farming: 0.20, vision: 0.17, fighting: 0.23, macro: 0.22, survivability: 0.18 },
};

// ─── Role baselines ───────────────────────────────────────────────────────────

const CS_TARGET: Record<string, number> = {
  TOP: 7.0, JUNGLE: 5.5, MIDDLE: 7.5, BOTTOM: 8.0, UTILITY: 0.8, UNKNOWN: 7.0,
};

// Raised UTILITY target to 1.20 so an average-active support scores ~65-70, not 100
const VISION_TARGET: Record<string, number> = {
  TOP: 0.30, JUNGLE: 0.40, MIDDLE: 0.30, BOTTOM: 0.28, UTILITY: 1.20, UNKNOWN: 0.30,
};

const DAMAGE_SHARE_TARGET: Record<string, number> = {
  TOP: 0.20, JUNGLE: 0.15, MIDDLE: 0.23, BOTTOM: 0.28, UTILITY: 0.07, UNKNOWN: 0.20,
};

const KP_TARGET: Record<string, number> = {
  TOP: 0.55, JUNGLE: 0.65, MIDDLE: 0.60, BOTTOM: 0.60, UTILITY: 0.65, UNKNOWN: 0.58,
};

const GOLD_TARGET: Record<string, number> = {
  TOP: 380, JUNGLE: 340, MIDDLE: 400, BOTTOM: 450, UTILITY: 270, UNKNOWN: 380,
};

const DEATHS_PER_30: Record<string, number> = {
  TOP: 4.5, JUNGLE: 3.5, MIDDLE: 4.5, BOTTOM: 4.5, UTILITY: 5.0, UNKNOWN: 4.5,
};

// ─── Base score builders ─────────────────────────────────────────────────────

function farmingBase(csPerMin: number, role: string): number {
  if (role === 'UTILITY') {
    // 0 CS is expected and neutral (50). Heavy farming = penalized (taking waves from carries).
    if (csPerMin < 1.5) return 50;
    return clamp(50 - Math.round((csPerMin - 1.5) * 12), 20, 50);
  }
  const target = CS_TARGET[role] ?? 7.0;
  return clamp(Math.round((csPerMin / target) * 75), 20, 100);
}

function visionBase(visionPerMin: number, role: string): number {
  const target = VISION_TARGET[role] ?? 0.30;
  // Use a slightly softer curve: at-target → 72, 130% target → 90, 150%+ → ~95
  const ratio = visionPerMin / target;
  const base = clamp(Math.round(ratio * 72), 15, 95);
  return base;
}

function fightingBase(
  killParticipation: number,
  damageShare: number,
  kda: number,
  role: string,
): number {
  const kpTarget  = KP_TARGET[role]          ?? 0.58;
  const dmgTarget = DAMAGE_SHARE_TARGET[role] ?? 0.20;

  const kpScore  = clamp(Math.round((killParticipation / kpTarget)  * 65), 20, 100);
  const dmgScore = clamp(Math.round((damageShare       / dmgTarget)  * 65), 20, 100);

  // KDA bonus: adds up to +8 for KDA ≥ 4
  const kdaBonus = Math.min(kda / 4, 1) * 8;

  if (role === 'UTILITY') {
    // Supports judged on KP (70%) + small damage contribution (15%) + KDA
    return clamp(Math.round(kpScore * 0.70 + dmgScore * 0.15 + kdaBonus), 20, 100);
  }
  if (role === 'TOP') {
    // Tanks: KP important, damage secondary
    return clamp(Math.round(kpScore * 0.70 + dmgScore * 0.15 + kdaBonus), 20, 100);
  }
  return clamp(Math.round(kpScore * 0.45 + dmgScore * 0.45 + kdaBonus), 20, 100);
}

function macroBase(
  goldPerMin: number,
  killParticipation: number,
  objectiveParticipation: number,
  role: string,
): number {
  const goldTarget = GOLD_TARGET[role] ?? 380;
  const goldScore  = clamp(Math.round((goldPerMin / goldTarget) * 65), 20, 100);

  if (role === 'JUNGLE') {
    const kpScore = clamp(Math.round(killParticipation * 100), 20, 100);
    const objBonus = objectiveParticipation > 0 ? 15 : 0;
    return clamp(Math.round(kpScore * 0.55 + goldScore * 0.30 + objBonus), 20, 100);
  }

  const objBonus = objectiveParticipation > 0 ? 10 : 0;
  return clamp(Math.round(goldScore * 0.75 + killParticipation * 15 + objBonus), 20, 100);
}

function survivabilityBase(
  deaths: number,
  deathsBefore10: number,
  gameDurationMin: number,
  role: string,
): number {
  const expectedPer30 = DEATHS_PER_30[role] ?? 4.5;
  const expected = expectedPer30 * (gameDurationMin / 30);

  let score = 80;
  const excessDeaths = Math.max(0, deaths - expected);
  score -= Math.round(excessDeaths * 10);
  score -= deathsBefore10 * 8;

  return clamp(score, 10, 100);
}

// ─── Main export ─────────────────────────────────────────────────────────────

export function calculateScores(
  triggeredRules: RuleResult[],
  csPerMin: number,
  visionPerMin: number,
  killParticipation: number,
  damageShare: number,
  role = 'UNKNOWN',
  ctx?: ScoreContext,
): CategoryScores {
  const kda = ctx && ctx.deaths === 0
    ? ctx.kills + ctx.assists
    : ctx ? (ctx.kills + ctx.assists) / ctx.deaths : killParticipation * 2;

  const gameDurationMin = ctx ? ctx.gameDurationSeconds / 60 : 30;
  const goldPerMin      = ctx && gameDurationMin > 0 ? ctx.goldEarned / gameDurationMin : 0;
  const deathsBefore10  = ctx?.deathsBefore10 ?? 0;
  const deaths          = ctx?.deaths ?? 0;

  const objectiveParticipation = damageShare > 0 ? 1 : 0;

  const base: Record<string, number> = {
    farming:       farmingBase(csPerMin, role),
    vision:        visionBase(visionPerMin, role),
    fighting:      fightingBase(killParticipation, damageShare, kda, role),
    macro:         macroBase(goldPerMin, killParticipation, objectiveParticipation, role),
    survivability: survivabilityBase(deaths, deathsBefore10, gameDurationMin, role),
  };

  // Apply rule penalties to the relevant category
  for (const rule of triggeredRules) {
    const penalty = SEVERITY_PENALTY[rule.severity] ?? 5;
    base[rule.category] = Math.max(0, (base[rule.category] ?? 50) - penalty);
  }

  const weights = CATEGORY_WEIGHTS[role] ?? CATEGORY_WEIGHTS['UNKNOWN']!;
  let overall = Object.entries(weights).reduce((sum, [cat, w]) => sum + (base[cat] ?? 50) * w, 0);

  // Win/loss adjustment (±6)
  if (ctx?.win !== undefined) overall += ctx.win ? 6 : -6;

  return {
    farming:       Math.round(base['farming']       ?? 50),
    vision:        Math.round(base['vision']        ?? 50),
    fighting:      Math.round(base['fighting']      ?? 50),
    macro:         Math.round(base['macro']         ?? 50),
    survivability: Math.round(base['survivability'] ?? 50),
    overall:       Math.round(clamp(overall, 0, 100)),
  };
}

export function applyWithinGameNormalization(
  scores: Record<string, CategoryScores>,
): void {
  const entries = Object.entries(scores);
  if (entries.length < 2) return;

  entries.sort(([, a], [, b]) => b.overall - a.overall);
  const n = entries.length;

  for (let rank = 0; rank < n; rank++) {
    const [puuid] = entries[rank]!;
    const score = scores[puuid]!;
    // percentile: 1.0 = top, 0.0 = bottom → adjustment ±8
    const percentile = 1 - rank / (n - 1);
    const adjustment = Math.round((percentile - 0.5) * 16);
    score.overall = clamp(score.overall + adjustment, 0, 100);
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}
