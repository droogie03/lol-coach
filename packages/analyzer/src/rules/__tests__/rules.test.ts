import { describe, it, expect } from 'vitest';
import type { RuleContext } from '@lol-coach/domain';

import { LowCsByRoleRule } from '../farming/low-cs-by-role.rule.js';
import { CsDropMidGameRule } from '../farming/cs-drop-mid-game.rule.js';
import { AvoidableDeathNoVisionRule } from '../vision/avoidable-death-no-vision.rule.js';
import { LowWardingRule } from '../vision/low-warding.rule.js';
import { LowVisionScoreRule } from '../tempo/low-vision-score.rule.js';
import { LowKillParticipationRule } from '../fighting/low-kill-participation.rule.js';
import { LowDamageOutputRule } from '../fighting/low-damage-output.rule.js';
import { NoObjectiveAfterKillRule } from '../macro/no-objective-after-kill.rule.js';
import { SidelaneDangerRule } from '../macro/sidelane-danger.rule.js';
import { ExcessiveIsolatedDeathsRule } from '../survivability/excessive-isolated-deaths.rule.js';
import { EarlyGameDeathsRule } from '../survivability/early-game-deaths.rule.js';
import { LateGameDeathsRule } from '../survivability/late-game-deaths.rule.js';
import { OutnumberedDeathsRule } from '../survivability/outnumbered-deaths.rule.js';
import { RecurringDeathPatternRule } from '../survivability/recurring-death-pattern.rule.js';

// ── helpers ──────────────────────────────────────────────────────────────────

function ctx(overrides: Partial<{
  role: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  csPerMin: number;
  csAt10: number | null;
  csAt15: number | null;
  visionPerMin: number;
  wardsPerMin: number;
  controlWardsPlaced: number;
  killParticipation: number;
  damageShare: number;
  deathsBefore10: number;
  deathsBefore15: number;
  eventSummaries: Array<Record<string, unknown>>;
  temporalMetrics: Record<string, number | null>;
}> = {}): RuleContext {
  const r = overrides;
  return {
    matchId: 'test',
    playerPuuid: 'test-puuid',
    features: {
      matchId: 'test',
      playerPuuid: 'test-puuid',
      derivedRole: r.role ?? 'MIDDLE',
      summaryMetrics: {
        kda: r.kills != null && r.deaths != null ? (r.kills + (0)) / Math.max(r.deaths, 1) : 3,
        killParticipation: r.killParticipation ?? 0.6,
        csPerMin: r.csPerMin ?? 7.0,
        goldPerMin: 450,
        visionPerMin: r.visionPerMin ?? 0.35,
        damageShare: r.damageShare ?? 0.25,
        objectiveParticipation: 1,
        csAt10: r.csAt10 ?? 65,
        csAt15: r.csAt15 ?? 95,
        goldAt14: 5200,
        xpAt10: null,
        deathsBefore10: r.deathsBefore10 ?? 0,
        deathsBefore15: r.deathsBefore15 ?? 0,
        wardsPerMin: r.wardsPerMin ?? 0.3,
        controlWardsPlaced: r.controlWardsPlaced ?? 2,
      },
      temporalMetrics: r.temporalMetrics ?? {},
      eventSummaries: r.eventSummaries ?? [],
    },
    participant: {
      championName: 'Jinx',
      role: r.role ?? 'MIDDLE',
      win: r.win ?? true,
      kills: r.kills ?? 6,
      deaths: r.deaths ?? 2,
      assists: r.assists ?? 4,
    },
  };
}

function death(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: 'death',
    timestampMs: 10 * 60_000,
    minute: 10,
    enemyAssistCount: 0,
    recentWardsNearby: 1,
    positionX: 7400,
    positionY: 7400,
    isLateGame: false,
    assistedBy: [],
    ...overrides,
  };
}

function killOpportunity(converted = false, min = 10): Record<string, unknown> {
  return { type: 'kill_opportunity', timestampMs: min * 60_000, minute: min, converted };
}

// ── Farming ───────────────────────────────────────────────────────────────────

