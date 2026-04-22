import { useState } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import { rankEmblemUrl, rankEmblemAltUrl, rankMiniCrestUrl } from '../../lib/ddragon';
import { api } from '../../lib/api';

export interface RankedEntry {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
  winRate: number;
  updatedAt: string;
}

export interface RankedHistoryPoint {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  totalLp: number;
  snappedAt: string;
}

export interface LpTimelinePoint {
  queueType: string;
  timestamp: string;
  win: boolean;
  estimatedTotalLp: number;
  championName: string;
}

// ─── LP utils ─────────────────────────────────────────────────────────────────

const TIER_BASE: Record<string, number> = {
  IRON: 0, BRONZE: 400, SILVER: 800, GOLD: 1200,
  PLATINUM: 1600, EMERALD: 2000, DIAMOND: 2400,
  MASTER: 2800, GRANDMASTER: 2800, CHALLENGER: 2800,
};
const RANK_OFFSET: Record<string, number> = { IV: 0, III: 100, II: 200, I: 300 };
const TIER_ORDER = ['IRON','BRONZE','SILVER','GOLD','PLATINUM','EMERALD','DIAMOND','MASTER','GRANDMASTER','CHALLENGER'];

function isMasterPlus(tier: string) {
  return tier === 'MASTER' || tier === 'GRANDMASTER' || tier === 'CHALLENGER';
}

function tierLabel(tier: string, rank: string) {
  return isMasterPlus(tier) ? tier : `${tier} ${rank}`;
}

// Convert totalLp back to a readable label for tooltips / Y axis
function totalLpToLabel(lp: number): string {
  // Find which tier/rank bucket this lp falls in
  let remaining = lp;
  for (const tier of [...TIER_ORDER].reverse()) {
    const base = TIER_BASE[tier] ?? 0;
    if (remaining >= base) {
      const inTier = remaining - base;
      if (isMasterPlus(tier)) return `${tier} ${inTier} LP`;
      const rankNames = ['IV', 'III', 'II', 'I'];
      const rankIdx = Math.min(Math.floor(inTier / 100), 3);
      const rankLp = inTier % 100;
      return `${tier} ${rankNames[rankIdx]} ${rankLp} LP`;
    }
  }
  return `${lp} LP`;
}

// Division boundary lines for reference
function divisionBoundaries(minLp: number, maxLp: number): number[] {
  const boundaries: number[] = [];
  for (const tier of TIER_ORDER) {
    const base = TIER_BASE[tier] ?? 0;
    for (const offset of [0, 100, 200, 300]) {
      const val = base + offset;
      if (val >= minLp && val <= maxLp) boundaries.push(val);
    }
  }
  return boundaries;
}

// ─── Tier badge colors (fallback when images fail) ───────────────────────────

const TIER_COLORS: Record<string, string> = {
  IRON: '#a8a8a8', BRONZE: '#cd7f32', SILVER: '#c0c0c0', GOLD: '#ffd700',
  PLATINUM: '#4db6ac', EMERALD: '#50c878', DIAMOND: '#b9f2ff',
  MASTER: '#9c27b0', GRANDMASTER: '#e91e63', CHALLENGER: '#00bcd4',
};

const TIER_GRADIENT_BG: Record<string, string> = {
  IRON:        'from-zinc-800/30',
  BRONZE:      'from-amber-900/30',
  SILVER:      'from-slate-600/20',
  GOLD:        'from-yellow-900/30',
  PLATINUM:    'from-teal-900/30',
  EMERALD:     'from-emerald-900/30',
  DIAMOND:     'from-sky-900/30',
  MASTER:      'from-purple-900/30',
  GRANDMASTER: 'from-rose-900/30',
  CHALLENGER:  'from-cyan-900/30',
};

const TIER_ABBREV: Record<string, string> = {
  IRON: 'IR', BRONZE: 'BR', SILVER: 'SL', GOLD: 'GD',
  PLATINUM: 'PT', EMERALD: 'EM', DIAMOND: 'DM',
  MASTER: 'MS', GRANDMASTER: 'GM', CHALLENGER: 'CH',
};

