/**
 * Die vier Gebiete der Weltkarte und ihre Freischaltung (docs/MASTERPLAN.md, 12.1).
 * Reine Regeln für Server und Browser; HIER ANPASSEN.
 */
import { WORLD_GRID_COLS, WORLD_GRID_ROWS } from './gameConfig.ts';
import { firstVolcanoBattleAt } from './volcanoSchedule.ts';

export type ZoneId = 'start' | 'second' | 'battle' | 'volcano';
export type WorldPhase = 1 | 2 | 3;
export type AllianceBuildingRule = 'allowed' | 'needs_research' | 'never';

/** Halbe Kantenlänge der eckigen Gebiete um die Kartenmitte, in Feldern. Alles weiter außen ist Startgebiet. */
export const ZONE_HALF_SIZE = { volcano: 200, battle: 300, second: 420 } as const;
export const SECOND_ZONE_AFTER_DAYS = 14;

/** Ab dieser Phase ist ein Gebiet offen. */
const OPEN_FROM: Record<ZoneId, WorldPhase> = { start: 1, second: 2, battle: 3, volcano: 3 };
const DAY_MS = 86_400_000;

function zoneAtDistance(d: number): ZoneId {
  if (d < ZONE_HALF_SIZE.volcano) return 'volcano';
  if (d < ZONE_HALF_SIZE.battle) return 'battle';
  if (d < ZONE_HALF_SIZE.second) return 'second';
  return 'start';
}

/** Abstand von der Kartenmitte zur nächsten Stelle der Strecke [from, from + size] auf einer Achse. */
const gap = (from: number, size: number, center: number) => Math.max(0, from - center, center - (from + size));

/** Gebiet eines Punkts in Kartenfeldern. */
export function zoneAt(x: number, y: number): ZoneId {
  return zoneOfArea(x, y, 0);
}

/** Gebiet einer quadratischen Fläche (z. B. Siedlung): das innerste, das sie berührt. */
export function zoneOfArea(tileX: number, tileY: number, size: number): ZoneId {
  return zoneAtDistance(Math.max(gap(tileX, size, WORLD_GRID_COLS / 2), gap(tileY, size, WORLD_GRID_ROWS / 2)));
}

export function isZoneOpen(zone: ZoneId, phase: WorldPhase): boolean {
  return phase >= OPEN_FROM[zone];
}

/** Aktuelle Phase aus Serverstart und Serverzeit. Phase 3 beginnt um 00:00 UTC am Tag des ersten Vulkankampfes. */
export function worldPhase(serverStartedAt: number, nowMs: number): WorldPhase {
  const battleDay = Math.floor(firstVolcanoBattleAt(serverStartedAt) / DAY_MS) * DAY_MS;
  if (nowMs >= battleDay) return 3;
  return nowMs >= serverStartedAt + SECOND_ZONE_AFTER_DAYS * DAY_MS ? 2 : 1;
}

/** Ob in einem Gebiet Allianzgebäude gebaut werden dürfen. `deadLand`: Forschung „Totes Land“. */
export function allianceBuildingRule(zone: ZoneId, deadLand: boolean): AllianceBuildingRule {
  if (zone === 'start') return 'allowed';
  if (zone === 'second') return deadLand ? 'allowed' : 'needs_research';
  return 'never';
}
