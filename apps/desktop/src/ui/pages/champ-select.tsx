import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { ChampionPerformanceCard, type ChampionPoolEntry } from '../components/champion-performance-card';
import { InsightBadge } from '../components/insight-badge';
import { ChampionIcon } from '../components/champion-icon';
import { ChampionNotesModal } from '../components/champion-notes-modal';

interface LcuState {
  connected: boolean;
  phase: string;
}

interface ChampPerformance {
  championId: number;
  championName: string | null;
  matches: number;
  wins: number;
  avgKills: number;
  avgDeaths: number;
  avgAssists: number;
  avgScore: number | null;
  categoryScores: { farming: number; vision: number; fighting: number; macro: number; survivability: number } | null;
}

interface TopInsight {
  category: string;
  title: string;
  count: number;
}

interface RolePickSuggestion {
  championName: string;
  matches: number;
  winRate: number;
  avgScore: number | null;
  kda: number;
}

interface MatchupCounter {
  championName: string;
  matches: number;
  winRate: number;
  avgScore: number | null;
}

interface MatchupSuggestion {
  enemyChampionId: number;
  enemyChampionName: string | null;
  myBestCounters: MatchupCounter[];
}

interface ChampSelectContext {
  phase: 'ChampSelect';
  myChampionId: number;
  myPosition: string;
  performance: ChampPerformance | null;
  topInsights: TopInsight[];
  bestPicksForRole: RolePickSuggestion[];
  enemyChampionIds: number[];
  matchups: MatchupSuggestion[];
}

const PHASE_LABELS: Record<string, string> = {
  Disconnected: 'Cliente desconectado',
  None: 'Fuera de partida',
  Lobby: 'En lobby',
  Matchmaking: 'Buscando partida',
  ReadyCheck: 'Aceptar partida',
  ChampSelect: 'Selección de campeón',
  GameStart: 'Iniciando partida',
  InProgress: 'En partida',
  WaitingForStats: 'Cargando resultados',
  PreEndOfGame: 'Fin de partida',
  EndOfGame: 'Fin de partida',
};

const PHASE_COLOR: Record<string, string> = {
  Disconnected: 'text-text-muted',
  None: 'text-text-muted',
  Lobby: 'text-blue-400',
  Matchmaking: 'text-yellow-400',
  ReadyCheck: 'text-yellow-400',
  ChampSelect: 'text-accent',
  GameStart: 'text-green-400',
  InProgress: 'text-green-400',
  WaitingForStats: 'text-text-muted',
  PreEndOfGame: 'text-text-muted',
  EndOfGame: 'text-text-muted',
};

const SCORE_COLOR = (n: number) =>
  n >= 70 ? 'text-green-400' : n >= 45 ? 'text-yellow-400' : 'text-red-400';

const POSITION_LABEL: Record<string, string> = {
  top: 'Top', jungle: 'Jungla', middle: 'Mid', bottom: 'Bot', utility: 'Support', '': 'Autofill',
};

const CATEGORY_LABEL: Record<string, string> = {
  farming: 'Farmeo', vision: 'Visión', fighting: 'Peleas', macro: 'Macro', survivability: 'Superv.',
};
const CATEGORY_ORDER = ['farming', 'vision', 'fighting', 'macro', 'survivability'] as const;
const INSIGHT_CATEGORY_COLOR: Record<string, string> = {
  farming: 'text-yellow-400', vision: 'text-blue-400', fighting: 'text-red-400',
  macro: 'text-purple-400', survivability: 'text-orange-400',
};

