import { Router, type IRouter } from 'express';
import { z } from 'zod';
import { settingsRepository } from './settings.repository.js';
import { env } from '../../config/env.js';
import { OpenAICompatibleProvider } from '@lol-coach/llm';

export const settingsRouter: IRouter = Router();

const ALLOWED_KEYS = new Set([
  'riot.apiKey',
  'llm.provider',
  'llm.apiKey',
  'llm.model',
  'llm.baseUrl',
  'lcu.lockfilePath',
  'autosync.intervalMinutes',
  'autoanalysis.enabled',
]);

settingsRouter.get('/status', (_req, res) => {
  const hasRiotKey = !!(settingsRepository.get('riot.apiKey') ?? env.RIOT_API_KEY);
  const hasLlmKey  = !!(settingsRepository.get('llm.apiKey')  ?? env.LLM_API_KEY);
  res.json({ hasRiotKey, hasLlmKey });
});

settingsRouter.get('/', (_req, res) => {
  const all = settingsRepository.getAll();
  // mask secrets in response
  const masked: Record<string, string> = {};
  for (const [k, v] of Object.entries(all)) {
    masked[k] = k.endsWith('Key') && v ? '••••••••' : v;
  }
  res.json(masked);
});

settingsRouter.get('/raw', (_req, res) => {
  res.json(settingsRepository.getAll());
});

const updateSchema = z.record(z.string());

settingsRouter.post('/', (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid body' });
    return;
  }
  for (const [key, value] of Object.entries(parsed.data)) {
    if (!ALLOWED_KEYS.has(key)) continue;
    if (value === '') {
      // treat empty string as "clear" — skip persisting blanks to avoid overwriting env
      continue;
    }
    settingsRepository.set(key, value);
  }
  res.json({ ok: true });
});

// ── test endpoints ─────────────────────────────────────────────────────────

settingsRouter.get('/test-riot', async (_req, res) => {
  const apiKey = settingsRepository.get('riot.apiKey') ?? env.RIOT_API_KEY;
  if (!apiKey) {
    res.status(400).json({ ok: false, error: 'No Riot API key configured' });
    return;
  }
  try {
    const r = await fetch('https://euw1.api.riotgames.com/lol/status/v4/platform-data', {
      headers: { 'X-Riot-Token': apiKey },
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) {
      res.json({ ok: true, message: 'Riot API key válida' });
    } else {
      const txt = await r.text();
      res.json({ ok: false, error: `HTTP ${r.status}: ${txt.slice(0, 200)}` });
    }
  } catch (err) {
    res.json({ ok: false, error: String(err) });
  }
});

settingsRouter.get('/test-llm', async (_req, res) => {
  const provider = settingsRepository.get('llm.provider') ?? env.LLM_PROVIDER;
  const apiKey = settingsRepository.get('llm.apiKey') ?? env.LLM_API_KEY;
  const model = settingsRepository.get('llm.model') ?? env.LLM_MODEL ?? 'gpt-4o-mini';
  const baseUrl = settingsRepository.get('llm.baseUrl') ?? env.LLM_BASE_URL;

  if (provider === 'mock') {
    res.json({ ok: true, message: 'Proveedor mock — sin llamada real', provider });
    return;
  }
  if (!apiKey) {
    res.status(400).json({ ok: false, error: 'No LLM API key configured' });
    return;
  }

  const BASE_URLS: Record<string, string | undefined> = {
    openrouter: 'https://openrouter.ai/api/v1',
    minimax: 'https://api.minimax.chat/v1',
  };
  const effectiveBaseUrl = baseUrl ?? BASE_URLS[provider];

  try {
    const llm = new OpenAICompatibleProvider(
      { apiKey, model, timeoutMs: 10000, ...(effectiveBaseUrl ? { baseUrl: effectiveBaseUrl } : {}) },
      provider,
      provider === 'openai',
    );
    await llm.generateStructured(
      { schemaName: 'ping', promptVersion: '1', systemPrompt: 'Respond with JSON {ok:true}', userPayload: 'ping' },
      z.object({ ok: z.boolean() }).passthrough(),
    );
    res.json({ ok: true, message: `LLM responde correctamente (${provider} / ${model})` });
  } catch (err) {
    res.json({ ok: false, error: String(err).slice(0, 300) });
  }
});
