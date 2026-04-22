import { useState, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useLocation, Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { profileIconUrl, championSplashUrl, rankMiniCrestUrl } from '../../lib/ddragon';
import { RankedHero, type RankedEntry, type LpTimelinePoint } from '../components/ranked-hero';
import { KpiStatCard } from '../components/kpi-stat-card';
import { ChampionPerformanceCard, type ChampionPoolEntry } from '../components/champion-performance-card';
import { StrengthWeaknessPanel } from '../components/strength-weakness-panel';
import { InsightBadge } from '../components/insight-badge';
import { PerformanceRadar } from '../components/performance-radar';
import { ChampionIcon } from '../components/champion-icon';
import { ItemsRow } from '../components/items-row';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ProfileStats {
  totalMatches: number;
  analyzedMatches: number;
  winRate: number;
  avgKda: number;
  avgCsPerMin: number;
  avgVisionScore: number;
  earlyDeathRate: number;
  mainRole: string;
  roleDistribution: Record<string, number>;
  strengths: string[];
  weaknesses: string[];
  recentForm: Array<{ win: boolean; champion: string; score: number | null }>;
}

interface RankedEntry_ extends RankedEntry {}

interface QueueStat {
  queueId: number;
  label: string;
  wins: number;
  losses: number;
  winRate: number;
  totalMatches: number;
  champions: ChampionPoolEntry[];
}

interface SharedMatch {
  matchId: string;
  gameCreation: string;
  gameDurationSeconds: number;
  queueId: number;
  win: boolean;
  championName: string;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  visionScore: number | null;
  goldEarned: number | null;
  items: number[] | null;
  summonerSpells: string[] | null;
  score: number | null;
}

const ROLE_LABEL: Record<string, string> = {
  TOP: 'Top', JUNGLE: 'Jungla', MIDDLE: 'Mid',
  BOTTOM: 'Bot', UTILITY: 'Support', UNKNOWN: 'Varios',
};
const QUEUE_NAMES: Record<number, string> = {
  420: 'Ranked Solo', 440: 'Ranked Flex', 450: 'ARAM', 400: 'Normal Draft', 430: 'Normal Blind',
};
const SCORE_COLOR = (n: number) =>
  n >= 70 ? 'text-green-400' : n >= 45 ? 'text-yellow-400' : 'text-red-400';
function winRateColor(wr: number) {
  return wr >= 60 ? 'green' : wr >= 50 ? 'default' : wr >= 40 ? 'yellow' : 'red';
}

// ─── Profile page ─────────────────────────────────────────────────────────────

export function ProfilePage() {
  const activePlayer = useAppStore((s) => s.activePlayer);
  const navigate = useNavigate();
  const location = useLocation();
  const { puuid: paramPuuid } = useParams<{ puuid?: string }>();
  const [activeQueueTab, setActiveQueueTab] = useState<number | null>(null);
  const qc = useQueryClient();

  const isOwnProfile = !paramPuuid || paramPuuid === activePlayer?.puuid;
  const puuid = paramPuuid ?? activePlayer?.puuid;
  const locationState = location.state as { riotGameName?: string; riotTagLine?: string; region?: string } | null;
  const syncedPuuidRef = useRef<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Sync other player's data on first visit per puuid — reset when navigating to different player
  useEffect(() => {
    if (isOwnProfile || !puuid || syncedPuuidRef.current === puuid) return;
    syncedPuuidRef.current = puuid;

    async function doSync() {
      setIsSyncing(true);
      setSyncError(null);
      try {
        await api.post(`/players/${puuid}/sync`, {
          region: locationState?.region || activePlayer?.region || 'EUW',
          riotGameName: locationState?.riotGameName,
          riotTagLine: locationState?.riotTagLine,
          skipTimeline: true,
          count: 10,
        });
        await Promise.all([
          qc.refetchQueries({ queryKey: ['identity', puuid] }),
          qc.refetchQueries({ queryKey: ['profile-stats', puuid] }),
          qc.refetchQueries({ queryKey: ['champion-pool', puuid] }),
          qc.refetchQueries({ queryKey: ['ranked', puuid] }),
          qc.refetchQueries({ queryKey: ['lp-timeline', puuid] }),
          qc.refetchQueries({ queryKey: ['queue-stats', puuid] }),
          qc.refetchQueries({ queryKey: ['shared-matches', puuid, activePlayer?.puuid] }),
        ]);
      } catch (e) {
        setSyncError(String(e));
      } finally {
        setIsSyncing(false);
      }
    }

    doSync();
  }, [puuid, isOwnProfile]); // eslint-disable-line react-hooks/exhaustive-deps

  // Get player identity for other players
  const { data: identity } = useQuery({
    queryKey: ['identity', puuid],
    queryFn: () => api.get<{ puuid: string; riotGameName: string; riotTagLine: string; region: string | null; profileIconId: number | null }>(`/players/${puuid}/identity`),
    enabled: !!puuid && !isOwnProfile,
    retry: false,
  });

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['profile-stats', puuid],
    queryFn: () => api.get<ProfileStats>(`/players/${puuid}/profile-stats?limit=50`),
    enabled: !!puuid,
  });

  const { data: champions, isLoading: champsLoading } = useQuery({
    queryKey: ['champion-pool', puuid],
    queryFn: () => api.get<ChampionPoolEntry[]>(`/players/${puuid}/champion-pool?limit=10`),
    enabled: !!puuid,
  });

  const { data: ranked, isLoading: rankedLoading, isFetching: rankedFetching } = useQuery({
    queryKey: ['ranked', puuid],
    queryFn: () => api.get<RankedEntry_[]>(`/players/${puuid}/ranked`),
    enabled: !!puuid,
  });

  const { data: lpTimeline, isLoading: lpTimelineLoading, isFetching: lpTimelineFetching } = useQuery({
    queryKey: ['lp-timeline', puuid],
    queryFn: () => api.get<LpTimelinePoint[]>(`/players/${puuid}/lp-timeline`),
    enabled: !!puuid,
  });

  const { data: queueStats } = useQuery({
    queryKey: ['queue-stats', puuid],
    queryFn: () => api.get<QueueStat[]>(`/players/${puuid}/queue-stats`),
    enabled: !!puuid,
  });

  const { data: trends } = useQuery({
    queryKey: ['trends', puuid, 20],
    queryFn: () => api.get<{ averages: { farming: number; vision: number; fighting: number; macro: number; survivability: number } }>(
      `/players/${puuid}/trends?limit=20`,
    ),
    enabled: !!puuid,
    retry: false,
  });

  // Shared matches — for other players, filtered to games they shared with us
  const { data: sharedMatches } = useQuery({
    queryKey: ['shared-matches', puuid, activePlayer?.puuid],
    queryFn: () => api.get<SharedMatch[]>(
      `/players/${puuid}/shared-matches?with=${activePlayer!.puuid}`,
    ),
    enabled: !!puuid && !isOwnProfile && !!activePlayer?.puuid,
  });

  // Build player display object from identity data (priority) or location state
  type PlayerDisplay = { riotGameName: string; riotTagLine: string; region: string; puuid: string; profileIconId: number | null };
  const player: PlayerDisplay | null = isOwnProfile
    ? activePlayer
    : puuid ? {
        riotGameName: identity?.riotGameName ?? locationState?.riotGameName ?? 'Jugador',
        riotTagLine:  identity?.riotTagLine  ?? locationState?.riotTagLine  ?? '?',
        region:       identity?.region ?? locationState?.region ?? '—',
        puuid,
        profileIconId: identity?.profileIconId ?? null,
      } : null;

  if (!player) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-muted">Sin jugador activo. Conecta una cuenta primero.</p>
      </div>
    );
  }

  const soloEntry = ranked?.find((r) => r.queueType === 'RANKED_SOLO_5x5') ?? null;
  const flexEntry  = ranked?.find((r) => r.queueType === 'RANKED_FLEX_SR')  ?? null;
  const queueTabs  = queueStats ?? [];
  const selectedQueue = activeQueueTab !== null
    ? queueTabs.find((q) => q.queueId === activeQueueTab) ?? queueTabs[0]
    : queueTabs[0];

  return (
    <div className="space-y-6">
      {/* ── Back button ───────────────────────────────────────────────────── */}
      {!isOwnProfile && (
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="text-text-muted hover:text-text text-sm flex items-center gap-1 transition-colors"
          >
            ← Volver
          </button>
          {isSyncing && (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <div className="w-3.5 h-3.5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              Importando datos del jugador...
            </div>
          )}
          {syncError && !isSyncing && (
            <span className="text-xs text-red-400">Error al importar: {syncError}</span>
          )}
        </div>
      )}

      {/* ── Profile Hero Banner ────────────────────────────────────────────── */}
      <div className="relative bg-surface border border-border rounded-xl overflow-hidden">
        {/* Splash background from most-played champion */}
        {champions?.[0] && (
          <div className="absolute inset-0 pointer-events-none">
            <img
              src={championSplashUrl(champions[0].championName)}
              alt=""
              className="w-full h-full object-cover object-top opacity-10"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/90 to-surface/30" />
          </div>
        )}

        <div className="relative p-6">
          <div className="flex items-center gap-5">
            {/* Profile icon + rank mini crest */}
            <div className="relative flex-shrink-0">
              {player.profileIconId ? (
                <img
                  src={profileIconUrl(player.profileIconId)}
                  alt="Icono"
                  className="w-20 h-20 rounded-full border-2 border-accent/50 object-cover shadow-lg shadow-black/40"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-surface-2 border-2 border-accent/50 flex items-center justify-center text-3xl font-bold text-accent">
                  {player.riotGameName.charAt(0).toUpperCase()}
                </div>
              )}
              {soloEntry && (
                <img
                  src={rankMiniCrestUrl(soloEntry.tier)}
                  alt={soloEntry.tier}
                  className="absolute -bottom-2 -right-2 w-9 h-9 drop-shadow-lg"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                />
              )}
            </div>

            {/* Name + meta */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-3xl font-bold leading-tight">{player.riotGameName}</h1>
                <span className="text-text-muted text-xl">#{player.riotTagLine}</span>
                {soloEntry && (
                  <span className="text-xs bg-accent/10 border border-accent/30 text-accent px-2 py-0.5 rounded font-semibold">
                    {soloEntry.tier} {soloEntry.rank}
                  </span>
                )}
                {!isOwnProfile && (
                  <span className="text-xs bg-surface-2 border border-border px-2 py-0.5 rounded text-text-muted">
                    Perfil local
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 mt-1 text-sm text-text-muted flex-wrap">
                {player.region && player.region !== '—' && <span>{player.region}</span>}
                {stats?.mainRole && (
                  <><span className="opacity-40">·</span><span>{ROLE_LABEL[stats.mainRole ?? 'UNKNOWN'] ?? stats.mainRole} principal</span></>
                )}
                {stats && stats.totalMatches > 0 && (
                  <><span className="opacity-40">·</span><span>{stats.totalMatches} partidas {isOwnProfile ? 'importadas' : 'en historial'}</span></>
                )}
              </div>

              {/* Recent form dots — larger + champion tooltip */}
              {stats && stats.recentForm.length > 0 && (
                <div className="flex items-center gap-1 mt-2.5">
                  <span className="text-xs text-text-muted mr-1.5">Forma:</span>
                  {stats.recentForm.map((m, i) => (
                    <div
                      key={i}
                      title={m.champion}
                      className={`w-3.5 h-3.5 rounded-full border transition-transform hover:scale-125 ${
                        m.win ? 'bg-green-400 border-green-500' : 'bg-red-500 border-red-600'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Insight badge */}
            {stats && stats.analyzedMatches > 0 && (
              <InsightBadge
                label={
                  stats.winRate >= 60 ? 'buen carry' :
                  stats.winRate >= 50 ? 'estable' :
                  stats.winRate < 40 ? 'alto riesgo' : 'inconsistente'
                }
                size="md"
              />
            )}
          </div>
        </div>
      </div>
      
      {/* ── RANKED ────────────────────────────────────────────────── */}
      {(rankedFetching || lpTimelineFetching) ? (
        <div className="bg-surface border border-border rounded-xl p-8 flex items-center justify-center">
          <div className="animate-spin w-8 h-8 border-2 border-accent border-t-transparent rounded-full" />
        </div>
      ) : ranked !== undefined && ranked.length > 0 ? (
        <div>
          <h2 className="text-lg font-semibold mb-3">Clasificatoria</h2>
          <RankedHero
            puuid={puuid!}
            solo={soloEntry}
            flex={flexEntry}
            timeline={lpTimeline ?? []}
            compact={false}
            onRefresh={() => {
              void qc.invalidateQueries({ queryKey: ['ranked'] });
              void qc.invalidateQueries({ queryKey: ['lp-timeline'] });
            }}
          />
        </div>
      ) : null}

      {/* ── KPI strip ─────────────────────────────────────────────────────── */}
      {(statsLoading || stats) && (
        <div>
          {!isOwnProfile && stats && stats.totalMatches > 0 && (
            <h2 className="text-lg font-semibold mb-3">
              Rendimiento en {stats.totalMatches} partida{stats.totalMatches !== 1 ? 's' : ''} compartida{stats.totalMatches !== 1 ? 's' : ''}
            </h2>
          )}
          <div className="grid grid-cols-6 gap-3">
            {statsLoading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="bg-surface border border-border rounded-lg p-4 h-20 animate-pulse" />
              ))
            ) : stats && stats.totalMatches > 0 ? (
              <>
                <KpiStatCard label="Win Rate" value={`${stats.winRate}%`} sub={`${stats.totalMatches} partidas`} color={winRateColor(stats.winRate)} size="md" />
                <KpiStatCard label="KDA" value={stats.avgKda} color="default" />
                <KpiStatCard label="CS/min" value={stats.avgCsPerMin} color="default" />
                <KpiStatCard label="Visión" value={stats.avgVisionScore} sub="pts/partida" color="blue" />
                <KpiStatCard label="Muerte temprana" value={`${stats.earlyDeathRate}%`} sub="antes de min 8" color={stats.earlyDeathRate > 40 ? 'red' : 'default'} />
                <KpiStatCard label="Partidas" value={stats.totalMatches} sub={stats.analyzedMatches > 0 ? `${stats.analyzedMatches} analizadas` : 'sin analizar'} color="violet" />
              </>
            ) : stats && stats.totalMatches === 0 ? (
              <div className="col-span-6 text-center py-4 text-text-muted text-sm border border-border rounded-lg">
                Sin datos de rendimiento en el historial local.
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* ── Performance Radar ────────────────────────────────────────────── */}
      {trends?.averages && (
        <div className="bg-surface border border-border rounded-xl p-5">
          <h2 className="text-sm font-semibold text-text-muted mb-1">Radar de rendimiento</h2>
          <p className="text-xs text-text-muted mb-4">Basado en las últimas 20 partidas analizadas</p>
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <PerformanceRadar current={trends.averages} size={220} />
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs w-36 shrink-0">
              {(Object.entries(trends.averages) as Array<[string, number]>).map(([key, val]) => {
                const label: Record<string, string> = {
                  farming: 'Farmeo', vision: 'Visión', fighting: 'Peleas',
                  macro: 'Macro', survivability: 'Superv.',
                };
                const barColor = val >= 70 ? 'bg-green-400' : val >= 45 ? 'bg-yellow-400' : 'bg-red-400';
                const textColor = val >= 70 ? 'text-green-400' : val >= 45 ? 'text-yellow-400' : 'text-red-400';
                return (
                  <div key={key}>
                    <div className="flex justify-between mb-0.5">
                      <span className="text-text-muted">{label[key] ?? key}</span>
                      <span className={`font-bold ${textColor}`}>{val}</span>
                    </div>
                    <div className="h-1 bg-surface-2 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-700 ${barColor}`} style={{ width: `${val}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── Champion pool ─────────────────────────────────────────────────── */}
      {(champsLoading || (champions && champions.length > 0)) && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold">Campeones principales</h2>
            {champions && <span className="text-text-muted text-sm">{champions.length} campeones</span>}
          </div>
          {champsLoading && (
            <div className="grid grid-cols-4 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-surface border border-border rounded-lg h-32 animate-pulse" />
              ))}
            </div>
          )}
          {champions && champions.length > 0 && (
            <div className="grid grid-cols-4 gap-3">
              {champions.map((champ) => (
                <ChampionPerformanceCard
                  key={champ.championName}
                  champion={champ}
                  variant="compact"
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Per-queue stats ────────────────────────────────────────────────── */}
      {queueTabs.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-3">Por tipo de partida</h2>
          <div className="flex gap-1 bg-surface border border-border rounded p-1 w-fit mb-4">
            {queueTabs.map((q) => (
              <button
                key={q.queueId}
                onClick={() => setActiveQueueTab(q.queueId)}
                className={`px-4 py-1.5 rounded text-sm transition-colors ${
                  (activeQueueTab ?? queueTabs[0]?.queueId) === q.queueId
                    ? 'bg-accent text-black font-medium'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
          {selectedQueue && (
            <div className="space-y-4">
              <div className="bg-surface border border-border rounded-xl p-4 flex items-center gap-6">
                <div className="text-center">
                  <p className="text-3xl font-bold">{selectedQueue.totalMatches}</p>
                  <p className="text-xs text-text-muted">Partidas</p>
                </div>
                <div className="h-12 w-px bg-border" />
                <div className="text-center">
                  <p className="text-2xl font-bold text-green-400">{selectedQueue.wins}</p>
                  <p className="text-xs text-text-muted">Victorias</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-red-400">{selectedQueue.losses}</p>
                  <p className="text-xs text-text-muted">Derrotas</p>
                </div>
                <div className="flex-1">
                  <p className={`text-xl font-bold ${selectedQueue.winRate >= 50 ? 'text-green-400' : 'text-red-400'}`}>
                    {selectedQueue.winRate}% WR
                  </p>
                  <div className="h-2 bg-surface-2 rounded-full mt-1 overflow-hidden">
                    <div className="h-full rounded-full bg-green-500" style={{ width: `${selectedQueue.winRate}%` }} />
                  </div>
                </div>
              </div>
              {selectedQueue.champions.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {selectedQueue.champions.map((champ) => (
                    <ChampionPerformanceCard
                      key={champ.championName}
                      champion={champ}
                      variant="compact"
                      onClick={() => isOwnProfile ? navigate('/matches') : undefined}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Shared matches (other players) ────────────────────────────────── */}
      {!isOwnProfile && sharedMatches !== undefined && (
        <div>
          <h2 className="text-lg font-semibold mb-3">
            Partidas en tu historial
            {sharedMatches.length > 0 && (
              <span className="text-text-muted font-normal text-sm ml-2">({sharedMatches.length})</span>
            )}
          </h2>
          {sharedMatches.length === 0 ? (
            <div className="text-center py-8 text-text-muted border border-border rounded-lg text-sm">
              No hay partidas compartidas en el historial local.
            </div>
          ) : (
            <div className="space-y-2">
              {sharedMatches.map((m) => (
                <SharedMatchRow key={m.matchId} m={m} playerPuuid={puuid!} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Stats sections ─────────────────────────────────────── */}
      <>
        {stats && Object.keys(stats.roleDistribution).length > 0 && (
            <div className="bg-surface border border-border rounded-lg p-5">
              <h2 className="font-semibold mb-4">Distribución de roles</h2>
              <div className="space-y-2">
                {Object.entries(stats.roleDistribution)
                  .sort((a, b) => b[1] - a[1])
                  .map(([role, count]) => {
                    const pct = Math.round((count / stats.totalMatches) * 100);
                    return (
                      <div key={role}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className={role === stats.mainRole ? 'text-accent font-medium' : 'text-text-muted'}>
                            {ROLE_LABEL[role] ?? role}
                            {role === stats.mainRole && <span className="text-xs ml-1">(principal)</span>}
                          </span>
                          <span className="text-text-muted text-xs">{count} · {pct}%</span>
                        </div>
                        <div className="h-1.5 bg-surface-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${role === stats.mainRole ? 'bg-accent' : 'bg-accent-blue/60'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {stats && <StrengthWeaknessPanel strengths={stats.strengths} weaknesses={stats.weaknesses} />}

          {stats && stats.recentForm.length > 0 && (
            <div className="bg-surface border border-border rounded-lg p-5">
              <h2 className="font-semibold mb-3">Forma reciente</h2>
              <div className="flex gap-3">
                {stats.recentForm.map((m, i) => (
                  <div
                    key={i}
                    className={`flex-1 border rounded-lg p-3 text-center ${m.win ? 'border-green-500/30 bg-green-500/5' : 'border-red-500/30 bg-red-500/5'}`}
                  >
                    <div className="w-8 h-8 rounded bg-surface-2 flex items-center justify-center text-xs font-bold mx-auto mb-1">
                      {m.champion.slice(0, 2)}
                    </div>
                    <p className="text-xs font-medium truncate">{m.champion}</p>
                    <p className={`text-xs font-bold mt-1 ${m.win ? 'text-green-400' : 'text-red-400'}`}>
                      {m.win ? 'V' : 'D'}
                    </p>
                    {m.score != null && (
                      <p className={`text-xs font-bold ${SCORE_COLOR(m.score)}`}>{m.score}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
      </>
    </div>
  );
}

// ─── Shared match row ─────────────────────────────────────────────────────────

function SharedMatchRow({ m, playerPuuid }: { m: SharedMatch; playerPuuid: string }) {
  const csPerMin = m.gameDurationSeconds > 0
    ? (m.cs / (m.gameDurationSeconds / 60)).toFixed(1)
    : '—';

  return (
    <Link
      to={`/matches/${m.matchId}`}
      state={{ playerPuuid }}
      className={`block bg-surface rounded-lg border transition-colors hover:brightness-110 ${
        m.win
          ? 'border-l-4 border-l-green-500 border-y-border border-r-border'
          : 'border-l-4 border-l-red-500 border-y-border border-r-border'
      }`}
    >
      <div className="flex items-center gap-3 px-3 py-2.5">
        <div className="relative flex-shrink-0">
          <ChampionIcon championName={m.championName} size={44} rounded="md" />
          <div className={`absolute -bottom-1 -right-1 text-xs font-bold px-1 rounded ${m.win ? 'bg-green-600' : 'bg-red-600'} text-white leading-tight`}>
            {m.win ? 'V' : 'D'}
          </div>
        </div>

        <div className="flex-shrink-0 w-28">
          <p className="text-xs font-semibold text-text-muted">{m.championName}</p>
          <p className="text-sm font-bold leading-tight">
            <span className="text-green-400">{m.kills}</span>
            <span className="text-text-muted mx-0.5">/</span>
            <span className="text-red-400">{m.deaths}</span>
            <span className="text-text-muted mx-0.5">/</span>
            <span className="text-accent">{m.assists}</span>
          </p>
          <p className="text-text-muted text-xs">
            {QUEUE_NAMES[m.queueId] ?? `Queue ${m.queueId}`} · {Math.round(m.gameDurationSeconds / 60)}m
          </p>
        </div>

        <div className="flex-1 min-w-0">
          <ItemsRow items={m.items} size={24} showTrinket />
          <p className="text-text-muted text-xs mt-1">
            {csPerMin} cs/m · {m.visionScore ?? '—'} vis
            {' · '}{new Date(m.gameCreation).toLocaleDateString('es', { day: '2-digit', month: 'short' })}
          </p>
        </div>

        <div className="flex-shrink-0 text-right">
          {m.score != null ? (
            <span className={`text-2xl font-bold tabular-nums ${SCORE_COLOR(m.score)}`}>{m.score}</span>
          ) : (
            <span className="text-text-muted text-xs">sin analizar</span>
          )}
        </div>
      </div>
    </Link>
  );
}
