import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

// Minimum expected objective participation by role
const MIN_OBJ_PARTICIPATION: Record<string, number> = {
  TOP:     0.25,
  JUNGLE:  0.50, // jungle should always be at objectives
  MIDDLE:  0.35,
  BOTTOM:  0.35,
  UTILITY: 0.40,
  UNKNOWN: 0.30,
};

export class LowObjectiveParticipationRule implements Rule {
  readonly id = 'low_objective_participation';

  evaluate(ctx: RuleContext): RuleResult | null {
    const { objectiveParticipation } = ctx.features.summaryMetrics;
    if (objectiveParticipation == null) return null;

    const role = ctx.features.derivedRole;
    const threshold = MIN_OBJ_PARTICIPATION[role] ?? 0.30;

    if (objectiveParticipation >= threshold) return null;

    // Avoid noise on short games or stomps
    const pct = Math.round(objectiveParticipation * 100);
    const severity = objectiveParticipation < threshold * 0.5 ? 'high' : 'medium';

    return {
      triggered: true,
      category: 'macro',
      severity,
      title: 'Baja presencia en objetivos',
      summary: `Participaste en solo el ${pct}% de los objetivos (esperado ≥${Math.round(threshold * 100)}% para ${role}).`,
      evidence: { objectiveParticipation, threshold, role },
      recommendedAction: 'Mantente al tanto del temporizador de objetivos y prioriza estar presente en dragon/baron/heraldo.',
      confidence: 0.70,
    };
  }
}
