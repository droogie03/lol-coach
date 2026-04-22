import { useNavigate } from 'react-router-dom';
import { InsightBadge } from './insight-badge';
import { championSplashUrl, championIconUrl } from '../../lib/ddragon';

export interface ChampionPoolEntry {
  championName: string;
  matches: number;
  wins: number;
  winRate: number;
  avgKills: number;
  avgDeaths: number;
  avgAssists: number;
  kda: number;
  avgCsPerMin: number;
  avgScore: number | null;
  performanceTag: 'muy sólido' | 'estable' | 'inconsistente' | 'riesgoso';
}

interface Props {
  champion: ChampionPoolEntry;
  variant?: 'compact' | 'expanded';
  onClick?: () => void;
}

const WINRATE_BORDER: Record<string, string> = {
  'muy sólido':    'border-green-500/60',
  'estable':       'border-accent-blue/40',
  'inconsistente': 'border-yellow-500/40',
  'riesgoso':      'border-red-500/40',
};

function winRateColor(wr: number) {
  return wr >= 60 ? 'text-green-400' : wr >= 50 ? 'text-text' : wr >= 40 ? 'text-yellow-400' : 'text-red-400';
}

const SCORE_COLOR = (n: number) =>
  n >= 70 ? 'text-green-400' : n >= 45 ? 'text-yellow-400' : 'text-red-400';

export function ChampionPerformanceCard({ champion, variant = 'compact', onClick }: Props) {
  const navigate = useNavigate();
  const borderColor = WINRATE_BORDER[champion.performanceTag] ?? 'border-border';

  function handleClick() {
    if (onClick) { onClick(); return; }
    navigate(`/champions/${champion.championName}`);
  }

  if (variant === 'compact') {
    return (
      <div
        className={`relative bg-surface border ${borderColor} rounded-lg overflow-hidden cursor-pointer hover:brightness-110 hover:scale-[1.02] transition-all`}
        onClick={handleClick}
      >
        {/* Splash background */}
        <div className="absolute inset-0 pointer-events-none">
          <img
            src={championSplashUrl(champion.championName)}
            alt=""
            className="w-full h-full object-cover object-top opacity-15 scale-110"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/80 to-transparent" />
        </div>

        <div className="relative p-3">
          <div className="flex items-center justify-between mb-2">
            <img
              src={championIconUrl(champion.championName)}
              alt={champion.championName}
              className="w-10 h-10 rounded-lg object-cover border border-border/60"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
            />
            <InsightBadge label={champion.performanceTag} />
          </div>
          <p className="text-sm font-semibold truncate mb-1">{champion.championName}</p>
          <div className="flex items-center justify-between text-xs text-text-muted mb-2">
            <span>{champion.matches} partidas</span>
            <span className={`font-bold ${winRateColor(champion.winRate)}`}>{champion.winRate}% WR</span>
          </div>
          <div className="h-1 bg-surface-2 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${champion.winRate >= 50 ? 'bg-green-500' : 'bg-red-500'}`}
              style={{ width: `${champion.winRate}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-text-muted mt-2">
            <span>{champion.avgKills}/{champion.avgDeaths}/{champion.avgAssists}</span>
            <span className={champion.avgScore != null ? SCORE_COLOR(champion.avgScore) : 'text-text-muted'}>
              {champion.avgScore != null ? `${champion.avgScore} pts` : `${champion.avgCsPerMin} cs/m`}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative bg-surface border ${borderColor} rounded-lg overflow-hidden cursor-pointer hover:brightness-110 transition-all`}
      onClick={handleClick}
    >
      {/* Subtle splash */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src={championSplashUrl(champion.championName)}
          alt=""
          className="w-full h-full object-cover object-top opacity-10"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-surface/95 to-surface/70" />
      </div>

      <div className="relative p-4">
        <div className="flex items-start gap-4">
          <img
            src={championIconUrl(champion.championName)}
            alt={champion.championName}
            className="w-14 h-14 rounded-lg object-cover border border-border/60 flex-shrink-0"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <p className="font-semibold">{champion.championName}</p>
              <InsightBadge label={champion.performanceTag} />
            </div>
            <div className="grid grid-cols-4 gap-2 text-xs">
              <div>
                <p className={`font-bold ${winRateColor(champion.winRate)}`}>{champion.winRate}%</p>
                <p className="text-text-muted">WR</p>
              </div>
              <div>
                <p className="font-bold">{champion.kda}</p>
                <p className="text-text-muted">KDA</p>
              </div>
              <div>
                <p className="font-bold">{champion.avgCsPerMin}</p>
                <p className="text-text-muted">CS/m</p>
              </div>
              <div>
                <p className={`font-bold ${champion.avgScore != null ? SCORE_COLOR(champion.avgScore) : 'text-text-muted'}`}>
                  {champion.avgScore ?? '–'}
                </p>
                <p className="text-text-muted">Score</p>
              </div>
            </div>
            <div className="mt-2 h-1 bg-surface-2 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${champion.winRate >= 50 ? 'bg-green-500' : 'bg-red-500'}`}
                style={{ width: `${champion.winRate}%` }}
              />
            </div>
          </div>
        </div>
        <p className="text-xs text-text-muted mt-2">{champion.matches} partidas · {champion.avgKills}/{champion.avgDeaths}/{champion.avgAssists} KDA</p>
      </div>
    </div>
  );
}