function TierEmblem({ tier, size }: { tier: string; size: 'lg' | 'md' }) {
  const [step, setStep] = useState(0); // 0=emblem, 1=emblem_0, 2=mini, 3=css
  const sizeClass = size === 'lg' ? 'w-28 h-28' : 'w-20 h-20';

  const urls = [
    rankEmblemUrl(tier),
    rankEmblemAltUrl(tier),
    rankMiniCrestUrl(tier),
  ];

  if (step < urls.length) {
    return (
      <img
        key={step}
        src={urls[step]}
        alt={tier}
        className={`${sizeClass} object-contain drop-shadow-lg flex-shrink-0`}
        onError={() => setStep((s) => s + 1)}
      />
    );
  }

  // CSS fallback — styled badge
  const color = TIER_COLORS[tier.toUpperCase()] ?? '#888';
  const abbrev = TIER_ABBREV[tier.toUpperCase()] ?? tier.slice(0, 2).toUpperCase();
  const px = size === 'lg' ? 112 : 80;
  return (
    <div
      className={`${sizeClass} flex-shrink-0 flex items-center justify-center font-black rounded-lg`}
      style={{
        background: `radial-gradient(circle at 35% 35%, ${color}33, ${color}11)`,
        border: `3px solid ${color}`,
        boxShadow: `0 0 16px ${color}55`,
        fontSize: px * 0.28,
        color,
        letterSpacing: '0.05em',
      }}
    >
      {abbrev}
    </div>
  );
}

// ─── Rank panel ───────────────────────────────────────────────────────────────

