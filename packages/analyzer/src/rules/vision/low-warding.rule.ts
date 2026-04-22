import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

const MIN_WARDS_PER_MIN: Record<string, number> = {
  TOP: 0.3,
  JUNGLE: 0.4,
  MIDDLE: 0.35,
  BOTTOM: 0.3,
  UTILITY: 0.8,
  UNKNOWN: 0.3,
};

export class LowWardingRule implements Rule {
  readonly id = 'low_warding';

  evaluate(ctx: RuleContext): RuleResult | null {
    const wardsPerMin = ctx.features.summaryMetrics.wardsPerMin;
    const role = ctx.features.derivedRole;
    const threshold = MIN_WARDS_PER_MIN[role] ?? 0.3;

    if (wardsPerMin >= threshold) return null;

    return {
      triggered: true,
      category: 'vision',
      severity: wardsPerMin < threshold * 0.5 ? 'high' : 'medium',
      title: 'Contribución de visión insuficiente',
      summary: `Colocaste ${wardsPerMin.toFixed(2)} wards/min (mínimo esperado ${threshold} para ${role}).`,
      evidence: { wardsPerMin, threshold, role },
      recommendedAction: 'Usa control wards y coloca trinkets en transiciones de fase.',
      confidence: 0.8,
    };
  }
}
