import type { MatchEvent, Participant, TimelineFrame } from '@lol-coach/domain';
import type { DerivedMatchFeatures } from '@lol-coach/domain';

interface ExtractInput {
  matchId: string;
  playerPuuid: string;
  gameDurationSeconds: number;
  participant: Participant;
  allParticipants: Participant[];
  frames: TimelineFrame[];
  events: MatchEvent[];
}

export function extractMatchFeatures(input: ExtractInput): DerivedMatchFeatures {
  const { matchId, playerPuuid, gameDurationSeconds, participant, allParticipants, frames, events } = input;

  const playerFrames = frames
    .filter((f) => f.participantId === participant.participantId)
    .sort((a, b) => a.timestampMs - b.timestampMs);

  const gameDurationMin = gameDurationSeconds / 60;
  const teamId = participant.teamId;
  const teamParticipants = allParticipants.filter((p) => p.teamId === teamId);
  const teamKills = teamParticipants.reduce((sum, p) => sum + p.kills, 0);

  const kills = participant.kills;
  const deaths = participant.deaths;
  const assists = participant.assists;
  const kda = deaths === 0 ? kills + assists : (kills + assists) / deaths;
  const killParticipation = teamKills > 0 ? (kills + assists) / teamKills : 0;

  const totalCs = participant.totalMinionsKilled + participant.neutralMinionsKilled;
  const csPerMin = gameDurationMin > 0 ? totalCs / gameDurationMin : 0;
  const goldPerMin = gameDurationMin > 0 ? (participant.goldEarned ?? 0) / gameDurationMin : 0;
  const visionPerMin = gameDurationMin > 0 ? (participant.visionScore ?? 0) / gameDurationMin : 0;
  const wardsPerMin = gameDurationMin > 0 ? (participant.wardsPlaced ?? 0) / gameDurationMin : 0;

  const teamTotalDamage = teamParticipants.reduce((sum, p) => sum + (p.damageDealtToChampions ?? 0), 0);
  const damageShare = teamTotalDamage > 0 ? (participant.damageDealtToChampions ?? 0) / teamTotalDamage : 0;

  const csAt10 = getCsAtMinute(playerFrames, 10);
  const csAt15 = getCsAtMinute(playerFrames, 15);
  const goldAt14 = getGoldAtMinute(playerFrames, 14);
  const xpAt10 = getXpAtMinute(playerFrames, 10);

  const playerDeathEvents = events.filter(
    (e) => e.type === 'CHAMPION_KILL' && e.victimId === participant.participantId,
  );
  const deathsBefore10 = playerDeathEvents.filter((e) => e.timestampMs < 10 * 60 * 1000).length;
  const deathsBefore15 = playerDeathEvents.filter((e) => e.timestampMs < 15 * 60 * 1000).length;

  const objectiveEvents = events.filter(
    (e) => (e.type === 'ELITE_MONSTER_KILL' || e.type === 'BUILDING_KILL') && e.killerId !== null,
  );
  const teamObjectiveKills = objectiveEvents.filter((e) => {
    const killer = allParticipants.find((p) => p.participantId === e.killerId);
    return killer?.teamId === teamId;
  }).length;
  const objectiveParticipation = teamObjectiveKills > 0 ? 1 : 0;

  const eventSummaries = buildEventSummaries(
    playerDeathEvents,
    events,
    participant.participantId,
    teamId,
    allParticipants,
  );

  return {
    matchId,
    playerPuuid,
    derivedRole: participant.riotRoleDerived ?? 'UNKNOWN',
    summaryMetrics: {
      kda,
      killParticipation,
      csPerMin,
      goldPerMin,
      visionPerMin,
      damageShare,
      objectiveParticipation,
      csAt10,
      csAt15,
      goldAt14,
      xpAt10,
      deathsBefore10,
      deathsBefore15,
      wardsPerMin,
      controlWardsPlaced: participant.wardsKilled ?? 0,
    },
    temporalMetrics: buildTemporalMetrics(playerFrames),
    eventSummaries,
  };
}

function getFrameAtMinute(frames: TimelineFrame[], minute: number): TimelineFrame | undefined {
  const targetMs = minute * 60 * 1000;
  return frames.reduce<TimelineFrame | undefined>((closest, frame) => {
    if (!closest) return frame;
    return Math.abs(frame.timestampMs - targetMs) < Math.abs(closest.timestampMs - targetMs)
      ? frame
      : closest;
  }, undefined);
}

