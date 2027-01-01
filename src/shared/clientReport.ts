/** Meldungen vom Gerät an den Server, wenn die Seite abgestürzt oder die Verbindung weg war. */
export const TRAIL_MAX = 40;

/** Absturz der Seite, Verbindung weg, 3D-Grafik vom Gerät entzogen (schwarzes Bild). */
export const CLIENT_REPORT_KINDS = ['crash', 'lost', 'gpu'] as const;
export type ClientReportKind = (typeof CLIENT_REPORT_KINDS)[number];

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
  /** Spielversion dieses Laufs, fehlt bei Läufen vor 0.38.3. */
  version?: string;
  /** Letztes Lebenszeichen: Sekunden seit dem Start und einige Messwerte. Zeigt, wann und in welchem Zustand es passierte. */
  alive?: string;
}

/**
 * Ein Lauf, der sichtbar war und sich nie abgemeldet hat, ist abgestürzt.
 * Im Hintergrund räumt das Handy Seiten auch so ab, das ist kein Absturz.
 */
export function reportsFromLastRun(last: RunRecord | null): ClientReport[] {
  if (!last || last.state !== 'visible') return [];
  const trail = Array.isArray(last.trail) ? last.trail.slice(-TRAIL_MAX) : [];
  const note = [last.version && `v${last.version}`, last.alive].filter(Boolean).join(' · ');
  return [{ kind: 'crash', trail, ...(note ? { note } : {}) }];
}
