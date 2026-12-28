/**
 * Seen und Bäche der Weltkarte: Lage und Form, für Server und Browser dieselben. Gemalt werden sie in worldLandscape.ts.
 * Die Seen liegen auf ohnehin gesperrten Feldern. Die Bäche fließen durch offenes Land; ihre Felder sind seit 28.12.2026
 * gesperrt (worldDinos.ts), vorher standen dort hin und wieder Dörfer, Dinos und Sammelstellen im Wasser.
 */
export interface Lake {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/** Ein See vor jeder der vier Höhlen. HIER ANPASSEN. */
export const LAKES: Lake[] = [
  { x: 600, y: 268, rx: 40, ry: 22 },
  { x: 240, y: 630, rx: 40, ry: 24 },
  { x: 600, y: 988, rx: 40, ry: 22 },
  { x: 960, y: 630, rx: 40, ry: 24 },
];

/** Abstand vom Bachlauf bis zum Ende des Ufers in Feldern */
export const STREAM_WIDTH = 6;

/** Unregelmäßiger Uferrand in Kartenfeldern. */
export function lakeOutline(lake: Lake, grow = 0): [number, number][] {
  return Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    const wobble = 1 + 0.13 * Math.sin(a * 3 + lake.x) + 0.07 * Math.sin(a * 5 + lake.y);
    return [lake.x + Math.cos(a) * (lake.rx + grow) * wobble, lake.y + Math.sin(a) * (lake.ry + grow) * wobble];
  });
}

function meander(from: [number, number], to: [number, number]): [number, number][] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  return Array.from({ length: 41 }, (_, i) => {
    const u = i / 40;
    const side = Math.sin(u * Math.PI * 3) * 16 * Math.sin(u * Math.PI);
    return [from[0] + dx * u - (dy / len) * side, from[1] + dy * u + (dx / len) * side];
  });
}

export const STREAMS: [number, number][][] = [
  meander([636, 266], [735, 0]),
  meander([206, 640], [0, 725]),
  meander([564, 992], [468, 1200]),
  meander([994, 620], [1200, 520]),
];

/** Rahmen um jeden Bach, damit die Prüfung für die meisten Felder sofort fertig ist. */
const STREAM_BOXES = STREAMS.map((points) => {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return { points, left: Math.min(...xs) - STREAM_WIDTH, right: Math.max(...xs) + STREAM_WIDTH, top: Math.min(...ys) - STREAM_WIDTH, bottom: Math.max(...ys) + STREAM_WIDTH };
});

/** Liegt das Feld in einem Bach oder an seinem Ufer? */
export function isStreamTile(x: number, y: number): boolean {
  return STREAM_BOXES.some(({ points, left, right, top, bottom }) =>
    x >= left && x <= right && y >= top && y <= bottom && points.some(([sx, sy]) => Math.hypot(x - sx, y - sy) <= STREAM_WIDTH));
}

/** See oder Bach samt Ufer. */
export function isWater(x: number, y: number): boolean {
  for (const l of LAKES) {
    const dx = x - l.x;
    const dy = y - l.y;
    const a = Math.atan2(dy / l.ry, dx / l.rx);
    const wobble = 1 + 0.13 * Math.sin(a * 3 + l.x) + 0.07 * Math.sin(a * 5 + l.y);
    if (Math.hypot(dx / l.rx, dy / l.ry) <= wobble) return true;
  }
  return isStreamTile(x, y);
}