describe('LowCsByRoleRule', () => {
  const rule = new LowCsByRoleRule();

  it('triggers when csAt10 is below threshold for role', () => {
    // BOTTOM threshold = 75 cs at 10min
    const r = rule.evaluate(ctx({ role: 'BOTTOM', csAt10: 50 }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger when csAt10 meets threshold', () => {
    const r = rule.evaluate(ctx({ role: 'BOTTOM', csAt10: 78 }));
    expect(r).toBeNull();
  });

  it('uses lower threshold for UTILITY', () => {
    // UTILITY threshold = 20 cs at 10min
    const r = rule.evaluate(ctx({ role: 'UTILITY', csAt10: 22 }));
    expect(r).toBeNull();
  });
});

describe('CsDropMidGameRule', () => {
  const rule = new CsDropMidGameRule();

  it('triggers when cs drops significantly after minute 10', () => {
    const r = rule.evaluate(ctx({
      csAt10: 80,
      csAt15: 82, // almost no growth in 5 min
      temporalMetrics: { csAt10: 80, csAt15: 82, csAt20: 84, csAt5: 30 },
    }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger with normal cs progression', () => {
    const r = rule.evaluate(ctx({
      csAt10: 65,
      csAt15: 100,
      temporalMetrics: { csAt10: 65, csAt15: 100, csAt20: 140, csAt5: 25 },
    }));
    expect(r).toBeNull();
  });
});

// ── Vision ────────────────────────────────────────────────────────────────────

describe('AvoidableDeathNoVisionRule', () => {
  const rule = new AvoidableDeathNoVisionRule();

  it('triggers when multiple deaths occur without wards', () => {
    const r = rule.evaluate(ctx({
      eventSummaries: [
        death({ recentWardsNearby: 0, minute: 12 }),
        death({ recentWardsNearby: 0, minute: 18 }),
        death({ recentWardsNearby: 0, minute: 22 }),
      ],
    }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger when deaths have ward coverage', () => {
    const r = rule.evaluate(ctx({
      eventSummaries: [
        death({ recentWardsNearby: 2, minute: 12 }),
        death({ recentWardsNearby: 1, minute: 18 }),
      ],
    }));
    expect(r).toBeNull();
  });
});

describe('LowWardingRule', () => {
  const rule = new LowWardingRule();

  it('triggers when wards per min is very low', () => {
    const r = rule.evaluate(ctx({ wardsPerMin: 0.05, role: 'MIDDLE' }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger when warding is acceptable', () => {
    const r = rule.evaluate(ctx({ wardsPerMin: 0.4 }));
    expect(r).toBeNull();
  });
});

describe('LowVisionScoreRule', () => {
  const rule = new LowVisionScoreRule();

  it('triggers when vision per min is very low for non-support', () => {
    const r = rule.evaluate(ctx({ role: 'MIDDLE', visionPerMin: 0.10 }));
    expect(r?.triggered).toBe(true);
  });
});

// ── Fighting ──────────────────────────────────────────────────────────────────

describe('LowKillParticipationRule', () => {
  const rule = new LowKillParticipationRule();

  it('triggers when kill participation is very low', () => {
    const r = rule.evaluate(ctx({ killParticipation: 0.2, role: 'MIDDLE', win: false }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger with good kill participation', () => {
    const r = rule.evaluate(ctx({ killParticipation: 0.7 }));
    expect(r).toBeNull();
  });
});

describe('LowDamageOutputRule', () => {
  const rule = new LowDamageOutputRule();

  it('triggers when damage share is very low for a carry role', () => {
    const r = rule.evaluate(ctx({ role: 'MIDDLE', damageShare: 0.08 }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger for UTILITY with low damage', () => {
    const r = rule.evaluate(ctx({ role: 'UTILITY', damageShare: 0.08 }));
    expect(r).toBeNull();
  });
});

// ── Macro ─────────────────────────────────────────────────────────────────────

describe('NoObjectiveAfterKillRule', () => {
  const rule = new NoObjectiveAfterKillRule();

  it('triggers when 2+ kill opportunities are not converted', () => {
    const r = rule.evaluate(ctx({
      eventSummaries: [
        killOpportunity(false, 8),
        killOpportunity(false, 15),
      ],
    }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger with only one missed conversion', () => {
    const r = rule.evaluate(ctx({ eventSummaries: [killOpportunity(false, 10)] }));
    expect(r).toBeNull();
  });

  it('does not trigger when opportunities are converted', () => {
    const r = rule.evaluate(ctx({
      eventSummaries: [
        killOpportunity(true, 8),
        killOpportunity(true, 15),
      ],
    }));
    expect(r).toBeNull();
  });
});

describe('SidelaneDangerRule', () => {
  const rule = new SidelaneDangerRule();

  it('triggers when deaths occur far from center without wards', () => {
    const r = rule.evaluate(ctx({
      role: 'TOP',
      eventSummaries: [
        death({ positionX: 2000, positionY: 2000, recentWardsNearby: 0, minute: 15 }),
        death({ positionX: 1800, positionY: 1900, recentWardsNearby: 0, minute: 22 }),
      ],
    }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger for JUNGLE role', () => {
    const r = rule.evaluate(ctx({
      role: 'JUNGLE',
      eventSummaries: [
        death({ positionX: 2000, positionY: 2000, recentWardsNearby: 0, minute: 15 }),
        death({ positionX: 1800, positionY: 1900, recentWardsNearby: 0, minute: 22 }),
      ],
    }));
    expect(r).toBeNull();
  });

  it('does not trigger when near center', () => {
    const r = rule.evaluate(ctx({
      role: 'MIDDLE',
      eventSummaries: [
        death({ positionX: 7000, positionY: 7200, recentWardsNearby: 0, minute: 15 }),
        death({ positionX: 7500, positionY: 7400, recentWardsNearby: 0, minute: 22 }),
      ],
    }));
    expect(r).toBeNull();
  });
});

// ── Survivability ─────────────────────────────────────────────────────────────

describe('EarlyGameDeathsRule', () => {
  const rule = new EarlyGameDeathsRule();

  it('triggers with 3+ deaths before minute 10', () => {
    const r = rule.evaluate(ctx({ deathsBefore10: 3 }));
    expect(r?.triggered).toBe(true);
    expect(r?.severity).toBe('high');
  });

  it('does not trigger with 1 death before 10', () => {
    const r = rule.evaluate(ctx({ deathsBefore10: 1 }));
    expect(r).toBeNull();
  });
});

describe('LateGameDeathsRule', () => {
  const rule = new LateGameDeathsRule();

  it('triggers with 2+ late game deaths', () => {
    const r = rule.evaluate(ctx({
      eventSummaries: [
        death({ isLateGame: true, minute: 22 }),
        death({ isLateGame: true, minute: 26 }),
      ],
    }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger with only early deaths', () => {
    const r = rule.evaluate(ctx({
      eventSummaries: [
        death({ isLateGame: false, minute: 8 }),
        death({ isLateGame: false, minute: 12 }),
      ],
    }));
    expect(r).toBeNull();
  });
});

describe('ExcessiveIsolatedDeathsRule', () => {
  const rule = new ExcessiveIsolatedDeathsRule();

  it('triggers when multiple deaths have many assists from enemies', () => {
    const r = rule.evaluate(ctx({
      eventSummaries: [
        death({ assistedBy: [1, 2, 3] }),
        death({ assistedBy: [1, 2, 3] }),
      ],
    }));
    expect(r?.triggered).toBe(true);
  });
});

describe('OutnumberedDeathsRule', () => {
  const rule = new OutnumberedDeathsRule();

  it('triggers when dying 3v1+ multiple times', () => {
    const r = rule.evaluate(ctx({
      eventSummaries: [
        death({ enemyAssistCount: 2 }), // killer + 2 assists = 3v1
        death({ enemyAssistCount: 3 }), // 4v1
      ],
    }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger for solo kills (no enemy assists)', () => {
    const r = rule.evaluate(ctx({
      eventSummaries: [
        death({ enemyAssistCount: 0 }),
        death({ enemyAssistCount: 1 }),
        death({ enemyAssistCount: 0 }),
      ],
    }));
    expect(r).toBeNull();
  });
});

describe('RecurringDeathPatternRule', () => {
  const rule = new RecurringDeathPatternRule();

  it('triggers when 3+ deaths occur within 5 minutes', () => {
    const baseMs = 15 * 60_000;
    const r = rule.evaluate(ctx({
      eventSummaries: [
        death({ timestampMs: baseMs }),
        death({ timestampMs: baseMs + 2 * 60_000 }),
        death({ timestampMs: baseMs + 4 * 60_000 }),
      ],
    }));
    expect(r?.triggered).toBe(true);
  });

  it('does not trigger when deaths are spread out', () => {
    const r = rule.evaluate(ctx({
      eventSummaries: [
        death({ timestampMs: 8 * 60_000 }),
        death({ timestampMs: 18 * 60_000 }),
        death({ timestampMs: 28 * 60_000 }),
      ],
    }));
    expect(r).toBeNull();
  });
});
