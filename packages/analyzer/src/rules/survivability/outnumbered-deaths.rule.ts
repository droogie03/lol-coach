import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

// Fires when 3+ enemies participated in the player's kill (clearly outnumbered fight)
const OUTNUMBERED_THRESHOLD = 2; // enemyAssistCount >= 2 means at least 3 enemies total (killer + 2 assists)
const MIN_DEATHS_TO_TRIGGER = 2;

export class OutnumberedDeathsRule implements Rule {
  readonly id = 'outnumbered_deaths';

  evaluate(ctx: RuleContext): RuleResult | null {
    const deaths = ctx.features.eventSummaries.filter((e) => e['type'] === 'death');

    const outnumberedDeaths = deaths.filter(
      (d) => (d['enemyAssistCount'] as number ?? 0) >= OUTNUMBERED_THRESHOLD,
    );

    if (outnumberedDeaths.length < MIN_DEATHS_TO_TRIGGER) return null;

    const severity = outnumberedDeaths.length >= 4 ? 'high' : outnumberedDeaths.length >= 3 ? 'medium' : 'low';
    const first = outnumberedDeaths[0];

    return {
      triggered: true,
      category: 'survivability',
      severity,
      title: 'Peleas en clara inferioridad numérica',
      summary: `Moriste ${outnumberedDeaths.length} veces ante 3 o más rivales. Entrar en esas situaciones sin retaguardia es perder la pelea de inicio.`,
      evidence: {
        outnumberedDeaths: outnumberedDeaths.length,
        avgEnemies: parseFloat(
          (outnumberedDeaths.reduce((s, d) => s + (d['enemyAssistCount'] as number ?? 0) + 1, 0) / outnumberedDeaths.length).toFixed(1)
        ),
        examples: outnumberedDeaths.slice(0, 3),
      },
      recommendedAction: 'Si ves que hay más de 2 rivales, retrocede. La única pelea favorable 1v3 es la que no ocurre.',
      ...(first?.['timestampMs'] !== undefined && { timestampMs: first['timestampMs'] as number }),
      confidence: 0.85,
    };
  }
}
