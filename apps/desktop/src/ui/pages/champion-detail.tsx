import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { championSplashUrl, championIconUrl } from '../../lib/ddragon';
import { InsightBadge } from '../components/insight-badge';
import { ItemsRow } from '../components/items-row';
import { RuneDisplay } from '../components/rune-display';
import { SummonerSpells } from '../components/summoner-spells';
import { MatchRowSkeleton, EmptyState } from '../components/skeleton';
import { ChampionNotesModal } from '../components/champion-notes-modal';
import type { ChampionPoolEntry } from '../components/champion-performance-card';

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

function winRateColor(wr: number) {
  return wr >= 60 ? 'text-green-400' : wr >= 50 ? 'text-text' : wr >= 40 ? 'text-yellow-400' : 'text-red-400';
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 60) return `hace ${min}m`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h}h`;
  return `hace ${Math.floor(h / 24)}d`;
}

export function ChampionDetailPage() {
  const { name } = useParams<{ name: string }>();
  const navigate = useNavigate();
  const player = useAppStore((s) => s.activePlayer);
  const [showNotes, setShowNotes] = useState(false);
  const puuid = player?.puuid;

  const { data: pool } = useQuery({
    queryKey: ['champion-pool-full', puuid],
    queryFn: () => api.get<ChampionPoolEntry[]>(`/players/${puuid}/champion-pool?limit=50`),
    enabled: !!puuid,
    staleTime: 60_000,
  });

  const { data: allMatches, isLoading } = useQuery({
    queryKey: ['match-summaries', puuid, 100],
    queryFn: () => api.get<MatchSummary[]>(`/matches/by-puuid/${puuid}/summary?limit=100`),
    enabled: !!puuid,
    staleTime: 30_000,
  });

  if (!name || !puuid || !player) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-muted">Sin jugador activo.</p>
      </div>
    );
  }

  const champEntry = pool?.find((c) => c.championName.toLowerCase() === name.toLowerCase());
  const champMatches = (allMatches ?? []).filter(
    (m) => m.championName.toLowerCase() === name.toLowerCase(),
  );

  const wins = champMatches.filter((m) => m.win).length;
  const losses = champMatches.length - wins;
  const analyzedMatches = champMatches.filter((m) => m.scores).length;
  const avgScore = analyzedMatches > 0
    ? Math.round(champMatches.filter((m) => m.scores).reduce((s, m) => s + m.scores!.overall, 0) / analyzedMatches)
    : null;

  return (
    <div className="space-y-5">
      {/* Back */}
      <button
        onClick={() => navigate(-1)}
        className="text-text-muted hover:text-text text-sm flex items-center gap-1.5 transition-colors"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
        </svg>
        Volver
      </button>

      {/* Hero */}
      <div className="relative bg-surface border border-border rounded-xl overflow-hidden">
        <img
          src={championSplashUrl(name)}
          alt={name}
          className="absolute inset-0 w-full h-full object-cover object-top opacity-25 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-surface/95 via-surface/85 to-transparent pointer-events-none" />

        <div className="relative p-6 flex items-center gap-6">
          {/* Champion icon */}
          <div className="flex-shrink-0">
            <img
              src={championIconUrl(name)}
              alt={name}
              className="w-20 h-20 rounded-xl border-2 border-accent/40 object-cover shadow-lg"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
            />
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-3xl font-bold">{name}</h1>
              {champEntry && <InsightBadge label={champEntry.performanceTag} size="md" />}
            </div>
            <div className="flex items-center gap-4 mt-2 text-sm text-text-muted flex-wrap">
              <span>{champMatches.length} partidas</span>
              {champMatches.length > 0 && (
                <>
                  <span className="opacity-40">·</span>
                  <span className="text-green-400 font-medium">{wins}V</span>
                  <span className="text-red-400 font-medium">{losses}D</span>
                </>
              )}
              {champEntry && (
                <>
                  <span className="opacity-40">·</span>
                  <span className={`font-bold ${winRateColor(champEntry.winRate)}`}>{champEntry.winRate}% WR</span>
                  <span className="opacity-40">·</span>
                  <span>{champEntry.kda} KDA</span>
                </>
              )}
            </div>
          </div>

          {/* Avg score + notes button */}
          <div className="flex-shrink-0 flex flex-col items-end gap-3">
            {avgScore != null && (
              <div className="text-center">
                <div className={`text-4xl font-bold tabular-nums ${SCORE_COLOR(avgScore)}`}>{avgScore}</div>
                <div className="text-xs text-text-muted mt-1">score medio</div>
              </div>
            )}
            <button
              onClick={() => setShowNotes(true)}
              className="flex items-center gap-1.5 text-xs bg-surface-2 border border-border px-3 py-1.5 rounded hover:border-accent/40 hover:text-accent transition-colors text-text-muted"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
              </svg>
              Mis notas
            </button>
          </div>
        </div>
      </div>

      {/* KPI strip */}
      {champEntry && (
        <div className="grid grid-cols-5 gap-3">
          {[
            { label: 'Win Rate', value: `${champEntry.winRate}%`, color: winRateColor(champEntry.winRate) },
            { label: 'KDA', value: champEntry.kda, color: 'text-text' },
            { label: 'Kills', value: `${champEntry.avgKills}`, color: 'text-green-400' },
            { label: 'CS/min', value: champEntry.avgCsPerMin, color: 'text-text' },
            { label: 'Score', value: champEntry.avgScore ?? '–', color: champEntry.avgScore ? SCORE_COLOR(champEntry.avgScore) : 'text-text-muted' },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-surface border border-border rounded-lg p-4 text-center">
              <div className={`text-xl font-bold tabular-nums ${color}`}>{value}</div>
              <div className="text-xs text-text-muted mt-1">{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Score breakdown bars */}
      {champEntry && champEntry.avgScore != null && analyzedMatches > 0 && (
        <div className="bg-surface border border-border rounded-lg p-5">
          <h2 className="text-sm font-semibold text-text-muted mb-3">
            Perfil de rendimiento <span className="font-normal">({analyzedMatches} partidas analizadas)</span>
          </h2>
          <div className="space-y-2.5">
            {([
              ['Farmeo', 'farming'],
              ['Visión', 'vision'],
              ['Peleas', 'fighting'],
              ['Macro', 'macro'],
              ['Superv.', 'survivability'],
            ] as const).map(([label, key]) => {
              const scores = champMatches
                .filter((m) => m.scores)
                .map((m) => m.scores![key]);
              if (scores.length === 0) return null;
              const avg = Math.round(scores.reduce((s, v) => s + v, 0) / scores.length);
              const barColor = avg >= 70 ? 'bg-green-400' : avg >= 45 ? 'bg-yellow-400' : 'bg-red-400';
              return (
                <div key={key} className="flex items-center gap-3">
                  <span className="text-xs text-text-muted w-14 shrink-0">{label}</span>
                  <div className="flex-1 h-1.5 bg-surface-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out ${barColor}`}
                      style={{ width: `${avg}%` }}
                    />
                  </div>
                  <span className={`text-xs font-bold w-6 text-right ${SCORE_COLOR(avg)}`}>{avg}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Match history for this champion */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">
            Partidas con {name}
            <span className="text-text-muted font-normal text-sm ml-2">({champMatches.length})</span>
          </h2>
          <Link to="/matches" className="text-accent text-sm hover:opacity-80">Ver todas →</Link>
        </div>

        {isLoading && (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => <MatchRowSkeleton key={i} />)}
          </div>
        )}

        {!isLoading && champMatches.length === 0 && (
          <EmptyState
            icon="champion"
            title={`Sin partidas con ${name}`}
            description="Sincroniza tu historial para ver tus partidas con este campeón."
          />
        )}

        <div className="space-y-2">
          {champMatches.map((m) => (
            <ChampMatchRow key={m.matchId} m={m} playerPuuid={puuid} />
          ))}
        </div>
      </div>

      {/* Notes modal */}
      {showNotes && (
        <ChampionNotesModal
          puuid={puuid}
          championName={name}
          onClose={() => setShowNotes(false)}
        />
      )}
    </div>
  );
}

