/**
 * Gemeinsame Dino-Welt (Aufgabe 10, Etappe C). Reine Funktionen für Browser und Server.
 * Übernommen aus worldHuntAndCombat.js / gameRuntime.js: Gelände, die 40 Startdinos (fester Zufallsstart) und das Neusetzen eines Dinos.
 * Der Server hält den Zustand (`WorldDinoDTO`), der Browser zeigt ihn nur an.
 */
import { isCaveTile } from './caveSpots.ts';
import { zoneAt } from './worldZones.ts';
import { isNestTile } from './nestSpots.ts';
import { DINO_SPECIES } from './dinoRules.ts';
import { isStreamTile } from './worldWater.ts';

export const WORLD_GRID_COLS = 1200;
export const WORLD_GRID_ROWS = 1200;
export const TILE_FREE = 0;
export const TILE_BLOCKED = 1;
export const TILE_OCCUPIED = 2;
export const DEFAULT_HOME_TILE = { x: 240, y: 940 };
export const MAX_DINO_LEVEL = 25;

/** Die zehn festen Sammelstellen (nur Lage, sie schließen Dinos in der Nähe aus). */
export const BASE_NODE_POINTS: Array<{ id: string; xPct: number; yPct: number }> = [
  { id: 'wood_south', xPct: 36.2, yPct: 77.6 }, { id: 'fur_west', xPct: 27.6, yPct: 66.8 }, { id: 'meat_west', xPct: 9.2, yPct: 36.2 },
  { id: 'stone_nw', xPct: 27.7, yPct: 36.7 }, { id: 'wood_nw', xPct: 36.2, yPct: 27.2 }, { id: 'fur_se', xPct: 63.8, yPct: 77.5 },
  { id: 'wood_north', xPct: 34.4, yPct: 12.2 }, { id: 'stone_ne', xPct: 72.5, yPct: 36.8 }, { id: 'meat_east', xPct: 90.4, yPct: 36.2 },
  { id: 'stone_se', xPct: 72.8, yPct: 66.8 },
];

export interface WorldDinoBase { id: string; speciesId: string; defaultLevel: number; xPct: number; yPct: number; respawnSec: number }

export const BASE_DINOS: WorldDinoBase[] = [
  { id: 'dino_1', speciesId: 'compsognathus', defaultLevel: 1, xPct: 22.8, yPct: 76.2, respawnSec: 65 },
  { id: 'dino_2', speciesId: 'compsognathus', defaultLevel: 3, xPct: 16.5, yPct: 58.0, respawnSec: 75 },
  { id: 'dino_3', speciesId: 'velociraptor', defaultLevel: 4, xPct: 45.2, yPct: 74.8, respawnSec: 85 },
  { id: 'dino_4', speciesId: 'velociraptor', defaultLevel: 6, xPct: 31.5, yPct: 56.5, respawnSec: 95 },
  { id: 'dino_5', speciesId: 'dilophosaurus', defaultLevel: 8, xPct: 20.6, yPct: 23.2, respawnSec: 110 },
  { id: 'dino_6', speciesId: 'stegosaurus', defaultLevel: 11, xPct: 58.5, yPct: 83.2, respawnSec: 125 },
  { id: 'dino_7', speciesId: 'triceratops', defaultLevel: 14, xPct: 68.4, yPct: 56.8, respawnSec: 145 },
  { id: 'dino_8', speciesId: 'ankylosaurus', defaultLevel: 17, xPct: 81.2, yPct: 22.5, respawnSec: 160 },
  { id: 'dino_9', speciesId: 'spinosaurus', defaultLevel: 21, xPct: 62.6, yPct: 16.4, respawnSec: 185 },
  { id: 'dino_10', speciesId: 'tyrannosaurus', defaultLevel: 25, xPct: 50.0, yPct: 31.0, respawnSec: 240 },
];

