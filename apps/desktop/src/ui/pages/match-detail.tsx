import { useState, useEffect, useRef } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import type { Insight } from '@lol-coach/domain';
import type { ChampionPoolEntry } from '../components/champion-performance-card';
import { ChampionIcon } from '../components/champion-icon';
import { championSplashUrl } from '../../lib/ddragon';
import { ItemsRow } from '../components/items-row';
import { RuneDisplay } from '../components/rune-display';
import { SummonerSpells } from '../components/summoner-spells';
import { Scoreboard, type ScoreboardParticipant } from '../components/scoreboard';
import { MatchMap } from '../components/match-map';

interface BenchmarkEntry {
  metricKey: string;
  label: string;
  playerValue: number;
  p25: number;
  p50: number;
  p75: number;
  percentile: number;
  rating: 'below' | 'average' | 'above' | 'great';
}

interface BenchmarkReport {
  role: string;
  entries: BenchmarkEntry[];
}

interface CurvesData {
  role: string;
  minutes: number[];
  cs: Array<number | null>;
  gold: Array<number | null>;
  xp: Array<number | null>;
  csBaseline: number[];
  goldBaseline: number[];
}

interface MatchSummary {
  matchId: string;
  gameCreation: string;
  gameDurationSeconds: number;
  queueId: number;
  processedStatus: string;
  championName: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  visionScore: number | null;
  goldEarned: number | null;
  items: number[] | null;
  summonerSpells: string[] | null;
  runes: unknown | null;
  scores: CategoryScores | null;
}

const QUEUE_NAMES: Record<number, string> = {
  420: 'Ranked Solo', 440: 'Ranked Flex', 450: 'ARAM', 400: 'Normal Draft', 430: 'Normal Blind',
};

interface CategoryScores {
  farming: number;
  vision: number;
  fighting: number;
  macro: number;
  survivability: number;
  overall: number;
}

interface LlmOutput {
  matchSummary: string;
  topMistakes: Array<{ title: string; whyItMatters: string; action: string }>;
  topStrengths: Array<{ title: string; whyItMatters: string }>;
  nextGameFocus: string[];
}

interface ComparisonEntry {
  category: string;
  matchScore: number;
  avgScore: number;
  delta: number;
}

const SEVERITY_COLOR: Record<string, string> = {
  critical: 'border-red-500 bg-red-500/10',
  high: 'border-orange-500 bg-orange-500/10',
  medium: 'border-yellow-500 bg-yellow-500/10',
  low: 'border-blue-500 bg-blue-500/10',
};

const CATEGORY_LABEL: Record<string, string> = {
  farming: 'Farmeo',
  vision: 'Visión',
  macro: 'Macro',
  fighting: 'Peleas',
  survivability: 'Supervivencia',
  tempo: 'Tempo',
};

const SCORE_COLOR = (n: number) =>
  n >= 70 ? 'text-green-400' : n >= 45 ? 'text-yellow-400' : 'text-red-400';

