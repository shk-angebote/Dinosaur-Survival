/**
 * Gemeinsame Sammelstellen-Welt (Aufgabe 10, Etappe D). Reine Funktionen für Browser und Server.
 * Übernommen aus worldHuntAndCombat.js (WORLD_NODES, buildNodeMetadataForSpot, Neusetzen einer erschöpften Stelle).
 * Der Server hält den Zustand (`WorldNodeDTO`), der Browser zeigt ihn nur an.
 */
import { BASE_NODE_POINTS, generateDenseSpawns, pickFreeSpotIn, pickMostMissing, spawnAnywhere, splitByArea, startAreaShare, WORLD_GRID_COLS, WORLD_GRID_ROWS, type ExclusionPoint, type SpawnAllowed } from './worldDinos.ts';

export type NodeResource = 'wood' | 'meat' | 'stone' | 'fur';
export const NODE_RESOURCES: NodeResource[] = ['wood', 'meat', 'stone', 'fur'];

/** Deutsche Namen der Stellen nach Rohstoff und Stufe (ab Stufe 5 der letzte). Die anderen Sprachen stehen in i18nWorldAndCombat.ts. */
export const NODE_NAMES: Record<NodeResource, string[]> = {
  wood: ['Aschekiefer-Hain', 'Verkohlter Mammutbaum-Hain', 'Dornenholz-Dickicht', 'Versteinerter Urwald', 'Glutkern-Wurzelwald'],
  stone: ['Basalt-Findlinge', 'Basalt-Bruchkante', 'Graufels-Steinbruch', 'Obsidian-Ader', 'Magmakern-Basaltklippe'],
  meat: ['Flussufer-Jagdgrund', 'Stegosaurier-Weidegrund', 'Riesenhirsch-Furt', 'Raptoren-Jagdrevier', 'Urzeit-Mammuttränke'],
  fur: ['Hochland-Pelzpfad', 'Nebel-Mammutpfad', 'Säbelzahn-Höhlenrand', 'Altwinter-Felllager', 'Königsmammut-Rastplatz'],
};
export const nodeNameDe = (resource: NodeResource, level: number): string => NODE_NAMES[resource][Math.max(0, Math.min(4, Math.floor(level) - 1))];

export interface NodeStats {
  capacity: number;
  workersNeeded: number;
  baseGatherSec: number;
  respawnSec: number;
}

/** Werte einer Stelle nach Rohstoff und Stufe (Formel für verteilte und neu gesetzte Stellen). */
export function nodeStatsFor(resource: string, level: number): NodeStats {
  const baseCap = resource === 'fur' ? 55 : resource === 'stone' ? 75 : 80;
  return {
    capacity: Math.round(baseCap + level * 36 + Math.pow(level, 1.35) * 14),
    workersNeeded: level >= 6 ? 3 : level >= 3 ? 2 : 1,
    baseGatherSec: Math.round(40 + level * 22),
    respawnSec: 120 + level * 35,
  };
}

/** Die zehn festen Startstellen haben handgesetzte Werte (nicht die Formel). */
const BASE_NODE_VALUES: Record<string, { resource: NodeResource; level: number; capacity: number; workersNeeded: number; baseGatherSec: number; respawnSec: number }> = {
  wood_south: { resource: 'wood', level: 1, capacity: 75, workersNeeded: 1, baseGatherSec: 45, respawnSec: 120 },
  fur_west: { resource: 'fur', level: 2, capacity: 60, workersNeeded: 1, baseGatherSec: 55, respawnSec: 150 },
  meat_west: { resource: 'meat', level: 2, capacity: 95, workersNeeded: 1, baseGatherSec: 65, respawnSec: 160 },
  stone_nw: { resource: 'stone', level: 3, capacity: 110, workersNeeded: 2, baseGatherSec: 80, respawnSec: 210 },
  wood_nw: { resource: 'wood', level: 4, capacity: 165, workersNeeded: 2, baseGatherSec: 105, respawnSec: 240 },
  fur_se: { resource: 'fur', level: 4, capacity: 130, workersNeeded: 2, baseGatherSec: 115, respawnSec: 260 },
  wood_north: { resource: 'wood', level: 5, capacity: 230, workersNeeded: 2, baseGatherSec: 150, respawnSec: 320 },
  stone_ne: { resource: 'stone', level: 5, capacity: 215, workersNeeded: 2, baseGatherSec: 160, respawnSec: 340 },
  meat_east: { resource: 'meat', level: 6, capacity: 290, workersNeeded: 3, baseGatherSec: 205, respawnSec: 400 },
  stone_se: { resource: 'stone', level: 7, capacity: 340, workersNeeded: 3, baseGatherSec: 240, respawnSec: 460 },
};

