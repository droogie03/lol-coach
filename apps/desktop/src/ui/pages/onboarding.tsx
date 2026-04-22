import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import type { PlayerAccount } from '@lol-coach/domain';

const REGIONS = ['EUW', 'NA', 'EUNE', 'KR', 'BR', 'LAN', 'LAS', 'OCE', 'JP', 'TR', 'RU'];

export function OnboardingPage() {
  const navigate = useNavigate();
  const setActivePlayer = useAppStore((s) => s.setActivePlayer);
  const recentAccounts = useAppStore((s) => s.recentAccounts);
  const removeAccount = useAppStore((s) => s.removeAccount);

  // Check if riot key already configured
  const { data: status, isLoading: statusLoading } = useQuery({
    queryKey: ['settings-status'],
    queryFn: () => api.get<{ hasRiotKey: boolean; hasLlmKey: boolean }>('/settings/status'),
    retry: false,
  });

  const needsKey = status ? !status.hasRiotKey : false;

  const [step, setStep] = useState<'key' | 'account'>('key');

  // On first load: skip key step if key already exists
  useEffect(() => {
    if (status?.hasRiotKey) setStep('account');
  }, [status?.hasRiotKey]);

  if (statusLoading || (!status && !statusLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-background">
      <div className="w-full max-w-md space-y-6">

        {/* Hero */}
        <div className="text-center">
          <h1 className="text-4xl font-bold text-accent mb-2">LoL Coach</h1>
          <p className="text-text-muted">Analiza tus partidas y mejora de forma medible.</p>
        </div>

        {/* Step indicator — solo si necesita key */}
        {needsKey && (
          <div className="flex items-center gap-2 justify-center">
            <StepDot n={1} label="API Key" active={step === 'key'} done={step === 'account'} />
            <div className="flex-1 h-px bg-border max-w-12" />
            <StepDot n={2} label="Tu cuenta" active={step === 'account'} done={false} />
          </div>
        )}

        {step === 'key' && (
          <ApiKeyStep onDone={() => setStep('account')} />
        )}

        {step === 'account' && (
          <AccountStep
            recentAccounts={recentAccounts}
            removeAccount={removeAccount}
            onConnected={(player) => { setActivePlayer(player); navigate('/dashboard'); }}
            hasKey={status?.hasRiotKey ?? false}
            onChangeKey={() => setStep('key')}
          />
        )}
      </div>
    </div>
  );
}

// ── Step dot ────────────────────────────────────────────────────────────────

function StepDot({ n, label, active, done }: { n: number; label: string; active: boolean; done: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors
        ${done ? 'bg-green-500 text-white' : active ? 'bg-accent text-black' : 'bg-surface-2 border border-border text-text-muted'}`}>
        {done ? '✓' : n}
      </div>
      <span className={`text-xs ${active ? 'text-text' : 'text-text-muted'}`}>{label}</span>
    </div>
  );
}

// ── Step 1: API Key ──────────────────────────────────────────────────────────

function ApiKeyStep({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState('');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleTest() {
    if (!key.trim()) return;
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      // Save first, then test
      await api.post('/settings', { 'riot.apiKey': key.trim() });
      const res = await api.get<{ ok: boolean; message?: string; error?: string }>('/settings/test-riot');
      setTestResult({ ok: res.ok, msg: res.ok ? (res.message ?? 'Key válida') : (res.error ?? 'Key inválida') });
    } catch (e) {
      setError(String(e));
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveAndContinue() {
    if (!key.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api.post('/settings', { 'riot.apiKey': key.trim() });
      onDone();
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  }

  const canContinue = key.trim().length > 10;

  return (
    <div className="space-y-4">
      <div className="bg-surface rounded-xl p-6 border border-border space-y-4">
        <div>
          <h2 className="font-semibold text-lg mb-1">Conecta tu Riot API Key</h2>
          <p className="text-text-muted text-sm leading-relaxed">
            LoL Coach necesita acceso a la API de Riot para importar tus partidas y datos de clasificatoria.
            Es gratuita y la obtienes en menos de un minuto.
          </p>
        </div>

        {/* How to get the key */}
        <div className="bg-surface-2 rounded-lg p-4 border border-border space-y-2">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">Cómo obtenerla</p>
          <ol className="space-y-1.5 text-sm text-text-muted list-decimal list-inside">
            <li>Entra en <span className="text-accent font-medium">developer.riotgames.com</span></li>
            <li>Inicia sesión con tu cuenta de Riot</li>
            <li>Copia la <strong className="text-text">Development API Key</strong> (válida 24h) o solicita una Production Key</li>
          </ol>
          <p className="text-xs text-text-muted/70 pt-1">
            La Development Key se renueva cada 24h. Para uso continuo, solicita una Production Key en el mismo portal.
          </p>
        </div>

        {/* Input */}
        <div>
          <label className="block text-sm mb-1.5">Tu API Key</label>
          <input
            type="password"
            value={key}
            onChange={(e) => { setKey(e.target.value); setTestResult(null); }}
            placeholder="RGAPI-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
            className="w-full bg-surface-2 border border-border rounded px-3 py-2 text-sm focus:outline-none focus:border-accent font-mono"
            autoComplete="off"
          />
        </div>

        {/* Test result */}
        {testResult && (
          <div className={`rounded-lg px-3 py-2 text-sm flex items-center gap-2 ${testResult.ok ? 'bg-green-500/10 border border-green-500/30 text-green-400' : 'bg-red-500/10 border border-red-500/30 text-red-400'}`}>
            <span>{testResult.ok ? '✓' : '✗'}</span>
            <span>{testResult.msg}</span>
          </div>
        )}

        {error && (
          <p className="text-red-400 text-sm">{error}</p>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleTest}
            disabled={!key.trim() || testing || saving}
            className="px-4 py-2 bg-surface-2 border border-border rounded text-sm hover:border-accent disabled:opacity-50 transition-colors"
          >
            {testing ? 'Probando...' : 'Probar key'}
          </button>
          <button
            type="button"
            onClick={handleSaveAndContinue}
            disabled={!canContinue || saving || testing}
            className="flex-1 bg-accent text-black font-semibold py-2 rounded hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {saving ? 'Guardando...' : 'Guardar y continuar →'}
          </button>
        </div>
      </div>

      <p className="text-center text-xs text-text-muted">
        Tu API Key se guarda localmente y nunca se envía a ningún servidor externo.
      </p>
    </div>
  );
}

// ── Step 2: Account ──────────────────────────────────────────────────────────

function AccountStep({
  recentAccounts,
  removeAccount,
  onConnected,
  hasKey,
  onChangeKey,
}: {
  recentAccounts: PlayerAccount[];
  removeAccount: (puuid: string) => void;
  onConnected: (player: PlayerAccount) => void;
  hasKey: boolean;
  onChangeKey: () => void;
}) {
  const [gameName, setGameName] = useState('');
  const [tagLine, setTagLine] = useState('');
  const [region, setRegion] = useState('EUW');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const player = await api.post<PlayerAccount>('/players/lookup', { gameName, tagLine, region });
      onConnected(player);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al buscar la cuenta');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">

      {/* Key status badge */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${hasKey ? 'bg-green-400' : 'bg-red-400'}`} />
          <span className="text-xs text-text-muted">
            {hasKey ? 'Riot API Key configurada' : 'Sin API Key'}
          </span>
        </div>
        <button onClick={onChangeKey} className="text-xs text-accent hover:underline">
          Cambiar key
        </button>
      </div>

      {/* Recent accounts */}
      {recentAccounts.length > 0 && (
        <div className="bg-surface border border-border rounded-xl p-4">
          <p className="text-xs text-text-muted font-medium mb-3">Cuentas recientes</p>
          <div className="space-y-2">
            {recentAccounts.map((acc) => (
              <div key={acc.puuid} className="flex items-center gap-2">
                <button
                  onClick={() => onConnected(acc)}
                  className="flex-1 flex items-center gap-3 px-3 py-2 bg-surface-2 hover:bg-accent/10 border border-border hover:border-accent/50 rounded-lg transition-colors text-left"
                >
                  <div className="w-8 h-8 rounded bg-accent/20 flex items-center justify-center text-accent font-bold text-sm flex-shrink-0">
                    {acc.riotGameName[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {acc.riotGameName}
                      <span className="text-text-muted font-normal">#{acc.riotTagLine}</span>
                    </p>
                    <p className="text-xs text-text-muted">{acc.region}</p>
                  </div>
                </button>
                <button
                  onClick={() => removeAccount(acc.puuid)}
                  className="p-1.5 text-text-muted hover:text-error transition-colors"
                  title="Eliminar"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Account form */}
      <div className="bg-surface rounded-xl p-6 border border-border">
        <p className="text-sm font-medium mb-4 text-text-muted">
          {recentAccounts.length > 0 ? 'O añade otra cuenta' : 'Conecta tu cuenta de Riot'}
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs text-text-muted mb-1">Nombre</label>
              <input
                value={gameName}
                onChange={(e) => setGameName(e.target.value)}
                placeholder="Nombre"
                required
                className="w-full bg-surface-2 border border-border rounded px-3 py-2 text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div className="w-28">
              <label className="block text-xs text-text-muted mb-1">Tag</label>
              <input
                value={tagLine}
                onChange={(e) => setTagLine(e.target.value)}
                placeholder="EUW"
                required
                className="w-full bg-surface-2 border border-border rounded px-3 py-2 text-sm focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-text-muted mb-1">Región</label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full bg-surface-2 border border-border rounded px-3 py-2 text-sm focus:outline-none focus:border-accent"
            >
              {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>

          {error && <p className="text-error text-sm">{error}</p>}

          <button
            type="submit"
            disabled={loading || !gameName || !tagLine}
            className="w-full bg-accent text-black font-semibold py-2 rounded hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {loading ? 'Buscando...' : 'Conectar cuenta'}
          </button>
        </form>
      </div>
    </div>
  );
}
