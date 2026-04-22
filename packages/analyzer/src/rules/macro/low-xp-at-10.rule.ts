import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

// Expected XP at 10 minutes by role (platinum+ baseline)
const XP_AT_10_BASELINE: Record<string, number> = {
  TOP:     3200,
  JUNGLE:  3000,
  MIDDLE:  3300,
  BOTTOM:  2900,
  UTILITY: 2200,
  UNKNOWN: 3000,
};

const DEFICIT_THRESHOLD = 0.85;

export class LowXpAt10Rule implements Rule {
  readonly id = 'low_xp_at_10';

  evaluate(ctx: RuleContext): RuleResult | null {
    const xpAt10 = ctx.features.summaryMetrics.xpAt10;
    if (xpAt10 == null) return null;

    const role = ctx.features.derivedRole;
    const baseline = XP_AT_10_BASELINE[role] ?? XP_AT_10_BASELINE['UNKNOWN']!;
    const ratio = xpAt10 / baseline;

    if (ratio >= DEFICIT_THRESHOLD) return null;

    const deficit = Math.round(baseline - xpAt10);
    const severity = ratio < 0.72 ? 'high' : 'medium';

    return {
      triggered: true,
      category: 'macro',
      severity,
      title: 'XP bajo en minuto 10',
      summary: `Tenías ${xpAt10} XP a los 10 minutos (${Math.round(ratio * 100)}% del esperado). Déficit de ~${deficit} XP.`,
      evidence: { xpAt10, baseline, role, ratio: Math.round(ratio * 100) },
      recommendedAction: 'Evita perder oleadas y minimiza el tiempo fuera de la línea sin razón clara en los primeros 10 minutos.',
      confidence: 0.72,
    };
  }
}
