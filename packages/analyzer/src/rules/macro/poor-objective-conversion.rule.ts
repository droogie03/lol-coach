import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

const OBJECTIVE_WINDOW_MS = 90 * 1000;

export class PoorObjectiveConversionRule implements Rule {
  readonly id = 'poor_objective_conversion';

  evaluate(ctx: RuleContext): RuleResult | null {
    const killEvents = ctx.features.eventSummaries.filter((e) => e['type'] === 'death');

    if (killEvents.length === 0) return null;

    const opportunities: Array<Record<string, unknown>> = [];

    for (const summary of ctx.features.eventSummaries) {
      if (summary['type'] !== 'kill_opportunity') continue;
      opportunities.push(summary);
    }

    if (opportunities.length === 0) return null;

    return {
      triggered: true,
      category: 'macro',
      severity: 'medium',
      title: 'Ventaja local no convertida en objetivo',
      summary: `Tras conseguir picks favorables no se convirtieron en objetivos globales.`,
      evidence: { missedOpportunities: opportunities.length },
      recommendedAction: 'Tras un pick con prioridad, evalúa siempre el objetivo más cercano antes de resetear.',
      confidence: 0.65,
    };
  }
}
