import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

// Minimum control wards destroyed (used as proxy for active vision denial)
const MIN_CONTROL_WARDS_BY_ROLE: Record<string, number> = {
  TOP: 3,
  JUNGLE: 4,
  MIDDLE: 4,
  BOTTOM: 3,
  UTILITY: 6,
  UNKNOWN: 3,
};

export class LowControlWardRule implements Rule {
  readonly id = 'low_control_ward';

  evaluate(ctx: RuleContext): RuleResult | null {
    const role = ctx.features.derivedRole;
    const controlWards = ctx.features.summaryMetrics.controlWardsPlaced;
    const threshold = MIN_CONTROL_WARDS_BY_ROLE[role] ?? 3;

    if (controlWards >= threshold) return null;

    const severity = controlWards === 0 ? 'high' : 'medium';

    return {
      triggered: true,
      category: 'vision',
      severity,
      title: 'Escaso uso de control wards',
      summary: `Destruiste ${controlWards} wards enemigos (mínimo esperado ${threshold} para ${role}).`,
      evidence: { controlWards, threshold, role },
      recommendedAction: 'Compra una control ward cada vez que bases. Niega la visión enemiga en objetivos clave.',
      confidence: 0.75,
    };
  }
}
