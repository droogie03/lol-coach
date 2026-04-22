import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

export class NoObjectiveAfterKillRule implements Rule {
  readonly id = 'no_objective_after_kill';

  evaluate(ctx: RuleContext): RuleResult | null {
    const missed = ctx.features.eventSummaries.filter(
      (e) => e['type'] === 'kill_opportunity' && e['converted'] === false,
    );

    // Require at least 2 missed conversions to avoid noise — 1 miss can be map-state dependent
    if (missed.length < 2) return null;

    const severity = missed.length >= 5 ? 'high' : missed.length >= 3 ? 'medium' : 'low';
    const firstMiss = missed[0];

    return {
      triggered: true,
      category: 'macro',
      severity,
      title: 'Kills sin conversión a objetivo',
      summary: `En ${missed.length} ocasión/es participaste en un kill pero el equipo no tomó ningún objetivo en los siguientes 90 segundos.`,
      evidence: { missedConversions: missed.length, examples: missed.slice(0, 3) },
      recommendedAction: 'Tras conseguir un pick, di inmediatamente "objetivo" en el chat y mueve al más cercano.',
      ...(firstMiss?.['timestampMs'] !== undefined && { timestampMs: firstMiss['timestampMs'] as number }),
      confidence: 0.7,
    };
  }
}