/** Trupp, der unterwegs zur Stelle ist (wird bei Ankunft ausgewertet). */
export interface NodeClaimDTO { uid: string; marchId: string; arriveAt: number }
/** Trupp, der die Stelle gerade besetzt hält und sammelt. */
export interface NodeHolderDTO { uid: string; marchId: string; arriveAt: number; gatherEndsAt: number }

export interface WorldNodeDTO {
  id: string;
  xPct: number;
  yPct: number;
  resource: NodeResource;
  level: number;
  capacity: number;
  /** Was noch abgebaut werden kann (reservierte Mengen laufender Trupps sind schon abgezogen). */
  remaining: number;
  spawnVersion: number;
  updatedAt: number;
  /** Ist die Stelle leer, wird sie zu diesem Zeitpunkt (Ende der Sammelzeit des letzten Trupps) neu gesetzt. */
  relocateAt?: number;
  /** Wer die Stelle besetzt hält (ein Trupp pro Stelle). */
  holder?: NodeHolderDTO;
  /** Trupps, die noch zur Stelle marschieren. */
  pending?: NodeClaimDTO[];
}

export function createInitialNodeWorld(): Record<string, WorldNodeDTO> {
  const out: Record<string, WorldNodeDTO> = {};
  for (const p of BASE_NODE_POINTS) {
    const v = BASE_NODE_VALUES[p.id];
    out[p.id] = { id: p.id, xPct: p.xPct, yPct: p.yPct, resource: v.resource, level: v.level, capacity: v.capacity, remaining: v.capacity, spawnVersion: 0, updatedAt: 0 };
  }
  for (const n of generateDenseSpawns().nodes) {
    const st = nodeStatsFor(n.resource, n.level);
    out[n.id] = { id: n.id, xPct: n.xPct, yPct: n.yPct, resource: n.resource as NodeResource, level: n.level, capacity: st.capacity, remaining: st.capacity, spawnVersion: 0, updatedAt: 0 };
  }
  return out;
}

/**
 * Neuer Rohstoff, neue Stufe und Lage für eine erschöpfte oder zusätzliche Stelle. `others` = Lage aller anderen Dinge auf der Karte
 * (Dörfer, Stellen, Dinos), `onMap` = alle anderen Stellen. Zuerst wird das Startgebiet aufgefüllt (nach seinem Anteil an der offenen
 * Fläche, wie bei den Dinos), der Rest geht in die inneren Gebiete. Der Rohstoff ist der, von dem es in diesem Gebiet gerade am
 * wenigsten gibt. Beim reinen Auslosen lief das Startgebiet leer, und was niemand holte, blieb liegen, bis fast nur noch das da war.
 */
export function pickNodeRelocation(
  others: ExclusionPoint[],
  onMap: Array<Pick<WorldNodeDTO, 'xPct' | 'yPct' | 'resource'>>,
  rand: () => number,
  allowed: SpawnAllowed = spawnAnywhere
): { xPct: number; yPct: number; resource: NodeResource; level: number; capacity: number } {
  const here = splitByArea(onMap, allowed);
  const missingInStart = here.start.length < startAreaShare(allowed) * (here.start.length + here.inner.length + 1);
  const area = missingInStart ? 'start' : 'inner';
  const spot = pickFreeSpotIn(area, others, rand, allowed);
  const normCenter = Math.max(0, Math.min(1, 1 - (Math.hypot(spot.gx - 600, spot.gy - 600) - 155) / 480));
  const { resource } = pickMostMissing(NODE_RESOURCES.map((r) => ({ resource: r, missing: -here[area].filter((x) => x.resource === r).length })), rand);
  const level = Math.max(1, Math.min(8, Math.round(1 + normCenter * 6 + (rand() - 0.5) * 2)));
  return { xPct: spot.xPct, yPct: spot.yPct, resource, level, capacity: nodeStatsFor(resource, level).capacity };
}

export const NODE_GRID = { cols: WORLD_GRID_COLS, rows: WORLD_GRID_ROWS };
