import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

// Vision score per minute baseline by role
const MIN_VISION_SCORE_PER_MIN: Record<string, number> = {
  TOP: 0.7,
  JUNGLE: 0.9,
  MIDDLE: 0.8,
  BOTTOM: 0.7,
  UTILITY: 1.5,
  UNKNOWN: 0.7,
};

export class LowVisionScoreRule implements Rule {
  readonly id = 'low_vision_score';

  evaluate(ctx: RuleContext): RuleResult | null {
    const role = ctx.features.derivedRole;
    const visionPerMin = ctx.features.summaryMetrics.visionPerMin;
    const threshold = MIN_VISION_SCORE_PER_MIN[role] ?? 0.7;

    if (visionPerMin >= threshold) return null;

    const severity = visionPerMin < threshold * 0.5 ? 'high' : 'medium';

    return {
      triggered: true,
      category: 'vision',
      severity,
      title: 'Vision score bajo para tu rol',
      summary: `Tu vision score fue ${visionPerMin.toFixed(2)}/min (esperado ≥${threshold} para ${role}).`,
      evidence: { visionPerMin, threshold, role },
      recommendedAction: 'Usa tu trinket activamente. Para support: prioriza visión en objetivos próximos.',
      confidence: 0.8,
    };
  }
}
