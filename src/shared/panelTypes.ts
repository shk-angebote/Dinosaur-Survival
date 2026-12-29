/** Was eine Welt der Verwaltungs-Webseite (panel/) meldet. */
export interface PanelReport {
  atMs: number;
  /** crash = Seite abgestürzt, lost = Verbindung länger weg. */
  kind: 'crash' | 'lost';
  player: string;
  device: string;
  note: string;
  durationMs: number;
  trail: string[];
}
export interface PanelOverviewDTO {
  world: { id: string; name: string };
  version: string;
  serverTimeMs: number;
  upMs: number;
  memoryMb: number;
  startedAt: number;
  phase: number;
  /** Echte Zahl offener Verbindungen, auch 0. */
  online: number;
  villages: number;
  alliances: number;
  activeDay: number;
  activeWeek: number;
  events: { id: string; title: string; live: boolean; at: number | null }[];
  backup: { count: number; lastAt: number | null };
  crashesDay: number;
  lostDay: number;
  reports: PanelReport[];
}
