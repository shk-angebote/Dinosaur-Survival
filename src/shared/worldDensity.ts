/**
 * Wie viele Dinos und Sammelstellen die Welt haben soll, abhängig von der Zahl der aktiven Spieler.
 * Reine Rechnung (Level-Design-Prüfung, Empfehlung 1): Mit mehr Spielern wächst die Welt mit,
 * damit nicht alle auf dieselben Dinos und Stellen warten. Es wird nur aufgefüllt, nie abgebaut.
 */

export const WORLD_DENSITY = {
  /** Heutiger Startbestand der Welt (fest eingebaut, siehe worldDinos.ts). */
  baseDinos: 40,
  baseNodes: 48,
  /** Zusätzlich je aktivem Spieler (Startwerte, Feinabstimmung nach Tests mit vielen Dörfern). */
  dinosPerPlayer: 2,
  nodesPerPlayer: 2,
  /** Als aktiv zählt, wer in diesem Zeitraum etwas an den Server gemeldet hat. */
  activeWindowMs: 7 * 24 * 60 * 60 * 1000,
  /** Obergrenze, damit Karte, Speicherstand und Handy nicht überlastet werden. */
  maxDinos: 400,
  maxNodes: 400,
} as const;

/** Anzahl aktiver Spieler aus den Zeitpunkten der letzten Meldung je Spieler. */
export function countActivePlayers(lastSeenMs: Iterable<number>, nowMs: number, windowMs: number = WORLD_DENSITY.activeWindowMs): number {
  let n = 0;
  for (const t of lastSeenMs) if (Number.isFinite(t) && t > 0 && nowMs - t <= windowMs && t <= nowMs + 60_000) n += 1;
  return n;
}

/** Zielzahl an Dinos und Sammelstellen bei so vielen aktiven Spielern. */
export function worldTargets(activePlayers: number): { dinos: number; nodes: number } {
  const p = Math.max(0, Math.floor(Number.isFinite(activePlayers) ? activePlayers : 0));
  return {
    dinos: Math.min(WORLD_DENSITY.maxDinos, WORLD_DENSITY.baseDinos + p * WORLD_DENSITY.dinosPerPlayer),
    nodes: Math.min(WORLD_DENSITY.maxNodes, WORLD_DENSITY.baseNodes + p * WORLD_DENSITY.nodesPerPlayer),
  };
}

/** Wie viele noch fehlen. Nie negativ: gibt es schon mehr, wird nichts entfernt. */
export function missingCounts(currentDinos: number, currentNodes: number, activePlayers: number): { dinos: number; nodes: number } {
  const t = worldTargets(activePlayers);
  return { dinos: Math.max(0, t.dinos - Math.max(0, Math.floor(currentDinos))), nodes: Math.max(0, t.nodes - Math.max(0, Math.floor(currentNodes))) };
}
