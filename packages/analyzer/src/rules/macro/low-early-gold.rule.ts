import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

// Expected gold at 14 minutes by role (rough baseline from high-plat/diamond games)
const GOLD_AT_14_BASELINE: Record<string, number> = {
  TOP:     5000,
  JUNGLE:  4800,
  MIDDLE:  5100,
  BOTTOM:  5200,
  UTILITY: 3600,
  UNKNOWN: 4900,
};

const DEFICIT_THRESHOLD = 0.82; // below 82% of baseline = low

export class LowEarlyGoldRule implements Rule {
  readonly id = 'low_early_gold';

  evaluate(ctx: RuleContext): RuleResult | null {
    const goldAt14 = ctx.features.summaryMetrics.goldAt14;
    if (goldAt14 == null) return null;

    const role = ctx.features.derivedRole;
    const baseline = GOLD_AT_14_BASELINE[role] ?? GOLD_AT_14_BASELINE['UNKNOWN']!;
    const ratio = goldAt14 / baseline;

    if (ratio >= DEFICIT_THRESHOLD) return null;

    const deficit = Math.round(baseline - goldAt14);
    const severity = ratio < 0.70 ? 'high' : 'medium';

    return {
      triggered: true,
      category: 'macro',
      severity,
      title: 'Ventaja de gold perdida en laning',
      summary: `En el minuto 14 tenías ${goldAt14} de gold (${Math.round(ratio * 100)}% del esperado para ${role}). Déficit de ~${deficit} gold.`,
      evidence: { goldAt14, baseline, role, ratio: Math.round(ratio * 100) },
      recommendedAction: 'Prioriza ganar intercambios de CS y hacer trading cuando tengas prioridad de oleada.',
      confidence: 0.75,
    };
  }
}
