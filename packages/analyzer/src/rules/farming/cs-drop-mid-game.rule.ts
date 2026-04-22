import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

export class CsDropMidGameRule implements Rule {
  readonly id = 'cs_drop_mid_game';

  evaluate(ctx: RuleContext): RuleResult | null {
    const role = ctx.features.derivedRole;
    if (role === 'UTILITY' || role === 'JUNGLE') return null;

    const csAt10 = ctx.features.summaryMetrics.csAt10;
    const csAt20 = ctx.features.temporalMetrics['csAt20'] as number | null;
    if (csAt10 === null || csAt20 === null || csAt10 < 30) return null;

    const rateEarly = csAt10 / 10;
    const rateMid = (csAt20 - csAt10) / 10;

    if (rateMid >= rateEarly * 0.75) return null;

    const drop = Math.round((1 - rateMid / rateEarly) * 100);
    const severity = drop >= 50 ? 'high' : drop >= 30 ? 'medium' : 'low';

    return {
      triggered: true,
      category: 'farming',
      severity,
      title: 'Caída de CS en mid game',
      summary: `Tu ritmo de CS cayó un ${drop}% entre los minutos 10 y 20 (${rateEarly.toFixed(1)}/min → ${rateMid.toFixed(1)}/min).`,
      evidence: { csAt10, csAt20, rateEarly, rateMid, dropPercent: drop, role },
      recommendedAction: 'En mid game, sigue buscando waves libres en side lane entre peleas de equipo.',
      confidence: 0.8,
    };
  }
}
