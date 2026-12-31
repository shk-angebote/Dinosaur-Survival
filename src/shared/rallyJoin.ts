/**
 * Beitritt zur Rallye: Mitstreiter laufen zuerst vom eigenen Dorf zum Starter. Wer vor Ablauf der Sammelzeit
 * ankommt, zieht mit; wer zu spät kommt, wird nach Hause geschickt. Reine Funktionen für Server und Browser.
 * Alles folgt aus den Zeitstempeln, es gibt keinen eigenen Zustand zu pflegen.
 */
import { SETTLEMENT_FOOTPRINT_SIZE, WORLD_GRID_COLS, WORLD_GRID_ROWS } from './gameConfig.ts';
import type { RallyDTO, RallyParticipantDTO } from './rallyEngine.ts';
import type { WorldMarchDTO } from './apiTypes.ts';

type Timed = Pick<RallyDTO, 'gatherEndsAt' | 'battleResult' | 'volcanoBooked'>;

/** Ankunft beim Starter; Tempo-Items (`outCutMs`) verkürzen den Hinweg. */
export const joinerArrivesAt = (p: RallyParticipantDTO) => p.joinedAt + (p.travelMs || 0) - (p.outCutMs || 0);
/** Zurückgelegter Teil des Wegs zum Starter: 1, außer er wurde unterwegs aus der Rallye entfernt. */
function wayDone(p: RallyParticipantDTO): number {
  const out = joinerArrivesAt(p) - p.joinedAt;
  return p.kickedAt === undefined || out <= 0 ? 1 : Math.min(1, Math.max(0, (p.kickedAt - p.joinedAt) / out));
}
const homeMs = (p: RallyParticipantDTO) => Math.round((p.travelMs || 0) * wayDone(p)) - (p.backCutMs || 0);
/** Wann jemand umkehrt, der nicht mitkämpft. */
export const turnsBackAt = (p: RallyParticipantDTO): number => p.kickedAt ?? joinerArrivesAt(p);

/** Kämpft nicht mit: zu spät beim Starter oder aus der Rallye entfernt. */
export function isLateJoiner(rally: Pick<RallyDTO, 'gatherEndsAt'>, p: RallyParticipantDTO): boolean {
  return p.kickedAt !== undefined || (Boolean(p.travelMs) && joinerArrivesAt(p) > rally.gatherEndsAt);
}

export function onTimeParticipants(rally: Pick<RallyDTO, 'gatherEndsAt' | 'participants'>): RallyParticipantDTO[] {
  return rally.participants.filter((p) => !isLateJoiner(rally, p));
}

/** Alle, die noch dazugehören, auch wer noch unterwegs ist. */
export const rallyMembers = (rally: Pick<RallyDTO, 'participants'>): RallyParticipantDTO[] => rally.participants.filter((p) => p.kickedAt === undefined);

/** Entfernen dürfen der Starter und jeder R4/R5 der Allianz, solange die Rallye sammelt. Der Starter selbst bleibt immer. */
export function canKickFromRally(rally: RallyDTO, actorUid: string, actorRank: number, targetUid: string, nowMs: number): boolean {
  return rally.status === 'gathering' && nowMs < rally.gatherEndsAt && targetUid !== rally.leaderId && targetUid !== actorUid &&
    (actorUid === rally.leaderId || actorRank >= 4) && rallyMembers(rally).some((p) => p.playerId === targetUid);
}

export function kickFromRally(rally: RallyDTO, uid: string, nowMs: number): RallyDTO {
  const gone = rallyMembers(rally).find((p) => p.playerId === uid);
  if (!gone) return rally;
  return {
    ...rally,
    currentTroopCount: Math.max(0, rally.currentTroopCount - gone.totalTroops),
    participants: rally.participants.map((p) => (p === gone ? { ...p, kickedAt: nowMs } : p)),
  };
}

/** Anteil an der Kampfkraft in Prozent, bezogen auf die Summe der Trupps: Den Bonus aus Fähigkeiten hat die Rallye als Ganzes. */
export function powerSharePct(rally: Pick<RallyDTO, 'gatherEndsAt' | 'participants'>, p: RallyParticipantDTO): number {
  const total = onTimeParticipants(rally).reduce((sum, x) => sum + x.power, 0);
  return total > 0 && !isLateJoiner(rally, p) ? Math.round((p.power / total) * 100) : 0;
}

