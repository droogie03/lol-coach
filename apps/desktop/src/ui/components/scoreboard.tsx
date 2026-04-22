import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../lib/store';
import { ChampionIcon } from './champion-icon';
import { ItemsRow } from './items-row';
import { RuneDisplay } from './rune-display';
import { SummonerSpells } from './summoner-spells';

export interface ScoreboardParticipant {
  puuid: string;
  teamId: number;
  championName: string;
  championId: number | null;
  riotGameName: string | null;
  riotTagLine: string | null;
  role: string | null;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  csPerMin: number;
  visionScore: number | null;
  goldEarned: number | null;
  damageDealt: number | null;
  items: number[] | null;
  summonerSpells: string[] | null;
  runes: unknown | null;
  score: number | null;
  isQueried: boolean;
  localMatches: number;
  soloTier: string | null;
  soloRank: string | null;
  soloLp: number | null;
  flexTier: string | null;
  flexRank: string | null;
  flexLp: number | null;
}

const ROLE_LABEL: Record<string, string> = {
  TOP: 'Top', JUNGLE: 'JG', MIDDLE: 'Mid', BOTTOM: 'Bot', UTILITY: 'Sup', UNKNOWN: '?',
};

const TIER_COLOR: Record<string, string> = {
  IRON: 'text-gray-400',
  BRONZE: 'text-amber-600',
  SILVER: 'text-slate-400',
  GOLD: 'text-yellow-400',
  PLATINUM: 'text-teal-400',
  EMERALD: 'text-emerald-400',
  DIAMOND: 'text-blue-400',
  MASTER: 'text-purple-400',
  GRANDMASTER: 'text-red-400',
  CHALLENGER: 'text-cyan-400',
};

const TIER_SHORT: Record<string, string> = {
  IRON: 'I', BRONZE: 'B', SILVER: 'S', GOLD: 'G',
  PLATINUM: 'P', EMERALD: 'E', DIAMOND: 'D',
  MASTER: 'M', GRANDMASTER: 'GM', CHALLENGER: 'CH',
};

function RankBadge({ tier, rank, lp, label }: { tier: string | null; rank: string | null; lp: number | null; label: string }) {
  if (!tier) return null;
  const color = TIER_COLOR[tier] ?? 'text-text-muted';
  const short = TIER_SHORT[tier] ?? tier.slice(0, 2);
  const division = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(tier) ? '' : rank ?? '';
  return (
    <span className="inline-flex items-center gap-0.5" title={`${label}: ${tier} ${division} ${lp ?? 0} LP`}>
      <span className={`text-xs font-semibold ${color}`}>{short}{division}</span>
      {lp != null && <span className="text-text-muted/60 text-xs">{lp}LP</span>}
    </span>
  );
}

const SCORE_COLOR = (n: number) =>
  n >= 70 ? 'text-green-400' : n >= 45 ? 'text-yellow-400' : 'text-red-400';

interface Props {
  participants: ScoreboardParticipant[];
  maxDamage: number;
}

function DamageBar({ damage, max }: { damage: number | null; max: number }) {
  if (damage == null || max === 0) return <div className="w-20 h-1.5 bg-surface-2 rounded-full" />;
  const pct = Math.round((damage / max) * 100);
  return (
    <div className="w-20">
      <div className="h-1.5 bg-surface-2 rounded-full overflow-hidden">
        <div className="h-full bg-accent-violet/70 rounded-full" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-text-muted/60 text-xs mt-0.5 text-right">{(damage / 1000).toFixed(1)}k</p>
    </div>
  );
}