/** Gesperrte Felder an Land: Vulkan, Nester, Höhlen, Klippen und Fremdlager. */
function landTileState(gx: number, gy: number): number {
  if (gx < 0 || gy < 0 || gx >= WORLD_GRID_COLS || gy >= WORLD_GRID_ROWS) return TILE_BLOCKED;
  const dx = (gx + 0.5 - 600) / 145;
  const dy = (gy + 0.5 - 600) / 145;
  if (dx * dx + dy * dy <= 1.0) return TILE_BLOCKED;
  if (isNestTile(gx, gy)) return TILE_BLOCKED;
  if (isCaveTile(gx, gy)) return TILE_BLOCKED;
  if (gx <= 95 && gy <= 95) return TILE_BLOCKED;
  if (gx >= 1104 && gy <= 95) return TILE_BLOCKED;
  if (gx <= 95 && gy >= 1104) return TILE_BLOCKED;
  if (gx >= 1104 && gy >= 1104) return TILE_BLOCKED;
  if (gx >= 230 && gx <= 275 && gy >= 210 && gy <= 255) return TILE_OCCUPIED;
  if (gx >= 925 && gx <= 970 && gy >= 210 && gy <= 255) return TILE_OCCUPIED;
  if (gx >= 925 && gx <= 970 && gy >= 945 && gy <= 990) return TILE_OCCUPIED;
  return TILE_FREE;
}

/** Alle gesperrten Felder der Karte, auch die Bäche. Die einzige Quelle für Server und Browser. */
export function getStaticWorldTileState(gx: number, gy: number): number {
  const land = landTileState(gx, gy);
  return land === TILE_FREE && isStreamTile(gx, gy) ? TILE_BLOCKED : land;
}

const pct = (g: number, size: number) => Number(((g / size) * 100).toFixed(2));

/** Feste Verteilung der 38 weiteren Sammelstellen und 30 weiteren Dinos: derselbe Zufallsstart für Server und Browser. */
export function generateDenseSpawns(startSeed = 20261127): { nodes: Array<{ id: string; xPct: number; yPct: number; resource: string; level: number }>; dinos: WorldDinoBase[] } {
  let seed = startSeed;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const placed: Array<{ gx: number; gy: number }> = [];
  for (const n of BASE_NODE_POINTS) placed.push({ gx: (n.xPct / 100) * WORLD_GRID_COLS, gy: (n.yPct / 100) * WORLD_GRID_ROWS });
  for (const d of BASE_DINOS) placed.push({ gx: (d.xPct / 100) * WORLD_GRID_COLS, gy: (d.yPct / 100) * WORLD_GRID_ROWS });

  const pick = (minSpacing: number) => {
    for (let attempt = 0; attempt < 220; attempt++) {
      const gx = 62 + Math.floor(nextRand() * (WORLD_GRID_COLS - 124));
      const gy = 62 + Math.floor(nextRand() * (WORLD_GRID_ROWS - 124));
      if (zoneAt(gx, gy) === 'volcano' || landTileState(gx, gy) !== TILE_FREE) continue;
      if (Math.hypot(gx - DEFAULT_HOME_TILE.x, gy - DEFAULT_HOME_TILE.y) < 34) continue;
      if (placed.some((p) => Math.hypot(gx - p.gx, gy - p.gy) < minSpacing)) continue;
      placed.push({ gx, gy });
      return onDryLand(gx, gy); // erst jetzt ans Ufer rücken: So bleiben alle anderen Startplätze, wo sie immer waren
    }
    return null;
  };

  const nodes: Array<{ id: string; xPct: number; yPct: number; resource: string; level: number }> = [];
  const resOrder = ['wood', 'meat', 'stone', 'fur'];
  for (let i = 11; i <= 48; i++) {
    const spot = pick(44);
    if (!spot) break;
    const normCenter = Math.max(0, Math.min(1, 1 - (Math.hypot(spot.gx - 600, spot.gy - 600) - 155) / 480));
    const level = Math.max(1, Math.min(8, Math.round(1 + normCenter * 6 + (nextRand() - 0.5) * 2)));
    nodes.push({ id: `node_${i}`, xPct: spot.xPct, yPct: spot.yPct, resource: resOrder[(i - 11) % resOrder.length], level });
  }

  const dinos: WorldDinoBase[] = [];
  for (let i = 11; i <= 40; i++) {
    const spot = pick(42);
    if (!spot) break;
    const normCenter = Math.max(0, Math.min(1, 1 - (Math.hypot(spot.gx - 600, spot.gy - 600) - 155) / 480));
    // Nur Arten, die in diesem Gebiet vorkommen: Früher stand ein Triceratops im Startgebiet
    const speciesHere = DINO_SPECIES_WEIGHTS_BY_ZONE[areaAt(spot.gx, spot.gy)].length;
    const spIndex = Math.max(0, Math.min(speciesHere - 1, Math.floor(normCenter * DINO_SPECIES.length * 0.92 + nextRand() * 1.4)));
    const sp = DINO_SPECIES[spIndex];
    const [minL, maxL] = sp.levelRange;
    const defaultLevel = minL + Math.floor(nextRand() * (maxL - minL + 1));
    dinos.push({ id: `dino_${i}`, speciesId: sp.id, defaultLevel, xPct: spot.xPct, yPct: spot.yPct, respawnSec: 60 + defaultLevel * 6 });
  }
  return { nodes, dinos };
}

