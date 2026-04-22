import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

const CS_THRESHOLDS_AT_10: Record<string, number> = {
  TOP: 70,
  JUNGLE: 50,
  MIDDLE: 72,
  BOTTOM: 75,
  UTILITY: 20,
  UNKNOWN: 60,
};

export class LowCsByRoleRule implements Rule {
  readonly id = 'low_cs_by_role';

  evaluate(ctx: RuleContext): RuleResult | null {
    const csAt10 = ctx.features.summaryMetrics.csAt10;
    if (csAt10 === null) return null;

    const role = ctx.features.derivedRole;
    const threshold = CS_THRESHOLDS_AT_10[role] ?? 60;

    if (csAt10 >= threshold) return null;

    const deficit = threshold - csAt10;
    const severity = deficit >= 20 ? 'high' : deficit >= 10 ? 'medium' : 'low';

    return {
      triggered: true,
      category: 'farming',
      severity,
      title: 'CS bajo a los 10 minutos',
      summary: `Conseguiste ${csAt10} CS a los 10 min (esperado ≥${threshold} para ${role}).`,
      evidence: { csAt10, threshold, role, deficit },
      recommendedAction: 'Enfócate en last-hitting durante laning phase. Prioriza waves sobre trades que no te matan.',
      confidence: 0.85,
    };
  }
}
