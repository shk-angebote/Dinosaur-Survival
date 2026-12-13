/**
 * Beitritt zur Rallye: Mitstreiter laufen zuerst vom eigenen Dorf zum Starter. Wer vor Ablauf der Sammelzeit
 * ankommt, zieht mit; wer zu spät kommt, wird nach Hause geschickt. Reine Funktionen für Server und Browser.
 * Alles folgt aus den Zeitstempeln, es gibt keinen eigenen Zustand zu pflegen.
 */
import { SETTLEMENT_FOOTPRINT_SIZE, WORLD_GRID_COLS, WORLD_GRID_ROWS } from './gameConfig.ts';
import type { RallyDTO, RallyParticipantDTO } from './rallyEngine.ts';
import type { WorldMarchDTO } from './apiTypes.ts';

type Timed = Pick<RallyDTO, 'gatherEndsAt' | 'battleResult'>;

const arrivesAt = (p: RallyParticipantDTO) => p.joinedAt + (p.travelMs || 0);

export function isLateJoiner(rally: Pick<RallyDTO, 'gatherEndsAt'>, p: RallyParticipantDTO): boolean {
  return Boolean(p.travelMs) && arrivesAt(p) > rally.gatherEndsAt;
}

export function onTimeParticipants(rally: Pick<RallyDTO, 'gatherEndsAt' | 'participants'>): RallyParticipantDTO[] {
  return rally.participants.filter((p) => !isLateJoiner(rally, p));
}

/** Wann die Truppen dieses Teilnehmers wieder zu Hause sind; null, solange das Kampfergebnis fehlt. */
export function participantReturnAt(rally: Timed, p: RallyParticipantDTO): number | null {
  const travel = p.travelMs || 0;
  if (isLateJoiner(rally, p)) return arrivesAt(p) + travel;
  return rally.battleResult ? rally.battleResult.returnEndsAt + travel : null;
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
        if (nowMs < startedAt || nowMs >= startedAt + p.travelMs!) return;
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
          endsAt: startedAt + p.travelMs!,
          status: 'active',
        });
      };
      march('out', p.joinedAt);
      if (isLateJoiner(rally, p)) march('back', arrivesAt(p));
      else if (rally.battleResult) march('back', rally.battleResult.returnEndsAt);
    }
  }
  return out;
}
