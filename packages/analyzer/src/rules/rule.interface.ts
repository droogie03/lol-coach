import type { RuleContext, RuleResult } from '@lol-coach/domain';

export interface Rule {
  readonly id: string;
  evaluate(ctx: RuleContext): RuleResult | null;
}