function ChampMatchRow({ m, playerPuuid }: { m: MatchSummary; playerPuuid: string }) {
  return (
    <Link
      to={`/matches/${m.matchId}`}
      state={{ playerPuuid }}
      className={`flex items-center gap-3 bg-surface rounded-lg border overflow-hidden transition-all hover:brightness-110 hover:scale-[1.002] ${
        m.win
          ? 'border-l-4 border-l-green-500 border-y-border border-r-border'
          : 'border-l-4 border-l-red-500 border-y-border border-r-border'
      }`}
    >
      {/* Result pill */}
      <div className={`flex-shrink-0 w-10 text-center py-4 text-xs font-bold ${m.win ? 'text-green-400' : 'text-red-400'}`}>
        {m.win ? 'V' : 'D'}
      </div>

      {/* Spells + runes */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <SummonerSpells spells={m.summonerSpells} size={20} />
        <RuneDisplay runes={m.runes} size="sm" />
      </div>

      {/* KDA */}
      <div className="flex-shrink-0 w-24">
        <p className="text-sm font-bold leading-tight">
          <span className="text-green-400">{m.kills}</span>
          <span className="text-text-muted mx-0.5">/</span>
          <span className="text-red-400">{m.deaths}</span>
          <span className="text-text-muted mx-0.5">/</span>
          <span className="text-accent">{m.assists}</span>
        </p>
        <p className="text-text-muted text-xs">
          {QUEUE_NAMES[m.queueId] ?? '?'} · {Math.round(m.gameDurationSeconds / 60)}m
        </p>
      </div>

      {/* Items */}
      <div className="flex-1 min-w-0">
        <ItemsRow items={m.items} size={22} showTrinket />
      </div>

      {/* CS + vision */}
      <div className="hidden md:flex gap-4 text-xs text-text-muted flex-shrink-0">
        {m.cs > 0 && <span>{m.cs}cs ({(m.cs / (m.gameDurationSeconds / 60)).toFixed(1)}/m)</span>}
        {m.visionScore != null && <span>{m.visionScore} vis</span>}
      </div>

      {/* Date */}
      <div className="text-xs text-text-muted flex-shrink-0 pr-1">
        {relativeTime(m.gameCreation)}
      </div>

      {/* Score */}
      <div className="flex-shrink-0 pr-3 w-12 text-right">
        {m.scores ? (
          <span className={`text-lg font-bold tabular-nums ${SCORE_COLOR(m.scores.overall)}`}>
            {m.scores.overall}
          </span>
        ) : (
          <span className={`text-xs px-1.5 py-0.5 rounded ${STATUS_COLORS[m.processedStatus] ?? 'bg-surface-2 text-text-muted'}`}>
            {m.processedStatus === 'raw_synced' ? 'sin análisis' : m.processedStatus.replace(/_/g, ' ')}
          </span>
        )}
      </div>
    </Link>
  );
}