/** Vulkan, Nest, Dino-Höhle: Nach dem Kampf sitzt er in der Besatzung oder ist gleich zu Hause, einen Heimweg gibt es nicht. */
export function settledAtBattle(rally: Pick<RallyDTO, 'gatherEndsAt' | 'volcanoBooked'>, p: RallyParticipantDTO): boolean {
  return rally.volcanoBooked === true && !isLateJoiner(rally, p);
}

/** Wann die Truppen dieses Teilnehmers wieder zu Hause sind; null, solange das Kampfergebnis fehlt. */
export function participantReturnAt(rally: Timed, p: RallyParticipantDTO): number | null {
  if (isLateJoiner(rally, p)) return turnsBackAt(p) + homeMs(p);
  return rally.battleResult ? rally.battleResult.returnEndsAt + (settledAtBattle(rally, p) ? 0 : homeMs(p)) : null;
}

/** Rallye-Tempo: verkürzt den Rest des gemeinsamen Marschs. Nur der Starter, je Weg einmal. */
export const RALLY_BOOSTS: Readonly<Record<string, number>> = { rally_boost_25: 0.25, rally_boost_50: 0.5 };

/** Auf welchem Weg die Rallye gerade gemeinsam unterwegs ist und wann er endet. */
export function rallyLeg(rally: Pick<RallyDTO, 'gatherEndsAt' | 'marchDurationMs' | 'battleResult'>, nowMs: number): { leg: 'out' | 'back'; endsAt: number } | null {
  if (rally.battleResult) return nowMs < rally.battleResult.returnEndsAt ? { leg: 'back', endsAt: rally.battleResult.returnEndsAt } : null;
  const endsAt = rally.gatherEndsAt + rally.marchDurationMs;
  return nowMs >= rally.gatherEndsAt && nowMs < endsAt ? { leg: 'out', endsAt } : null;
}

const pct = (tile: number, size: number) => ((tile + SETTLEMENT_FOOTPRINT_SIZE / 2) / size) * 100;

/** Die Märsche, die gerade wegen Rallyes auf der Karte zu sehen sind. */
export function rallyMarches(rallies: Iterable<RallyDTO>, nowMs: number, tribeNames: Map<string, string> = new Map()): WorldMarchDTO[] {
  const out: WorldMarchDTO[] = [];
  for (const rally of rallies) {
    const gather = rally.gatherTile;
    if (!gather) continue;
    for (const p of rally.participants) {
      if (!p.travelMs || !p.from) continue;
      const home = { x: pct(p.from.tileX, WORLD_GRID_COLS), y: pct(p.from.tileY, WORLD_GRID_ROWS) };
      const meet = { x: pct(gather.tileX, WORLD_GRID_COLS), y: pct(gather.tileY, WORLD_GRID_ROWS) };
      // Wer unterwegs entfernt wurde, dreht dort um, wo er gerade ist
      const turn = { x: home.x + (meet.x - home.x) * wayDone(p), y: home.y + (meet.y - home.y) * wayDone(p) };
      const march = (leg: 'out' | 'back', startedAt: number) => {
        const endsAt = leg === 'out' ? joinerArrivesAt(p) : startedAt + homeMs(p);
        if (nowMs < startedAt || nowMs >= endsAt) return;
        const [from, to] = leg === 'out' ? [home, meet] : [turn, home];
        out.push({
          marchId: `rj_${rally.rallyId}_${p.playerId}_${leg}`,
          uid: p.playerId,
          tribeName: tribeNames.get(p.playerId) || p.name,
          kind: 'rally',
          fromX: from.x,
          fromY: from.y,
          toX: to.x,
          toY: to.y,
          targetLabel: rally.target.targetName,
          startedAt,
          endsAt,
          status: 'active',
        });
      };
      if (p.kickedAt === undefined) march('out', p.joinedAt);
      if (isLateJoiner(rally, p)) march('back', turnsBackAt(p));
      else if (rally.battleResult && !settledAtBattle(rally, p)) march('back', rally.battleResult.returnEndsAt);
    }
  }
  return out;
}