/** Alle 40 Dinos beim Start. */
export function getAllBaseDinos(): WorldDinoBase[] {
  return [...BASE_DINOS, ...generateDenseSpawns().dinos];
}
/** Lage aller 48 Sammelstellen (Ausschlusszonen beim Neusetzen). */
export function getAllBaseNodePoints(): Array<{ id: string; xPct: number; yPct: number }> {
  return [...BASE_NODE_POINTS, ...generateDenseSpawns().nodes.map((n) => ({ id: n.id, xPct: n.xPct, yPct: n.yPct }))];
}

/** Jagd, die gerade auf einen Dino zumarschiert. */
export interface DinoEngagementDTO {
  uid: string;
  marchId: string;
  /** Ankunft beim Dino (Serverzeit). */
  arriveAt: number;
  /** Ausgang der Jagd: Zur Ankunftszeit wird der Dino bei Sieg neu gesetzt, sonst wieder frei (egal, ob der Spieler die Beute abholt). */
  victory: boolean;
}

export interface WorldDinoDTO {
  id: string;
  xPct: number;
  yPct: number;
  speciesId: string;
  level: number;
  spawnVersion: number;
  updatedAt: number;
  engagedBy?: DinoEngagementDTO;
}

export function createInitialDinoWorld(nowMs: number): Record<string, WorldDinoDTO> {
  const out: Record<string, WorldDinoDTO> = {};
  for (const d of getAllBaseDinos()) {
    out[d.id] = { id: d.id, xPct: d.xPct, yPct: d.yPct, speciesId: d.speciesId, level: d.defaultLevel, spawnVersion: 0, updatedAt: 0 };
  }
  void nowMs;
  return out;
}

export interface ExclusionPoint { gx: number; gy: number; minDist: number }

/** Wo etwas neu erscheinen darf (Gebiete im Nebel sind ausgenommen). */
export type SpawnAllowed = (gx: number, gy: number) => boolean;
export const spawnAnywhere: SpawnAllowed = () => true;

/** Hier entsteht nie ein Dino, eine Sammelstelle oder ein Boss: roter Vulkanbereich, Wasser und gesperrte Felder. */
export const isNoSpawnSpot = (gx: number, gy: number): boolean =>
  zoneAt(gx, gy) === 'volcano' || isStreamTile(gx, gy) || getStaticWorldTileState(Math.floor(gx), Math.floor(gy)) !== TILE_FREE;

/** Ein Feld samt der Lage, wie sie gespeichert wird (Prozent mit zwei Stellen). */
const spotAt = (gx: number, gy: number) => ({ gx, gy, xPct: pct(gx, WORLD_GRID_COLS), yPct: pct(gy, WORLD_GRID_ROWS) });

/**
 * Darf hier etwas entstehen? Es zählt auch die gespeicherte Lage, denn mit ihr rechnen danach alle: Feld 350 steht als 29,17 % da,
 * also bei 350,04 und damit schon im nächsten Gebiet. So verschwanden mit der Zeit Sammelstellen im Nebel.
 */
const isOpenSpot = (spot: ReturnType<typeof spotAt>, allowed: SpawnAllowed): boolean =>
  [[spot.gx, spot.gy], [spot.xPct * 12, spot.yPct * 12]].every(([x, y]) => allowed(x, y) && !isNoSpawnSpot(x, y));

/** Der Platz selbst oder, wenn er in einem Bach liegt, das nächste Feld am Ufer. */
function onDryLand(gx: number, gy: number): ReturnType<typeof spotAt> {
  let best = spotAt(gx, gy);
  if (isOpenSpot(best, spawnAnywhere)) return best;
  let nearest = Infinity;
  for (let dx = -20; dx <= 20; dx++) {
    for (let dy = -20; dy <= 20; dy++) {
      const spot = spotAt(gx + dx, gy + dy);
      if (Math.hypot(dx, dy) >= nearest || !isOpenSpot(spot, spawnAnywhere)) continue;
      nearest = Math.hypot(dx, dy);
      best = spot;
    }
  }
  return best;
}

