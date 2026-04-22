import { useState, useMemo, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { MatchRowSkeleton } from '../components/skeleton';
import { ItemsRow } from '../components/items-row';
import { championSplashUrl, championIconUrl } from '../../lib/ddragon';
import { RuneDisplay } from '../components/rune-display';
import { SummonerSpells } from '../components/summoner-spells';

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
  scores: { farming: number; vision: number; fighting: number; macro: number; survivability: number; overall: number } | null;
}

const QUEUE_NAMES: Record<number, string> = {
  420: 'Ranked Solo', 440: 'Ranked Flex', 450: 'ARAM', 400: 'Normal Draft', 430: 'Normal Blind',
};

const STATUS_COLORS: Record<string, string> = {
  llm_enriched: 'bg-accent/20 text-accent',
  insights_ready: 'bg-green-500/20 text-green-400',
  timeline_synced: 'bg-blue-500/20 text-blue-400',
  raw_synced: 'bg-surface-2 text-text-muted',
  failed: 'bg-red-500/20 text-red-400',
};

const SCORE_COLOR = (n: number) =>
  n >= 70 ? 'text-green-400' : n >= 45 ? 'text-yellow-400' : 'text-red-400';

type ResultFilter = 'all' | 'win' | 'loss';
type StatusFilter = 'all' | 'analyzed' | 'not_analyzed';
type QueueFilter = 'all' | 420 | 440 | 'normal';
type RoleFilter = 'all' | 'TOP' | 'JUNGLE' | 'MIDDLE' | 'BOTTOM' | 'UTILITY';

const ROLE_LABELS: Record<RoleFilter, string> = {
  all: 'Todos', TOP: 'Top', JUNGLE: 'Jungla', MIDDLE: 'Mid', BOTTOM: 'Bot', UTILITY: 'Supp',
};

