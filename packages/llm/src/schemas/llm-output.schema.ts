import { z } from 'zod';

export const matchSummaryOutputSchema = z.object({
  matchSummary: z.string(),
  topMistakes: z.array(
    z.object({
      title: z.string(),
      whyItMatters: z.string(),
      action: z.string(),
    }),
  ),
  topStrengths: z.array(
    z.object({
      title: z.string(),
      whyItMatters: z.string(),
    }),
  ),
  nextGameFocus: z.array(z.string()),
});

export type MatchSummaryOutput = z.infer<typeof matchSummaryOutputSchema>;
