import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';

export type TimelineEventType = 'CHAMPION_KILL' | 'WARD_PLACED' | 'WARD_KILL' | 'ITEM_PURCHASED' | 'ITEM_SOLD' | 'ITEM_DESTROYED';

export interface TimelineEvent {
  type: TimelineEventType;
  timestampMs: number;
  positionX: number;
  positionY: number;
  participantId: number | null;
  creatorId: number | null;
  killerId?: number | null;
  victimId?: number | null;
  assistingParticipantIds?: number[] | null;
  wardType?: string | null;
  itemId?: number | null;
}

interface TimelineEventsResponse {
  matchId: string;
  events: TimelineEvent[];
}

interface TimelineFrame {
  id: string;
  matchId: string;
  participantId: number;
  timestampMs: number;
  positionX: number | null;
  positionY: number | null;
}

interface TimelineFramesResponse {
  frames: TimelineFrame[];
}

export interface Participant {
  participantId: number;
  championName: string;
  summonerName: string;
  teamId: number;
  items?: number[] | null;
  kills?: number;
  deaths?: number;
  assists?: number;
}

export interface MatchMapProps {
  matchId: string;
  mapSize?: number;
}

// Game coords: 0-14870 -> pixel coords
// Y needs to be flipped because SVG Y=0 is top, but LoL Y=0 is bottom
function gameToPixel(x: number, y: number, size: number) {
  const px = (x / 14870) * size;
  const py = size - (y / 14870) * size;
  return { x: px, y: py };
}

