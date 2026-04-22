import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { MatchRowSkeleton, EmptyState } from '../components/skeleton';
import { championSplashUrl, championIconUrl } from '../../lib/ddragon';
import { useCountUp } from '../../lib/use-count-up';
import type { ChampionPoolEntry } from '../components/champion-performance-card';
import { ItemsRow } from '../components/items-row';
import { RuneDisplay } from '../components/rune-display';
import { SummonerSpells } from '../components/summoner-spells';
import { RankedHero, type RankedEntry, type LpTimelinePoint } from '../components/ranked-hero';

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
  items: number[] | null;
  summonerSpells: string[] | null;
  runes: unknown | null;
  scores: CategoryScores | null;
}

interface CategoryScores {
  farming: number; vision: number; fighting: number;
  macro: number; survivability: number; overall: number;
}

interface TrendMatch {
  matchId: string; gameCreation: string; win: boolean;
  champion: string; scores: CategoryScores;
}

interface TrendsData {
  matches: TrendMatch[];
  averages: CategoryScores;
  recurringIssues: Array<{ category: string; count: number }>;
}

interface FocusPlan {
  analyzedMatches: number;
  topIssues: Array<{ category: string; title: string; count: number; matchesAffected: number; severity: string; action: string }>;
  weeklyGoals: string[];
  heroCategory: { category: string; avgScore: number; label: string } | null;
}

interface SyncStatus {
  isSyncing: boolean;
  lastSyncAt: string | null;
  lastResult: { synced: number } | null;
}

interface SessionGoal {
  goal_type: 'cs' | 'vision' | 'wins' | 'no_early_death' | 'custom';
  target: number | null;
  custom_text: string | null;
}

interface SessionData {
  hasSession: boolean;
  matchCount?: number;
  wins?: number;
  losses?: number;
  avgScore?: number | null;
  scoreTrend?: 'improving' | 'declining' | 'stable' | null;
  tiltRisk?: 'none' | 'warning' | 'high';
  tiltReason?: string | null;
  dominantChampion?: string | null;
  sessionDurationMinutes?: number;
}

const CATEGORY_LABEL: Record<string, string> = {
  farming: 'Farmeo', vision: 'Visión', fighting: 'Peleas', macro: 'Macro', survivability: 'Superv.', overall: 'Global',
};

const SCORE_COLOR = (n: number) =>
  n >= 70 ? 'text-green-400' : n >= 45 ? 'text-yellow-400' : 'text-red-400';

const STATUS_COLORS: Record<string, string> = {
  llm_enriched: 'bg-accent/20 text-accent',
  insights_ready: 'bg-green-500/20 text-green-400',
  timeline_synced: 'bg-blue-500/20 text-blue-400',
  raw_synced: 'bg-surface-2 text-text-muted',
  failed: 'bg-red-500/20 text-red-400',
};

function computeStreak(matches: { win: boolean }[]): { type: 'win' | 'loss'; count: number } | null {
  if (matches.length === 0) return null;
  const type = matches[0]!.win ? 'win' : 'loss';
  let count = 0;
  for (const m of matches) {
    if (m.win === (type === 'win')) count++;
    else break;
  }
  return { type, count };
}

