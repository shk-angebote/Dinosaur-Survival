import { ZONE_HALF_SIZE } from './shared/worldZones.ts';

/**
 * Landschaften der Weltkarte (Grafik Weltkarte 1, 14.12.2026). Nur Aussehen: Wege, Dörfer, Dinos
 * und Sammelstellen richten sich nicht danach. Gleiche Eingabe = gleiche Landschaft.
 */
export type Biome = 'forest' | 'meadow' | 'steppe' | 'ash' | 'lava';

export interface WorldPlant {
  /** Kartenfeld 0..1200 */
  x: number;
  y: number;
  scale: number;
  rot: number;
  shade: number;
}

/** Bodenfarbe je Landschaft. HIER ANPASSEN. */
export const BIOME_COLORS: Record<Biome, [number, number, number]> = {
  forest: [52, 84, 34],
  meadow: [98, 118, 46],
  steppe: [172, 138, 72],
  ash: [98, 90, 86],
  lava: [46, 32, 29],
};

function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Weiches Rauschen zwischen 0 und 1. */
function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash(ix, iy) * (1 - sx) + hash(ix + 1, iy) * sx;
  const bottom = hash(ix, iy + 1) * (1 - sx) + hash(ix + 1, iy + 1) * sx;
  return top * (1 - sy) + bottom * sy;
}

/** Grenzen der vier Ringe: Abstand zur Kartenmitte in Feldern, eckig wie die Gebiete. */
const RING = { lava: ZONE_HALF_SIZE.volcano, ash: ZONE_HALF_SIZE.battle, savanna: ZONE_HALF_SIZE.second };

/** Abstand zur Mitte mit ausgefransten Rändern statt gerader Grenzen. */
function frayedDistance(x: number, y: number): number {
  const jx = (noise(x / 34, y / 34) - 0.5) * 30;
  const jy = (noise(x / 34 + 9, y / 34 + 4) - 0.5) * 30;
  return Math.max(Math.abs(x + jx - 600), Math.abs(y + jy - 600));
}

/** Im grünen Außenring wechseln sich Wald und Wiese ab. */
const greenAt = (x: number, y: number): Biome => (noise(x / 110 + 3.1, y / 110 + 7.7) > 0.48 ? 'forest' : 'meadow');

export function biomeAt(x: number, y: number): Biome {
  const d = frayedDistance(x, y);
  if (d < RING.lava) return 'lava';
  if (d < RING.ash) return 'ash';
  if (d < RING.savanna) return 'steppe';
  return greenAt(x, y);
}

/** Bodenfarbe mit fließendem Übergang von Ring zu Ring. */
export function groundColorAt(x: number, y: number): [number, number, number] {
  const d = frayedDistance(x, y);
  const mix = (from: [number, number, number], to: [number, number, number], edge: number, half: number) => {
    const t = Math.max(0, Math.min(1, (d - (edge - half)) / (2 * half)));
    const k = t * t * (3 - 2 * t);
    return from.map((v, i) => v + (to[i] - v) * k) as [number, number, number];
  };
  const inner = mix(BIOME_COLORS.lava, BIOME_COLORS.ash, RING.lava, 20);
  const middle = mix(inner, BIOME_COLORS.steppe, RING.ash, 24);
  return mix(middle, BIOME_COLORS[greenAt(x, y)], RING.savanna, 45);
}

/** Bäume (meist im Wald) und Büsche/Grasbüschel (meist auf Wiesen) über die ganze Karte. */
export function scatterWorldPlants(
  treeCount: number,
  bushCount: number,
  blocked: (x: number, y: number) => boolean
): { trees: WorldPlant[]; bushes: WorldPlant[] } {
  let seed = 424242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const fill = (count: number, chance: Record<Biome, number>, min: number, max: number) => {
    const out: WorldPlant[] = [];
    while (out.length < count) {
      const x = 20 + rand() * 1160;
      const y = 20 + rand() * 1160;
      const roll = rand();
      const plant = { x, y, scale: min + rand() * (max - min), rot: rand() * Math.PI * 2, shade: rand() };
      if (roll < chance[biomeAt(x, y)] && !blocked(x, y)) out.push(plant);
    }
    return out;
  };
  return {
    trees: fill(treeCount, { forest: 1, meadow: 0.09, steppe: 0.04, ash: 0.03, lava: 0 }, 0.55, 1.1),
    bushes: fill(bushCount, { forest: 0.55, meadow: 1, steppe: 0.4, ash: 0.08, lava: 0 }, 0.5, 1.2),
  };
}

/** Welche Pflanzen wegen einer Siedlung, Sammelstelle oder eines Dinos ausgeblendet werden. */
export function hiddenPlants(plants: { x: number; y: number }[], spots: { x: number; y: number; r: number }[]): boolean[] {
  return plants.map((p) => spots.some((s) => Math.abs(p.x - s.x) < s.r && Math.hypot(p.x - s.x, p.y - s.y) < s.r));
}
