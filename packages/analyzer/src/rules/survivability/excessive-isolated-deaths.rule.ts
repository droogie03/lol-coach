import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

export class ExcessiveIsolatedDeathsRule implements Rule {
  readonly id = 'excessive_isolated_deaths';

  evaluate(ctx: RuleContext): RuleResult | null {
    const deathSummaries = ctx.features.eventSummaries.filter((e) => e['type'] === 'death');
    const isolated = deathSummaries.filter((d) => {
      const assistCount = ((d['assistedBy'] as number[]) ?? []).length;
      return assistCount >= 2;
    });

    if (isolated.length < 2) return null;

    return {
      triggered: true,
      category: 'survivability',
      severity: isolated.length >= 4 ? 'high' : 'medium',
      title: 'Muertes en situaciones de desventaja numérica',
      summary: `Moriste ${isolated.length} veces ante múltiples rivales sin apoyo aliado claro.`,
      evidence: { isolatedDeaths: isolated.length, deaths: isolated },
      recommendedAction: 'Evita pelear o avanzar sin información de posición de rivales clave.',
      confidence: 0.7,
    };
  }
}
