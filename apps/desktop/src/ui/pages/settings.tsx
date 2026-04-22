import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { ACCENT_THEMES, applyTheme, getCurrentThemeId } from '../../lib/theme';

type Settings = Record<string, string>;
type TestResult = { ok: boolean; message?: string; error?: string };

interface SyncStatus {
  enabled: boolean;
  isSyncing: boolean;
  lastSyncAt: string | null;
  nextSyncAt: string | null;
  lastResult: { synced: number; skipped: number; players: number } | null;
  intervalMinutes: number;
}

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconKey() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z" />
    </svg>
  );
}
function IconCpu() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 3v1.5M4.5 8.25H3m18 0h-1.5M4.5 12H3m18 0h-1.5m-15 3.75H3m18 0h-1.5M8.25 19.5V21M12 3v1.5m0 15V21m3.75-18v1.5m0 15V21m-9-1.5h10.5a2.25 2.25 0 002.25-2.25V6.75a2.25 2.25 0 00-2.25-2.25H6.75A2.25 2.25 0 004.5 6.75v10.5a2.25 2.25 0 002.25 2.25zm.75-12h9v9h-9v-9z" />
    </svg>
  );
}
function IconSync() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
    </svg>
  );
}
function IconPalette() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.098 19.902a3.75 3.75 0 005.304 0l6.401-6.402M6.75 21A3.75 3.75 0 013 17.25V4.125C3 3.504 3.504 3 4.125 3h5.25c.621 0 1.125.504 1.125 1.125v4.072M6.75 21a3.75 3.75 0 003.75-3.75V8.197M6.75 21h13.125c.621 0 1.125-.504 1.125-1.125v-5.25c0-.621-.504-1.125-1.125-1.125h-4.072M10.5 8.197l2.88-2.88c.438-.439 1.15-.439 1.59 0l3.712 3.713c.44.44.44 1.152 0 1.59l-2.879 2.88M6.75 17.25h.008v.008H6.75v-.008z" />
    </svg>
  );
}
function IconGamepad() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.25 6.087c0-.355.186-.676.401-.959.221-.29.349-.634.349-1.003 0-1.036-1.007-1.875-2.25-1.875s-2.25.84-2.25 1.875c0 .369.128.713.349 1.003.215.283.401.604.401.959v0a.64.64 0 01-.657.643 48.39 48.39 0 01-4.163-.3C3.373 5.96 2.25 4.977 2.25 3.75v-.25m0 17.25h19.5M12 14.25V9m0 5.25a2.25 2.25 0 104.5 0 2.25 2.25 0 00-4.5 0z" />
    </svg>
  );
}

// ─── Settings page ────────────────────────────────────────────────────────────