// Format timestamp to mm:ss
function formatTime(timestampMs: number): string {
  const totalSeconds = Math.floor(timestampMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

// Get champion image URL from Data Dragon
function getChampionImageUrl(championName: string): string {
  // Handle empty or invalid names
  if (!championName || championName === 'unknown') {
    return 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png';
  }
  
  // Common mappings for champions with special names or spaces
  const mappings: Record<string, string> = {
    'missfortune': 'MissFortune',
    'leesin': 'LeeSin',
    'jarvaniv': 'JarvanIV',
    'twistedfate': 'TwistedFate',
    'xinzhao': 'XinZhao',
    'aurelionsol': 'AurelionSol',
    'reksai': 'RekSai',
    'kogmaw': 'KogMaw',
    'velkoz': 'Velkoz',
    'tahmkench': 'TahmKench',
    'chogath': 'Chogath',
    'drmundo': 'DrMundo',
    'jinx': 'Jinx',
    'khazix': 'KhaZix',
    'kassadin': 'Kassadin',
    'kayle': 'Kayle',
    'leblanc': 'Leblanc',
    'lulu': 'Lulu',
    'malzahar': 'Malzahar',
    'mordekaiser': 'Mordekaiser',
    'nasus': 'Nasus',
    'nunu': 'Nunu',
    'poppy': 'Poppy',
    'rengar': 'Rengar',
    'sejuani': 'Sejuani',
    'sivir': 'Sivir',
    'talon': 'Talon',
    'tristana': 'Tristana',
    'tryndamere': 'Tryndamere',
    'varus': 'Varus',
    'vayne': 'Vayne',
    'vi': 'Vi',
    'viktor': 'Viktor',
    'zac': 'Zac',
    'zed': 'Zed',
    'kaisa': 'Kaisa',
    'kayn': 'Kayn',
    'samira': 'Samira',
    'seraphine': 'Seraphine',
    'yone': 'Yone',
    'zeri': 'Zeri',
    'belveth': 'Belveth',
    'naafiri': 'Naafiri',
    'milio': 'Milio',
    'ksante': 'KSante',
    'nilah': 'Nilah',
    'heimerdinger': 'Heimerdinger',
    'ambessa': 'Ambessa',
  };
  
  const normalized = championName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const apiName = mappings[normalized] || championName.replace(/[^a-zA-Z0-9]/g, '');
  return `https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/${apiName}.png`;
}

// Get item image URL from Data Dragon
function getItemImageUrl(itemId: number | null | undefined): string {
  if (!itemId || itemId === 0) {
    return 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/item/0.png';
  }
  return `https://ddragon.leagueoflegends.com/cdn/14.1.1/img/item/${itemId}.png`;
}

// Use the real Summoner's Rift minimap from Riot's CDN
const MINIMAP_URL = 'https://wiki.leagueoflegends.com/en-us/images/Summoner%27s_Rift_Minimap.png';

type MarkerType = 'kill' | 'death' | 'assist' | 'ward' | 'wardKill';

interface MarkerProps {
  event: TimelineEvent;
  size: number;
  type: MarkerType;
  participants: Participant[];
  onHover: (event: TimelineEvent, type: MarkerType, x: number, y: number) => void;
  onLeave: () => void;
  mapSize: number;
}

function Marker({ event, size, type, participants, onHover, onLeave, mapSize }: MarkerProps) {
  if (event.positionX === 0 && event.positionY === 0) return null;
  if (event.positionX === null || event.positionY === null) return null;
  
  const { x, y } = gameToPixel(event.positionX, event.positionY, size);
  const r = size * 0.016;
  
  const handleMouseEnter = () => {
    const tooltipX = (x / mapSize) * 100;
    const tooltipY = (y / mapSize) * 100;
    onHover(event, type, tooltipX, tooltipY);
  };
  
  if (type === 'kill') {
    return (
      <g onMouseEnter={handleMouseEnter} onMouseLeave={onLeave} style={{ cursor: 'pointer' }}>
        <circle cx={x} cy={y} r={r} fill="#e02424" opacity={0.9} />
        <circle cx={x} cy={y} r={r * 0.5} fill="#fff" opacity={0.5} />
      </g>
    );
  }
  
  if (type === 'death') {
    return (
      <g onMouseEnter={handleMouseEnter} onMouseLeave={onLeave} style={{ cursor: 'pointer' }}>
        <circle cx={x} cy={y} r={r * 0.8} fill="none" stroke="#4a4a4a" strokeWidth={size * 0.006} />
        <line x1={x - r * 0.6} y1={y - r * 0.6} x2={x + r * 0.6} y2={y + r * 0.6} stroke="#4a4a4a" strokeWidth={size * 0.005} />
        <line x1={x + r * 0.6} y1={y - r * 0.6} x2={x - r * 0.6} y2={y + r * 0.6} stroke="#4a4a4a" strokeWidth={size * 0.005} />
      </g>
    );
  }
  
  if (type === 'assist') {
    return (
      <g onMouseEnter={handleMouseEnter} onMouseLeave={onLeave} style={{ cursor: 'pointer' }}>
        <circle cx={x} cy={y} r={r * 0.6} fill="#3b82f6" opacity={0.7} />
      </g>
    );
  }
  
  if (type === 'ward') {
    return (
      <g onMouseEnter={handleMouseEnter} onMouseLeave={onLeave} style={{ cursor: 'pointer' }}>
        <circle cx={x} cy={y} r={r * 1.2} fill="#fbbf24" opacity={0.95} stroke="#fff" strokeWidth={size * 0.003} />
      </g>
    );
  }
  
  if (type === 'wardKill') {
    return (
      <g onMouseEnter={handleMouseEnter} onMouseLeave={onLeave} style={{ cursor: 'pointer' }}>
        <circle cx={x} cy={y} r={r} fill="none" stroke="#a855f7" strokeWidth={size * 0.005} />
        <line x1={x - r * 0.8} y1={y - r * 0.8} x2={x + r * 0.8} y2={y + r * 0.8} stroke="#a855f7" strokeWidth={size * 0.004} />
        <line x1={x + r * 0.8} y1={y - r * 0.8} x2={x - r * 0.8} y2={y + r * 0.8} stroke="#a855f7" strokeWidth={size * 0.004} />
      </g>
    );
  }
  
  return null;
}

interface TooltipProps {
  event: TimelineEvent;
  type: MarkerType;
  participants: Participant[];
}

function Tooltip({ event, type, participants }: TooltipProps) {
  const getName = (id: number | null | undefined) => {
    if (id === null || id === undefined) return '?';
    const p = participants.find(p => p.participantId === id);
    return p?.championName ?? `P${id}`;
  };
  
  const getTeam = (id: number | null | undefined) => {
    if (id === null || id === undefined) return 100;
    const p = participants.find(p => p.participantId === id);
    return p?.teamId ?? 100;
  };
  
  const time = formatTime(event.timestampMs);
  
  if (type === 'kill') {
    const killerName = getName(event.killerId);
    const victimName = getName(event.victimId);
    const killerTeam = getTeam(event.killerId);
    const assistNames = event.assistingParticipantIds?.map(id => ({
      name: getName(id),
      img: getChampionImageUrl(getName(id)),
    })) || [];
    
    return (
      <div className="bg-surface border border-border rounded-lg p-3 shadow-xl min-w-[220px] pointer-events-none">
        <div className="text-xs text-text-muted mb-2 text-center">{time}</div>
        
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="flex flex-col items-center">
            <img src={getChampionImageUrl(killerName)} alt={killerName} className="w-12 h-12 rounded-full border-2" style={{ borderColor: killerTeam === 100 ? '#3b9eff' : '#ff4444' }} onError={(e) => { (e.target as HTMLImageElement).src = 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png'; }} />
            <span className="text-xs mt-1 font-medium">{killerName}</span>
          </div>
          
          <div className="text-red-500 font-bold text-xl">→</div>
          
          <div className="flex flex-col items-center">
            <img src={getChampionImageUrl(victimName)} alt={victimName} className="w-12 h-12 rounded-full border-2 border-gray-500" onError={(e) => { (e.target as HTMLImageElement).src = 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png'; }} />
            <span className="text-xs mt-1 font-medium">{victimName}</span>
          </div>
        </div>
        
        {assistNames.length > 0 && (
          <div className="text-xs text-text-muted text-center">
            <span className="text-blue-400 font-medium">Assists:</span>{' '}
            {assistNames.map((a, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                <img src={a.img} alt={a.name} className="w-5 h-5 rounded-full" onError={(e) => { (e.target as HTMLImageElement).src = 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png'; }} />
                <span>{a.name}</span>
                {i < assistNames.length - 1 && ', '}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }
  
  if (type === 'death') {
    const killerName = getName(event.killerId);
    const victimName = getName(event.victimId);
    const killerTeam = getTeam(event.killerId);
    const assistNames = event.assistingParticipantIds?.map(id => ({
      name: getName(id),
      img: getChampionImageUrl(getName(id)),
    })) || [];
    
    return (
      <div className="bg-surface border border-border rounded-lg p-3 shadow-xl min-w-[220px] pointer-events-none">
        <div className="text-xs text-text-muted mb-2 text-center">{time}</div>
        
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="flex flex-col items-center">
            <img src={getChampionImageUrl(victimName)} alt={victimName} className="w-12 h-12 rounded-full border-2 border-gray-500" onError={(e) => { (e.target as HTMLImageElement).src = 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png'; }} />
            <span className="text-xs mt-1 font-medium">{victimName}</span>
          </div>
          
          <div className="text-gray-400 font-bold text-xl">✕</div>
          
          <div className="flex flex-col items-center">
            <img src={getChampionImageUrl(killerName)} alt={killerName} className="w-12 h-12 rounded-full border-2" style={{ borderColor: killerTeam === 100 ? '#3b9eff' : '#ff4444' }} onError={(e) => { (e.target as HTMLImageElement).src = 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png'; }} />
            <span className="text-xs mt-1 font-medium">{killerName}</span>
          </div>
        </div>
        
        {assistNames.length > 0 && (
          <div className="text-xs text-text-muted text-center">
            <span className="text-blue-400 font-medium">Assists:</span>{' '}
            {assistNames.map((a, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                <img src={a.img} alt={a.name} className="w-5 h-5 rounded-full" onError={(e) => { (e.target as HTMLImageElement).src = 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png'; }} />
                <span>{a.name}</span>
                {i < assistNames.length - 1 && ', '}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }
  
  if (type === 'assist') {
    const playerName = getName(event.participantId);
    const victimName = getName(event.victimId);
    const playerTeam = getTeam(event.participantId);
    
    return (
      <div className="bg-surface border border-border rounded-lg p-3 shadow-xl min-w-[180px] pointer-events-none">
        <div className="text-xs text-text-muted mb-2 text-center">{time}</div>
        
        <div className="flex items-center justify-center gap-2">
          <div className="flex flex-col items-center">
            <img src={getChampionImageUrl(playerName)} alt={playerName} className="w-12 h-12 rounded-full border-2" style={{ borderColor: playerTeam === 100 ? '#3b9eff' : '#ff4444' }} onError={(e) => { (e.target as HTMLImageElement).src = 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png'; }} />
            <span className="text-xs mt-1 font-medium">{playerName}</span>
          </div>
          
          <div className="text-blue-400 font-bold text-xl">+</div>
          
          <div className="flex flex-col items-center">
            <img src={getChampionImageUrl(victimName)} alt={victimName} className="w-12 h-12 rounded-full border-2 border-gray-500" onError={(e) => { (e.target as HTMLImageElement).src = 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png'; }} />
            <span className="text-xs mt-1 font-medium">{victimName}</span>
          </div>
        </div>
      </div>
    );
  }
  
  if (type === 'ward') {
    return (
      <div className="bg-surface border border-yellow-500/30 rounded-lg p-3 shadow-xl pointer-events-none">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-yellow-500/20 rounded-full flex items-center justify-center">
            <span className="text-yellow-500 text-lg">👁</span>
          </div>
          <div>
            <div className="text-sm font-medium">Ward placed</div>
            <div className="text-xs text-text-muted">{time}</div>
          </div>
        </div>
      </div>
    );
  }
  
  if (type === 'wardKill') {
    return (
      <div className="bg-surface border border-purple-500/30 rounded-lg p-3 shadow-xl pointer-events-none">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-purple-500/20 rounded-full flex items-center justify-center">
            <span className="text-purple-500 text-lg">✕</span>
          </div>
          <div>
            <div className="text-sm font-medium">Ward destroyed</div>
            <div className="text-xs text-text-muted">{time}</div>
          </div>
        </div>
      </div>
    );
  }
  
  return null;
}

export function MatchMap({ matchId, mapSize = 440 }: MatchMapProps) {
  const [selectedId, setSelectedId] = useState<number | undefined>();
  const [showKills, setShowKills] = useState(true);
  const [showDeaths, setShowDeaths] = useState(true);
  const [showAssists, setShowAssists] = useState(true);
  const [showWards, setShowWards] = useState(true);
  const [showRotos, setShowRotos] = useState(true);
  
  const [tooltip, setTooltip] = useState<{
    event: TimelineEvent;
    type: MarkerType;
    x: number; // pixels from viewport left
    y: number; // pixels from viewport top
  } | null>(null);
  
  const mapContainerRef = useRef<HTMLDivElement>(null);

  const { data: participantsData } = useQuery<Participant[]>({
    queryKey: ['match-participants', matchId],
    queryFn: () => api.get<Participant[]>(`/matches/${matchId}/participants`),
  });

  // Handle both direct array and wrapped response
  const participants: Participant[] = Array.isArray(participantsData) 
    ? participantsData 
    : (participantsData as unknown as { participants: Participant[] })?.participants ?? [];

  useEffect(() => {
    if (participants.length > 0 && selectedId === undefined) {
      setSelectedId(participants[0]!.participantId);
    }
  }, [participants, selectedId]);

  const { data: eventsData, isLoading, isError } = useQuery<TimelineEventsResponse>({
    queryKey: ['timeline-events', matchId],
    queryFn: () => api.get<TimelineEventsResponse>(`/matches/${matchId}/timeline-events`),
  });

  const { data: framesData } = useQuery<TimelineFramesResponse>({
    queryKey: ['timeline-frames', matchId, 'all'],
    queryFn: () => api.get<TimelineFramesResponse>(`/matches/${matchId}/timeline-frames`),
  });

const frames = framesData?.frames ?? [];
  const events = eventsData?.events ?? [];
  
  // Get position at timestamp from timeline frames
  const getPositionAtTimestamp = (participantId: number, timestampMs: number) => {
    // Find the frame closest to the timestamp for this participant
    const participantFrames = frames.filter(f => f.participantId === participantId);
    
    if (participantFrames.length === 0) return null;
    
    // Find closest frame (before OR after timestamp, whichever is closer)
    const sortedFrames = [...participantFrames].sort((a, b) => a.timestampMs - b.timestampMs);
    
    if (!sortedFrames[0]) return null;
    
    let closestFrame = sortedFrames[0];
    let minDiff = Math.abs(sortedFrames[0].timestampMs - timestampMs);
    
    for (const frame of sortedFrames) {
      const diff = Math.abs(frame.timestampMs - timestampMs);
      if (diff < minDiff) {
        minDiff = diff;
        closestFrame = frame;
      }
    }
    
    if (!closestFrame || closestFrame.positionX === null || closestFrame.positionY === null) return null;
    return { x: closestFrame.positionX, y: closestFrame.positionY };
  };
  
  const validEvents = events.filter(e => {
    if (e.type === 'WARD_PLACED' || e.type === 'WARD_KILL') return true;
    return !(e.positionX === 0 && e.positionY === 0);
  });
  
  const killEvents = validEvents.filter(e => e.type === 'CHAMPION_KILL');
  
  const kills: TimelineEvent[] = selectedId !== undefined
    ? killEvents.filter(e => e.killerId === selectedId).map(e => ({ ...e, participantId: e.killerId! }))
    : [];
  
  const deaths: TimelineEvent[] = selectedId !== undefined
    ? killEvents.filter(e => e.victimId === selectedId).map(e => ({ ...e, participantId: e.victimId! }))
    : [];
  
  const assists: TimelineEvent[] = selectedId !== undefined
    ? killEvents.filter(e => e.assistingParticipantIds?.includes(selectedId))
        .flatMap(e => e.assistingParticipantIds!.filter(id => id === selectedId).map(id => ({ ...e, participantId: id })))
    : [];
  
  const wards: TimelineEvent[] = selectedId !== undefined
    ? validEvents.filter(e => e.type === 'WARD_PLACED' && e.creatorId === selectedId)
        .map(e => {
          const pos = getPositionAtTimestamp(e.creatorId!, e.timestampMs);
          return { ...e, positionX: pos?.x ?? e.positionX, positionY: pos?.y ?? e.positionY };
        })
    : [];
  
  const rotos: TimelineEvent[] = selectedId !== undefined
    ? validEvents.filter(e => e.type === 'WARD_KILL' && e.participantId === selectedId)
        .map(e => {
          // Use creatorId (who placed the ward) for position, not participantId (who destroyed it)
          const pos = getPositionAtTimestamp(e.creatorId!, e.timestampMs);
          return { ...e, positionX: pos?.x ?? e.positionX, positionY: pos?.y ?? e.positionY };
        })
    : [];

  // Get item purchase events for a participant (ordered by time)
  const getItemPurchases = (participantId: number): TimelineEvent[] => {
    return events
      .filter(e => e.type === 'ITEM_PURCHASED' && e.participantId === participantId && e.itemId)
      .sort((a, b) => a.timestampMs - b.timestampMs);
  };

  const handleHover = (event: TimelineEvent, type: MarkerType, percentX: number, percentY: number) => {
    // Convert percentage of map to viewport pixels
    if (mapContainerRef.current) {
      const rect = mapContainerRef.current.getBoundingClientRect();
      const pixelX = rect.left + (percentX / 100) * rect.width;
      const pixelY = rect.top + (percentY / 100) * rect.height;
      setTooltip({ event, type, x: pixelX, y: pixelY });
    }
  };

  const blueTeam = participants.filter((p: Participant) => p.teamId === 100);
  const redTeam = participants.filter((p: Participant) => p.teamId === 200);
  
  return (
    <div className="space-y-3">
      {/* Filter controls */}
      <div className="flex flex-wrap gap-3 items-center text-xs">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={showKills} onChange={(e) => setShowKills(e.target.checked)} />
          <span className="text-red-400">Kills ({kills.length})</span>
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={showDeaths} onChange={(e) => setShowDeaths(e.target.checked)} />
          <span className="text-gray-400">Muertes ({deaths.length})</span>
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={showAssists} onChange={(e) => setShowAssists(e.target.checked)} />
          <span className="text-blue-400">Asistencias ({assists.length})</span>
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={showWards} onChange={(e) => setShowWards(e.target.checked)} />
          <span className="text-yellow-400">Wards ({wards.length})</span>
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={showRotos} onChange={(e) => setShowRotos(e.target.checked)} />
          <span className="text-purple-400">Rotos ({rotos.length})</span>
        </label>
      </div>
      
      {/* Main layout: Blue team | Map | Red team */}
      <div className="flex gap-4 items-stretch">
        {/* Blue Team - Left side */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="text-xs font-bold text-blue-400 mb-2 text-center border-b border-blue-400/30 pb-1">AZUL</div>
          <div className="flex-1 flex flex-col gap-1">
            {blueTeam.map((p: Participant) => {
              const isSelected = selectedId === p.participantId;
              const itemPurchases = getItemPurchases(p.participantId);
              
              return (
                <div 
                  key={p.participantId}
                  onClick={() => setSelectedId(p.participantId)}
                  className={`flex gap-3 p-3 rounded cursor-pointer transition-colors h-full ${
                    isSelected 
                      ? 'bg-blue-500/20 border border-blue-500/50' 
                      : 'bg-surface border border-border hover:border-blue-500/30'
                  }`}
                >
                  <img 
                    src={getChampionImageUrl(p.championName)} 
                    alt={p.championName}
                    className="w-12 h-12 rounded-full border-2 border-blue-400 flex-shrink-0"
                    onError={(e) => { (e.target as HTMLImageElement).src = 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png'; }}
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="text-sm font-medium truncate">{p.summonerName || p.championName}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {itemPurchases.map((purchase: TimelineEvent, idx: number) => {
                        const minute = Math.floor(purchase.timestampMs / 60000);
                        return (
                          <div key={idx} className="relative group">
                            <img 
                              src={getItemImageUrl(purchase.itemId!)}
                              alt=""
                              className="w-7 h-7 rounded"
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                            />
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-1.5 py-0.5 bg-gray-900 rounded text-[10px] text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                              {minute}:00
                            </div>
                          </div>
                        );
                      })}
                      {itemPurchases.length === 0 && (
                        <span className="text-xs text-text-muted">Sin items</span>
                      )}
                    </div>
                  </div>
                  {isSelected && <div className="w-2 h-2 rounded-full bg-blue-400 flex-shrink-0 self-center" />}
                </div>
              );
            })}
          </div>
        </div>
        
        {/* Map - Center */}
        <div className="relative rounded-lg overflow-hidden border border-border" style={{ width: mapSize, height: mapSize }} ref={mapContainerRef}>
          {isLoading ? (
            <div className="flex items-center justify-center bg-surface" style={{ width: mapSize, height: mapSize }}>
              <span className="text-gray-400">Cargando...</span>
            </div>
          ) : isError ? (
            <div className="flex items-center justify-center bg-surface" style={{ width: mapSize, height: mapSize }}>
              <span className="text-red-400">Error</span>
            </div>
          ) : (
            <div className="relative" style={{ width: mapSize, height: mapSize }}>
              <img 
                src={MINIMAP_URL} 
                alt="Summoner's Rift"
                width={mapSize}
                height={mapSize}
                className="absolute inset-0"
                style={{ objectFit: 'contain' }}
              />
              
              <svg width={mapSize} height={mapSize} className="absolute inset-0" style={{ objectFit: 'contain' }}>
                {validEvents.length === 0 && (
                  <text x={mapSize / 2} y={mapSize / 2} textAnchor="middle" fill="#5a6a5a" fontSize={mapSize * 0.035}>
                    Sin eventos
                  </text>
                )}
                {showKills && kills.map((e, i) => <Marker key={`kill-${i}`} event={e} size={mapSize} type="kill" participants={participants} onHover={handleHover} onLeave={() => setTooltip(null)} mapSize={mapSize} />)}
                {showDeaths && deaths.map((e, i) => <Marker key={`death-${i}`} event={e} size={mapSize} type="death" participants={participants} onHover={handleHover} onLeave={() => setTooltip(null)} mapSize={mapSize} />)}
                {showAssists && assists.map((e, i) => <Marker key={`assist-${i}`} event={e} size={mapSize} type="assist" participants={participants} onHover={handleHover} onLeave={() => setTooltip(null)} mapSize={mapSize} />)}
                {showWards && wards.map((e, i) => <Marker key={`w-${i}`} event={e} size={mapSize} type="ward" participants={participants} onHover={handleHover} onLeave={() => setTooltip(null)} mapSize={mapSize} />)}
                {showRotos && rotos.map((e, i) => <Marker key={`r-${i}`} event={e} size={mapSize} type="wardKill" participants={participants} onHover={handleHover} onLeave={() => setTooltip(null)} mapSize={mapSize} />)}
              </svg>
            </div>
          )}
        </div>
        
        {/* Red Team - Right side */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="text-xs font-bold text-red-400 mb-2 text-center border-b border-red-400/30 pb-1">ROJO</div>
          <div className="flex-1 flex flex-col gap-1">
            {redTeam.map((p: Participant) => {
              const isSelected = selectedId === p.participantId;
              const itemPurchases = getItemPurchases(p.participantId);
              
              return (
                <div 
                  key={p.participantId}
                  onClick={() => setSelectedId(p.participantId)}
                  className={`flex gap-3 p-3 rounded cursor-pointer transition-colors h-full ${
                    isSelected 
                      ? 'bg-red-500/20 border border-red-500/50' 
                      : 'bg-surface border border-border hover:border-red-500/30'
                  }`}
                >
                  {isSelected && <div className="w-2 h-2 rounded-full bg-red-400 flex-shrink-0 self-center" />}
                  <div className="flex-1 min-w-0 flex flex-col justify-between items-end">
                    <div className="text-sm font-medium truncate">{p.summonerName || p.championName}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {itemPurchases.map((purchase: TimelineEvent, idx: number) => {
                        const minute = Math.floor(purchase.timestampMs / 60000);
                        return (
                          <div key={idx} className="relative group">
                            <img 
                              src={getItemImageUrl(purchase.itemId!)}
                              alt=""
                              className="w-7 h-7 rounded"
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                            />
                            <div className="absolute bottom-full right-1/2 translate-x-1/2 mb-1 px-1.5 py-0.5 bg-gray-900 rounded text-[10px] text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                              {minute}:00
                            </div>
                          </div>
                        );
                      })}
                      {itemPurchases.length === 0 && (
                        <span className="text-xs text-text-muted">Sin items</span>
                      )}
                    </div>
                  </div>
                  <img 
                    src={getChampionImageUrl(p.championName)} 
                    alt={p.championName}
                    className="w-12 h-12 rounded-full border-2 border-red-400 flex-shrink-0"
                    onError={(e) => { (e.target as HTMLImageElement).src = 'https://ddragon.leagueoflegends.com/cdn/14.1.1/img/champion/Unknown.png'; }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
      
      {/* Tooltip rendered outside map container to avoid overflow:hidden clipping */}
      {tooltip && (
        <div 
          className="fixed z-50"
          style={{
            left: `${tooltip.x}px`,
            top: `${tooltip.y}px`,
            transform: 'translate(-50%, -120%)',
          }}
        >
          <Tooltip event={tooltip.event} type={tooltip.type} participants={participants} />
        </div>
      )}
      
      {/* Legend */}
      <div className="flex gap-3 text-xs justify-center flex-wrap">
        <div className="flex items-center gap-1">
          <circle r={5} fill="#e02424" />
          <span className="text-text-muted">Kill</span>
        </div>
        <div className="flex items-center gap-1">
          <circle r={4} fill="none" stroke="#4a4a4a" strokeWidth={1.5} />
          <span className="text-text-muted">Muerte</span>
        </div>
        <div className="flex items-center gap-1">
          <circle r={3} fill="#3b82f6" />
          <span className="text-text-muted">Asistencia</span>
        </div>
        <div className="flex items-center gap-1">
          <circle r={4} fill="#fbbf24" />
          <span className="text-text-muted">Ward</span>
        </div>
        <div className="flex items-center gap-1">
          <circle r={4} fill="none" stroke="#a855f7" strokeWidth={1.5} />
          <span className="text-text-muted">Roto</span>
        </div>
      </div>
    </div>
  );
}