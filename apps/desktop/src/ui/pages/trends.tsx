import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
  AreaChart, Area,
} from 'recharts';
import { championIconUrl } from '../../lib/ddragon';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';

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

const CATEGORY_COLORS: Record<string, string> = {
  overall: '#a78bfa', farming: '#34d399', vision: '#60a5fa',
  fighting: '#f87171', macro: '#fbbf24', survivability: '#fb923c',
};

const CATEGORY_LABEL: Record<string, string> = {
  overall: 'Global', farming: 'Farmeo', vision: 'Visión',
  fighting: 'Peleas', macro: 'Macro', survivability: 'Superv.',
};

const SCORE_COLOR = (n: number) =>
  n >= 70 ? 'text-green-400' : n >= 45 ? 'text-yellow-400' : 'text-red-400';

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

interface ChampStats {
  champion: string; games: number; wins: number; avgScore: number; avgFarming: number; avgVision: number;
}

function buildChampStats(matches: TrendMatch[]): ChampStats[] {
  const map = new Map<string, { games: number; wins: number; totalScore: number; totalFarming: number; totalVision: number }>();
  for (const m of matches) {
    const e = map.get(m.champion) ?? { games: 0, wins: 0, totalScore: 0, totalFarming: 0, totalVision: 0 };
    map.set(m.champion, {
      games: e.games + 1,
      wins: e.wins + (m.win ? 1 : 0),
      totalScore: e.totalScore + m.scores.overall,
      totalFarming: e.totalFarming + m.scores.farming,
      totalVision: e.totalVision + m.scores.vision,
    });
  }
  return [...map.entries()]
    .map(([champion, s]) => ({
      champion,
      games: s.games,
      wins: s.wins,
      avgScore: Math.round(s.totalScore / s.games),
      avgFarming: Math.round(s.totalFarming / s.games),
      avgVision: Math.round(s.totalVision / s.games),
    }))
    .sort((a, b) => b.games - a.games);
}

