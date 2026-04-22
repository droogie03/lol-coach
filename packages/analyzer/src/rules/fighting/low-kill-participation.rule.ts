import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

const MIN_KP_BY_ROLE: Record<string, number> = {
  TOP: 0.40,
  JUNGLE: 0.55,
  MIDDLE: 0.50,
  BOTTOM: 0.45,
  UTILITY: 0.50,
  UNKNOWN: 0.45,
};

export class LowKillParticipationRule implements Rule {
  readonly id = 'low_kill_participation';

  evaluate(ctx: RuleContext): RuleResult | null {
    const role = ctx.features.derivedRole;
    const kp = ctx.features.summaryMetrics.killParticipation;
    const threshold = MIN_KP_BY_ROLE[role] ?? 0.45;

    // Only flag if team had meaningful kills (avoid flagging when team had 0 kills)
    const teamHadKills = kp > 0 || ctx.participant.kills + ctx.participant.assists > 0;
    if (!teamHadKills) return null;
    if (kp >= threshold) return null;

    const pct = Math.round(kp * 100);
    const severity = kp < threshold * 0.6 ? 'high' : 'medium';

    return {
      triggered: true,
      category: 'fighting',
      severity,
      title: 'Baja participación en kills del equipo',
      summary: `Participaste en el ${pct}% de los kills de tu equipo (mínimo esperado ${Math.round(threshold * 100)}% para ${role}).`,
      evidence: { killParticipation: kp, threshold, role },
      recommendedAction: 'Junta con tu equipo en peleas de objetivo. Evita farmear side lane cuando hay fights activos.',
      confidence: 0.8,
    };
  }
}
