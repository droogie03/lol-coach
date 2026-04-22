import type { InsightBundleForLlm } from '@lol-coach/domain';
import type { z } from 'zod';

export interface LlmProviderConfig {
  apiKey: string;
  model: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxTokens?: number;
}

export interface GenerateInput<TPayload> {
  schemaName: string;
  promptVersion: string;
  systemPrompt: string;
  userPayload: TPayload;
}

export interface LlmProvider {
  readonly name: string;
  generateStructured<TOutput>(
    input: GenerateInput<unknown>,
    schema: z.ZodType<TOutput>,
  ): Promise<TOutput>;
}

export interface MatchSummaryOutput {
  matchSummary: string;
  topMistakes: Array<{
    title: string;
    whyItMatters: string;
    action: string;
  }>;
  topStrengths: Array<{
    title: string;
    whyItMatters: string;
  }>;
  nextGameFocus: string[];
}
