import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

// Minimum expected damage share per role (of total team damage)
const MIN_DAMAGE_SHARE_BY_ROLE: Record<string, number> = {
  TOP: 0.18,
  JUNGLE: 0.18,
  MIDDLE: 0.22,
  BOTTOM: 0.25,
  UTILITY: 0.08,
  UNKNOWN: 0.18,
};

export class LowDamageOutputRule implements Rule {
  readonly id = 'low_damage_output';

  evaluate(ctx: RuleContext): RuleResult | null {
    const role = ctx.features.derivedRole;
    if (role === 'UTILITY') return null; // support expectation too variable

    const damageShare = ctx.features.summaryMetrics.damageShare;
    const threshold = MIN_DAMAGE_SHARE_BY_ROLE[role] ?? 0.18;

    if (damageShare >= threshold) return null;

    const pct = Math.round(damageShare * 100);
    const severity = damageShare < threshold * 0.6 ? 'high' : 'medium';

    return {
      triggered: true,
      category: 'fighting',
      severity,
      title: 'Daño bajo relativo al equipo',
      summary: `Hiciste el ${pct}% del daño del equipo (esperado ≥${Math.round(threshold * 100)}% para ${role}).`,
      evidence: { damageShare, threshold, role },
      recommendedAction: 'Prioriza entrar a las peleas de forma segura y maximizar tu output de daño antes de morir.',
      confidence: 0.7,
    };
  }
}
