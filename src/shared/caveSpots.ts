/** Die 4 Dino-Höhlen samt See: Sie liegen vollständig im 2. Gebiet (docs/MASTERPLAN.md, 12.1). HIER ANPASSEN. */
export interface CaveArea {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

/** Gesperrte Flächen in Kartenfeldern: Nord, Süd, West, Ost. */
export const CAVE_AREAS: CaveArea[] = [
  { x1: 530, x2: 670, y1: 181, y2: 299 },
  { x1: 530, x2: 670, y1: 901, y2: 1019 },
  { x1: 181, x2: 299, y1: 530, y2: 670 },
  { x1: 901, x2: 1019, y1: 530, y2: 670 },
];

export const isCaveTile = (gx: number, gy: number): boolean =>
  CAVE_AREAS.some((a) => gx >= a.x1 && gx <= a.x2 && gy >= a.y1 && gy <= a.y2);

export interface CaveSpot {
  id: string;
  name: string;
  x: number;
  y: number;
}

/** Die Höhlen selbst: Ziel eines Marschs ist die Mitte ihrer Fläche. */
export const CAVE_SPOTS: CaveSpot[] = [
  ['cave_north', 'Dino-Höhle Nord'],
  ['cave_south', 'Dino-Höhle Süd'],
  ['cave_west', 'Dino-Höhle West'],
  ['cave_east', 'Dino-Höhle Ost'],
].map(([id, name], i) => ({ id, name, x: (CAVE_AREAS[i].x1 + CAVE_AREAS[i].x2) / 2, y: (CAVE_AREAS[i].y1 + CAVE_AREAS[i].y2) / 2 }));

export const isCaveId = (id: unknown): id is string => CAVE_SPOTS.some((s) => s.id === id);

/** Mitte einer Höhle in Prozent der Karte (1.200 Felder breit), so wie Dinos und Sammelstellen ihre Lage angeben. */
export function cavePoint(id: unknown): { xPct: number; yPct: number } | undefined {
  const spot = CAVE_SPOTS.find((s) => s.id === id);
  return spot && { xPct: spot.x / 12, yPct: spot.y / 12 };
}