export function MatchDetailPage() {
  const { matchId } = useParams<{ matchId: string }>();
  const location = useLocation();
  const player = useAppStore((s) => s.activePlayer);
  const puuid = (location.state as { playerPuuid?: string })?.playerPuuid ?? player?.puuid;
  const qc = useQueryClient();
  const [insightTab, setInsightTab] = useState<'list' | 'timeline' | 'curves'>('list');

  const { data: matchSummary } = useQuery({
    queryKey: ['match-summary-single', matchId, puuid],
    queryFn: () =>
      api.get<MatchSummary[]>(`/matches/by-puuid/${puuid}/summary?limit=100`)
        .then((list) => list.find((m) => m.matchId === matchId) ?? null),
    enabled: !!(matchId && puuid),
  });

  const { data: insights, isLoading } = useQuery({
    queryKey: ['insights', matchId, puuid],
    queryFn: () => api.get<Insight[]>(`/matches/${matchId}/insights/${puuid}`),
    enabled: !!(matchId && puuid),
  });

  const { data: scores, isError: scoresError } = useQuery({
    queryKey: ['scores', matchId, puuid],
    queryFn: () => api.get<CategoryScores>(`/matches/${matchId}/scores/${puuid}`),
    enabled: !!(matchId && puuid),
    retry: false,
  });

  const { data: curves } = useQuery({
    queryKey: ['curves', matchId, puuid],
    queryFn: () => api.get<CurvesData>(`/matches/${matchId}/curves/${puuid}`),
    enabled: !!(matchId && puuid),
    retry: false,
  });

  const { data: benchmark } = useQuery({
    queryKey: ['benchmark', matchId, puuid],
    queryFn: () => api.get<BenchmarkReport>(`/matches/${matchId}/benchmark/${puuid}`),
    enabled: !!(matchId && puuid && scores),
    retry: false,
  });

  const { data: comparison } = useQuery({
    queryKey: ['comparison', matchId, puuid],
    queryFn: () => api.get<ComparisonEntry[]>(`/matches/${matchId}/comparison/${puuid}`),
    enabled: !!(matchId && puuid && scores),
    retry: false,
  });

  const { data: llmData } = useQuery({
    queryKey: ['llm', matchId, puuid],
    queryFn: () => api.get<LlmOutput>(`/matches/${matchId}/llm/${puuid}`),
    enabled: !!(matchId && puuid),
    retry: false,
  });

  const { data: scoreboard } = useQuery({
    queryKey: ['scoreboard', matchId, puuid],
    queryFn: () => api.get<ScoreboardParticipant[]>(`/matches/${matchId}/scoreboard/${puuid}`),
    enabled: !!(matchId && puuid),
    retry: false,
    staleTime: 0,
  });

  const champName = matchSummary?.championName;
  const { data: champPool } = useQuery({
    queryKey: ['champion-pool-full', puuid],
    queryFn: () => api.get<ChampionPoolEntry[]>(`/players/${puuid}/champion-pool?limit=20`),
    enabled: !!puuid,
    retry: false,
  });
  const champHistory = champName ? champPool?.find((c) => c.championName === champName) : undefined;

  const analyze = useMutation({
    mutationFn: () => api.post(`/matches/${matchId}/analyze-all`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['insights', matchId, puuid] });
      void qc.invalidateQueries({ queryKey: ['scores', matchId, puuid] });
      void qc.invalidateQueries({ queryKey: ['scoreboard', matchId, puuid] });
      void qc.invalidateQueries({ queryKey: ['match-summary-single', matchId, puuid] });
      void qc.invalidateQueries({ queryKey: ['match-summaries'] });
    },
  });

  // Auto-analyze: trigger if match not analyzed OR current player has no scores
  const autoAnalyzed = useRef(false);
  useEffect(() => {
    if (autoAnalyzed.current || analyze.isPending) return;
    if (!matchSummary) return;
    const status = matchSummary.processedStatus;
    const notAnalyzed = status === 'raw_synced' || status === 'timeline_synced';
    // scoresError = true means 404 — no scores for this player yet
    const noScores = scoresError === true;
    if (notAnalyzed || noScores) {
      autoAnalyzed.current = true;
      analyze.mutate();
    }
  }, [matchSummary?.processedStatus, scoresError]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleExport(fmt: 'json' | 'markdown') {
    const url = fmt === 'markdown'
      ? `/api/debug/export/${matchId}/${puuid}/markdown`
      : `/api/debug/export/${matchId}/${puuid}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `match-${matchId}.${fmt === 'markdown' ? 'md' : 'json'}`;
    a.click();
  }

  const enrichLlm = useMutation({
    mutationFn: () => api.post(`/matches/${matchId}/enrich-llm`, { puuid }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['llm', matchId, puuid] }),
  });

  if (!matchId || !puuid) return <div className="text-text-muted">Faltan datos.</div>;

  const scoreEntries: [keyof CategoryScores, string][] = [
    ['farming', 'Farmeo'],
    ['vision', 'Visión'],
    ['fighting', 'Peleas'],
    ['macro', 'Macro'],
    ['survivability', 'Superv.'],
  ];

  const sortedInsights = [...(insights ?? [])].sort(
    (a, b) => (a.timestampMsStart ?? 999999999) - (b.timestampMsStart ?? 999999999),
  );

  return (
    <div className="space-y-6">
      {/* header hero — splash background */}
      <div className="relative bg-surface rounded-xl overflow-hidden border border-border">
        {/* Splash background */}
        {matchSummary && (
          <>
            <img
              src={championSplashUrl(matchSummary.championName)}
              alt=""
              className="absolute inset-0 w-full h-full object-cover object-top opacity-20 pointer-events-none"
            />
            <div className={`absolute inset-0 pointer-events-none ${
              matchSummary.win
                ? 'bg-gradient-to-r from-green-950/70 via-surface/80 to-surface/95'
                : 'bg-gradient-to-r from-red-950/70 via-surface/80 to-surface/95'
            }`} />
            {/* Win/Loss stripe at top */}
            <div className={`absolute top-0 left-0 right-0 h-0.5 ${matchSummary.win ? 'bg-green-500' : 'bg-red-500'}`} />
          </>
        )}

        <div className="relative p-5">
          <div className="flex justify-between items-start gap-4">
            {/* Left: champion + identity */}
            <div className="flex items-start gap-4">
              {matchSummary && (
                <div className="relative flex-shrink-0">
                  <ChampionIcon championName={matchSummary.championName} size={80} rounded="md" />
                  <div className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 text-xs font-bold px-2 py-0.5 rounded whitespace-nowrap ${matchSummary.win ? 'bg-green-600' : 'bg-red-600'} text-white shadow`}>
                    {matchSummary.win ? 'Victoria' : 'Derrota'}
                  </div>
                </div>
              )}
              <div>
                {matchSummary ? (
                  <>
                    <h1 className="text-3xl font-bold leading-tight">{matchSummary.championName}</h1>
                    <div className="flex items-center gap-3 mt-1.5">
                      <p className="text-2xl font-bold">
                        <span className="text-green-400">{matchSummary.kills}</span>
                        <span className="text-text-muted mx-1 font-normal">/</span>
                        <span className="text-red-400">{matchSummary.deaths}</span>
                        <span className="text-text-muted mx-1 font-normal">/</span>
                        <span className="text-accent">{matchSummary.assists}</span>
                      </p>
                      <span className="text-text-muted text-sm">
                        {QUEUE_NAMES[matchSummary.queueId] ?? `Queue ${matchSummary.queueId}`}
                        {' · '}{Math.round(matchSummary.gameDurationSeconds / 60)} min
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-text-muted">
                      {matchSummary.cs > 0 && <span>{matchSummary.cs} cs ({(matchSummary.cs / (matchSummary.gameDurationSeconds / 60)).toFixed(1)}/m)</span>}
                      {matchSummary.visionScore != null && <span>{matchSummary.visionScore} visión</span>}
                      {matchSummary.goldEarned != null && <span>{(matchSummary.goldEarned / 1000).toFixed(1)}k oro</span>}
                    </div>
                    {/* Spells + runes row */}
                    <div className="flex items-center gap-3 mt-3">
                      <SummonerSpells spells={matchSummary.summonerSpells} size={26} />
                      <RuneDisplay runes={matchSummary.runes} size="md" />
                    </div>
                  </>
                ) : (
                  <>
                    <h1 className="text-xl font-bold">Detalle de partida</h1>
                    <p className="text-text-muted text-sm">{matchId}</p>
                  </>
                )}
              </div>
            </div>

            {/* Right: score + actions */}
            <div className="flex flex-col items-end gap-3 flex-shrink-0">
              {scores && (
                <div className="text-center">
                  <div className={`text-5xl font-bold tabular-nums ${SCORE_COLOR(scores.overall)}`}>
                    {scores.overall}
                  </div>
                  <div className="text-xs text-text-muted mt-1">score global</div>
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={() => handleExport('json')} className="bg-surface-2/80 border border-border px-3 py-1.5 rounded text-xs hover:border-accent transition-colors">JSON</button>
                <button onClick={() => handleExport('markdown')} className="bg-surface-2/80 border border-border px-3 py-1.5 rounded text-xs hover:border-accent transition-colors">MD</button>
                <button
                  onClick={() => analyze.mutate()}
                  disabled={analyze.isPending}
                  className="bg-accent text-black px-4 py-2 rounded text-sm font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {analyze.isPending ? 'Analizando...' : 'Analizar'}
                </button>
              </div>
            </div>
          </div>

          {/* Items row */}
          {matchSummary?.items && (
            <div className="mt-4 pt-4 border-t border-white/10">
              <p className="text-xs text-text-muted mb-2">Objetos finales</p>
              <ItemsRow items={matchSummary.items} size={32} showTrinket />
            </div>
          )}
        </div>
      </div>

      {analyze.isError && <p className="text-error text-sm">{String(analyze.error)}</p>}

      {/* scoreboard */}
      {scoreboard && scoreboard.length > 0 && (
        <Scoreboard participants={scoreboard} />
      )}

      {/* match map */}
      {matchId && scoreboard && scoreboard.length > 0 && (
        <div className="bg-surface rounded-lg p-4 border border-border">
          <h2 className="font-semibold text-sm mb-3">Mapa de la Partida</h2>
          <div className="flex justify-center">
            <MatchMap matchId={matchId} mapSize={450} />
          </div>
        </div>
      )}

      {/* scores breakdown */}
      {scores && (
        <div className="bg-surface rounded-lg p-4 border border-border">
          <h2 className="font-semibold text-sm mb-3">Desglose de puntuación</h2>
          <div className="grid grid-cols-5 gap-3">
            {scoreEntries.map(([key, label]) => (
              <ScoreCell key={key} scoreKey={key} value={scores[key]} label={label} />
            ))}
          </div>
        </div>
      )}

      {/* vs personal average */}
      {comparison && comparison.length > 0 && (
        <VsAveragePanel comparison={comparison} />
      )}

      {/* self comparison */}
      {champHistory && scores && (
        <SelfComparisonPanel champ={champHistory} scores={scores} />
      )}

      {/* peer benchmark */}
      {benchmark && <BenchmarkPanel report={benchmark} />}

      {/* insights */}
      {isLoading && <p className="text-text-muted">Cargando insights...</p>}

      {insights?.length === 0 && !isLoading && (
        <div className="text-center py-12 text-text-muted border border-border rounded-lg">
          Sin insights. Pulsa "Analizar" para procesar la partida.
        </div>
      )}

      {(insights?.length ?? 0) > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">
              Errores detectados <span className="text-text-muted font-normal text-sm">({insights?.length})</span>
            </h2>
            <div className="flex gap-1 bg-surface border border-border rounded p-1">
              {(['list', 'timeline', 'curves'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setInsightTab(tab)}
                  className={`px-3 py-1 rounded text-xs transition-colors ${insightTab === tab ? 'bg-accent text-black font-medium' : 'text-text-muted'}`}
                >
                  {tab === 'list' ? 'Lista' : tab === 'timeline' ? 'Timeline' : 'Curvas'}
                </button>
              ))}
            </div>
          </div>

          {insightTab === 'list' && (
            <div className="space-y-3">
              {insights?.map((ins) => <InsightCard key={ins.id} ins={ins} />)}
            </div>
          )}
          {insightTab === 'timeline' && <TimelineView insights={sortedInsights} gameDurationSeconds={matchSummary?.gameDurationSeconds ?? 0} />}
          {insightTab === 'curves' && <CurvesView curves={curves ?? null} />}
        </div>
      )}

      {/* LLM section */}
      <LlmSection
        llmData={llmData ?? null}
        isPending={enrichLlm.isPending}
        isError={enrichLlm.isError}
        error={enrichLlm.error}
        hasInsights={!!insights?.length}
        onGenerate={() => enrichLlm.mutate()}
      />
    </div>
  );
}

