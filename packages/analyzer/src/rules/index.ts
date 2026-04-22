import type { Rule } from './rule.interface.js';

// Farming
import { LowCsByRoleRule } from './farming/low-cs-by-role.rule.js';
import { CsDropMidGameRule } from './farming/cs-drop-mid-game.rule.js';

// Vision
import { AvoidableDeathNoVisionRule } from './vision/avoidable-death-no-vision.rule.js';
import { LowWardingRule } from './vision/low-warding.rule.js';
import { LowControlWardRule } from './vision/low-control-ward.rule.js';
import { LowVisionScoreRule } from './tempo/low-vision-score.rule.js';

// Fighting
import { LowKillParticipationRule } from './fighting/low-kill-participation.rule.js';
import { LowDamageOutputRule } from './fighting/low-damage-output.rule.js';

// Macro
import { NoObjectiveAfterKillRule } from './macro/no-objective-after-kill.rule.js';
import { SidelaneDangerRule } from './macro/sidelane-danger.rule.js';
import { LowEarlyGoldRule } from './macro/low-early-gold.rule.js';
import { LowObjectiveParticipationRule } from './macro/low-objective-participation.rule.js';
import { LowXpAt10Rule } from './macro/low-xp-at-10.rule.js';

// Survivability
import { ExcessiveIsolatedDeathsRule } from './survivability/excessive-isolated-deaths.rule.js';
import { EarlyGameDeathsRule } from './survivability/early-game-deaths.rule.js';
import { LateGameDeathsRule } from './survivability/late-game-deaths.rule.js';
import { OutnumberedDeathsRule } from './survivability/outnumbered-deaths.rule.js';
import { RecurringDeathPatternRule } from './survivability/recurring-death-pattern.rule.js';

export function buildDefaultRuleset(): Rule[] {
  return [
    // farming
    new LowCsByRoleRule(),
    new CsDropMidGameRule(),
    // vision
    new AvoidableDeathNoVisionRule(),
    new LowWardingRule(),
    new LowControlWardRule(),
    new LowVisionScoreRule(),
    // fighting
    new LowKillParticipationRule(),
    new LowDamageOutputRule(),
    // macro
    new NoObjectiveAfterKillRule(),
    new SidelaneDangerRule(),
    new LowEarlyGoldRule(),
    new LowObjectiveParticipationRule(),
    new LowXpAt10Rule(),
    // survivability
    new ExcessiveIsolatedDeathsRule(),
    new EarlyGameDeathsRule(),
    new LateGameDeathsRule(),
    new OutnumberedDeathsRule(),
    new RecurringDeathPatternRule(),
  ];
}

// ARAM / URF queue IDs where lane farming rules don't apply
export const NON_SUMMONERS_RIFT_QUEUES = new Set([450, 900, 1010, 1400, 1900]);

/** Reduced ruleset for ARAM/URF — skips farming, sidelane and objective rules */
export function buildAramRuleset(): Rule[] {
  return [
    // vision still matters in ARAM
    new AvoidableDeathNoVisionRule(),
    new LowVisionScoreRule(),
    // fighting
    new LowKillParticipationRule(),
    new LowDamageOutputRule(),
    // survivability
    new ExcessiveIsolatedDeathsRule(),
    new EarlyGameDeathsRule(),
    new LateGameDeathsRule(),
    new OutnumberedDeathsRule(),
    new RecurringDeathPatternRule(),
  ];
}

export type { Rule };
export { LowCsByRoleRule } from './farming/low-cs-by-role.rule.js';
export { CsDropMidGameRule } from './farming/cs-drop-mid-game.rule.js';
export { AvoidableDeathNoVisionRule } from './vision/avoidable-death-no-vision.rule.js';
export { LowWardingRule } from './vision/low-warding.rule.js';
export { LowControlWardRule } from './vision/low-control-ward.rule.js';
export { LowVisionScoreRule } from './tempo/low-vision-score.rule.js';
export { LowKillParticipationRule } from './fighting/low-kill-participation.rule.js';
export { LowDamageOutputRule } from './fighting/low-damage-output.rule.js';
export { NoObjectiveAfterKillRule } from './macro/no-objective-after-kill.rule.js';
export { ExcessiveIsolatedDeathsRule } from './survivability/excessive-isolated-deaths.rule.js';
export { EarlyGameDeathsRule } from './survivability/early-game-deaths.rule.js';
export { LateGameDeathsRule } from './survivability/late-game-deaths.rule.js';
export { OutnumberedDeathsRule } from './survivability/outnumbered-deaths.rule.js';
export { RecurringDeathPatternRule } from './survivability/recurring-death-pattern.rule.js';
export { SidelaneDangerRule } from './macro/sidelane-danger.rule.js';
export { LowEarlyGoldRule } from './macro/low-early-gold.rule.js';
export { LowObjectiveParticipationRule } from './macro/low-objective-participation.rule.js';
export { LowXpAt10Rule } from './macro/low-xp-at-10.rule.js';
