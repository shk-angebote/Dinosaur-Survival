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

export interface PanelPenalty { until: number | null; reason: string }
export interface PanelPlayer {
  uid: string;
  playerId: string;
  name: string;
  bonfire: number;
  power: number;
  alliance: string;
  lastSeen: number;
  online: boolean;
  /** Zweiter Charakter desselben Kontos. */
  second: boolean;
  ban: PanelPenalty | null;
  mute: PanelPenalty | null;
}

export interface PanelGiftCode {
  code: string;
  createdAt: number;
  expiresAt: number | null;
  active: boolean;
  /** So viele Dörfer haben ihn eingelöst. */
  uses: number;
  resources: Record<string, number>;
  sapphires: number;
  items: { label: string; quantity: number }[];
}
