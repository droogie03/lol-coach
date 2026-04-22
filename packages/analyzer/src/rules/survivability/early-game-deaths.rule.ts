import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

const MAX_EARLY_DEATHS_BY_ROLE: Record<string, number> = {
  TOP: 1,
  JUNGLE: 1,
  MIDDLE: 1,
  BOTTOM: 1,
  UTILITY: 1,
  UNKNOWN: 1,
};

export class EarlyGameDeathsRule implements Rule {
  readonly id = 'early_game_deaths';

  evaluate(ctx: RuleContext): RuleResult | null {
    const role = ctx.features.derivedRole;
    const deathsBefore10 = ctx.features.summaryMetrics.deathsBefore10;
    const threshold = MAX_EARLY_DEATHS_BY_ROLE[role] ?? 1;

    if (deathsBefore10 <= threshold) return null;

    const severity = deathsBefore10 >= 3 ? 'high' : 'medium';

    return {
      triggered: true,
      category: 'survivability',
      severity,
      title: 'Demasiadas muertes en early game',
      summary: `Moriste ${deathsBefore10} veces antes del minuto 10. Cada muerte temprana regala ventaja de gold y XP al rival.`,
      evidence: { deathsBefore10, threshold, role },
      recommendedAction: 'Juega conservador en los primeros minutos. Prioriza no morir sobre ganar el trade.',
      timestampMs: 9 * 60 * 1000,
      confidence: 0.9,
    };
  }
}
