/**
 * Landschaften der Weltkarte (Grafik Weltkarte 1, 14.12.2026). Nur Aussehen: Wege, Dörfer, Dinos
 * und Sammelstellen richten sich nicht danach. Gleiche Eingabe = gleiche Landschaft.
 */
export type Biome = 'forest' | 'meadow' | 'steppe' | 'ash';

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
  forest: [58, 78, 38],
  meadow: [112, 110, 54],
  steppe: [156, 114, 66],
  ash: [78, 66, 60],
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

export function biomeAt(x: number, y: number): Biome {
  // Ausgefranste Ränder statt gerader Grenzen
  const wx = x + (noise(x / 34, y / 34) - 0.5) * 46;
  const wy = y + (noise(x / 34 + 9, y / 34 + 4) - 0.5) * 46;
  if (Math.hypot(wx - 600, wy - 600) < 135) return 'ash';
  const wet = noise(wx / 150 + 3.1, wy / 150 + 7.7);
  const hot = noise(wx / 190 + 21.4, wy / 190 + 1.9);
  if (wet > 0.55) return 'forest';
  if (hot > 0.56) return wet < 0.36 ? 'ash' : 'steppe';
  return wet < 0.3 ? 'steppe' : 'meadow';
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
    trees: fill(treeCount, { forest: 1, meadow: 0.09, steppe: 0.04, ash: 0.015 }, 0.55, 1.1),
    bushes: fill(bushCount, { forest: 0.55, meadow: 1, steppe: 0.4, ash: 0.08 }, 0.5, 1.2),
  };
}

/** Welche Pflanzen wegen einer Siedlung, Sammelstelle oder eines Dinos ausgeblendet werden. */
export function hiddenPlants(plants: { x: number; y: number }[], spots: { x: number; y: number; r: number }[]): boolean[] {
  return plants.map((p) => spots.some((s) => Math.abs(p.x - s.x) < s.r && Math.hypot(p.x - s.x, p.y - s.y) < s.r));
}
