/** Linie auf der Karte in Bildschirmpunkten. */
export interface ScreenLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  visible: boolean;
}

/** So weit ragt eine gekürzte Linie über den Bildschirmrand hinaus, damit man die Schnittkante nicht sieht. */
const MARGIN = 24;

/**
 * Kürzt eine Linie auf den Bildschirm. Liegt ein Marschziel hinter der Kamera, wird die Linie durch die Perspektive
 * sonst über 100.000 Punkte lang, und der Browser rechnet jeden einzelnen Strich davon aus.
 */
export function clipToScreen(line: ScreenLine, width: number, height: number): ScreenLine {
  const { x1, y1, x2, y2 } = line;
  const dx = x2 - x1;
  const dy = y2 - y1;
  let from = 0;
  let to = 1;
  // je Bildschirmrand: Schrittweite nach außen und Abstand des Anfangs bis zum Rand
  const edges = [
    [-dx, x1 + MARGIN],
    [dx, width + MARGIN - x1],
    [-dy, y1 + MARGIN],
    [dy, height + MARGIN - y1]
  ];
  for (const [step, room] of edges) {
    if (step === 0) {
      if (room < 0) return { ...line, visible: false };
    } else if (step < 0) from = Math.max(from, room / step);
    else to = Math.min(to, room / step);
  }
  if (!line.visible || from > to) return { ...line, visible: false };
  return {
    x1: from > 0 ? x1 + dx * from : x1,
    y1: from > 0 ? y1 + dy * from : y1,
    x2: to < 1 ? x1 + dx * to : x2,
    y2: to < 1 ? y1 + dy * to : y2,
    visible: true
  };
}
