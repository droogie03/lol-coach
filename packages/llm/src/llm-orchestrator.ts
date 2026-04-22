import type { InsightBundleForLlm } from '@lol-coach/domain';
import type { LlmProvider } from './providers/base.provider.js';
import { MATCH_SUMMARY_SYSTEM_PROMPT, buildMatchSummaryPayload } from './prompts/match-summary.prompt.js';
import { matchSummaryOutputSchema, type MatchSummaryOutput } from './schemas/llm-output.schema.js';
import { createHash } from 'crypto';

export interface LlmOrchestrator {
  summarizeMatch(bundle: InsightBundleForLlm): Promise<MatchSummaryOutput>;
}

export class DefaultLlmOrchestrator implements LlmOrchestrator {
  private readonly cache = new Map<string, MatchSummaryOutput>();

  constructor(
    private readonly provider: LlmProvider,
    private readonly cacheEnabled = true,
  ) {}

  async summarizeMatch(bundle: InsightBundleForLlm): Promise<MatchSummaryOutput> {
    const payload = buildMatchSummaryPayload(bundle);
    const cacheKey = createHash('sha256').update(JSON.stringify(payload)).digest('hex');

    if (this.cacheEnabled) {
      const cached = this.cache.get(cacheKey);
      if (cached) return cached;
    }

    const result = await this.provider.generateStructured(
      {
        schemaName: 'match_summary',
        promptVersion: '1',
        systemPrompt: MATCH_SUMMARY_SYSTEM_PROMPT,
        userPayload: payload,
      },
      matchSummaryOutputSchema,
    );

    if (this.cacheEnabled) {
      this.cache.set(cacheKey, result);
    }

    return result;
  }
}
