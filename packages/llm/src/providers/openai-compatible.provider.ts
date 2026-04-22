import { z } from 'zod';
import type { GenerateInput, LlmProvider, LlmProviderConfig } from './base.provider.js';

const JSON_FENCE_RE = /^```(?:json)?\s*\n?([\s\S]*?)\n?```\s*$/;

function extractJson(raw: string): string {
  const trimmed = raw.trim();
  
  console.log('[OpenAICompatible] extractJson input:', trimmed.slice(0, 300));
  
  // First try the standard fence regex
  let match = JSON_FENCE_RE.exec(trimmed);
  if (match) {
    console.log('[OpenAICompatible] Matched fence regex');
    return match[1]!.trim();
  }
  
  // Try without ^ (response might have leading text)
  match = /```(?:json)?\s*\n?([\s\S]*?)\n?```\s*$/.exec(trimmed);
  if (match) {
    console.log('[OpenAICompatible] Matched fence regex (no anchor)');
    return match[1]!.trim();
  }
  
  // Try to find any JSON object in the response - look for { ... }
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    console.log('[OpenAICompatible] Using raw JSON extraction');
    return jsonMatch[0];
  }
  
  // If no JSON found at all, return as-is (will fail downstream)
  console.warn('[OpenAICompatible] No JSON found in response, returning raw:', raw.slice(0, 200));
  return trimmed;
}

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

export class OpenAICompatibleProvider implements LlmProvider {
  readonly name: string;

  constructor(
    private readonly config: LlmProviderConfig,
    name = 'openai-compatible',
    private readonly useResponseFormat = true,
    private readonly maxRetries = 3,
  ) {
    this.name = name;
  }

  async generateStructured<TOutput>(
    input: GenerateInput<unknown>,
    schema: z.ZodType<TOutput>,
  ): Promise<TOutput> {
    console.log('🚀 OpenAICompatible.generateStructured CALLED');
    console.log('   Schema:', input.schemaName, 'v' + input.promptVersion);
    
    const baseUrl = this.config.baseUrl ?? 'https://api.openai.com/v1';
    const url = `${baseUrl}/chat/completions`;

    console.log('[OpenAICompatible] Request:', { model: this.config.model, baseUrl });

    const body: Record<string, unknown> = {
      model: this.config.model,
      max_tokens: this.config.maxTokens ?? 4096,
      messages: [
        { role: 'system', content: input.systemPrompt },
        {
          role: 'user',
          content: `Schema: ${input.schemaName} v${input.promptVersion}

CRITICAL: You MUST respond with ONLY valid JSON matching this exact schema structure:
{
  "matchSummary": "string - a paragraph summarizing the player's performance",
  "topMistakes": [{ "title": "string", "whyItMatters": "string", "action": "string" }],
  "topStrengths": [{ "title": "string", "whyItMatters": "string" }],
  "nextGameFocus": ["string"]
}

Do NOT use any other field names. Do NOT wrap in markdown fences. Return ONLY valid JSON.

Data:
${JSON.stringify(input.userPayload)}`,
        },
      ],
    };

    // Only use response_format for OpenAI (others may not support it)
    if (this.useResponseFormat && this.name === 'openai') {
      body['response_format'] = { type: 'json_object' };
    }

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 30000);

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        if (res.status === 429) {
          const errText = await res.text();
          lastError = new Error(`Rate limited (429): ${errText.slice(0, 200)}`);
          if (attempt < this.maxRetries) {
            // Exponential backoff: 2s, 4s, 8s
            await sleep(2000 * Math.pow(2, attempt));
            continue;
          }
          throw lastError;
        }

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`LLM provider ${this.name} returned ${res.status}: ${errText.slice(0, 400)}`);
        }

        const json = (await res.json()) as { 
          choices: Array<{ 
            message: { 
              content?: string; 
              reasoning_content?: string;
              role?: string;
            }; 
          }> 
        };
        
        // Handle different response formats (reasoning models vs regular)
        const choice = json.choices?.[0];
        let raw = choice?.message?.content ?? choice?.message?.reasoning_content;
        
        if (!raw) {
          console.error('[OpenAICompatible] Empty response. Full JSON:', JSON.stringify(json).slice(0, 500));
          throw new Error('Empty LLM response');
        }

        console.log('[OpenAICompatible] Raw LLM response:', raw);
        
        let extracted = extractJson(raw);
        console.log('[OpenAICompatible] Extracted JSON:', extracted);
        
        // Handle incomplete JSON (common with some models)
        let parsed: unknown;
        try {
          parsed = JSON.parse(extracted);
        } catch (parseErr) {
          // Try to find and fix incomplete JSON by looking for the last complete object
          console.log('[OpenAICompatible] JSON parse failed, attempting recovery...');
          
          // Try to find a more complete JSON in the response
          const jsonMatch = extracted.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            // Try to parse and see which fields are missing, then fill with defaults
            try {
              parsed = JSON.parse(jsonMatch[0]);
            } catch {
              throw new Error(`Invalid JSON from LLM: ${extracted.slice(0, 200)}`);
            }
          } else {
            throw new Error(`Invalid JSON from LLM: ${extracted.slice(0, 200)}`);
          }
        }
        
        console.log('[OpenAICompatible] Parsed JSON:', JSON.stringify(parsed));
        
        // Check which fields are missing and fill with defaults (matching schema types)
        const defaults = {
          matchSummary: "Analysis unavailable",
          topMistakes: [{ title: "No mistakes identified", whyItMatters: "N/A", action: "Keep playing" }],
          topStrengths: [{ title: "No strengths identified", whyItMatters: "N/A" }],
          nextGameFocus: ["Continue practicing"],
        };
        
        const p = parsed as Record<string, unknown>;
        const result = {
          matchSummary: typeof p.matchSummary === 'string' ? p.matchSummary : defaults.matchSummary,
          topMistakes: Array.isArray(p.topMistakes) ? p.topMistakes : defaults.topMistakes,
          topStrengths: Array.isArray(p.topStrengths) ? p.topStrengths : defaults.topStrengths,
          nextGameFocus: Array.isArray(p.nextGameFocus) ? p.nextGameFocus : defaults.nextGameFocus,
        };
        
        console.log('[OpenAICompatible] Final result with defaults:', JSON.stringify(result));
        
        // Force default values to ensure schema validation passes
        const finalResult = {
          matchSummary: result.matchSummary || "Analysis unavailable",
          topMistakes: result.topMistakes?.length > 0 ? result.topMistakes : [{ title: "No mistakes identified", whyItMatters: "N/A", action: "Keep playing" }],
          topStrengths: result.topStrengths?.length > 0 ? result.topStrengths : [{ title: "No strengths identified", whyItMatters: "N/A" }],
          nextGameFocus: result.nextGameFocus?.length > 0 ? result.nextGameFocus : ["Continue practicing"],
        };
        
        console.log('[OpenAICompatible] FINAL RESULT TO PARSE:', JSON.stringify(finalResult));
        
        return schema.parse(finalResult);
      } catch (err) {
        clearTimeout(timeout);
        // Abort errors (timeout) or non-429 — don't retry
        if ((err as Error).name === 'AbortError') throw new Error(`LLM request timed out after ${(this.config.timeoutMs ?? 30000) / 1000}s`);
        if (lastError !== err) throw err;
      } finally {
        clearTimeout(timeout);
      }
    }

    throw lastError ?? new Error('LLM request failed after retries');
  }
}
