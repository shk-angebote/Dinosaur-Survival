/** Meldungen vom Gerät an den Server, wenn die Seite abgestürzt oder die Verbindung weg war. */
export const TRAIL_MAX = 40;

export type ClientReportKind = 'crash' | 'lost';

export interface ClientReport {
  kind: ClientReportKind;
  /** Letzte Schritte vor dem Ereignis (Antippen, Seitenwechsel, Fehler), ohne Spielernamen oder Texte. */
  trail: string[];
  note?: string;
  durationMs?: number;
}

/** Was ein Lauf der Seite im Browser hinterlässt. */
export interface RunRecord {
  startedAt: number;
  state: 'visible' | 'hidden' | 'closed';
  trail: string[];
}

/**
 * Ein Lauf, der sichtbar war und sich nie abgemeldet hat, ist abgestürzt.
 * Im Hintergrund räumt das Handy Seiten auch so ab, das ist kein Absturz.
 */
export function reportsFromLastRun(last: RunRecord | null): ClientReport[] {
  if (!last || last.state !== 'visible') return [];
  return [{ kind: 'crash', trail: Array.isArray(last.trail) ? last.trail.slice(-TRAIL_MAX) : [] }];
}