function RankPanel({ entry, size = 'lg', timeline }: { entry: RankedEntry; size?: 'lg' | 'md'; timeline?: LpTimelinePoint[] }) {
  const label = entry.queueType === 'RANKED_SOLO_5x5' ? 'Ranked Solo/Duo' : 'Ranked Flex';
  const total = entry.wins + entry.losses;
  const tierSize = size === 'lg' ? 'text-2xl' : 'text-xl';
  const gradientBg = TIER_GRADIENT_BG[entry.tier.toUpperCase()] ?? 'from-surface-2/20';
  const tierColor = TIER_COLORS[entry.tier.toUpperCase()] ?? '#888';
  // Last 10 matches W/L from timeline
  const recentWL = (timeline ?? [])
    .filter((p) => p.queueType === entry.queueType)
    .slice(-10);

  return (
    <div className={`relative rounded-xl overflow-hidden bg-gradient-to-br ${gradientBg} to-transparent`}>
      {/* Tier glow accent */}
      <div className="absolute top-0 left-0 w-1 h-full rounded-l-xl" style={{ backgroundColor: tierColor + '80' }} />
      <div className="pl-4 pr-3 py-3 flex items-center gap-4">
        <TierEmblem tier={entry.tier} size={size} />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-widest mb-0.5">{label}</p>
          <p className={`${tierSize} font-extrabold leading-tight tracking-tight`}>
            {tierLabel(entry.tier, entry.rank)}
          </p>
          <p className="font-bold text-lg" style={{ color: tierColor }}>{entry.leaguePoints} LP</p>
          <div className="flex items-center gap-3 mt-1 text-sm">
            <span className="text-green-400 font-medium">{entry.wins}V</span>
            <span className="text-red-400 font-medium">{entry.losses}D</span>
            {total > 0 && (
              <span className={`font-semibold ${entry.winRate >= 50 ? 'text-green-400' : 'text-red-400'}`}>
                {entry.winRate}% WR
              </span>
            )}
          </div>
          {/* Recent W/L dots */}
          {recentWL.length > 0 && (
            <div className="flex items-center gap-1 mt-2">
              {recentWL.map((p, i) => (
                <div
                  key={i}
                  title={`${p.win ? 'Victoria' : 'Derrota'} — ${p.championName}`}
                  className={`w-2.5 h-2.5 rounded-full transition-transform hover:scale-125 ${p.win ? 'bg-green-400' : 'bg-red-500'}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── LP Chart (per-game timeline) ────────────────────────────────────────────

interface ChartPoint {
  idx: number;
  lp: number;
  label: string;
  win: boolean;
  champion: string;
}

function buildChartData(timeline: LpTimelinePoint[], queueType: string): ChartPoint[] {
  return timeline
    .filter((p) => p.queueType === queueType)
    .map((p, i) => ({
      idx: i,
      lp: p.estimatedTotalLp,
      label: new Date(p.timestamp).toLocaleDateString('es', { month: 'short', day: 'numeric' }),
      win: p.win,
      champion: p.championName,
    }));
}

function LpChart({
  timeline,
  queueType,
  compact = false,
}: {
  timeline: LpTimelinePoint[];
  queueType: string;
  compact?: boolean;
}) {
  const data = buildChartData(timeline, queueType);

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-text-muted text-xs text-center px-4">
        Importa partidas ranked para ver la evolución de LP
      </div>
    );
  }

  const lpValues = data.map((d) => d.lp);
  const minLp = Math.max(0, Math.min(...lpValues) - 30);
  const maxLp = Math.max(...lpValues) + 30;
  const boundaries = divisionBoundaries(minLp, maxLp);
  const height = compact ? 130 : 180;
  const stroke = queueType === 'RANKED_SOLO_5x5' ? '#c89b3c' : '#4f8ef7';
  const gradId = queueType === 'RANKED_SOLO_5x5' ? 'soloGrad' : 'flexGrad';

  // Sparse X labels: show at most ~6 evenly spaced
  const step = Math.max(1, Math.floor(data.length / 6));
  const tickIndices = new Set(data.filter((_, i) => i % step === 0).map((d) => d.idx));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity={0.3} />
            <stop offset="100%" stopColor={stroke} stopOpacity={0} />
          </linearGradient>
        </defs>
        {boundaries.map((b) => (
          <ReferenceLine
            key={b}
            y={b}
            stroke="#ffffff10"
            strokeDasharray="3 3"
            label={{ value: totalLpToLabel(b).split(' ').slice(0, 2).join(' '), position: 'right', fontSize: 9, fill: '#6b7280' }}
          />
        ))}
        <XAxis
          dataKey="label"
          tick={{ fontSize: 10, fill: '#6b7280' }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          tickFormatter={(_, i) => (tickIndices.has(i) ? data[i]?.label ?? '' : '')}
        />
        <YAxis hide domain={[minLp, maxLp]} />
        <Tooltip
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const d = payload[0]?.payload as ChartPoint;
            return (
              <div className="bg-[#131320] border border-[#2a2a40] rounded-lg px-3 py-2 text-xs">
                <p className="text-text-muted mb-1">{d.label} · {d.champion}</p>
                <p className={`font-bold ${d.win ? 'text-green-400' : 'text-red-400'}`}>
                  {d.win ? 'Victoria' : 'Derrota'}
                </p>
                <p className="font-semibold mt-0.5" style={{ color: stroke }}>{totalLpToLabel(d.lp)}</p>
              </div>
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="lp"
          stroke={stroke}
          strokeWidth={2}
          fill={`url(#${gradId})`}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 0, fill: stroke }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

interface RankedHeroProps {
  puuid: string;
  solo: RankedEntry | null;
  flex: RankedEntry | null;
  timeline: LpTimelinePoint[];
  onRefresh?: () => void;
  compact?: boolean;
}

export function RankedHero({ puuid, solo, flex, timeline, onRefresh, compact = false }: RankedHeroProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  async function handleSyncRanked() {
    setSyncing(true);
    setSyncError(null);
    try {
      await api.post(`/players/${puuid}/sync-ranked`, {});
      onRefresh?.();
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : 'Error desconocido');
    } finally {
      setSyncing(false);
    }
  }

  if (!solo && !flex) {
    return (
      <div className="bg-surface border border-border rounded-xl p-6 text-center space-y-3">
        <p className="text-text-muted text-sm">Sin datos de clasificatoria en la base de datos.</p>
        {syncError && <p className="text-red-400 text-xs">{syncError}</p>}
        <button
          onClick={handleSyncRanked}
          disabled={syncing}
          className="bg-accent text-black px-4 py-2 rounded text-sm font-medium hover:opacity-90 disabled:opacity-50"
        >
          {syncing ? 'Actualizando...' : 'Actualizar rango'}
        </button>
      </div>
    );
  }

  const soloTimeline = timeline.filter((p) => p.queueType === 'RANKED_SOLO_5x5');
  const flexTimeline  = timeline.filter((p) => p.queueType === 'RANKED_FLEX_SR');

  if (compact) {
    // Dashboard: side-by-side panels + combined chart below
    return (
      <div className="bg-surface border border-border rounded-xl overflow-hidden">
        <div className="flex divide-x divide-border">
          {solo && (
            <div className="flex-1 p-4">
              <RankPanel entry={solo} size="md" timeline={soloTimeline} />
            </div>
          )}
          {flex && (
            <div className="flex-1 p-4">
              <RankPanel entry={flex} size="md" timeline={flexTimeline} />
            </div>
          )}
          {solo && !flex && (
            <div className="flex-1 p-5 flex items-center justify-center">
              <p className="text-text-muted text-xs text-center">Sin datos de Flex</p>
            </div>
          )}
          {flex && !solo && (
            <div className="flex-1 p-5 flex items-center justify-center">
              <p className="text-text-muted text-xs text-center">Sin datos de Solo/Duo</p>
            </div>
          )}
        </div>
        <div className="border-t border-border px-4 pt-3 pb-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-text-muted font-medium">Evolución de LP (estimado por partida)</p>
            <button
              onClick={handleSyncRanked}
              disabled={syncing}
              className="text-xs text-accent hover:underline disabled:opacity-50"
            >
              {syncing ? 'Actualizando...' : 'Actualizar'}
            </button>
          </div>
          {syncError && <p className="text-red-400 text-xs mb-2">{syncError}</p>}
          {solo && soloTimeline.length > 0 && (
            <LpChart timeline={soloTimeline} queueType="RANKED_SOLO_5x5" compact />
          )}
          {flex && flexTimeline.length > 0 && (
            <LpChart timeline={flexTimeline} queueType="RANKED_FLEX_SR" compact />
          )}
          {soloTimeline.length === 0 && flexTimeline.length === 0 && (
            <p className="text-xs text-text-muted text-center py-4">
              Importa partidas ranked para ver la evolución
            </p>
          )}
        </div>
      </div>
    );
  }

  // Profile layout: full cards, each with its own chart
  return (
    <div className="space-y-4">
      <div className={`grid gap-4 ${solo && flex ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {solo && (
          <div className="bg-surface border border-border rounded-xl overflow-hidden">
            <div className="p-5">
              <RankPanel entry={solo} size="lg" timeline={soloTimeline} />
            </div>
            <div className="h-44 px-2 pb-3">
              <LpChart timeline={soloTimeline} queueType="RANKED_SOLO_5x5" />
            </div>
          </div>
        )}
        {flex && (
          <div className="bg-surface border border-border rounded-xl overflow-hidden">
            <div className="p-5">
              <RankPanel entry={flex} size="lg" timeline={flexTimeline} />
            </div>
            <div className="h-44 px-2 pb-3">
              <LpChart timeline={flexTimeline} queueType="RANKED_FLEX_SR" />
            </div>
          </div>
        )}
      </div>
      {syncError && <p className="text-red-400 text-xs">{syncError}</p>}
    </div>
  );
}