export function TrendsPage() {
  const player = useAppStore((s) => s.activePlayer);
  const [limit, setLimit] = useState(20);
  const [champFilter, setChampFilter] = useState<string>('all');
  const [visibleLines, setVisibleLines] = useState<Set<string>>(
    new Set(['overall', 'farming', 'vision', 'macro']),
  );

  const { data, isLoading, error } = useQuery({
    queryKey: ['trends', player?.puuid, limit],
    queryFn: () => api.get<TrendsData>(`/players/${player!.puuid}/trends?limit=${limit}`),
    enabled: !!player,
  });

  const champStats = useMemo(() => buildChampStats(data?.matches ?? []), [data?.matches]);
  const champions = useMemo(() => ['all', ...champStats.map((c) => c.champion)], [champStats]);

  const filteredMatches = useMemo(
    () => (champFilter === 'all' ? (data?.matches ?? []) : (data?.matches ?? []).filter((m) => m.champion === champFilter)),
    [data?.matches, champFilter],
  );

  const filteredAverages = useMemo((): CategoryScores => {
    if (filteredMatches.length === 0) return data?.averages ?? { farming: 0, vision: 0, fighting: 0, macro: 0, survivability: 0, overall: 0 };
    const avg = (key: keyof CategoryScores) =>
      Math.round(filteredMatches.reduce((s, m) => s + m.scores[key], 0) / filteredMatches.length);
    return { farming: avg('farming'), vision: avg('vision'), fighting: avg('fighting'), macro: avg('macro'), survivability: avg('survivability'), overall: avg('overall') };
  }, [filteredMatches, data?.averages]);

  if (!player) return <div className="text-text-muted">Sin jugador activo.</div>;
  if (isLoading) return <p className="text-text-muted">Cargando tendencias...</p>;
  if (error) return <p className="text-error text-sm">{String(error)}</p>;
  if (!data || data.matches.length === 0) {
    return (
      <div className="text-center py-16 text-text-muted border border-border rounded-xl">
        Sin partidas analizadas todavía. Ve a una partida y pulsa "Analizar".
      </div>
    );
  }

  const chartData = [...filteredMatches].reverse().map((m, i) => ({
    index: i + 1, champion: m.champion, win: m.win, ...m.scores,
  }));

  function toggleLine(key: string) {
    setVisibleLines((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const allMatches = data.matches;

  // Peor categoría (excl. overall) para el hero
  const worstEntry = (Object.entries(filteredAverages) as Array<[keyof CategoryScores, number]>)
    .filter(([k]) => k !== 'overall')
    .sort(([, a], [, b]) => a - b)[0];

  return (
    <div className="space-y-5">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold">Progreso</h1>
        <div className="flex items-center gap-2 flex-wrap">
          {champions.length > 2 && (
            <select
              value={champFilter}
              onChange={(e) => setChampFilter(e.target.value)}
              className="bg-surface-2 border border-border rounded px-3 py-1.5 text-sm"
            >
              <option value="all">Todos los campeones</option>
              {champStats.map((c) => (
                <option key={c.champion} value={c.champion}>{c.champion} ({c.games})</option>
              ))}
            </select>
          )}
          <div className="flex gap-1 bg-surface border border-border rounded p-1">
            {[10, 20, 50].map((n) => (
              <button
                key={n}
                onClick={() => setLimit(n)}
                className={`px-3 py-1 rounded text-sm transition-colors ${
                  limit === n ? 'bg-accent text-black font-medium' : 'text-text-muted hover:text-text'
                }`}
              >
                {n}p
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Hero de peor categoría ────────────────────────────────────────── */}
      {worstEntry && champFilter === 'all' && (
        <div className={`rounded-xl border p-5 flex items-center gap-5 ${
          worstEntry[1] < 45 ? 'bg-red-500/5 border-red-500/30' : 'bg-yellow-500/5 border-yellow-500/30'
        }`}>
          <div className={`text-5xl font-bold tabular-nums ${SCORE_COLOR(worstEntry[1])}`}>
            {worstEntry[1]}
          </div>
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-1">
              Tu mayor punto débil ahora
            </p>
            <p className="text-xl font-bold">{CATEGORY_LABEL[worstEntry[0]]}</p>
            <p className="text-sm text-text-muted mt-1">
              Basado en las últimas {filteredMatches.length} partidas analizadas.
              {data.recurringIssues[0]?.category === worstEntry[0] && (
                <span className="ml-1 text-red-400">· Problema recurrente #{data.recurringIssues[0].count} veces</span>
              )}
            </p>
          </div>
          <div className="w-28 h-14 flex-shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData.slice(-10)} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
                <defs>
                  <linearGradient id="wg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={worstEntry[1] < 45 ? '#ef4444' : '#eab308'} stopOpacity={0.4} />
                    <stop offset="100%" stopColor={worstEntry[1] < 45 ? '#ef4444' : '#eab308'} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey={worstEntry[0]} stroke={worstEntry[1] < 45 ? '#ef4444' : '#eab308'} fill="url(#wg)" strokeWidth={1.5} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── Category cards con sparklines ─────────────────────────────────── */}
      <div className="grid grid-cols-6 gap-3">
        {(['overall', 'farming', 'vision', 'fighting', 'macro', 'survivability'] as const).map((key) => {
          const trend = scoreTrend(allMatches, key);
          const score = filteredAverages[key];
          const sparkData = chartData.slice(-8).map((d) => ({ v: d[key] as number }));
          const barColor = score >= 70 ? 'bg-green-400' : score >= 45 ? 'bg-yellow-400' : 'bg-red-400';
          const lineColor = CATEGORY_COLORS[key] ?? '#888';
          return (
            <div key={key} className="bg-surface border border-border rounded-lg p-3">
              <div className="flex items-start justify-between mb-1">
                <span className={`text-xl font-bold ${SCORE_COLOR(score)}`}>{score}</span>
                {trend !== 'same' && champFilter === 'all' && (
                  <span className={`text-sm font-bold ${trend === 'up' ? 'text-green-400' : 'text-red-400'}`}>
                    {trend === 'up' ? '↑' : '↓'}
                  </span>
                )}
              </div>
              <div className="text-xs text-text-muted mb-2">{CATEGORY_LABEL[key]}</div>
              {/* Sparkline */}
              <div className="h-8">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={sparkData} margin={{ top: 1, right: 1, left: 1, bottom: 1 }}>
                    <Line type="monotone" dataKey="v" stroke={lineColor} strokeWidth={1.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              {/* Bar */}
              <div className="mt-1.5 h-1 bg-surface-2 rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${score}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* evolution chart */}
      <div className="bg-surface border border-border rounded-lg p-5">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <h2 className="font-semibold">
            Evolución
            {champFilter !== 'all' && <span className="text-text-muted font-normal ml-2">— {champFilter} ({filteredMatches.length} partidas)</span>}
          </h2>
          <div className="flex flex-wrap gap-2">
            {Object.keys(CATEGORY_LABEL).map((key) => (
              <button
                key={key}
                onClick={() => toggleLine(key)}
                className={`text-xs px-2 py-1 rounded border transition-colors ${
                  visibleLines.has(key) ? 'text-white' : 'border-border text-text-muted opacity-40'
                }`}
                style={visibleLines.has(key) ? { backgroundColor: CATEGORY_COLORS[key] + '30', borderColor: CATEGORY_COLORS[key] } : {}}
              >
                {CATEGORY_LABEL[key]}
              </button>
            ))}
          </div>
        </div>
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={chartData} margin={{ top: 4, right: 16, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2a2a3a" />
              <XAxis dataKey="index" tick={{ fontSize: 11, fill: '#888' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#888' }} />
              <Tooltip
                contentStyle={{ backgroundColor: '#1a1a2e', border: '1px solid #3a3a5a', borderRadius: 6 }}
                labelFormatter={(v) => {
                  const m = chartData[Number(v) - 1];
                  return m ? `${m.champion} — ${m.win ? 'Victoria' : 'Derrota'}` : `Partida ${v}`;
                }}
              />
              <Legend />
              {Object.keys(CATEGORY_LABEL).map((key) =>
                visibleLines.has(key) ? (
                  <Line
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stroke={CATEGORY_COLORS[key] ?? '#888'}
                    dot={false}
                    strokeWidth={key === 'overall' ? 2.5 : 1.5}
                    name={CATEGORY_LABEL[key] ?? key}
                  />
                ) : null,
              )}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-text-muted text-sm text-center py-8">Sin partidas analizadas con {champFilter}.</p>
        )}
      </div>

      {/* ── Champion breakdown ────────────────────────────────────────────── */}
      {champStats.length > 1 && champFilter === 'all' && (
        <div className="bg-surface border border-border rounded-xl p-5">
          <h2 className="font-semibold mb-4">Por campeón</h2>
          <div className="space-y-2">
            {champStats.map((c) => {
              const wr = Math.round((c.wins / c.games) * 100);
              const trend = scoreTrend(
                (data?.matches ?? []).filter((m) => m.champion === c.champion),
                'overall',
              );
              return (
                <div
                  key={c.champion}
                  className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-surface-2 cursor-pointer transition-colors"
                  onClick={() => setChampFilter(c.champion)}
                >
                  <img
                    src={championIconUrl(c.champion)}
                    alt={c.champion}
                    className="w-9 h-9 rounded-lg object-cover border border-border/60 flex-shrink-0"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold truncate">{c.champion}</span>
                      <span className="text-xs text-text-muted">{c.games}p</span>
                      {trend !== 'same' && (
                        <span className={`text-xs font-bold ${trend === 'up' ? 'text-green-400' : 'text-red-400'}`}>
                          {trend === 'up' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <div className="flex-1 h-1 bg-surface-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${wr >= 55 ? 'bg-green-500' : wr >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
                          style={{ width: `${wr}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs flex-shrink-0">
                    <div className="text-center">
                      <p className={`font-bold ${wr >= 55 ? 'text-green-400' : wr >= 50 ? 'text-yellow-400' : 'text-red-400'}`}>{wr}%</p>
                      <p className="text-text-muted">WR</p>
                    </div>
                    <div className="text-center">
                      <p className={`font-bold ${SCORE_COLOR(c.avgScore)}`}>{c.avgScore}</p>
                      <p className="text-text-muted">Score</p>
                    </div>
                    <div className="text-center">
                      <p className={`font-bold ${SCORE_COLOR(c.avgFarming)}`}>{c.avgFarming}</p>
                      <p className="text-text-muted">Farm</p>
                    </div>
                    <div className="text-center">
                      <p className={`font-bold ${SCORE_COLOR(c.avgVision)}`}>{c.avgVision}</p>
                      <p className="text-text-muted">Vis</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-text-muted mt-2">Clic en un campeón para filtrar el gráfico.</p>
        </div>
      )}

      {/* recurring issues */}
      {data.recurringIssues.length > 0 && champFilter === 'all' && (
        <div className="bg-surface border border-border rounded-lg p-5">
          <h2 className="font-semibold mb-4">Problemas más frecuentes</h2>
          <div className="space-y-3">
            {data.recurringIssues.map((issue) => {
              const maxCount = data.recurringIssues[0]?.count ?? 1;
              const pct = Math.round((issue.count / maxCount) * 100);
              return (
                <div key={issue.category}>
                  <div className="flex justify-between text-sm mb-1">
                    <span>{CATEGORY_LABEL[issue.category] ?? issue.category}</span>
                    <span className="text-text-muted">{issue.count} veces</span>
                  </div>
                  <div className="h-2 bg-surface-2 rounded-full overflow-hidden">
                    <div className="h-full bg-accent rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* matches table */}
      <div className="bg-surface border border-border rounded-lg p-5">
        <h2 className="font-semibold mb-4">
          Partidas analizadas
          {champFilter !== 'all' && <span className="text-text-muted font-normal text-sm ml-2">— {champFilter}</span>}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-text-muted text-left border-b border-border">
                <th className="pb-2 pr-4">Campeón</th>
                <th className="pb-2 pr-4">Res.</th>
                <th className="pb-2 pr-4">Global</th>
                <th className="pb-2 pr-4">Farmeo</th>
                <th className="pb-2 pr-4">Visión</th>
                <th className="pb-2 pr-4">Peleas</th>
                <th className="pb-2">Macro</th>
              </tr>
            </thead>
            <tbody>
              {filteredMatches.map((m) => (
                <tr key={m.matchId} className="border-b border-border/50 hover:bg-surface-2 transition-colors">
                  <td className="py-2 pr-4">
                    <Link to={`/matches/${m.matchId}`} className="hover:text-accent transition-colors">
                      {m.champion}
                    </Link>
                  </td>
                  <td className={`py-2 pr-4 font-medium ${m.win ? 'text-green-400' : 'text-red-400'}`}>
                    {m.win ? 'V' : 'D'}
                  </td>
                  <td className={`py-2 pr-4 font-bold ${SCORE_COLOR(m.scores.overall)}`}>{m.scores.overall}</td>
                  <td className={`py-2 pr-4 ${SCORE_COLOR(m.scores.farming)}`}>{m.scores.farming}</td>
                  <td className={`py-2 pr-4 ${SCORE_COLOR(m.scores.vision)}`}>{m.scores.vision}</td>
                  <td className={`py-2 pr-4 ${SCORE_COLOR(m.scores.fighting)}`}>{m.scores.fighting}</td>
                  <td className={`py-2 ${SCORE_COLOR(m.scores.macro)}`}>{m.scores.macro}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