function PlayerRow({ p, maxDamage, isMvp }: { p: ScoreboardParticipant; maxDamage: number; isMvp: boolean }) {
  const navigate = useNavigate();
  const activePlayer = useAppStore((s) => s.activePlayer);
  const displayName = p.riotGameName
    ? `${p.riotGameName}${p.riotTagLine ? `#${p.riotTagLine}` : ''}`
    : p.puuid.slice(0, 8) + '…';

  const canNavigate = !p.isQueried;

  function handleClick() {
    if (!canNavigate) return;
    navigate(`/profile/${p.puuid}`, {
      state: {
        riotGameName: p.riotGameName ?? undefined,
        riotTagLine: p.riotTagLine ?? undefined,
        region: activePlayer?.region,
      },
    });
  }

  return (
    <tr
      className={`border-b border-border/40 transition-colors ${
        p.isQueried ? 'bg-accent/5' : 'hover:bg-surface-2 cursor-pointer'
      } ${isMvp ? 'bg-yellow-500/5' : ''}`}
      onClick={handleClick}
    >
      {/* Champion + identity */}
      <td className="py-2 pr-3 pl-2">
        <div className="flex items-center gap-2">
          <ChampionIcon championName={p.championName} size={32} rounded="sm" />
          <div className="flex flex-col gap-0.5">
            <SummonerSpells spells={p.summonerSpells} size={14} />
          </div>
          <RuneDisplay runes={p.runes} size="sm" />
          <div>
            <div className="flex items-center gap-1.5">
              {isMvp && (
                <span className="text-xs font-bold text-yellow-400 bg-yellow-400/15 border border-yellow-400/30 px-1.5 py-0.5 rounded leading-tight">
                  MVP
                </span>
              )}
              <p className={`text-xs font-medium ${p.isQueried ? 'text-accent' : ''}`}>
                {displayName}
                {p.isQueried && <span className="ml-1 text-text-muted font-normal">(tú)</span>}
              </p>
            </div>
            <p className="text-text-muted text-xs">{p.championName} · {ROLE_LABEL[p.role ?? 'UNKNOWN'] ?? '?'}</p>
            {(p.soloTier || p.flexTier) && (
              <div className="flex items-center gap-2 mt-0.5">
                {p.soloTier && (
                  <span className="flex items-center gap-1">
                    <span className="text-text-muted/50 text-xs">SQ</span>
                    <RankBadge tier={p.soloTier} rank={p.soloRank} lp={p.soloLp} label="Solo/Duo" />
                  </span>
                )}
                {p.flexTier && (
                  <span className="flex items-center gap-1">
                    <span className="text-text-muted/50 text-xs">Flex</span>
                    <RankBadge tier={p.flexTier} rank={p.flexRank} lp={p.flexLp} label="Flex" />
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </td>

      {/* KDA */}
      <td className="py-2 pr-3 text-sm font-semibold text-center whitespace-nowrap">
        <span className="text-green-400">{p.kills}</span>
        <span className="text-text-muted mx-0.5">/</span>
        <span className="text-red-400">{p.deaths}</span>
        <span className="text-text-muted mx-0.5">/</span>
        <span className="text-accent">{p.assists}</span>
      </td>

      {/* CS */}
      <td className="py-2 pr-3 text-xs text-center text-text-muted">
        <p>{p.cs}</p>
        <p className="text-text-muted/60">{p.csPerMin}/m</p>
      </td>

      {/* Damage */}
      <td className="py-2 pr-3">
        <DamageBar damage={p.damageDealt} max={maxDamage} />
      </td>

      {/* Vision */}
      <td className="py-2 pr-3 text-xs text-center text-text-muted">
        {p.visionScore ?? '—'}
      </td>

      {/* Items */}
      <td className="py-2 pr-2">
        <ItemsRow items={p.items} size={20} showTrinket={false} />
      </td>

      {/* Score */}
      <td className="py-2 pr-2 text-center">
        {p.score != null ? (
          <span className={`text-sm font-bold ${SCORE_COLOR(p.score)}`}>{p.score}</span>
        ) : (
          <span className="text-text-muted/40 text-xs">—</span>
        )}
      </td>

      {/* Profile link indicator */}
      <td className="py-2 pl-1 pr-2 text-center">
        {!p.isQueried && (
          <span className="text-accent text-xs opacity-70" title="Ver perfil">↗</span>
        )}
      </td>
    </tr>
  );
}

function mvpPuuid(team: ScoreboardParticipant[]): string | null {
  const scored = team.filter((p) => p.score != null);
  if (scored.length === 0) return null;
  return scored.reduce((best, p) => (p.score! > best.score! ? p : best)).puuid;
}

function TeamHeaderRow({ label, win }: { label: string; win: boolean }) {
  return (
    <tr className={`border-t-2 ${win ? 'border-t-green-500/50' : 'border-t-red-500/50'}`}>
      <td colSpan={8} className="pt-3 pb-1.5 pl-2">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${win ? 'bg-green-400' : 'bg-red-400'}`} />
          <span className={`text-xs font-semibold ${win ? 'text-green-400' : 'text-red-400'}`}>
            {label} — {win ? 'Victoria' : 'Derrota'}
          </span>
        </div>
      </td>
    </tr>
  );
}

export function Scoreboard({ participants }: { participants: ScoreboardParticipant[] }) {
  const team100 = participants.filter((p) => p.teamId === 100);
  const team200 = participants.filter((p) => p.teamId === 200);

  const maxDamage = Math.max(
    ...participants.map((p) => p.damageDealt ?? 0),
    1,
  );

  const team100Win = team100[0]?.win ?? false;
  const team200Win = team200[0]?.win ?? false;
  const mvp100 = mvpPuuid(team100);
  const mvp200 = mvpPuuid(team200);

  return (
    <div className="bg-surface border border-border rounded-lg overflow-hidden">
      <div className="p-4 border-b border-border">
        <h2 className="font-semibold text-sm">Tabla de resultados</h2>
        <p className="text-text-muted text-xs mt-0.5">Haz click en cualquier jugador para ver su perfil (rango, campeones, historial)</p>
      </div>
      <div className="px-3 pb-3">
        <table className="w-full">
          <thead>
            <tr className="text-text-muted/60 text-xs border-b border-border">
              <th className="text-left py-2 pl-2 pr-3 font-normal">Jugador</th>
              <th className="py-2 pr-3 font-normal">KDA</th>
              <th className="py-2 pr-3 font-normal">CS</th>
              <th className="text-left py-2 pr-3 font-normal">Daño</th>
              <th className="py-2 pr-3 font-normal">Vis.</th>
              <th className="text-left py-2 pr-2 font-normal">Objetos</th>
              <th className="py-2 pr-2 font-normal">Score</th>
              <th className="py-2 font-normal" />
            </tr>
          </thead>
          <tbody>
            <TeamHeaderRow label="Equipo Azul" win={team100Win} />
            {team100.map((p) => (
              <PlayerRow key={p.puuid} p={p} maxDamage={maxDamage} isMvp={p.puuid === mvp100} />
            ))}
            <TeamHeaderRow label="Equipo Rojo" win={team200Win} />
            {team200.map((p) => (
              <PlayerRow key={p.puuid} p={p} maxDamage={maxDamage} isMvp={p.puuid === mvp200} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