export function ChampSelectPage() {
  const player = useAppStore((s) => s.activePlayer);

  const { data: state, isLoading: stateLoading } = useQuery({
    queryKey: ['lcu-state'],
    queryFn: () => api.get<LcuState>('/lcu/state'),
    refetchInterval: 3000,
    retry: false,
  });

  const inChampSelect = state?.phase === 'ChampSelect';

  const { data: context } = useQuery({
    queryKey: ['lcu-champ-select', player?.puuid],
    queryFn: () => api.get<ChampSelectContext>(`/lcu/champ-select/${player!.puuid}`),
    enabled: !!player && inChampSelect,
    refetchInterval: 4000,
    retry: false,
  });

  const { data: champPool } = useQuery({
    queryKey: ['champion-pool', player?.puuid],
    queryFn: () => api.get<ChampionPoolEntry[]>(`/players/${player!.puuid}/champion-pool?limit=5`),
    enabled: !!player,
    retry: false,
  });

  if (!player) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-muted">Sin jugador activo. Conecta una cuenta primero.</p>
      </div>
    );
  }

  const phase = state?.phase ?? 'Disconnected';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Asistente de partida</h1>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${state?.connected ? 'bg-green-400' : 'bg-surface-2'}`} />
          <span className={`text-sm font-medium ${PHASE_COLOR[phase] ?? 'text-text-muted'}`}>
            {stateLoading ? 'Detectando...' : (PHASE_LABELS[phase] ?? phase)}
          </span>
        </div>
      </div>

      {!state?.connected && (
        <div className="bg-surface border border-border rounded-lg p-6 text-center">
          <p className="font-medium mb-2">League Client no detectado</p>
          <p className="text-text-muted text-sm">
            Abre el cliente de League of Legends para que el asistente se active automáticamente.
          </p>
          <p className="text-text-muted text-xs mt-3">
            Si el cliente está abierto, configura la ruta del lockfile en Ajustes → LCU lockfile path.
          </p>
        </div>
      )}

      {state?.connected && !inChampSelect && (
        <div className="bg-surface border border-border rounded-lg p-6 text-center">
          <p className="font-medium mb-1">{PHASE_LABELS[phase] ?? phase}</p>
          <p className="text-text-muted text-sm">
            El asistente se activará cuando comience la selección de campeón.
          </p>
        </div>
      )}

      {inChampSelect && <ChampSelectPanel context={context ?? null} />}

      {/* Best picks — always visible outside champ select */}
      {!inChampSelect && champPool && champPool.length > 0 && (
        <div>
          <h2 className="font-semibold mb-3">Tus mejores picks</h2>
          <div className="grid grid-cols-3 gap-3">
            {champPool
              .filter((c) => c.matches >= 2)
              .sort((a, b) => (b.avgScore ?? 0) - (a.avgScore ?? 0))
              .slice(0, 3)
              .map((c) => (
                <ChampionPerformanceCard key={c.championName} champion={c} variant="compact" />
              ))}
          </div>
          {champPool.filter((c) => c.performanceTag === 'riesgoso').length > 0 && (
            <div className="mt-3 bg-red-500/10 border border-red-500/20 rounded-lg p-3">
              <p className="text-xs text-red-400 font-medium mb-1">Picks a evitar (mala racha)</p>
              <div className="flex gap-2 flex-wrap">
                {champPool.filter((c) => c.performanceTag === 'riesgoso').map((c) => (
                  <InsightBadge key={c.championName} label={c.championName} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ChampSelectPanel({ context }: { context: ChampSelectContext | null }) {
  const player = useAppStore((s) => s.activePlayer);
  const [showNotes, setShowNotes] = useState(false);

  if (!context) {
    return (
      <div className="bg-surface border border-border rounded-lg p-6 text-center">
        <p className="text-text-muted text-sm">Cargando datos de selección...</p>
      </div>
    );
  }

  const { myPosition, performance, topInsights, bestPicksForRole, matchups } = context;
  const champName = performance?.championName ?? null;
  const posLabel = POSITION_LABEL[myPosition.toLowerCase()] ?? (myPosition || 'Autofill');
  const hasEnemy = matchups.length > 0;

  return (
    <div className="space-y-4">

      {/* ── Header: campeón + rol ───────────────────────────────────────────── */}
      <div className="bg-surface border border-border rounded-lg p-5">
        <div className="flex items-center gap-4">
          {champName ? (
            <ChampionIcon championName={champName} size={64} rounded="md" />
          ) : (
            <div className="w-16 h-16 rounded-md bg-surface-2 border border-border flex items-center justify-center text-2xl text-text-muted">
              ?
            </div>
          )}
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <div>
                {champName
                  ? <p className="text-xl font-bold">{champName}</p>
                  : <p className="text-text-muted text-sm">Selecciona un campeón</p>
                }
                <div className="flex items-center gap-2 mt-0.5">
                  {myPosition && (
                    <span className="text-xs bg-accent/15 text-accent px-2 py-0.5 rounded font-medium">
                      {posLabel}
                    </span>
                  )}
                  {performance && (
                    <span className="text-xs text-text-muted">
                      {performance.matches} partidas · {Math.round((performance.wins / performance.matches) * 100)}% WR
                    </span>
                  )}
                </div>
              </div>
              {performance?.avgScore != null && (
                <div className="text-right">
                  <p className={`text-3xl font-bold ${SCORE_COLOR(performance.avgScore)}`}>
                    {performance.avgScore}
                  </p>
                  <p className="text-xs text-text-muted">score promedio</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Nota personal del campeón ──────────────────────────────────────── */}
      {champName && player && (
        <PersonalNoteCard puuid={player.puuid} championName={champName} onEdit={() => setShowNotes(true)} />
      )}

      {/* Notes modal */}
      {showNotes && champName && player && (
        <ChampionNotesModal puuid={player.puuid} championName={champName} onClose={() => setShowNotes(false)} />
      )}

      {/* ── Layout de dos columnas ─────────────────────────────────────────── */}
      <div className={`grid gap-4 ${hasEnemy ? 'grid-cols-2' : 'grid-cols-1'}`}>

        {/* Columna izquierda: mi campeón / mejores picks para el rol */}
        <div className="space-y-4">

          {/* Mejores picks para el rol */}
          {bestPicksForRole.length > 0 && (
            <div className="bg-surface border border-border rounded-lg p-4">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-3">
                Tus mejores picks en {posLabel}
              </p>
              <div className="space-y-2">
                {bestPicksForRole.map((pick, i) => (
                  <div
                    key={pick.championName}
                    className={`flex items-center gap-3 p-2 rounded-lg ${champName === pick.championName ? 'bg-accent/10 border border-accent/30' : 'hover:bg-surface-2'}`}
                  >
                    <span className="text-xs text-text-muted w-4 text-right shrink-0">{i + 1}</span>
                    <ChampionIcon championName={pick.championName} size={32} rounded="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{pick.championName}</p>
                      <p className="text-xs text-text-muted">{pick.matches}p · KDA {pick.kda}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-sm font-bold ${pick.winRate >= 55 ? 'text-green-400' : pick.winRate >= 45 ? 'text-yellow-400' : 'text-red-400'}`}>
                        {pick.winRate}%
                      </p>
                      {pick.avgScore != null && (
                        <p className={`text-xs ${SCORE_COLOR(pick.avgScore)}`}>{pick.avgScore}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Stats del campeón seleccionado */}
          {performance && (
            <div className="bg-surface border border-border rounded-lg p-4">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-3">
                Tus stats con {champName}
              </p>
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="text-center">
                  <p className="text-xl font-bold">{performance.matches}</p>
                  <p className="text-xs text-text-muted mt-0.5">Partidas</p>
                </div>
                <div className="text-center">
                  <p className={`text-xl font-bold ${performance.wins / performance.matches >= 0.5 ? 'text-green-400' : 'text-red-400'}`}>
                    {Math.round((performance.wins / performance.matches) * 100)}%
                  </p>
                  <p className="text-xs text-text-muted mt-0.5">Win rate</p>
                </div>
                <div className="text-center">
                  <p className="text-xl font-bold tabular-nums">
                    {performance.avgKills}/{performance.avgDeaths}/{performance.avgAssists}
                  </p>
                  <p className="text-xs text-text-muted mt-0.5">KDA</p>
                </div>
              </div>
              {performance.categoryScores && (
                <div className="space-y-1.5 pt-3 border-t border-border">
                  {CATEGORY_ORDER.map((cat) => {
                    const val = performance.categoryScores![cat];
                    return (
                      <div key={cat} className="flex items-center gap-2">
                        <span className="text-xs text-text-muted w-14 shrink-0">{CATEGORY_LABEL[cat]}</span>
                        <div className="flex-1 h-1.5 bg-surface-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${val >= 70 ? 'bg-green-500' : val >= 45 ? 'bg-yellow-500' : 'bg-red-500'}`}
                            style={{ width: `${val}%` }}
                          />
                        </div>
                        <span className={`text-xs font-medium w-6 text-right ${SCORE_COLOR(val)}`}>{val}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Errores frecuentes */}
          {topInsights.length > 0 && (
            <div className="bg-surface border border-border rounded-lg p-4">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-3">
                Errores frecuentes con {champName}
              </p>
              <div className="space-y-2">
                {topInsights.map((ins, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className={`text-xs font-bold mt-0.5 shrink-0 ${INSIGHT_CATEGORY_COLOR[ins.category] ?? 'text-text-muted'}`}>
                      ×{ins.count}
                    </span>
                    <p className="text-sm text-text-muted">{ins.title}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!performance && !bestPicksForRole.length && (
            <div className="bg-surface border border-border rounded-lg p-5 text-center">
              <p className="text-text-muted text-sm">
                Selecciona un campeón para ver tus estadísticas.
              </p>
            </div>
          )}
        </div>

        {/* Columna derecha: rival picks + counters */}
        {hasEnemy && (
          <div className="space-y-4">
            <div className="bg-surface border border-border rounded-lg p-4">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-3">
                Equipo rival — tus mejores picks contra ellos
              </p>
              <div className="space-y-4">
                {matchups.map((mu) => (
                  <div key={mu.enemyChampionId}>
                    {/* Enemy champion */}
                    <div className="flex items-center gap-2 mb-2">
                      {mu.enemyChampionName ? (
                        <>
                          <ChampionIcon championName={mu.enemyChampionName} size={28} rounded="sm" />
                          <span className="text-sm font-medium">{mu.enemyChampionName}</span>
                        </>
                      ) : (
                        <span className="text-sm text-text-muted">ID {mu.enemyChampionId}</span>
                      )}
                      <span className="text-xs text-text-muted ml-auto">vs</span>
                    </div>

                    {/* My counters */}
                    {mu.myBestCounters.length > 0 ? (
                      <div className="space-y-1 pl-2 border-l-2 border-border">
                        {mu.myBestCounters.map((c) => (
                          <div key={c.championName} className="flex items-center gap-2">
                            <ChampionIcon championName={c.championName} size={22} rounded="sm" />
                            <span className="text-xs text-text-muted flex-1">{c.championName}</span>
                            <span className={`text-xs font-bold ${c.winRate >= 55 ? 'text-green-400' : c.winRate >= 45 ? 'text-yellow-400' : 'text-red-400'}`}>
                              {c.winRate}%
                            </span>
                            <span className="text-xs text-text-muted/60">({c.matches}p)</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-text-muted pl-2">Sin historial contra este rival</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Recomendaciones ────────────────────────────────────────────────── */}
      <RecommendationsCard context={context} />
    </div>
  );
}

function RecommendationsCard({ context }: { context: ChampSelectContext }) {
  const { performance, myPosition, bestPicksForRole, matchups } = context;

  const tips: Array<{ msg: string; priority: 'high' | 'medium' | 'low' }> = [];

  // Champion-specific warnings
  if (performance) {
    const wr = Math.round((performance.wins / performance.matches) * 100);
    if (wr < 45) tips.push({ msg: `Win rate bajo (${wr}%) con este pick — considera otra opción`, priority: 'high' });
    if ((performance.avgScore ?? 100) < 45) tips.push({ msg: 'Rendimiento bajo con este campeón — juega conservador', priority: 'high' });
    if (performance.avgDeaths > 5) tips.push({ msg: `Promedio de ${performance.avgDeaths} muertes — prioriza no morir`, priority: 'medium' });
    if (wr >= 60 && (performance.avgScore ?? 0) >= 60) tips.push({ msg: `Buen historial (${wr}% WR) — confía en tu juego`, priority: 'low' });
  }

  // Role-specific tips
  const posLower = myPosition.toLowerCase();
  if (posLower === 'jungle') tips.push({ msg: 'Controla los objetivos del mapa en lugar de farmear de más', priority: 'low' });
  if (posLower === 'utility') tips.push({ msg: 'Prioriza visión: coloca wards antes de cada drag/barón', priority: 'low' });
  if (posLower === 'bottom') tips.push({ msg: 'Coordina con tu support para conseguir ventaja en los primeros 5 min', priority: 'low' });

  // Best pick suggestion if no champion selected or bad WR
  if (bestPicksForRole.length > 0) {
    const best = bestPicksForRole[0]!;
    if (!performance || (performance.wins / performance.matches) < 0.5) {
      if (best.winRate >= 55) {
        tips.push({ msg: `Tu mejor pick aquí es ${best.championName} (${best.winRate}% WR en ${best.matches}p)`, priority: 'medium' });
      }
    }
  }

  // Matchup warnings
  for (const mu of matchups) {
    if (mu.myBestCounters.length === 0 && mu.enemyChampionName) {
      tips.push({ msg: `Sin historial vs ${mu.enemyChampionName} — juega seguro`, priority: 'medium' });
    }
    const worstCounter = mu.myBestCounters.find((c) => c.winRate < 40 && c.matches >= 3);
    if (worstCounter && mu.enemyChampionName) {
      tips.push({ msg: `${worstCounter.championName} tiene solo ${worstCounter.winRate}% WR vs ${mu.enemyChampionName}`, priority: 'high' });
    }
  }

  if (tips.length === 0) return null;

  const PRIORITY_STYLE: Record<string, string> = {
    high: 'border-red-500/30 bg-red-500/5',
    medium: 'border-yellow-500/30 bg-yellow-500/5',
    low: 'border-green-500/30 bg-green-500/5',
  };
  const PRIORITY_ICON: Record<string, string> = { high: '!', medium: '→', low: '✓' };
  const PRIORITY_COLOR: Record<string, string> = {
    high: 'text-red-400', medium: 'text-yellow-400', low: 'text-green-400',
  };

  const sorted = [...tips].sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return order[a.priority] - order[b.priority];
  });

  return (
    <div className="bg-surface border border-accent/20 rounded-lg p-4">
      <p className="text-xs font-semibold text-accent mb-3">Recomendaciones para esta partida</p>
      <div className="space-y-2">
        {sorted.slice(0, 5).map((r, i) => (
          <div key={i} className={`border rounded-lg p-3 flex items-start gap-2 ${PRIORITY_STYLE[r.priority]}`}>
            <span className={`font-bold flex-shrink-0 ${PRIORITY_COLOR[r.priority]}`}>
              {PRIORITY_ICON[r.priority]}
            </span>
            <p className="text-sm text-text-muted">{r.msg}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function PersonalNoteCard({ puuid, championName, onEdit }: { puuid: string; championName: string; onEdit: () => void }) {
  const { data } = useQuery({
    queryKey: ['champion-notes', puuid, championName],
    queryFn: () => api.get<{ content: string; updated_at: string | null }>(`/players/${puuid}/notes/${championName}`),
    staleTime: 10_000,
  });

  const hasNote = !!data?.content?.trim();

  return (
    <div className={`rounded-lg border p-4 flex items-start gap-3 ${hasNote ? 'bg-accent/5 border-accent/25' : 'bg-surface border-border'}`}>
      <svg className={`w-4 h-4 mt-0.5 flex-shrink-0 ${hasNote ? 'text-accent' : 'text-text-muted'}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
      </svg>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-1">
          Mis notas — {championName}
        </p>
        {hasNote ? (
          <p className="text-sm text-text whitespace-pre-wrap leading-relaxed">{data!.content}</p>
        ) : (
          <p className="text-sm text-text-muted/60 italic">Sin notas. Añade recordatorios para este campeón.</p>
        )}
      </div>
      <button
        onClick={onEdit}
        className="text-xs text-text-muted hover:text-accent transition-colors shrink-0 mt-0.5"
      >
        {hasNote ? 'Editar' : 'Añadir'}
      </button>
    </div>
  );
}
