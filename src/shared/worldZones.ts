/**
 * Die vier Gebiete der Weltkarte und ihre Freischaltung (docs/MASTERPLAN.md, 12.1).
 * Reine Regeln für Server und Browser; HIER ANPASSEN.
 */
import { WORLD_GRID_COLS, WORLD_GRID_ROWS } from './gameConfig.ts';
import { firstVolcanoBattleAt } from './volcanoSchedule.ts';
import { allianceFieldHalf, allianceFieldSize, type AllianceStructureKind } from './allianceSizes.ts';

export type ZoneId = 'start' | 'second' | 'battle' | 'volcano';
export type WorldPhase = 1 | 2 | 3;
export type AllianceBuildingRule = 'allowed' | 'needs_research' | 'never';

/** Halbe Kantenlänge der eckigen Gebiete um die Kartenmitte, in Feldern. Alles weiter außen ist Startgebiet. */
export const ZONE_HALF_SIZE = { volcano: 200, battle: 250, second: 420 } as const;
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

const secondPhaseAt = (serverStartedAt: number) => serverStartedAt + SECOND_ZONE_AFTER_DAYS * DAY_MS;
const thirdPhaseAt = (serverStartedAt: number) => Math.floor(firstVolcanoBattleAt(serverStartedAt) / DAY_MS) * DAY_MS;

/** Aktuelle Phase aus Serverstart und Serverzeit. Phase 3 beginnt um 00:00 UTC am Tag des ersten Vulkankampfes. */
export function worldPhase(serverStartedAt: number, nowMs: number): WorldPhase {
  if (nowMs >= thirdPhaseAt(serverStartedAt)) return 3;
  return nowMs >= secondPhaseAt(serverStartedAt) ? 2 : 1;
}

export interface WorldZonesDTO {
  phase: WorldPhase;
  openZones: ZoneId[];
  /** Serverzeit des nächsten Phasenwechsels; null, wenn keiner mehr kommt. */
  nextPhaseAt: number | null;
  /** Phase ist per Testschalter festgelegt. */
  test: boolean;
}

export function zoneStatus(serverStartedAt: number, nowMs: number, testPhase: WorldPhase | null = null): WorldZonesDTO {
  const phase = testPhase ?? worldPhase(serverStartedAt, nowMs);
  const openZones = (Object.keys(OPEN_FROM) as ZoneId[]).filter((zone) => isZoneOpen(zone, phase));
  const nextPhaseAt = testPhase || phase === 3 ? null : phase === 1 ? secondPhaseAt(serverStartedAt) : thirdPhaseAt(serverStartedAt);
  return { phase, openZones, nextPhaseAt, test: testPhase !== null };
}

/** Ob ein Punkt (in Kartenfeldern) nicht mehr im Nebel liegt. */
export const isPointOpen = (x: number, y: number, phase: WorldPhase): boolean => isZoneOpen(zoneAt(x, y), phase);

/** Testschalter WORLD_PHASE=1, 2 oder 3; im Livebetrieb ohne Wirkung. */
export function testPhaseFrom(value: string | undefined, isProd: boolean): WorldPhase | null {
  return !isProd && (value === '1' || value === '2' || value === '3') ? (Number(value) as WorldPhase) : null;
}

/** Ob in einem Gebiet Allianzgebäude gebaut werden dürfen. `deadLandLevel`: Stufe der Forschung „Totes Land“ (1 = 2. Gebiet, 2 = Kampfbereich). */
export function allianceBuildingRule(zone: ZoneId, deadLandLevel: number): AllianceBuildingRule {
  if (zone === 'start') return 'allowed';
  if (zone === 'second') return deadLandLevel >= 1 ? 'allowed' : 'needs_research';
  if (zone === 'battle') return deadLandLevel >= 2 ? 'allowed' : 'needs_research';
  return 'never';
}

export type AllianceFieldCheck = { ok: true } | { ok: false; code: 'zone_closed' | 'dead_land' | 'volcano' | 'hq_zone' | 'hq2_zone'; error: string };

/**
 * Darf ein Allianzfeld mit Mittelpunkt (Feld x, y) jetzt gebaut werden? Zählt das innerste Gebiet, das es berührt.
 * Das normale HQ nur im Startgebiet, das zweite HQ nur im toten Land (2. Gebiet, mit Stufe 2 auch Kampfbereich), Totems nach „Totes Land“.
 */
export function checkAllianceField(centerX: number, centerY: number, deadLandLevel: number, phase: WorldPhase, kind: AllianceStructureKind = 'totem'): AllianceFieldCheck {
  const half = allianceFieldHalf(kind);
  const zone = zoneOfArea(centerX - half, centerY - half, allianceFieldSize(kind));
  if (zone === 'volcano') {
    return kind === 'hq'
      ? { ok: false, code: 'hq_zone', error: 'Der Hauptstützpunkt lässt sich nur im Startgebiet bauen.' }
      : { ok: false, code: 'volcano', error: 'Im Vulkan-Bereich sind keine Allianzgebäude erlaubt.' };
  }
  if (kind === 'hq' && zone !== 'start') return { ok: false, code: 'hq_zone', error: 'Der Hauptstützpunkt lässt sich nur im Startgebiet bauen.' };
  // Das zweite HQ steht eigenständig und nur im 2. Gebiet (Phase 2), weder im Startgebiet noch im Kampfbereich
  if (kind === 'hq2' && zone !== 'second') return { ok: false, code: 'hq2_zone', error: 'Das zweite Hauptquartier lässt sich nur im 2. Gebiet (Phase 2) bauen.' };
  if (!isZoneOpen(zone, phase)) return { ok: false, code: 'zone_closed', error: 'Dieses Gebiet liegt noch im Nebel.' };
  if (allianceBuildingRule(zone, deadLandLevel) === 'needs_research') {
    return { ok: false, code: 'dead_land', error: 'Für Allianzgebäude in diesem Gebiet fehlt die Allianz-Forschung „Totes Land“.' };
  }
  return { ok: true };
}

/** Halbe Kantenlänge des Nebels um die Kartenmitte; 0 = kein Nebel. Gesperrt ist immer das Innere. */
export function fogHalfSize(openZones: ZoneId[]): number {
  if (!openZones.includes('second')) return ZONE_HALF_SIZE.second;
  return openZones.includes('battle') ? 0 : ZONE_HALF_SIZE.battle;
}