/** Freier Platz für ein neu gesetztes Ding (wie pickFreeWorldSpawnSpot im Browser). `occupied` enthält Dörfer, Sammelstellen und andere Dinos. */
export function pickFreeSpawnSpot(occupied: ExclusionPoint[], rand: () => number, allowed: SpawnAllowed = spawnAnywhere): { gx: number; gy: number; xPct: number; yPct: number } {
  for (let attempt = 0; attempt < 180; attempt++) {
    const gx = 65 + Math.floor(rand() * (WORLD_GRID_COLS - 130));
    const gy = 65 + Math.floor(rand() * (WORLD_GRID_ROWS - 130));
    const spot = spotAt(gx, gy);
    if (!isOpenSpot(spot, allowed)) continue;
    if (occupied.some((p) => Math.hypot(gx - p.gx, gy - p.gy) < p.minDist)) continue;
    return spot;
  }
  // Kein Platz mit Abstand: Abstände aufgeben, die Sperren aber nicht
  let spot = spotAt(0, 0);
  for (let attempt = 0; attempt < 2000; attempt++) {
    const angle = rand() * Math.PI * 2;
    const r = 240 + rand() * 500;
    const gx = Math.max(100, Math.min(WORLD_GRID_COLS - 100, Math.round(600 + Math.cos(angle) * r)));
    const gy = Math.max(100, Math.min(WORLD_GRID_ROWS - 100, Math.round(600 + Math.sin(angle) * r)));
    spot = spotAt(gx, gy);
    if (isOpenSpot(spot, allowed)) break;
  }
  return spot;
}

/** Startgebiet oder alles weiter innen. */
export type MapArea = 'start' | 'inner';
const areaAt = (gx: number, gy: number): MapArea => (zoneAt(gx, gy) === 'start' ? 'start' : 'inner');

/** Anteil des Startgebiets an der Fläche, auf der gerade etwas erscheinen darf (geschätzt an jedem 20. Feld). */
export function startAreaShare(allowed: SpawnAllowed): number {
  let start = 0;
  let all = 0;
  for (let gx = 65; gx < WORLD_GRID_COLS - 65; gx += 20) {
    for (let gy = 65; gy < WORLD_GRID_ROWS - 65; gy += 20) {
      if (!allowed(gx, gy) || isNoSpawnSpot(gx, gy)) continue;
      all += 1;
      if (areaAt(gx, gy) === 'start') start += 1;
    }
  }
  return all > 0 ? start / all : 1;
}

/** Was in offenen Gebieten steht, nach Gebiet getrennt. Was im Nebel steht, fällt weg. */
export function splitByArea<T extends { xPct: number; yPct: number }>(onMap: T[], allowed: SpawnAllowed): Record<MapArea, T[]> {
  const here: Record<MapArea, T[]> = { start: [], inner: [] };
  for (const x of onMap) {
    const gx = (x.xPct / 100) * WORLD_GRID_COLS;
    const gy = (x.yPct / 100) * WORLD_GRID_ROWS;
    if (allowed(gx, gy)) here[areaAt(gx, gy)].push(x);
  }
  return here;
}

/** Freier Platz in einem der beiden Gebiete. */
export const pickFreeSpotIn = (area: MapArea, occupied: ExclusionPoint[], rand: () => number, allowed: SpawnAllowed) =>
  pickFreeSpawnSpot(occupied, rand, (gx, gy) => allowed(gx, gy) && areaAt(gx, gy) === area);

/**
 * Welche Arten wo erscheinen (Entscheidung des Auftraggebers, 18.12.2026): Im Startgebiet nur die ersten 4 Arten
 * (Compsognathus, Raptor, Dilophosaurus, Stegosaurus), in allen inneren Gebieten alle 8. Die Zahl je Art ist ihr Anteil an der Mischung.
 */
export const DINO_SPECIES_WEIGHTS_BY_ZONE: Record<MapArea, number[]> = {
  start: [4, 4, 3, 2],
  inner: [1, 1, 2, 3, 3, 3, 3, 2],
};

