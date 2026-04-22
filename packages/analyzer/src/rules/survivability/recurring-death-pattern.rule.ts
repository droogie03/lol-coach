import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

const WINDOW_MINUTES = 5;
const MIN_DEATHS_IN_WINDOW = 3;

export class RecurringDeathPatternRule implements Rule {
  readonly id = 'recurring_death_pattern';

  evaluate(ctx: RuleContext): RuleResult | null {
    const deaths = ctx.features.eventSummaries
      .filter((e) => e['type'] === 'death')
      .map((e) => ({ timestampMs: e['timestampMs'] as number, minute: e['minute'] as number }))
      .sort((a, b) => a.timestampMs - b.timestampMs);

    if (deaths.length < MIN_DEATHS_IN_WINDOW) return null;

    // Find any 5-minute window with 3+ deaths
    const windowMs = WINDOW_MINUTES * 60_000;
    let peakDeaths = 0;
    let peakWindowStart: number | null = null;

    for (let i = 0; i < deaths.length; i++) {
      const windowEnd = (deaths[i]?.timestampMs ?? 0) + windowMs;
      const inWindow = deaths.filter(
        (d) => d.timestampMs >= (deaths[i]?.timestampMs ?? 0) && d.timestampMs < windowEnd,
      );
      if (inWindow.length > peakDeaths) {
        peakDeaths = inWindow.length;
        peakWindowStart = deaths[i]?.timestampMs ?? null;
      }
    }

    if (peakDeaths < MIN_DEATHS_IN_WINDOW) return null;

    const peakMinute = peakWindowStart != null ? Math.floor(peakWindowStart / 60_000) : null;

    return {
      triggered: true,
      category: 'survivability',
      severity: peakDeaths >= 4 ? 'high' : 'medium',
      title: 'Espiral de muertes en una ventana de 5 minutos',
      summary: `Moriste ${peakDeaths} veces en una ventana de 5 minutos${peakMinute != null ? ` (alrededor del minuto ${peakMinute})` : ''}. Una racha de muertes seguidas es señal de que la mente ya no está fría.`,
      evidence: { peakDeaths, peakWindowStartMinute: peakMinute, totalDeaths: deaths.length },
      recommendedAction: 'Tras morir 2 veces seguido, para y respira. Cambia de zona del mapa o juega pasivo hasta recuperar ventaja de gold.',
      ...(peakWindowStart != null && { timestampMs: peakWindowStart }),
      confidence: 0.8,
    };
  }
}