function getCsAtMinute(frames: TimelineFrame[], minute: number): number | null {
  const frame = getFrameAtMinute(frames, minute);
  if (!frame) return null;
  return (frame.minionsKilled ?? 0) + (frame.jungleMinionsKilled ?? 0);
}

function getGoldAtMinute(frames: TimelineFrame[], minute: number): number | null {
  return getFrameAtMinute(frames, minute)?.totalGold ?? null;
}

function getXpAtMinute(frames: TimelineFrame[], minute: number): number | null {
  return getFrameAtMinute(frames, minute)?.xp ?? null;
}

function buildTemporalMetrics(frames: TimelineFrame[]): Record<string, number | null> {
  const checkpoints = [5, 10, 14, 20, 25, 30];
  const result: Record<string, number | null> = {};
  for (const min of checkpoints) {
    const frame = getFrameAtMinute(frames, min);
    result[`goldAt${min}`] = frame?.totalGold ?? null;
    result[`csAt${min}`] = frame ? (frame.minionsKilled ?? 0) + (frame.jungleMinionsKilled ?? 0) : null;
    result[`xpAt${min}`] = frame?.xp ?? null;
  }
  return result;
}

function buildEventSummaries(
  deathEvents: MatchEvent[],
  allEvents: MatchEvent[],
  participantId: number,
  teamId: number,
  allParticipants: Participant[],
): Array<Record<string, unknown>> {
  const summaries: Array<Record<string, unknown>> = [];

  // death summaries with richer context
  for (const evt of deathEvents) {
    const minuteOfDeath = Math.floor(evt.timestampMs / 60000);
    const wardEventsNearDeath = allEvents.filter(
      (e) =>
        e.type === 'WARD_PLACED' &&
        e.participantId === participantId &&
        Math.abs(e.timestampMs - evt.timestampMs) < 60000,
    );

    // how many enemies assisted — proxy for "outnumbered"
    const enemyAssistCount = ((evt.assistingParticipantIds as number[] | null) ?? []).filter(
      (id) => allParticipants.find((p) => p.participantId === id)?.teamId !== teamId,
    ).length;

    const isLateGame = evt.timestampMs > 20 * 60 * 1000;

    summaries.push({
      type: 'death',
      timestampMs: evt.timestampMs,
      minute: minuteOfDeath,
      killedBy: evt.killerId,
      assistedBy: evt.assistingParticipantIds,
      enemyAssistCount,
      positionX: evt.positionX,
      positionY: evt.positionY,
      recentWardsNearby: wardEventsNearDeath.length,
      isLateGame,
    });
  }

  // kill_opportunity: player killed or assisted a kill, check if team took objective within 90s
  const playerKillEvents = allEvents.filter(
    (e) =>
      e.type === 'CHAMPION_KILL' &&
      (e.killerId === participantId ||
        ((e.assistingParticipantIds as number[] | null) ?? []).includes(participantId)),
  );

  const teamObjectiveEvents = allEvents.filter(
    (e) =>
      (e.type === 'ELITE_MONSTER_KILL' || e.type === 'BUILDING_KILL') &&
      e.killerId !== null &&
      allParticipants.find((p) => p.participantId === e.killerId)?.teamId === teamId,
  );

  for (const kill of playerKillEvents) {
    const killMinute = Math.floor(kill.timestampMs / 60000);
    // Before minute 5: Dragon/Baron aren't up, no meaningful objectives to convert to
    if (killMinute < 5) continue;

    // Also skip if team already took an objective in the prior 60s (already converting)
    const recentObjective = teamObjectiveEvents.some(
      (obj) => obj.timestampMs >= kill.timestampMs - 60_000 && obj.timestampMs < kill.timestampMs,
    );
    if (recentObjective) continue;

    const objectiveFollowed = teamObjectiveEvents.some(
      (obj) => obj.timestampMs > kill.timestampMs && obj.timestampMs - kill.timestampMs < 90_000,
    );
    if (!objectiveFollowed) {
      summaries.push({
        type: 'kill_opportunity',
        timestampMs: kill.timestampMs,
        minute: killMinute,
        victimId: kill.victimId,
        converted: false,
      });
    }
  }

  return summaries;
}