/** Ob die Art an dieser Stelle (Kartenfelder) erscheinen darf. */
export function isSpeciesAllowedAt(speciesId: string, gx: number, gy: number): boolean {
  const index = DINO_SPECIES.findIndex((s) => s.id === speciesId);
  return index >= 0 && index < DINO_SPECIES_WEIGHTS_BY_ZONE[areaAt(gx, gy)].length;
}

export type DinoOnMap = Pick<WorldDinoDTO, 'speciesId' | 'level' | 'xPct' | 'yPct'>;

interface MissingLevel { area: MapArea; speciesId: string; level: number; missing: number }

/** Der Eintrag, von dem am meisten fehlt, bei Gleichstand ein zufälliger davon. */
export function pickMostMissing<T extends { missing: number }>(list: T[], rand: () => number): T {
  const top = Math.max(...list.map((x) => x.missing));
  const best = list.filter((x) => x.missing === top);
  return best[Math.min(best.length - 1, Math.floor(rand() * best.length))];
}

/**
 * Welcher Dino gerade am meisten fehlt. Beim reinen Auslosen verschwanden genau die Dinos, die gejagt werden, zuerst die schwachen.
 * - Zuerst wird das Startgebiet aufgefüllt (nach seinem Anteil an der offenen Fläche), der Rest geht in die inneren Gebiete.
 * - Fehlt dort von einer Stufe ein ganzer Dino, kommt sie zuerst, auch wenn es von der Art insgesamt genug gibt.
 * - Sonst kommt die Art, von der am meisten fehlt (nach ihrem Anteil oben), mit ihrer seltensten Stufe.
 */
function pickMissingDino(onMap: DinoOnMap[], rand: () => number, allowed: SpawnAllowed): MissingLevel {
  const here = splitByArea(onMap, allowed);
  /** Was dem Gebiet zu `size` Dinos in der gewünschten Mischung fehlt. */
  const missingIn = (area: MapArea, size: number) => {
    const weights = DINO_SPECIES_WEIGHTS_BY_ZONE[area];
    const total = weights.reduce((a, b) => a + b, 0);
    return weights.map((weight, i) => {
      const { id: speciesId, levelRange: [low, high] } = DINO_SPECIES[i];
      const same = here[area].filter((d) => d.speciesId === speciesId);
      const want = (size * weight) / total;
      const levels: MissingLevel[] = [];
      for (let level = low; level <= high; level++) {
        levels.push({ area, speciesId, level, missing: want / (high - low + 1) - same.filter((d) => d.level === level).length });
      }
      return { missing: want - same.length, levels };
    });
  };
  const start = missingIn('start', startAreaShare(allowed) * (here.start.length + here.inner.length + 1));
  const species = start.some((s) => s.missing > 0 || s.levels.some((l) => l.missing >= 1)) ? start : missingIn('inner', here.inner.length + 1);
  // Bei Gleichstand die schwächste Stufe: Einsteiger brauchen sie am dringendsten
  const [gone] = species.flatMap((s) => s.levels).filter((l) => l.missing >= 1).sort((a, b) => b.missing - a.missing);
  return gone ?? pickMostMissing(pickMostMissing(species, rand).levels, rand);
}

/**
 * Neue Art, Stufe und Lage für einen besiegten oder zusätzlichen Dino. `others` = Lage aller anderen Dinge auf der Karte
 * (Dörfer, Sammelstellen, Dinos), `onMap` = alle anderen Dinos.
 */
export function pickDinoRelocation(
  others: ExclusionPoint[],
  onMap: DinoOnMap[],
  rand: () => number,
  allowed: SpawnAllowed = spawnAnywhere
): { xPct: number; yPct: number; speciesId: string; level: number } {
  const { area, speciesId, level } = pickMissingDino(onMap, rand, allowed);
  const spot = pickFreeSpotIn(area, others, rand, allowed);
  return { xPct: spot.xPct, yPct: spot.yPct, speciesId, level };
}

/** Ausschlusszonen aus Lage-Listen (in Prozent) bauen. */
export function exclusionFrom(points: Array<{ xPct: number; yPct: number }>, minDist: number): ExclusionPoint[] {
  return points.map((p) => ({ gx: (p.xPct / 100) * WORLD_GRID_COLS, gy: (p.yPct / 100) * WORLD_GRID_ROWS, minDist }));
}