export function SettingsPage() {
  const [riotKey, setRiotKey] = useState('');
  const [llmProvider, setLlmProvider] = useState('mock');
  const [llmKey, setLlmKey] = useState('');
  const [llmModel, setLlmModel] = useState('');
  const [llmBaseUrl, setLlmBaseUrl] = useState('');
  const [lcuLockfilePath, setLcuLockfilePath] = useState('');
  const [syncInterval, setSyncInterval] = useState('15');
  const [autoAnalysis, setAutoAnalysis] = useState(true);
  const [saved, setSaved] = useState(false);
  const [riotTest, setRiotTest] = useState<TestResult | null>(null);
  const [llmTest, setLlmTest] = useState<TestResult | null>(null);
  const [activeTheme, setActiveTheme] = useState(getCurrentThemeId);

  const { data: current } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<Settings>('/settings/raw'),
  });

  const { data: syncStatus } = useQuery({
    queryKey: ['sync-status'],
    queryFn: () => api.get<SyncStatus>('/sync/status'),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (!current) return;
    if (current['riot.apiKey']) setRiotKey(current['riot.apiKey']);
    if (current['llm.provider']) setLlmProvider(current['llm.provider']);
    if (current['llm.model']) setLlmModel(current['llm.model']);
    if (current['llm.baseUrl']) setLlmBaseUrl(current['llm.baseUrl']);
    if (current['lcu.lockfilePath']) setLcuLockfilePath(current['lcu.lockfilePath']);
    if (current['autosync.intervalMinutes']) setSyncInterval(current['autosync.intervalMinutes']);
    if (current['autoanalysis.enabled'] !== undefined) setAutoAnalysis(current['autoanalysis.enabled'] !== 'false');
  }, [current]);

  const save = useMutation({
    mutationFn: () =>
      api.post('/settings', {
        'riot.apiKey': riotKey,
        'llm.provider': llmProvider,
        'llm.apiKey': llmKey,
        'llm.model': llmModel,
        'llm.baseUrl': llmBaseUrl,
        'lcu.lockfilePath': lcuLockfilePath,
        'autosync.intervalMinutes': syncInterval,
        'autoanalysis.enabled': String(autoAnalysis),
      }),
    onSuccess: () => { setSaved(true); setTimeout(() => setSaved(false), 2000); },
  });

  const testRiot = useMutation({
    mutationFn: () => api.get<TestResult>('/settings/test-riot'),
    onSuccess: (r) => setRiotTest(r),
    onError: (e) => setRiotTest({ ok: false, error: String(e) }),
  });

  const testLlm = useMutation({
    mutationFn: () => api.get<TestResult>('/settings/test-llm'),
    onSuccess: (r) => setLlmTest(r),
    onError: (e) => setLlmTest({ ok: false, error: String(e) }),
  });

  function handleThemeChange(id: string) {
    setActiveTheme(id);
    applyTheme(id);
  }

  return (
    <div className="space-y-5 max-w-xl">
      <h1 className="text-2xl font-bold">Ajustes</h1>

      {/* Sync status banner */}
      {syncStatus && (
        <div className="rounded-xl border border-border bg-surface px-4 py-3 text-xs text-text-muted flex items-center gap-3">
          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
            syncStatus.isSyncing ? 'bg-yellow-400 animate-pulse' : syncStatus.enabled ? 'bg-green-500' : 'bg-gray-500'
          }`} />
          <div>
            <span className="font-medium text-text">
              {syncStatus.isSyncing ? 'Sincronizando...' : 'Auto-sync activo'}
            </span>
            {syncStatus.lastSyncAt && (
              <span className="ml-2">
                Última: {new Date(syncStatus.lastSyncAt).toLocaleTimeString()}
                {syncStatus.lastResult && ` · +${syncStatus.lastResult.synced} partidas`}
              </span>
            )}
            {syncStatus.nextSyncAt && !syncStatus.isSyncing && (
              <span className="ml-2">· Próxima: {new Date(syncStatus.nextSyncAt).toLocaleTimeString()}</span>
            )}
          </div>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">

        {/* ── Riot API ───────────────────────────────────────────────────── */}
        <Section icon={<IconKey />} title="Riot API" description="Clave de acceso a la API de Riot Games">
          <div className="space-y-3">
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <Field label="API Key" type="password" value={riotKey} onChange={setRiotKey} placeholder="RGAPI-..." />
              </div>
              <button
                type="button"
                onClick={() => { setRiotTest(null); testRiot.mutate(); }}
                disabled={testRiot.isPending}
                className="px-3 py-2 bg-surface-2 border border-border rounded text-xs hover:border-accent disabled:opacity-50 whitespace-nowrap"
              >
                {testRiot.isPending ? '...' : 'Probar'}
              </button>
            </div>
            {riotTest && (
              <p className={`text-xs ${riotTest.ok ? 'text-green-400' : 'text-red-400'}`}>
                {riotTest.ok ? `✓ ${riotTest.message}` : `✗ ${riotTest.error}`}
              </p>
            )}
          </div>
        </Section>

        {/* ── LLM ───────────────────────────────────────────────────────── */}
        <Section icon={<IconCpu />} title="Análisis con IA" description="Proveedor de lenguaje para el coaching personalizado">
          <div className="space-y-3">
            <div>
              <label className="block text-sm mb-1 text-text-muted">Proveedor</label>
              <select
                value={llmProvider}
                onChange={(e) => setLlmProvider(e.target.value)}
                className="w-full bg-surface-2 border border-border rounded px-3 py-2 text-sm focus:outline-none focus:border-accent"
              >
                <option value="mock">Mock (sin IA — gratis)</option>
                <option value="openrouter">OpenRouter (recomendado)</option>
                <option value="openai">OpenAI</option>
                <option value="minimax">MiniMax</option>
              </select>
            </div>
            {llmProvider === 'openrouter' && (
              <div className="rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-xs text-text-muted space-y-1">
                <p className="font-medium text-text">Modelos recomendados:</p>
                <p><code className="text-accent">google/gemini-2.0-flash-lite:free</code> — gratis, rápido</p>
                <p><code className="text-accent">anthropic/claude-haiku-4-5</code> — mejor calidad</p>
                <p><code className="text-accent">openai/gpt-4o-mini</code> — equilibrado</p>
                <p className="pt-1">Obtén tu clave en <span className="text-accent">openrouter.ai/keys</span></p>
              </div>
            )}
            {llmProvider !== 'mock' && (
              <>
                <Field label="API Key" type="password" value={llmKey} onChange={setLlmKey}
                  placeholder="sk-or-v1-... (OpenRouter) / sk-... (OpenAI)"
                  hint="Deja vacío para mantener la clave guardada" />
                <Field label="Modelo" value={llmModel} onChange={setLlmModel}
                  placeholder={llmProvider === 'openrouter' ? 'google/gemini-2.0-flash-lite:free' : 'gpt-4o-mini'} />
                {llmProvider !== 'openai' && (
                  <Field label="Base URL" value={llmBaseUrl} onChange={setLlmBaseUrl}
                    placeholder={llmProvider === 'openrouter' ? 'https://openrouter.ai/api/v1 (auto)' : 'https://...'}
                    hint="Déjalo vacío para usar la URL por defecto" />
                )}
              </>
            )}
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => { setLlmTest(null); testLlm.mutate(); }}
                disabled={testLlm.isPending}
                className="px-3 py-1.5 bg-surface-2 border border-border rounded text-xs hover:border-accent disabled:opacity-50">
                {testLlm.isPending ? 'Probando...' : 'Probar conexión LLM'}
              </button>
            </div>
            {llmTest && (
              <p className={`text-xs ${llmTest.ok ? 'text-green-400' : 'text-red-400'}`}>
                {llmTest.ok ? `✓ ${llmTest.message}` : `✗ ${llmTest.error}`}
              </p>
            )}
          </div>
        </Section>

        {/* ── Auto-sync ─────────────────────────────────────────────────── */}
        <Section icon={<IconSync />} title="Sincronización" description="Control del auto-sync automático de partidas">
          <div className="space-y-4">
            <div>
              <label className="block text-sm mb-1 text-text-muted">Intervalo de sync</label>
              <div className="flex gap-1 flex-wrap">
                {[
                  { v: '5',  label: '5 min' },
                  { v: '10', label: '10 min' },
                  { v: '15', label: '15 min' },
                  { v: '30', label: '30 min' },
                  { v: '60', label: '1 hora' },
                ].map(({ v, label }) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setSyncInterval(v)}
                    className={`px-3 py-1.5 rounded text-sm border transition-colors ${
                      syncInterval === v ? 'bg-accent text-black font-medium border-accent' : 'border-border text-text-muted hover:border-accent/50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-text-muted text-xs mt-1.5">Sincroniza las últimas 5 partidas de cada cuenta registrada.</p>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-border">
              <div>
                <p className="text-sm font-medium">Auto-análisis</p>
                <p className="text-text-muted text-xs mt-0.5">Analiza automáticamente partidas nuevas tras cada sync</p>
              </div>
              <button
                type="button"
                onClick={() => setAutoAnalysis((v) => !v)}
                className={`relative w-10 h-5 rounded-full transition-colors ${autoAnalysis ? 'bg-accent' : 'bg-surface-2 border border-border'}`}
              >
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${autoAnalysis ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </button>
            </div>
          </div>
        </Section>

        {/* ── Apariencia ────────────────────────────────────────────────── */}
        <Section icon={<IconPalette />} title="Apariencia" description="Personaliza el color de acento de la interfaz">
          <div>
            <p className="text-sm text-text-muted mb-3">Color de acento</p>
            <div className="flex gap-2 flex-wrap">
              {ACCENT_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => handleThemeChange(theme.id)}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-all ${
                    activeTheme === theme.id
                      ? 'border-white/40 bg-surface-2 scale-105'
                      : 'border-border hover:border-white/20'
                  }`}
                >
                  <div
                    className="w-7 h-7 rounded-full shadow-lg"
                    style={{ backgroundColor: theme.color, boxShadow: activeTheme === theme.id ? `0 0 12px ${theme.color}80` : 'none' }}
                  />
                  <span className="text-xs text-text-muted">{theme.label}</span>
                </button>
              ))}
            </div>
          </div>
        </Section>

        {/* ── League Client ─────────────────────────────────────────────── */}
        <Section icon={<IconGamepad />} title="League Client" description="Integración opcional con el cliente local">
          <Field
            label="Ruta del lockfile"
            value={lcuLockfilePath}
            onChange={setLcuLockfilePath}
            placeholder="C:\Riot Games\League of Legends\lockfile"
            hint="Solo necesario si el cliente no se detecta automáticamente"
          />
        </Section>

        {save.isError && <p className="text-error text-sm">{String(save.error)}</p>}

        <button
          type="submit"
          disabled={save.isPending}
          className="bg-accent text-black px-6 py-2.5 rounded-lg font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
        >
          {save.isPending ? 'Guardando...' : saved ? '✓ Guardado' : 'Guardar cambios'}
        </button>
      </form>
    </div>
  );
}

// ─── Shared sub-components ────────────────────────────────────────────────────

function Section({ icon, title, description, children }: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-surface rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
        <span className="text-accent">{icon}</span>
        <div>
          <h2 className="font-semibold text-sm">{title}</h2>
          <p className="text-text-muted text-xs mt-0.5">{description}</p>
        </div>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder, type = 'text', hint }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  hint?: string;
}) {
  return (
    <div>
      <label className="block text-xs text-text-muted mb-1.5">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent transition-colors"
      />
      {hint && <p className="text-text-muted text-xs mt-1">{hint}</p>}
    </div>
  );
}
