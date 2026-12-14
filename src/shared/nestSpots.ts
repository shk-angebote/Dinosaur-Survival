/** Die 4 Dinonester rund um den Vulkan (docs/vulkan.md). Kacheln im 1200er-Raster; HIER ANPASSEN. */
export interface NestSpot {
  id: string;
  name: string;
  x: number;
  y: number;
}

export const NEST_SPOTS: NestSpot[] = [
  { id: 'nest_1', name: 'Dinonest Nordwest', x: 475, y: 475 },
  { id: 'nest_2', name: 'Dinonest Nordost', x: 725, y: 475 },
  { id: 'nest_3', name: 'Dinonest Südwest', x: 475, y: 725 },
  { id: 'nest_4', name: 'Dinonest Südost', x: 725, y: 725 },
];

/** Halbe Kantenlänge der freigehaltenen Fläche um ein Nest. */
export const NEST_CLEAR_RADIUS = 26; // so breit wie das Nest-Bild auf der Karte (52 Kacheln)

export const isNestTile = (gx: number, gy: number): boolean =>
  NEST_SPOTS.some((s) => Math.abs(gx - s.x) <= NEST_CLEAR_RADIUS && Math.abs(gy - s.y) <= NEST_CLEAR_RADIUS);