function CurvesView({ curves }: { curves: CurvesData | null }) {
  const [metric, setMetric] = useState<'cs' | 'gold'>('cs');

  if (!curves) {
    return (
      <div className="text-center py-8 text-text-muted border border-border rounded-lg">
        Sin datos de timeline. Asegúrate de que la partida tiene timeline sincronizado.
      </div>
    );
  }

  const chartData = curves.minutes.map((min, i) => ({
    min,
    actual: metric === 'cs' ? curves.cs[i] : curves.gold[i],
    baseline: metric === 'cs' ? curves.csBaseline[i] : curves.goldBaseline[i],
  }));

  const label = metric === 'cs' ? 'CS' : 'Oro';

  return (
    <div className="bg-surface border border-border rounded-lg p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold">Curvas por minuto</h3>
          <p className="text-text-muted text-xs mt-0.5">Tu rendimiento vs baseline heurístico para {curves.role}</p>
        </div>
        <div className="flex gap-1 bg-surface-2 rounded p-1">
          {(['cs', 'gold'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMetric(m)}
              className={`px-3 py-1 rounded text-xs transition-colors ${metric === m ? 'bg-accent text-black font-medium' : 'text-text-muted'}`}
            >
              {m === 'cs' ? 'CS' : 'Oro'}
            </button>
          ))}
        </div>
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={chartData} margin={{ top: 4, right: 16, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#2a2a3a" />
          <XAxis dataKey="min" tickFormatter={(v) => `m${v}`} tick={{ fontSize: 11, fill: '#888' }} />
          <YAxis tick={{ fontSize: 11, fill: '#888' }} />
          <Tooltip
            contentStyle={{ backgroundColor: '#1a1a2e', border: '1px solid #3a3a5a', borderRadius: 6 }}
            labelFormatter={(v) => `Minuto ${v}`}
          />
          <Legend />
          <Line type="monotone" dataKey="actual" stroke="#a78bfa" strokeWidth={2} dot={{ r: 3 }} name={`${label} real`} connectNulls />
          <Line type="monotone" dataKey="baseline" stroke="#4a4a6a" strokeWidth={1.5} dot={false} strokeDasharray="4 4" name={`${label} baseline`} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

interface LlmSectionProps {
  llmData: LlmOutput | null;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  hasInsights: boolean;
  onGenerate: () => void;
}

const CAT_LABEL_SHORT: Record<string, string> = {
  farming: 'Farmeo', vision: 'Visión', fighting: 'Peleas',
  macro: 'Macro', survivability: 'Superv.', overall: 'Global',
};

function VsAveragePanel({ comparison }: { comparison: ComparisonEntry[] }) {
  const cats = comparison.filter((c) => c.category !== 'overall');
  const overall = comparison.find((c) => c.category === 'overall');

  return (
    <div className="bg-surface rounded-lg p-4 border border-border">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-sm">Esta partida vs tu promedio</h2>
        {overall && (
          <span className={`text-sm font-bold ${overall.delta > 0 ? 'text-green-400' : overall.delta < 0 ? 'text-red-400' : 'text-text-muted'}`}>
            {overall.delta > 0 ? '+' : ''}{overall.delta} global
          </span>
        )}
      </div>
      <div className="space-y-2">
        {cats.map((c) => (
          <div key={c.category} className="flex items-center gap-3">
            <span className="text-xs text-text-muted w-14 shrink-0">{CAT_LABEL_SHORT[c.category] ?? c.category}</span>
            <div className="flex-1 flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-surface-2 rounded-full overflow-hidden relative">
                <div
                  className="h-full rounded-full bg-surface-2/50 absolute left-0"
                  style={{ width: `${c.avgScore}%` }}
                />
                <div
                  className={`h-full rounded-full absolute left-0 ${c.matchScore >= 70 ? 'bg-green-500' : c.matchScore >= 45 ? 'bg-yellow-500' : 'bg-red-500'}`}
                  style={{ width: `${c.matchScore}%` }}
                />
              </div>
              <span className={`text-xs font-medium w-8 text-right ${c.delta > 0 ? 'text-green-400' : c.delta < 0 ? 'text-red-400' : 'text-text-muted'}`}>
                {c.delta > 0 ? '+' : ''}{c.delta}
              </span>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-text-muted mt-3">Comparado con tus últimas 20 partidas analizadas.</p>
    </div>
  );
}

const SCORE_EXPLANATIONS: Record<string, { factors: string[]; tip: string; redTips: string[] }> = {
  farming: {
    factors: ['CS/min vs baseline por rol', 'CS en minuto 10 vs esperado', 'Caída de CS en mid-game'],
    tip: '70+ es bueno. 45–69 mejorable. <45 crítico.',
    redTips: [
      'Priorizá last-hit sobre buscar kills en early game',
      'Clearéa la wave antes de ir a peleas o objetivos',
      'No dejes waves apiladas sin farmear — es gold gratis perdido',
      'Practicá last-hitting en modo práctica 10–15 min/día',
    ],
  },
  vision: {
    factors: ['Wards/min colocados', 'Control wards comprados', 'Vision score total', 'Muertes por falta de visión'],
    tip: 'Incluye tanto colocación como limpieza de wards.',
    redTips: [
      'Comprá al menos 2 control wards por viaje a base',
      'Wardéa objetivos (Drake/Baron) 2 min antes del timer',
      'Usá sweeper para limpiar visión rival antes de peleas',
      'Colocá ward en el río antes de avanzar en tu lane',
    ],
  },
  fighting: {
    factors: ['Kill participation', 'Daño relativo al equipo (% del total)', 'Daño output vs baseline por rol'],
    tip: 'Supports tienen umbral de daño más bajo.',
    redTips: [
      'Unite a peleas en lugar de farmear cuando hay acción',
      'Focuseá al carry enemigo — no al tanque',
      'Revisá tu build — podés estar comprando items no óptimos',
      'Entrá a teamfights cuando tus abilities claves están disponibles',
    ],
  },
  macro: {
    factors: ['Gold en min 14 vs baseline', 'XP en min 10', 'Participación en objetivos', 'Conversión de kills a objetivos'],
    tip: 'Mide cuánto aprovechás las ventajas del mapa.',
    redTips: [
      'Después de un kill, pingéa el objetivo más cercano',
      'Pushéa la wave antes de ir a Drake o Baron',
      'Mirá el minimapa cada 10–15 seg para leer oportunidades',
      'Priorizá objetivos sobre seguir persiguiendo kills',
    ],
  },
  survivability: {
    factors: ['Muertes antes de min 10/15', 'Muertes en situación 1vs2+', 'Patron de muertes repetidas', 'Muertes sin visión próxima'],
    tip: '0 muertes no garantiza score 100 — importa el contexto.',
    redTips: [
      'Wardéa antes de avanzar sin visión del jungla enemigo',
      'Si perdiste en lane, jugá más conservador cerca de tu torre',
      'Identificá el patrón: ¿siempre morís en el mismo lugar?',
      'No pelees 1vs2+ — esperá al equipo o retrocedé',
    ],
  },
};

function ScoreCell({ scoreKey, value, label }: { scoreKey: string; value: number; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const explanation = SCORE_EXPLANATIONS[scoreKey];

  useEffect(() => {
    if (!open) return;
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div ref={ref} className="text-center relative">
      <button
        className="w-full text-center focus:outline-none"
        onClick={() => setOpen((v) => !v)}
        title="Ver qué mide esta categoría"
      >
        <div className={`text-xl font-bold ${SCORE_COLOR(value)}`}>{value}</div>
        <div className="text-xs text-text-muted mt-1 underline decoration-dotted cursor-help">{label}</div>
        <div className="mt-2 h-1 bg-surface-2 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${value >= 70 ? 'bg-green-500' : value >= 45 ? 'bg-yellow-500' : 'bg-red-500'}`}
            style={{ width: `${value}%` }}
          />
        </div>
      </button>

      {open && explanation && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-60 bg-surface border border-border rounded-lg p-3 shadow-lg text-left">
          <p className="text-xs font-semibold text-accent mb-2">{label} score</p>
          <ul className="space-y-1 mb-2">
            {explanation.factors.map((f, i) => (
              <li key={i} className="text-xs text-text-muted flex gap-1">
                <span className="text-accent shrink-0">·</span>{f}
              </li>
            ))}
          </ul>
          <p className="text-xs text-text-muted border-t border-border pt-2 italic">{explanation.tip}</p>
          {value < 45 && explanation.redTips && (
            <div className="border-t border-red-500/30 mt-2 pt-2">
              <p className="text-xs font-semibold text-red-400 mb-1.5">Cómo mejorar</p>
              <ul className="space-y-1">
                {explanation.redTips.map((t, i) => (
                  <li key={i} className="text-xs text-text-muted flex gap-1">
                    <span className="text-red-400 shrink-0">▸</span>{t}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LlmSection({ llmData, isPending, isError, error, hasInsights, onGenerate }: LlmSectionProps) {
  return (
    <div className="bg-surface rounded-lg border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="text-accent text-lg">✦</span>
          <div>
            <h2 className="font-semibold text-sm">Análisis IA</h2>
            <p className="text-text-muted text-xs">Feedback explicado por inteligencia artificial</p>
          </div>
        </div>
        <button
          onClick={onGenerate}
          disabled={isPending || !hasInsights}
          className="bg-accent/10 border border-accent/30 text-accent px-3 py-1.5 rounded text-xs font-medium hover:bg-accent/20 disabled:opacity-40 transition-colors"
        >
          {isPending ? '⟳ Generando...' : llmData ? 'Regenerar' : 'Generar análisis'}
        </button>
      </div>

      <div className="p-5">
        {isError && (
          <p className="text-red-400 text-sm mb-4">{String(error)}</p>
        )}

        {!llmData ? (
          <p className="text-text-muted text-sm text-center py-4">
            {!hasInsights
              ? 'Analiza la partida primero para generar el análisis IA.'
              : 'Pulsa "Generar análisis" para obtener feedback personalizado.'}
          </p>
        ) : (
          <div className="space-y-5">
            {/* Match summary */}
            {llmData.matchSummary && (
              <div className="border-l-2 border-accent/50 pl-4">
                <p className="text-sm text-text-muted italic leading-relaxed">{llmData.matchSummary}</p>
              </div>
            )}

            {/* Top mistakes */}
            {llmData.topMistakes.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-3">
                  Errores a corregir
                </p>
                <div className="space-y-2">
                  {llmData.topMistakes.map((m, i) => (
                    <div key={i} className="rounded-lg border border-red-500/20 bg-red-500/5 p-4">
                      <div className="flex items-start gap-3">
                        <span className="text-red-400 font-bold text-sm shrink-0 mt-0.5">{i + 1}</span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm">{m.title}</p>
                          {m.whyItMatters && (
                            <p className="text-text-muted text-xs mt-1 leading-relaxed">{m.whyItMatters}</p>
                          )}
                          {m.action && (
                            <p className="text-accent text-xs mt-2 font-medium">→ {m.action}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Top strengths */}
            {llmData.topStrengths.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-3">
                  Puntos fuertes
                </p>
                <div className="flex flex-wrap gap-2">
                  {llmData.topStrengths.map((s, i) => (
                    <div key={i} className="rounded-lg border border-green-500/25 bg-green-500/8 px-3 py-2">
                      <p className="text-green-400 text-xs font-medium">✓ {s.title}</p>
                      {s.whyItMatters && (
                        <p className="text-text-muted text-xs mt-0.5">{s.whyItMatters}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Next game focus */}
            {llmData.nextGameFocus.length > 0 && (
              <div className="rounded-lg border border-accent/25 bg-accent/5 p-4">
                <p className="text-xs font-semibold text-accent uppercase tracking-wide mb-3">
                  Próxima partida — enfócate en
                </p>
                <ul className="space-y-1.5">
                  {llmData.nextGameFocus.map((f, i) => (
                    <li key={i} className="text-sm flex gap-2">
                      <span className="text-accent shrink-0">→</span>
                      <span className="text-text-muted">{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function InsightCard({ ins }: { ins: Insight }) {
  return (
    <div className={`rounded-lg p-4 border-l-4 ${SEVERITY_COLOR[ins.severity] ?? ''} border border-border`}>
      <div className="flex items-center gap-2 mb-1">
        <span className="text-xs bg-surface-2 px-2 py-0.5 rounded text-text-muted">
          {CATEGORY_LABEL[ins.category] ?? ins.category}
        </span>
        <span className="text-xs text-text-muted capitalize">{ins.severity}</span>
        {ins.timestampMsStart && (
          <span className="text-xs text-text-muted">min {Math.floor(ins.timestampMsStart / 60000)}</span>
        )}
      </div>
      <p className="font-medium text-sm">{ins.title}</p>
      <p className="text-text-muted text-sm mt-1">{ins.summary}</p>
      {ins.recommendedAction && (
        <p className="text-accent text-sm mt-2">→ {ins.recommendedAction}</p>
      )}
    </div>
  );
}

function SelfComparisonPanel({
  champ,
  scores,
}: {
  champ: ChampionPoolEntry;
  scores: CategoryScores;
}) {
  const metrics: Array<{ label: string; thisMatch: number; myAvg: number | null }> = [
    { label: 'Score global', thisMatch: scores.overall, myAvg: champ.avgScore },
    { label: 'CS/min', thisMatch: scores.farming, myAvg: null },
    { label: 'Visión', thisMatch: scores.vision, myAvg: null },
    { label: 'Peleas', thisMatch: scores.fighting, myAvg: null },
    { label: 'Macro', thisMatch: scores.macro, myAvg: null },
  ];

  return (
    <div className="bg-surface rounded-lg p-5 border border-border">
      <h2 className="font-semibold mb-1">Comparación personal</h2>
      <p className="text-text-muted text-xs mb-4">
        Esta partida vs tu media con {champ.championName} ({champ.matches} partidas)
      </p>
      <div className="space-y-3">
        {metrics.map(({ label, thisMatch, myAvg }) => {
          const diff = myAvg != null ? thisMatch - myAvg : null;
          return (
            <div key={label}>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-text-muted">{label}</span>
                <div className="flex items-center gap-2">
                  {myAvg != null && (
                    <>
                      <span className="text-text-muted">media: {myAvg}</span>
                      <span className={`font-medium ${diff! >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {diff! >= 0 ? '+' : ''}{Math.round(diff!)}
                      </span>
                    </>
                  )}
                  <span className={`font-bold ${thisMatch >= 70 ? 'text-green-400' : thisMatch >= 45 ? 'text-yellow-400' : 'text-red-400'}`}>
                    {thisMatch}
                  </span>
                </div>
              </div>
              <div className="relative h-1.5 bg-surface-2 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${thisMatch >= 70 ? 'bg-green-500' : thisMatch >= 45 ? 'bg-yellow-500' : 'bg-red-500'}`}
                  style={{ width: `${thisMatch}%` }}
                />
                {myAvg != null && (
                  <div
                    className="absolute top-0 w-0.5 h-full bg-text-muted/50"
                    style={{ left: `${myAvg}%` }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 pt-3 border-t border-border flex gap-4 text-xs text-text-muted">
        <span>Win Rate con {champ.championName}: <strong className={champ.winRate >= 50 ? 'text-green-400' : 'text-red-400'}>{champ.winRate}%</strong></span>
        <span>KDA promedio: <strong className="text-text">{champ.kda}</strong></span>
      </div>
    </div>
  );
}

function TimelineView({ insights, gameDurationSeconds }: { insights: Insight[]; gameDurationSeconds: number }) {
  const [selected, setSelected] = useState<string | null>(null);

  const withTime = insights.filter((i) => i.timestampMsStart != null);
  const withoutTime = insights.filter((i) => i.timestampMsStart == null);
  const durationMs = (gameDurationSeconds || 30 * 60) * 1000;

  const SEVERITY_DOT: Record<string, string> = {
    critical: 'bg-red-500 border-red-400',
    high: 'bg-orange-500 border-orange-400',
    medium: 'bg-yellow-500 border-yellow-400',
    low: 'bg-blue-500 border-blue-400',
  };

  const minuteMarkers = Array.from(
    { length: Math.floor(gameDurationSeconds / 60 / 5) + 1 },
    (_, i) => i * 5,
  ).filter((m) => m <= Math.floor(gameDurationSeconds / 60));

  const selectedInsight = selected ? insights.find((i) => i.id === selected) : null;

  return (
    <div className="space-y-5">
      {/* horizontal timeline bar */}
      <div className="bg-surface border border-border rounded-lg p-5">
        <p className="text-xs text-text-muted mb-4">
          {gameDurationSeconds ? `Duración: ${Math.floor(gameDurationSeconds / 60)} min` : 'Cargando...'}
          {' — '}haz clic en un marcador para ver el detalle
        </p>

        {/* bar */}
        <div className="relative h-8">
          {/* track */}
          <div className="absolute top-1/2 left-0 right-0 h-1 -translate-y-1/2 bg-surface-2 rounded-full" />

          {/* minute labels */}
          {minuteMarkers.map((m) => {
            const pct = ((m * 60 * 1000) / durationMs) * 100;
            return (
              <div
                key={m}
                className="absolute -translate-x-1/2 flex flex-col items-center"
                style={{ left: `${pct}%` }}
              >
                <div className="w-px h-2 bg-border mt-2.5" />
                <span className="text-[10px] text-text-muted mt-1">{m}</span>
              </div>
            );
          })}

          {/* insight dots */}
          {withTime.map((ins) => {
            const pct = ((ins.timestampMsStart!) / durationMs) * 100;
            const isSelected = selected === ins.id;
            return (
              <button
                key={ins.id}
                onClick={() => setSelected(isSelected ? null : ins.id)}
                title={`${Math.floor(ins.timestampMsStart! / 60000)}:${String(Math.floor((ins.timestampMsStart! % 60000) / 1000)).padStart(2, '0')} — ${ins.title}`}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 transition-transform hover:scale-125 z-10 ${SEVERITY_DOT[ins.severity] ?? 'bg-gray-500'} ${isSelected ? 'scale-150 ring-2 ring-white/30' : ''}`}
                style={{ left: `${Math.min(pct, 98)}%` }}
              />
            );
          })}
        </div>

        {/* severity legend */}
        <div className="flex gap-4 mt-5 text-xs text-text-muted">
          {(['critical', 'high', 'medium', 'low'] as const).map((s) => (
            <div key={s} className="flex items-center gap-1.5">
              <div className={`w-2.5 h-2.5 rounded-full ${SEVERITY_DOT[s]}`} />
              <span className="capitalize">{s}</span>
            </div>
          ))}
        </div>
      </div>

      {/* selected insight detail */}
      {selectedInsight && (
        <div className={`rounded-lg p-4 border-l-4 ${SEVERITY_COLOR[selectedInsight.severity] ?? ''} border border-border`}>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono text-text-muted bg-surface-2 px-2 py-0.5 rounded">
              {String(Math.floor(selectedInsight.timestampMsStart! / 60000)).padStart(2, '0')}:{String(Math.floor((selectedInsight.timestampMsStart! % 60000) / 1000)).padStart(2, '0')}
            </span>
            <span className="text-xs bg-surface-2 px-2 py-0.5 rounded text-text-muted">
              {CATEGORY_LABEL[selectedInsight.category] ?? selectedInsight.category}
            </span>
            <span className="text-xs text-text-muted capitalize">{selectedInsight.severity}</span>
          </div>
          <p className="font-medium text-sm">{selectedInsight.title}</p>
          <p className="text-text-muted text-sm mt-1">{selectedInsight.summary}</p>
          {selectedInsight.recommendedAction && (
            <p className="text-accent text-sm mt-2">→ {selectedInsight.recommendedAction}</p>
          )}
        </div>
      )}

      {/* insights without timestamp */}
      {withoutTime.length > 0 && (
        <div>
          <p className="text-xs text-text-muted mb-2">Sin timestamp exacto ({withoutTime.length})</p>
          <div className="space-y-2">
            {withoutTime.map((ins) => (
              <div key={ins.id} className={`rounded-lg p-3 border-l-4 ${SEVERITY_COLOR[ins.severity] ?? ''} border border-border`}>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs bg-surface-2 px-2 py-0.5 rounded text-text-muted">
                    {CATEGORY_LABEL[ins.category] ?? ins.category}
                  </span>
                </div>
                <p className="text-sm font-medium">{ins.title}</p>
                <p className="text-text-muted text-xs mt-1">{ins.summary}</p>
                {ins.recommendedAction && (
                  <p className="text-accent text-xs mt-1">→ {ins.recommendedAction}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const RATING_COLOR: Record<string, string> = {
  great: 'text-green-400',
  above: 'text-accent',
  average: 'text-yellow-400',
  below: 'text-red-400',
};

const RATING_LABEL: Record<string, string> = {
  great: 'Top 25%',
  above: 'Encima media',
  average: 'Media',
  below: 'Bajo media',
};

function BenchmarkPanel({ report }: { report: BenchmarkReport }) {
  return (
    <div className="bg-surface rounded-lg p-5 border border-border">
      <h2 className="font-semibold mb-1">Benchmark vs peers</h2>
      <p className="text-text-muted text-xs mb-4">
        Tus métricas vs baseline Gold–Plat para {report.role}
      </p>
      <div className="space-y-3">
        {report.entries.map((e) => (
          <div key={e.metricKey}>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-text-muted">{e.label}</span>
              <div className="flex items-center gap-3">
                <span className="text-text-muted text-[11px]">
                  p25: {e.p25} · p50: {e.p50} · p75: {e.p75}
                </span>
                <span className={`font-medium ${RATING_COLOR[e.rating]}`}>
                  {RATING_LABEL[e.rating]}
                </span>
                <span className={`font-bold tabular-nums ${RATING_COLOR[e.rating]}`}>
                  {e.playerValue}
                </span>
              </div>
            </div>
            <div className="relative h-1.5 bg-surface-2 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  e.rating === 'great' ? 'bg-green-500' :
                  e.rating === 'above' ? 'bg-accent' :
                  e.rating === 'average' ? 'bg-yellow-500' : 'bg-red-500'
                }`}
                style={{ width: `${Math.min(e.percentile, 100)}%` }}
              />
              {/* p50 marker */}
              <div className="absolute top-0 w-px h-full bg-white/20" style={{ left: '50%' }} />
              {/* p75 marker */}
              <div className="absolute top-0 w-px h-full bg-white/20" style={{ left: '75%' }} />
            </div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-text-muted mt-4">
        Percentil estimado basado en datos agregados Gold–Plat (heurístico)
      </p>
    </div>
  );
}