export function MatchListPage() {
  const player = useAppStore((s) => s.activePlayer);
  const qc = useQueryClient();
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [championFilter, setChampionFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [champOpen, setChampOpen] = useState(false);
  const champRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (champRef.current && !champRef.current.contains(e.target as Node)) setChampOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const { data: matches, isLoading } = useQuery({
    queryKey: ['match-summaries', player?.puuid, 50],
    queryFn: () => api.get<MatchSummary[]>(`/matches/by-puuid/${player!.puuid}/summary?limit=50`),
    enabled: !!player,
  });

  const sync = useMutation({
    mutationFn: () => api.post(`/players/${player!.puuid}/sync`, {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['match-summaries'] }),
  });

  const analyzeAll = useMutation({
    mutationFn: async () => {
      const toAnalyze = (matches ?? []).filter(
        (m) => m.processedStatus === 'timeline_synced' || m.processedStatus === 'raw_synced',
      );
      for (const m of toAnalyze) {
        await api.post(`/matches/${m.matchId}/analyze`, { puuid: player!.puuid });
      }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['match-summaries'] }),
  });

  if (!player) return <div className="text-text-muted">Sin jugador activo.</div>;

  const uniqueChampions = useMemo(() => {
    const seen = new Set<string>();
    return (matches ?? []).map((m) => m.championName).filter((c) => { if (seen.has(c)) return false; seen.add(c); return true; }).sort();
  }, [matches]);

  const filtered = (matches ?? []).filter((m) => {
    if (queueFilter === 420 && m.queueId !== 420) return false;
    if (queueFilter === 440 && m.queueId !== 440) return false;
    if (queueFilter === 'normal' && m.queueId !== 400 && m.queueId !== 430) return false;
    if (resultFilter === 'win' && !m.win) return false;
    if (resultFilter === 'loss' && m.win) return false;
    if (statusFilter === 'analyzed' && !m.scores) return false;
    if (statusFilter === 'not_analyzed' && m.scores) return false;
    if (championFilter && m.championName !== championFilter) return false;
    return true;
  });

  const activeFilterCount = [
    queueFilter !== 'all', resultFilter !== 'all', statusFilter !== 'all',
    championFilter !== '', roleFilter !== 'all',
  ].filter(Boolean).length;

  const QUEUE_TABS: { key: QueueFilter; label: string }[] = [
    { key: 'all', label: 'Todo' },
    { key: 420, label: 'Ranked Solo' },
    { key: 440, label: 'Ranked Flex' },
    { key: 'normal', label: 'Normal' },
  ];

  const unanalyzedCount = (matches ?? []).filter(
    (m) => m.processedStatus === 'timeline_synced' || m.processedStatus === 'raw_synced',
  ).length;

  return (
    <div className="space-y-4">
      {/* header */}
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Partidas</h1>
        <div className="flex gap-2">
          {unanalyzedCount > 0 && (
            <button
              onClick={() => analyzeAll.mutate()}
              disabled={analyzeAll.isPending}
              className="bg-surface-2 border border-border px-4 py-2 rounded text-sm hover:border-accent disabled:opacity-50 transition-colors"
            >
              {analyzeAll.isPending ? 'Analizando...' : `Analizar todo (${unanalyzedCount})`}
            </button>
          )}
          <button
            onClick={() => sync.mutate()}
            disabled={sync.isPending}
            className="bg-accent text-black px-4 py-2 rounded text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {sync.isPending ? 'Sincronizando...' : 'Sincronizar'}
          </button>
        </div>
      </div>

      {sync.isError && <p className="text-error text-sm">{String(sync.error)}</p>}
      {analyzeAll.isError && <p className="text-error text-sm">{String(analyzeAll.error)}</p>}

      {/* Queue + result tabs */}
      <div className="flex gap-2 flex-wrap">
        <div className="flex gap-1 bg-surface border border-border rounded-lg p-1">
          {QUEUE_TABS.map((tab) => (
            <button key={String(tab.key)} onClick={() => setQueueFilter(tab.key)}
              className={`px-3 py-1.5 rounded text-sm transition-colors ${queueFilter === tab.key ? 'bg-accent text-black font-medium' : 'text-text-muted hover:text-text'}`}>
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1 bg-surface border border-border rounded-lg p-1">
          {(['all', 'win', 'loss'] as const).map((f) => (
            <button key={f} onClick={() => setResultFilter(f)}
              className={`px-3 py-1.5 rounded text-sm transition-colors ${resultFilter === f ? 'bg-accent text-black font-medium' : 'text-text-muted hover:text-text'}`}>
              {f === 'all' ? 'Todo' : f === 'win' ? 'Victorias' : 'Derrotas'}
            </button>
          ))}
        </div>
        <div className="flex gap-1 bg-surface border border-border rounded-lg p-1">
          {(['all', 'analyzed', 'not_analyzed'] as const).map((f) => (
            <button key={f} onClick={() => setStatusFilter(f)}
              className={`px-3 py-1.5 rounded text-sm transition-colors ${statusFilter === f ? 'bg-accent text-black font-medium' : 'text-text-muted hover:text-text'}`}>
              {f === 'all' ? 'Todos' : f === 'analyzed' ? 'Analizadas' : 'Sin analizar'}
            </button>
          ))}
        </div>
      </div>

      {/* Champion dropdown + active chips */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Champion picker */}
        <div ref={champRef} className="relative">
          <button
            onClick={() => setChampOpen((v) => !v)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm transition-colors ${
              championFilter ? 'border-accent/60 bg-accent/10 text-text' : 'border-border bg-surface text-text-muted hover:border-accent/40'
            }`}
          >
            {championFilter ? (
              <>
                <img src={championIconUrl(championFilter)} alt="" className="w-5 h-5 rounded object-cover" />
                <span>{championFilter}</span>
              </>
            ) : (
              <span>Campeón</span>
            )}
            <svg className="w-3 h-3 ml-1" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {champOpen && (
            <div className="absolute top-full left-0 mt-1 z-40 bg-surface border border-border rounded-xl shadow-xl w-56 max-h-64 overflow-y-auto">
              <button
                onClick={() => { setChampionFilter(''); setChampOpen(false); }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-surface-2 transition-colors ${!championFilter ? 'text-accent font-medium' : 'text-text-muted'}`}
              >
                Todos los campeones
              </button>
              {uniqueChampions.map((champ) => (
                <button
                  key={champ}
                  onClick={() => { setChampionFilter(champ); setChampOpen(false); }}
                  className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-surface-2 transition-colors ${championFilter === champ ? 'text-accent' : 'text-text'}`}
                >
                  <img src={championIconUrl(champ)} alt="" className="w-6 h-6 rounded object-cover flex-shrink-0" />
                  {champ}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Active filter chips */}
        {championFilter && (
          <span className="flex items-center gap-1 text-xs bg-accent/15 text-accent border border-accent/30 px-2 py-1 rounded-full">
            {championFilter}
            <button onClick={() => setChampionFilter('')} className="hover:text-white ml-0.5">✕</button>
          </span>
        )}
        {resultFilter !== 'all' && (
          <span className="flex items-center gap-1 text-xs bg-surface-2 border border-border px-2 py-1 rounded-full text-text-muted">
            {resultFilter === 'win' ? 'Victorias' : 'Derrotas'}
            <button onClick={() => setResultFilter('all')} className="hover:text-text ml-0.5">✕</button>
          </span>
        )}
        {statusFilter !== 'all' && (
          <span className="flex items-center gap-1 text-xs bg-surface-2 border border-border px-2 py-1 rounded-full text-text-muted">
            {statusFilter === 'analyzed' ? 'Analizadas' : 'Sin analizar'}
            <button onClick={() => setStatusFilter('all')} className="hover:text-text ml-0.5">✕</button>
          </span>
        )}
        {activeFilterCount > 0 && (
          <button
            onClick={() => { setResultFilter('all'); setStatusFilter('all'); setChampionFilter(''); setQueueFilter('all'); setRoleFilter('all'); }}
            className="text-xs text-text-muted hover:text-text underline"
          >
            Limpiar todo
          </button>
        )}

        <span className="text-text-muted text-xs ml-auto">{filtered.length} partidas</span>
      </div>

      {isLoading && (
        <div className="space-y-2">{[...Array(5)].map((_, i) => <MatchRowSkeleton key={i} />)}</div>
      )}

      {!isLoading && filtered.length === 0 && (
        <div className="text-center py-12 text-text-muted border border-border rounded-xl">
          {(matches ?? []).length === 0
            ? 'Sin partidas. Sincroniza para descargar las últimas.'
            : 'No hay partidas con ese filtro.'}
        </div>
      )}

      <div className="space-y-2">
        {filtered.map((m) => (
          <MatchCard key={m.matchId} m={m} playerPuuid={player.puuid} />
        ))}
      </div>
    </div>
  );
}

function MatchCard({ m, playerPuuid }: { m: MatchSummary; playerPuuid: string }) {
  const csPerMin = m.gameDurationSeconds > 0
    ? (m.cs / (m.gameDurationSeconds / 60)).toFixed(1)
    : '—';

  return (
    <Link
      to={`/matches/${m.matchId}`}
      state={{ playerPuuid }}
      className={`flex items-center gap-3 bg-surface rounded-lg border overflow-hidden transition-all hover:brightness-110 hover:scale-[1.002] ${
        m.win ? 'border-l-4 border-l-green-500 border-y-border border-r-border' : 'border-l-4 border-l-red-500 border-y-border border-r-border'
      }`}
    >
      {/* Splash crop */}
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

      {/* Spells + runes */}
      <div className="flex items-center gap-1 flex-shrink-0 -ml-1">
        <SummonerSpells spells={m.summonerSpells} size={20} />
        <RuneDisplay runes={m.runes} size="sm" />
      </div>

      {/* KDA + stats */}
      <div className="flex-shrink-0 w-28">
        <p className="text-xs font-semibold text-text-muted">{m.championName}</p>
        <p className="text-sm font-bold">
          <span className="text-green-400">{m.kills}</span>
          <span className="text-text-muted mx-0.5">/</span>
          <span className="text-red-400">{m.deaths}</span>
          <span className="text-text-muted mx-0.5">/</span>
          <span className="text-accent">{m.assists}</span>
        </p>
        <p className="text-text-muted text-xs">
          {csPerMin} cs/m · {m.visionScore ?? '—'} vis
        </p>
        <p className="text-text-muted text-xs">
          {QUEUE_NAMES[m.queueId] ?? `Queue ${m.queueId}`}
          {' · '}{Math.round(m.gameDurationSeconds / 60)}m
        </p>
      </div>

      {/* Items */}
      <div className="flex-1 min-w-0">
        <ItemsRow items={m.items} size={26} showTrinket />
        <p className="text-text-muted text-xs mt-1.5">
          {new Date(m.gameCreation).toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' })}
        </p>
      </div>

      {/* Score + status */}
      <div className="flex-shrink-0 text-right flex flex-col items-end gap-1 pr-3">
        {m.scores ? (
          <span className={`text-2xl font-bold tabular-nums ${SCORE_COLOR(m.scores.overall)}`}>
            {m.scores.overall}
          </span>
        ) : (
          <span className="text-text-muted text-sm">—</span>
        )}
        <span className={`text-xs px-2 py-0.5 rounded ${STATUS_COLORS[m.processedStatus] ?? 'bg-surface-2 text-text-muted'}`}>
          {m.processedStatus.replace(/_/g, ' ')}
        </span>
      </div>
    </Link>
  );
}
