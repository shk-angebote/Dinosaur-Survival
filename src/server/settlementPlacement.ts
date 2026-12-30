/**
 * Wo ein Dorf steht, entscheidet der Server: neue Spieler bekommen einen zufälligen freien Platz,
 * fremde Allianzgebiete und Gebiete im Nebel sind gesperrt. Reine Funktionen.
 */
import { SETTLEMENT_FOOTPRINT_SIZE, WORLD_GRID_COLS, WORLD_GRID_ROWS } from '../shared/gameConfig.ts';
import { findFree2x2Spot, validateSettlementPlacement2x2 } from '../shared/gameEngine.ts';
import { foreignTerritory } from '../shared/allianceConfig.ts';
import { isZoneOpen, zoneOfArea, type WorldPhase } from '../shared/worldZones.ts';
import { isCaveTile } from '../shared/caveSpots.ts';
import type { AllianceDTO, WorldSettlementDTO } from '../shared/apiTypes.ts';

/** Abstand zum Kartenrand für neue Dörfer. */
const SPAWN_MARGIN = 30;
/** Test-Bots einer Allianz: Abstand zum Dorf des Anführers in Feldern. Nah genug, um eine Rallye rechtzeitig zu erreichen. */
export const BOT_NEAR_MIN = 20;
export const BOT_NEAR_MAX = 90;

export interface Tile { tileX: number; tileY: number }
export interface AvoidPoint { gx: number; gy: number; minDist: number }
interface Surroundings {
  uid: string;
  settlements: Iterable<WorldSettlementDTO>;
  alliances: Iterable<AllianceDTO>;
}

export function inForeignTerritory(alliances: Iterable<AllianceDTO>, uid: string, tileX: number, tileY: number): AllianceDTO | null {
  return foreignTerritory(alliances, (a) => a.members.some((m) => m.uid === uid), tileX, tileY, SETTLEMENT_FOOTPRINT_SIZE);
}

/** Ob ein Dorf an dieser Stelle in dieser Phase im Nebel läge. */
export function inFog(tileX: number, tileY: number, phase: WorldPhase): boolean {
  return !isZoneOpen(zoneOfArea(tileX, tileY, SETTLEMENT_FOOTPRINT_SIZE), phase);
}

/** Ob ein Teil des Dorfs auf einer Höhle stünde. */
function onCave(tileX: number, tileY: number): boolean {
  for (let dx = 0; dx < SETTLEMENT_FOOTPRINT_SIZE; dx++) {
    for (let dy = 0; dy < SETTLEMENT_FOOTPRINT_SIZE; dy++) if (isCaveTile(tileX + dx, tileY + dy)) return true;
  }
  return false;
}

/** Zufälliger freier Platz im Startgebiet, außerhalb aller fremden Allianzgebiete. Mit `near` zuerst in der Nähe dieses Dorfs. */
export function randomSpawnSpot(input: Surroundings & { avoid: AvoidPoint[]; rand: () => number; near?: Tile }): Tile {
  const settlements = [...input.settlements];
  const alliances = [...input.alliances];
  const half = SETTLEMENT_FOOTPRINT_SIZE / 2;
  for (let attempt = 0; attempt < 500; attempt++) {
    let tileX = SPAWN_MARGIN + Math.floor(input.rand() * (WORLD_GRID_COLS - 2 * SPAWN_MARGIN - 5));
    let tileY = SPAWN_MARGIN + Math.floor(input.rand() * (WORLD_GRID_ROWS - 2 * SPAWN_MARGIN - 5));
    if (input.near && attempt < 250) {
      const angle = input.rand() * 2 * Math.PI;
      const away = BOT_NEAR_MIN + input.rand() * (BOT_NEAR_MAX - BOT_NEAR_MIN);
      tileX = Math.round(input.near.tileX + Math.cos(angle) * away);
      tileY = Math.round(input.near.tileY + Math.sin(angle) * away);
      if (tileX < SPAWN_MARGIN || tileY < SPAWN_MARGIN || tileX > WORLD_GRID_COLS - SPAWN_MARGIN - 5 || tileY > WORLD_GRID_ROWS - SPAWN_MARGIN - 5) continue;
    }
    if (zoneOfArea(tileX, tileY, SETTLEMENT_FOOTPRINT_SIZE) !== 'start') continue;
    if (!validateSettlementPlacement2x2(new Uint8Array(0), settlements, input.uid, tileX, tileY).valid) continue;
    if (inForeignTerritory(alliances, input.uid, tileX, tileY)) continue;
    if (input.avoid.some((p) => Math.hypot(tileX + half - p.gx, tileY + half - p.gy) < p.minDist)) continue;
    return { tileX, tileY };
  }
  // Nur bei einer praktisch vollen Karte
  return findFree2x2Spot(new Uint8Array(0), settlements, input.uid);
}

/** Beim Anmelden eines Dorfs: Ein bestehendes bleibt stehen, ein neues oder zurückgesetztes bekommt Zufall. */
export function settlementPosition(
  input: Surroundings & { avoid: AvoidPoint[]; rand: () => number; existing?: WorldSettlementDTO; reset: boolean; phase: WorldPhase; near?: Tile }
): Tile {
  const kept = input.existing;
  if (kept && !input.reset && !inFog(kept.tileX, kept.tileY, input.phase) && !onCave(kept.tileX, kept.tileY)) return { tileX: kept.tileX, tileY: kept.tileY };
  return randomSpawnSpot(input);
}

/** Alle Dörfer, die im Nebel oder auf einer Höhle stehen, mit ihrem neuen Platz im Startgebiet. Die Eingabe bleibt unverändert. */
export function relocateFromFog(input: {
  settlements: Iterable<WorldSettlementDTO>;
  alliances: Iterable<AllianceDTO>;
  avoid: AvoidPoint[];
  rand: () => number;
  phase: WorldPhase;
}): WorldSettlementDTO[] {
  const all = new Map([...input.settlements].map((s) => [s.uid, s]));
  const alliances = [...input.alliances];
  const moved: WorldSettlementDTO[] = [];
  for (const s of [...all.values()]) {
    if (!inFog(s.tileX, s.tileY, input.phase) && !onCave(s.tileX, s.tileY)) continue;
    const spot = randomSpawnSpot({ uid: s.uid, settlements: all.values(), alliances, avoid: input.avoid, rand: input.rand });
    const next = { ...s, ...spot };
    all.set(s.uid, next);
    moved.push(next);
  }
  return moved;
}

export function checkTeleportTarget(
  input: Surroundings & Tile & { phase: WorldPhase }
): { ok: true } | { ok: false; code: 'occupied' | 'territory' | 'locked'; error: string } {
  const { tileX, tileY } = input;
  if (!Number.isInteger(tileX) || !Number.isInteger(tileY)) return { ok: false, code: 'occupied', error: 'Ungültige Position.' };
  if (inFog(tileX, tileY, input.phase)) return { ok: false, code: 'locked', error: 'Dieses Gebiet liegt noch im Nebel.' };
  const place = validateSettlementPlacement2x2(new Uint8Array(0), input.settlements, input.uid, tileX, tileY);
  if (!place.valid) return { ok: false, code: 'occupied', error: place.reason || 'Fläche ist belegt.' };
  const foreign = inForeignTerritory(input.alliances, input.uid, tileX, tileY);
  if (foreign) return { ok: false, code: 'territory', error: `Gebiet der Allianz „${foreign.name}“: Nur Mitglieder dürfen hierher teleportieren.` };
  return { ok: true };
}
