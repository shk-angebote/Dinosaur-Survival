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
const homeMs = (p: RallyParticipantDTO) => (p.travelMs || 0) - (p.backCutMs || 0);

export function isLateJoiner(rally: Pick<RallyDTO, 'gatherEndsAt'>, p: RallyParticipantDTO): boolean {
  return Boolean(p.travelMs) && joinerArrivesAt(p) > rally.gatherEndsAt;
}

export function onTimeParticipants(rally: Pick<RallyDTO, 'gatherEndsAt' | 'participants'>): RallyParticipantDTO[] {
  return rally.participants.filter((p) => !isLateJoiner(rally, p));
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
  if (isLateJoiner(rally, p)) return joinerArrivesAt(p) + homeMs(p);
  return rally.battleResult ? rally.battleResult.returnEndsAt + (settledAtBattle(rally, p) ? 0 : homeMs(p)) : null;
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
      const march = (leg: 'out' | 'back', startedAt: number) => {
        const endsAt = leg === 'out' ? joinerArrivesAt(p) : startedAt + homeMs(p);
        if (nowMs < startedAt || nowMs >= endsAt) return;
        const [from, to] = leg === 'out' ? [home, meet] : [meet, home];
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
      march('out', p.joinedAt);
      if (isLateJoiner(rally, p)) march('back', joinerArrivesAt(p));
      else if (rally.battleResult && !settledAtBattle(rally, p)) march('back', rally.battleResult.returnEndsAt);
    }
  }
  return out;
}
