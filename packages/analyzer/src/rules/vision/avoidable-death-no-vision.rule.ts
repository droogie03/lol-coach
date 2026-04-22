import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

const RIVER_DANGER_ZONE_RADIUS = 3000;
const RIVER_POSITIONS = [
  { x: 6200, y: 8600 },
  { x: 8600, y: 6200 },
];

export class AvoidableDeathNoVisionRule implements Rule {
  readonly id = 'avoidable_death_no_vision';

  evaluate(ctx: RuleContext): RuleResult | null {
    const deathSummaries = ctx.features.eventSummaries.filter((e) => e['type'] === 'death');
    const triggered: Array<Record<string, unknown>> = [];

    for (const death of deathSummaries) {
      const recentWards = (death['recentWardsNearby'] as number) ?? 0;
      const px = (death['positionX'] as number) ?? 0;
      const py = (death['positionY'] as number) ?? 0;
      const nearRiver = RIVER_POSITIONS.some(
        (r) => Math.hypot(r.x - px, r.y - py) < RIVER_DANGER_ZONE_RADIUS,
      );

      if (recentWards === 0 && nearRiver) {
        triggered.push(death);
      }
    }

    if (triggered.length === 0) return null;

    const severity = triggered.length >= 3 ? 'high' : triggered.length >= 2 ? 'medium' : 'low';

    return {
      triggered: true,
      category: 'survivability',
      severity,
      title: 'Muertes evitables sin visión en zona de riesgo',
      summary: `Moriste ${triggered.length} vez/veces cerca de river/jungla sin ward reciente.`,
      evidence: { deaths: triggered, count: triggered.length },
      recommendedAction: 'Coloca ward defensivo antes de avanzar o pelear en zonas ciegas.',
      ...(triggered[0]?.['timestampMs'] !== undefined && { timestampMs: triggered[0]['timestampMs'] as number }),
      confidence: 0.75,
    };
  }
}
