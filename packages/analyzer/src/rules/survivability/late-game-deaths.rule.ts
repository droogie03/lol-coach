import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

export class LateGameDeathsRule implements Rule {
  readonly id = 'late_game_deaths';

  evaluate(ctx: RuleContext): RuleResult | null {
    const lateDeaths = ctx.features.eventSummaries.filter(
      (e) => e['type'] === 'death' && e['isLateGame'] === true,
    );

    if (lateDeaths.length < 2) return null;

    // Flag if many of them were with multiple enemies (outnumbered)
    const outnumbered = lateDeaths.filter((d) => (d['enemyAssistCount'] as number ?? 0) >= 2);

    const severity = lateDeaths.length >= 4 ? 'high' : 'medium';
    const firstDeath = lateDeaths[0];

    return {
      triggered: true,
      category: 'survivability',
      severity,
      title: 'Muertes evitables en late game',
      summary: `Moriste ${lateDeaths.length} veces después del minuto 20${outnumbered.length > 0 ? `, ${outnumbered.length} de ellas en inferioridad numérica` : ''}.`,
      evidence: { lateDeaths: lateDeaths.length, outnumbered: outnumbered.length },
      recommendedAction: 'En late game cada muerte puede costar el juego. Juega cerca de objetivos y evita flanqueos en solitario.',
      ...(firstDeath?.['timestampMs'] !== undefined && { timestampMs: firstDeath['timestampMs'] as number }),
      confidence: 0.8,
    };
  }
}
