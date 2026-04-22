import type { RuleContext, RuleResult } from '@lol-coach/domain';
import type { Rule } from '../rule.interface.js';

// Map center is ~7400,7400 on the standard Summoner's Rift (14820x14881 map)
const MAP_CENTER = 7400;
const SIDELANE_DISTANCE = 4000; // far enough from center to be "in side lane"

function isSideLanePosition(x: number | null | undefined, y: number | null | undefined): boolean {
  if (x == null || y == null) return false;
  return Math.abs(x - MAP_CENTER) > SIDELANE_DISTANCE || Math.abs(y - MAP_CENTER) > SIDELANE_DISTANCE;
}

export class SidelaneDangerRule implements Rule {
  readonly id = 'sidelane_danger';

  evaluate(ctx: RuleContext): RuleResult | null {
    // Not relevant for supports and junglers (they're expected to roam)
    const role = ctx.features.derivedRole;
    if (role === 'UTILITY' || role === 'JUNGLE') return null;

    const deaths = ctx.features.eventSummaries.filter((e) => e['type'] === 'death');

    const sidelaneDangerDeaths = deaths.filter((d) => {
      const inSidelane = isSideLanePosition(
        d['positionX'] as number | null,
        d['positionY'] as number | null,
      );
      const noWards = (d['recentWardsNearby'] as number ?? 0) === 0;
      const isLate = (d['minute'] as number ?? 0) >= 10;
      return inSidelane && noWards && isLate;
    });

    if (sidelaneDangerDeaths.length < 2) return null;

    const severity = sidelaneDangerDeaths.length >= 4 ? 'high' : 'medium';
    const first = sidelaneDangerDeaths[0];

    return {
      triggered: true,
      category: 'macro',
      severity,
      title: 'Muertes en side lane sin visión',
      summary: `Moriste ${sidelaneDangerDeaths.length} veces en posiciones laterales del mapa sin wards recientes. Sin información, avanzar en side lane es apostar tu vida.`,
      evidence: { sidelaneDangerDeaths: sidelaneDangerDeaths.length, examples: sidelaneDangerDeaths.slice(0, 3) },
      recommendedAction: 'Antes de empujar side lane coloca un ward en el arbusto más cercano a la jungla enemiga.',
      ...(first?.['timestampMs'] !== undefined && { timestampMs: first['timestampMs'] as number }),
      confidence: 0.75,
    };
  }
}
