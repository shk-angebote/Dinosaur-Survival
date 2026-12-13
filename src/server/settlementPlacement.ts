/**
 * Wo ein Dorf steht, entscheidet der Server: neue Spieler bekommen einen zufälligen freien Platz,
 * fremde Allianzgebiete sind gesperrt. Reine Funktionen.
 */
import { SETTLEMENT_FOOTPRINT_SIZE, WORLD_GRID_COLS, WORLD_GRID_ROWS } from '../shared/gameConfig.ts';
import { findFree2x2Spot, validateSettlementPlacement2x2 } from '../shared/gameEngine.ts';
import { foreignTerritory } from '../shared/allianceConfig.ts';
import type { AllianceDTO, WorldSettlementDTO } from '../shared/apiTypes.ts';

/** Abstand zum Kartenrand für neue Dörfer. */
const SPAWN_MARGIN = 30;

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

/** Zufälliger freier Platz irgendwo auf der Karte, außerhalb aller fremden Gebiete. */
export function randomSpawnSpot(input: Surroundings & { avoid: AvoidPoint[]; rand: () => number }): Tile {
  const settlements = [...input.settlements];
  const alliances = [...input.alliances];
  const half = SETTLEMENT_FOOTPRINT_SIZE / 2;
  for (let attempt = 0; attempt < 500; attempt++) {
    const tileX = SPAWN_MARGIN + Math.floor(input.rand() * (WORLD_GRID_COLS - 2 * SPAWN_MARGIN - 5));
    const tileY = SPAWN_MARGIN + Math.floor(input.rand() * (WORLD_GRID_ROWS - 2 * SPAWN_MARGIN - 5));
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
  input: Surroundings & { avoid: AvoidPoint[]; rand: () => number; existing?: WorldSettlementDTO; reset: boolean }
): Tile {
  if (input.existing && !input.reset) return { tileX: input.existing.tileX, tileY: input.existing.tileY };
  return randomSpawnSpot(input);
}

export function checkTeleportTarget(
  input: Surroundings & Tile
): { ok: true } | { ok: false; code: 'occupied' | 'territory'; error: string } {
  const { tileX, tileY } = input;
  if (!Number.isInteger(tileX) || !Number.isInteger(tileY)) return { ok: false, code: 'occupied', error: 'Ungültige Position.' };
  const place = validateSettlementPlacement2x2(new Uint8Array(0), input.settlements, input.uid, tileX, tileY);
  if (!place.valid) return { ok: false, code: 'occupied', error: place.reason || 'Fläche ist belegt.' };
  const foreign = inForeignTerritory(input.alliances, input.uid, tileX, tileY);
  if (foreign) return { ok: false, code: 'territory', error: `Gebiet der Allianz „${foreign.name}“: Nur Mitglieder dürfen hierher teleportieren.` };
  return { ok: true };
}