function scoreTrend(matches: TrendMatch[], key: keyof CategoryScores): 'up' | 'down' | 'same' {
  const recent = matches.slice(0, 5);
  const prev = matches.slice(5, 10);
  if (recent.length < 3 || prev.length < 3) return 'same';
  const avg = (arr: TrendMatch[]) => arr.reduce((s, m) => s + m.scores[key], 0) / arr.length;
  const diff = avg(recent) - avg(prev);
  if (diff > 2) return 'up';
  if (diff < -2) return 'down';
  return 'same';
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h}h`;
  return `hace ${Math.floor(h / 24)}d`;
}

export function DashboardPage() {
  const player = useAppStore((s) => s.activePlayer);
  const qc = useQueryClient();

  const { data: matches, isLoading } = useQuery({
    queryKey: ['match-summaries', player?.puuid, 5],
    queryFn: () => api.get<MatchSummary[]>(`/matches/by-puuid/${player!.puuid}/summary?limit=5`),
    enabled: !!player,
  });

  const { data: trends } = useQuery({
    queryKey: ['trends', player?.puuid, 10],
    queryFn: () => api.get<TrendsData>(`/players/${player!.puuid}/trends?limit=10`),
    enabled: !!player,
  });

  const { data: focusPlan } = useQuery({
    queryKey: ['focus-plan', player?.puuid],
    queryFn: () => api.get<FocusPlan>(`/players/${player!.puuid}/focus-plan`),
    enabled: !!player,
    retry: false,
  });

  const { data: session } = useQuery({
    queryKey: ['session', player?.puuid],
    queryFn: () => api.get<SessionData>(`/players/${player!.puuid}/session`),
    enabled: !!player,
    refetchInterval: 60_000,
    retry: false,
  });

  const { data: ranked } = useQuery({
    queryKey: ['ranked', player?.puuid],
    queryFn: () => api.get<RankedEntry[]>(`/players/${player!.puuid}/ranked`),
    enabled: !!player,
  });

  const { data: lpTimeline } = useQuery({
    queryKey: ['lp-timeline', player?.puuid],
    queryFn: () => api.get<LpTimelinePoint[]>(`/players/${player!.puuid}/lp-timeline`),
    enabled: !!player,
  });

  const { data: champPool } = useQuery({
    queryKey: ['champion-pool-full', player?.puuid],
    queryFn: () => api.get<ChampionPoolEntry[]>(`/players/${player!.puuid}/champion-pool?limit=5`),
    enabled: !!player,
    staleTime: 60_000,
  });

  const { data: syncStatus } = useQuery({
    queryKey: ['sync-status-dash'],
    queryFn: () => api.get<SyncStatus>('/sync/status'),
    refetchInterval: 30_000,
    retry: false,
  });

  const { data: sessionGoal, refetch: refetchGoal } = useQuery({
    queryKey: ['session-goal', player?.puuid],
    queryFn: () => api.get<SessionGoal | null>(`/players/${player!.puuid}/session-goal`),
    enabled: !!player,
    retry: false,
  });

  const sync = useMutation({
    mutationFn: () => api.post(`/players/${player!.puuid}/sync`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['match-summaries'] });
      void qc.invalidateQueries({ queryKey: ['matches'] });
      void qc.invalidateQueries({ queryKey: ['ranked'] });
      void qc.invalidateQueries({ queryKey: ['lp-timeline'] });
      void qc.invalidateQueries({ queryKey: ['trends'] });
    },
  });

  if (!player) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-text-muted mb-4">No hay jugador activo.</p>
          <Link to="/" className="bg-accent text-black px-4 py-2 rounded font-medium text-sm">
            Conectar cuenta
          </Link>
        </div>
      </div>
    );
  }

  const soloEntry = ranked?.find((r) => r.queueType === 'RANKED_SOLO_5x5') ?? null;
  const flexEntry  = ranked?.find((r) => r.queueType === 'RANKED_FLEX_SR')  ?? null;
  const hasAnalyzed = (trends?.matches.length ?? 0) > 0;
  const streak = trends ? computeStreak(trends.matches) : null;
  const trendMatches = trends?.matches ?? [];

  return (
    <div className="space-y-6">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            {player.riotGameName}
            <span className="text-text-muted text-base ml-2">#{player.riotTagLine}</span>
          </h1>
          <p className="text-text-muted text-sm mt-0.5">{player.region} · {player.platform}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button
            onClick={() => sync.mutate()}
            disabled={sync.isPending}
            className="bg-accent text-black px-4 py-2 rounded text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {sync.isPending ? 'Sincronizando...' : 'Sincronizar'}
          </button>
          {syncStatus?.lastSyncAt && (
            <p className="text-xs text-text-muted">
              {syncStatus.isSyncing ? (
                <span className="text-yellow-400">Sincronizando...</span>
              ) : (
                <>Auto-sync: {relativeTime(syncStatus.lastSyncAt)}</>
              )}
            </p>
          )}
        </div>
      </div>

      {sync.isError && <p className="text-error text-sm">{String(sync.error)}</p>}

      {/* ── Streak + stats strip ─────────────────────────────────────────── */}
      {hasAnalyzed && streak && streak.count > 0 && (
        <div className="flex items-center gap-4">
          <div className={`flex items-center gap-2 px-4 py-2 rounded-lg border ${
            streak.type === 'win'
              ? 'border-green-500/40 bg-green-500/10'
              : 'border-red-500/40 bg-red-500/10'
          }`}>
            <span className={`text-2xl font-bold tabular-nums ${streak.type === 'win' ? 'text-green-400' : 'text-red-400'}`}>
              {streak.count}
            </span>
            <span className={`text-sm font-medium ${streak.type === 'win' ? 'text-green-400' : 'text-red-400'}`}>
              {streak.type === 'win' ? 'victorias' : 'derrotas'} seguidas
            </span>
          </div>
          {syncStatus?.lastResult?.synced ? (
            <p className="text-xs text-text-muted">
              +{syncStatus.lastResult.synced} partidas en el último sync
            </p>
          ) : null}
        </div>
      )}

      {/* ── Session Goal ─────────────────────────────────────────────────── */}
      <SessionGoalCard
        puuid={player.puuid}
        goal={sessionGoal ?? null}
        onSaved={() => void refetchGoal()}
      />

      {/* ── RANKED HERO ──────────────────────────────────────────────────── */}
      {ranked !== undefined && (
        <RankedHero
          puuid={player.puuid}
          solo={soloEntry}
          flex={flexEntry}
          timeline={lpTimeline ?? []}
          compact
          onRefresh={() => {
            void qc.invalidateQueries({ queryKey: ['ranked'] });
            void qc.invalidateQueries({ queryKey: ['lp-timeline'] });
          }}
        />
      )}

      {/* ── Avg scores + trend arrows ─────────────────────────────────────── */}
      {hasAnalyzed && trends && (
        <div className="bg-surface rounded-lg p-5 border border-border">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-text-muted">
              Promedios (últimas {trends.matches.length} partidas)
            </h2>
            {trendMatches.length >= 10 && (
              <p className="text-xs text-text-muted">vs partidas anteriores</p>
            )}
          </div>
          <div className="grid grid-cols-6 gap-3">
            {(['overall', 'farming', 'vision', 'fighting', 'macro', 'survivability'] as const).map((key) => {
              const trend = scoreTrend(trendMatches, key);
              const score = trends.averages[key];
              const barColor = score >= 70 ? 'bg-green-400' : score >= 45 ? 'bg-yellow-400' : 'bg-red-400';
              return (
                <div key={key} className="text-center animate-fade-in">
                  <div className="flex items-center justify-center gap-1">
                    <ScoreDisplay value={score} />
                    {trend !== 'same' && (
                      <span className={`text-sm font-bold leading-none ${trend === 'up' ? 'text-green-400' : 'text-red-400'}`}>
                        {trend === 'up' ? '↑' : '↓'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-text-muted mt-1">{CATEGORY_LABEL[key]}</div>
                  <div className="mt-1.5 h-1 bg-surface-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out ${barColor}`}
                      style={{ width: `${score}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {trends.recurringIssues.length > 0 && (
            <div className="mt-4 pt-4 border-t border-border">
              <p className="text-xs text-text-muted mb-1">Problema principal:</p>
              <p className="text-sm font-medium text-error">
                {CATEGORY_LABEL[trends.recurringIssues[0]!.category] ?? trends.recurringIssues[0]!.category}
                <span className="text-text-muted font-normal ml-2">({trends.recurringIssues[0]!.count} veces)</span>
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── Champion strip ───────────────────────────────────────────────── */}
      {champPool && champPool.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-text-muted">Tus campeones</h2>
            <Link to="/profile" className="text-accent text-xs">Ver perfil →</Link>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {champPool.map((champ, i) => (
              <div key={champ.championName} className={`animate-fade-in stagger-${Math.min(i + 1, 5) as 1|2|3|4|5}`}>
                <ChampionStripCard champ={champ} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Recent matches ───────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">Partidas recientes</h2>
          <Link to="/matches" className="text-accent text-sm">Ver todas →</Link>
        </div>

        {isLoading && (
          <div className="space-y-2">
            {[...Array(3)].map((_, i) => <MatchRowSkeleton key={i} />)}
          </div>
        )}

        {matches?.length === 0 && !isLoading && (
          <EmptyState
            icon="sync"
            title="Sin partidas"
            description="Pulsa Sincronizar para descargar tu historial de Riot."
            action={{ label: 'Sincronizar', onClick: () => sync.mutate() }}
          />
        )}

        <div className="space-y-2">
          {matches?.map((m) => (
            <DashboardMatchRow key={m.matchId} m={m} playerPuuid={player.puuid} />
          ))}
        </div>
      </div>

      {!hasAnalyzed && !isLoading && matches && matches.length > 0 && (
        <p className="text-text-muted text-sm text-center">
          Abre una partida y pulsa "Analizar" para ver tus puntuaciones aquí.
        </p>
      )}

      {/* ── Session summary ──────────────────────────────────────────────── */}
      {session?.hasSession && (
        <SessionCard session={session} />
      )}

      {/* ── Weekly Focus ─────────────────────────────────────────────────── */}
      {focusPlan && focusPlan.topIssues.length > 0 && (
        <div className="bg-surface rounded-lg border border-border overflow-hidden">
          {/* Hero — worst category */}
          {focusPlan.heroCategory && (
            <div className={`px-5 py-4 border-b border-border flex items-center justify-between ${
              focusPlan.heroCategory.avgScore < 45 ? 'bg-red-500/5' :
              focusPlan.heroCategory.avgScore < 65 ? 'bg-yellow-500/5' : 'bg-green-500/5'
            }`}>
              <div>
                <p className="text-xs text-text-muted uppercase tracking-wide font-semibold mb-1">
                  Tu mayor problema ahora
                </p>
                <p className="font-bold text-base">{focusPlan.heroCategory.label}</p>
                <p className="text-text-muted text-xs mt-0.5">
                  Score promedio <span className={`font-semibold ${SCORE_COLOR(focusPlan.heroCategory.avgScore)}`}>{focusPlan.heroCategory.avgScore}</span>
                  {' · '}basado en {focusPlan.analyzedMatches} partidas
                </p>
              </div>
              <div className={`text-4xl font-bold tabular-nums ${SCORE_COLOR(focusPlan.heroCategory.avgScore)}`}>
                {focusPlan.heroCategory.avgScore}
              </div>
            </div>
          )}

          <div className="p-5">
            {/* Top issues */}
            <div className="space-y-2 mb-4">
              {focusPlan.topIssues.map((issue, i) => (
                <div key={i} className="flex items-start gap-3 py-2 border-b border-border last:border-0">
                  <span className={`text-xs px-1.5 py-0.5 rounded font-mono mt-0.5 shrink-0 ${
                    issue.severity === 'high'   ? 'bg-red-500/20 text-red-400' :
                    issue.severity === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                                                  'bg-blue-500/20 text-blue-400'
                  }`}>
                    {issue.matchesAffected}p
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{issue.title}</p>
                    {issue.action && (
                      <p className="text-accent text-xs mt-0.5">→ {issue.action}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const QUEUE_NAMES_DASH: Record<number, string> = {
  420: 'Ranked Solo', 440: 'Ranked Flex', 450: 'ARAM', 400: 'Normal', 430: 'Normal',
};

function SessionCard({ session }: { session: SessionData }) {
  const { matchCount = 0, wins = 0, losses = 0, avgScore, scoreTrend, tiltRisk, tiltReason, dominantChampion, sessionDurationMinutes = 0 } = session;

  const TILT_STYLE: Record<string, string> = {
    high:    'border-red-500/40 bg-red-500/5',
    warning: 'border-yellow-500/40 bg-yellow-500/5',
    none:    'border-border',
  };

  const TREND_ICON: Record<string, string> = {
    improving: '↑',
    declining: '↓',
    stable: '→',
  };
  const TREND_COLOR: Record<string, string> = {
    improving: 'text-green-400',
    declining: 'text-red-400',
    stable: 'text-text-muted',
  };

  return (
    <div className={`bg-surface rounded-lg border p-5 ${TILT_STYLE[tiltRisk ?? 'none']}`}>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="font-semibold text-sm">Sesión de hoy</h2>
          <p className="text-text-muted text-xs mt-0.5">
            {matchCount} {matchCount === 1 ? 'partida' : 'partidas'} · {sessionDurationMinutes} min
            {dominantChampion && ` · ${dominantChampion}`}
          </p>
        </div>
        {tiltRisk !== 'none' && (
          <span className={`text-xs font-semibold px-2 py-1 rounded ${
            tiltRisk === 'high' ? 'bg-red-500/20 text-red-400' : 'bg-yellow-500/20 text-yellow-400'
          }`}>
            {tiltRisk === 'high' ? '⚠ STOP' : '⚠ Cuidado'}
          </span>
        )}
      </div>

      <div className="flex items-center gap-6">
        <div className="text-center">
          <p className="text-2xl font-bold">
            <span className="text-green-400">{wins}V</span>
            <span className="text-text-muted mx-1">/</span>
            <span className="text-red-400">{losses}D</span>
          </p>
          <p className="text-xs text-text-muted mt-0.5">
            {matchCount > 0 ? Math.round((wins / matchCount) * 100) : 0}% WR
          </p>
        </div>

        {avgScore != null && (
          <div className="text-center">
            <p className={`text-2xl font-bold ${SCORE_COLOR(avgScore)}`}>{avgScore}</p>
            <p className="text-xs text-text-muted mt-0.5">score promedio</p>
          </div>
        )}

        {scoreTrend && (
          <div className="text-center">
            <p className={`text-2xl font-bold ${TREND_COLOR[scoreTrend]}`}>{TREND_ICON[scoreTrend]}</p>
            <p className="text-xs text-text-muted mt-0.5">
              {scoreTrend === 'improving' ? 'mejorando' : scoreTrend === 'declining' ? 'bajando' : 'estable'}
            </p>
          </div>
        )}
      </div>

      {tiltReason && (
        <p className={`text-xs mt-3 pt-3 border-t ${tiltRisk === 'high' ? 'border-red-500/20 text-red-400' : 'border-yellow-500/20 text-yellow-400'}`}>
          {tiltReason}
        </p>
      )}
    </div>
  );
}

function DashboardMatchRow({ m, playerPuuid }: { m: MatchSummary; playerPuuid: string }) {
  return (
    <Link
      to={`/matches/${m.matchId}`}
      state={{ playerPuuid }}
      className={`block bg-surface rounded-lg border overflow-hidden transition-all hover:brightness-110 hover:scale-[1.002] ${
        m.win
          ? 'border-l-4 border-l-green-500 border-y-border border-r-border'
          : 'border-l-4 border-l-red-500 border-y-border border-r-border'
      }`}
    >
      <div className="flex items-center gap-3">
        {/* Champion splash crop */}
        <div className="relative flex-shrink-0 w-16 h-14 overflow-hidden">
          <img
            src={championSplashUrl(m.championName)}
            alt=""
            className="absolute inset-0 w-full h-full object-cover object-top scale-150 origin-top"
            loading="lazy"
          />
          <div className={`absolute inset-0 ${m.win ? 'bg-green-950/60' : 'bg-red-950/60'}`} />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent to-surface/80" />
          <div className={`absolute bottom-1 left-1 text-xs font-bold px-1.5 py-0.5 rounded ${m.win ? 'bg-green-600' : 'bg-red-600'} text-white leading-tight`}>
            {m.win ? 'V' : 'D'}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0 -ml-1">
          <SummonerSpells spells={m.summonerSpells} size={20} />
          <RuneDisplay runes={m.runes} size="sm" />
        </div>

        <div className="flex-shrink-0 w-24">
          <p className="text-xs font-semibold text-text-muted">{m.championName}</p>
          <p className="text-sm font-bold leading-tight">
            <span className="text-green-400">{m.kills}</span>
            <span className="text-text-muted mx-0.5">/</span>
            <span className="text-red-400">{m.deaths}</span>
            <span className="text-text-muted mx-0.5">/</span>
            <span className="text-accent">{m.assists}</span>
          </p>
          <p className="text-text-muted text-xs">
            {QUEUE_NAMES_DASH[m.queueId] ?? '?'} · {Math.round(m.gameDurationSeconds / 60)}m
          </p>
        </div>

        <div className="flex-1 min-w-0">
          <ItemsRow items={m.items} size={24} showTrinket />
        </div>

        <div className="flex-shrink-0 pr-3">
          {m.scores ? (
            <span className={`text-xl font-bold tabular-nums ${SCORE_COLOR(m.scores.overall)}`}>
              {m.scores.overall}
            </span>
          ) : (
            <span className={`text-xs px-2 py-0.5 rounded ${STATUS_COLORS[m.processedStatus] ?? 'bg-surface-2 text-text-muted'}`}>
              {m.processedStatus.replace(/_/g, ' ')}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

function ScoreDisplay({ value }: { value: number }) {
  const animated = useCountUp(value);
  return <span className={`text-xl font-bold ${SCORE_COLOR(animated)}`}>{animated}</span>;
}

function ChampionStripCard({ champ }: { champ: ChampionPoolEntry }) {
  const wrColor = champ.winRate >= 60 ? 'text-green-400' : champ.winRate >= 50 ? 'text-text' : champ.winRate >= 40 ? 'text-yellow-400' : 'text-red-400';
  return (
    <Link
      to={`/champions/${champ.championName}`}
      className="relative flex-shrink-0 w-28 h-20 rounded-lg overflow-hidden border border-border hover:border-accent/40 transition-all hover:scale-[1.03] group"
    >
      <img
        src={championSplashUrl(champ.championName)}
        alt={champ.championName}
        className="absolute inset-0 w-full h-full object-cover object-top scale-150 origin-top group-hover:scale-[1.6] transition-transform duration-300"
        loading="lazy"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
      <div className="absolute bottom-0 left-0 right-0 p-2">
        <div className="flex items-center justify-between">
          <img
            src={championIconUrl(champ.championName)}
            alt=""
            className="w-5 h-5 rounded object-cover border border-white/20"
          />
          <span className={`text-xs font-bold ${wrColor}`}>{champ.winRate}%</span>
        </div>
        <p className="text-white text-xs font-semibold truncate mt-0.5 leading-tight">{champ.championName}</p>
      </div>
    </Link>
  );
}

// ─── Session Goal Card ────────────────────────────────────────────────────────

const GOAL_OPTIONS: Array<{ type: SessionGoal['goal_type']; label: string; placeholder?: string; hasTarget: boolean }> = [
  { type: 'wins',          label: '🏆 Ganar N partidas',      placeholder: 'Ej: 3',  hasTarget: true  },
  { type: 'cs',            label: '⚔ Mejorar farmeo',         placeholder: 'Ej: 7',  hasTarget: true  },
  { type: 'vision',        label: '👁 Mejorar visión',         placeholder: 'Ej: 25', hasTarget: true  },
  { type: 'no_early_death',label: '🛡 No morir antes de min 8',                        hasTarget: false },
  { type: 'custom',        label: '📝 Objetivo personalizado',                         hasTarget: false },
];

const GOAL_DESCRIPTIONS: Record<string, (target: number | null) => string> = {
  wins:           (t) => `Ganar ${t ?? '?'} partida${(t ?? 0) !== 1 ? 's' : ''} hoy`,
  cs:             (t) => `Conseguir ${t ?? '?'} CS/min o más`,
  vision:         (t) => `Alcanzar ${t ?? '?'} pts de visión`,
  no_early_death: ()  => 'No morir antes del minuto 8',
  custom:         ()  => 'Objetivo personalizado',
};

function SessionGoalCard({ puuid, goal, onSaved }: { puuid: string; goal: SessionGoal | null; onSaved: () => void }) {
  const [editing, setEditing] = useState(!goal);
  const [type, setType] = useState<SessionGoal['goal_type']>(goal?.goal_type ?? 'wins');
  const [target, setTarget] = useState(String(goal?.target ?? ''));
  const [customText, setCustomText] = useState(goal?.custom_text ?? '');

  const save = useMutation({
    mutationFn: () => api.put(`/players/${puuid}/session-goal`, {
      goal_type: type,
      target: target ? parseInt(target, 10) : undefined,
      custom_text: customText || undefined,
    }),
    onSuccess: () => { setEditing(false); onSaved(); },
  });

  const remove = useMutation({
    mutationFn: () => api.put(`/players/${puuid}/session-goal`, { goal_type: 'custom', custom_text: '' }),
    onSuccess: onSaved,
  });

  const selectedOption = GOAL_OPTIONS.find((o) => o.type === type)!;

  if (!goal && !editing) return null;

  return (
    <div className={`rounded-xl border p-4 ${editing ? 'border-accent/30 bg-accent/5' : 'border-border bg-surface'}`}>
      {editing ? (
        <div className="space-y-3">
          <p className="text-sm font-semibold">¿Cuál es tu objetivo de hoy?</p>
          <div className="grid grid-cols-1 gap-1.5">
            {GOAL_OPTIONS.map((opt) => (
              <button
                key={opt.type}
                type="button"
                onClick={() => setType(opt.type)}
                className={`text-left px-3 py-2 rounded-lg text-sm border transition-colors ${
                  type === opt.type ? 'border-accent/50 bg-accent/10 text-text' : 'border-border text-text-muted hover:border-accent/30'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {selectedOption.hasTarget && (
            <input
              type="number"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={selectedOption.placeholder}
              className="w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent"
            />
          )}
          {type === 'custom' && (
            <input
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Escribe tu objetivo..."
              className="w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent"
            />
          )}
          <div className="flex gap-2">
            <button
              onClick={() => save.mutate()}
              disabled={save.isPending}
              className="bg-accent text-black px-4 py-2 rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              {save.isPending ? 'Guardando...' : 'Guardar objetivo'}
            </button>
            {goal && (
              <button onClick={() => setEditing(false)} className="text-sm text-text-muted hover:text-text px-3 py-2">
                Cancelar
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-4">
          <div className="text-2xl flex-shrink-0">🎯</div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-0.5">Objetivo de hoy</p>
            <p className="font-semibold text-sm">
              {goal?.goal_type === 'custom' && goal.custom_text
                ? goal.custom_text
                : GOAL_DESCRIPTIONS[goal?.goal_type ?? 'custom']?.(goal?.target ?? null) ?? ''}
            </p>
          </div>
          <button
            onClick={() => { setType(goal?.goal_type ?? 'wins'); setTarget(String(goal?.target ?? '')); setEditing(true); }}
            className="text-xs text-text-muted hover:text-accent transition-colors"
          >
            Cambiar
          </button>
        </div>
      )}
    </div>
  );
}
