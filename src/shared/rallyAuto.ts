/**
 * Autobeitritt zu Rallyes: Einstellungen und Grenzen für Browser und Server.
 * Der Server tritt für den Spieler bei, auch wenn das Spiel zu ist (server/rallyAuto.ts).
 * HIER ANPASSEN: Laufzeit, Wartezeit, Sicherheitsabstand.
 */
import type { RallyTargetDTO } from './rallyEngine.ts';

/** So lange läuft der Autobeitritt nach dem Einschalten. */
export const RALLY_AUTO_MS = 8 * 60 * 60 * 1000;
/** Vorsprung für Mitglieder, die selbst beitreten wollen. */
export const RALLY_AUTO_DELAY_MS = 20_000;
/** Gegen Bosse muss die Rallye so viel stärker sein als das Ziel, bevor jemand automatisch mitgeht. */
export const RALLY_AUTO_MARGIN = 1.05;
export const RALLY_AUTO_MAX_SQUADS = 6;
export const RALLY_AUTO_KEEP = [0, 25, 50] as const;

export interface RallyAutoDTO {
  /** Ende in Serverzeit (ms), 0 = ausgeschaltet. Setzt nur der Server. */
  until: number;
  boss: boolean;
  dodo: boolean;
  /** So viele Trupps dürfen gleichzeitig automatisch unterwegs sein. */
  maxSquads: number;
  /** Die stärksten freien Helden mitschicken. */
  heroes: boolean;
  /** Anteil der eigenen Soldaten in Prozent, der zu Hause bleibt. */
  keepPct: number;
}

export const RALLY_AUTO_DEFAULT: Readonly<RallyAutoDTO> = { until: 0, boss: true, dodo: true, maxSquads: 1, heroes: true, keepPct: 25 };

/** Angaben aus Anfrage oder Weltdatei; Fehlendes und Unsinn wird zum Grundwert. */
export function sanitizeRallyAuto(raw: unknown): RallyAutoDTO {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof RallyAutoDTO, unknown>>;
  const d = RALLY_AUTO_DEFAULT;
  const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  const n = Math.floor(Number(r.maxSquads));
  return {
    until: Number.isFinite(Number(r.until)) ? Math.max(0, Math.floor(Number(r.until))) : 0,
    boss: flag(r.boss, d.boss),
    dodo: flag(r.dodo, d.dodo),
    maxSquads: Number.isFinite(n) ? Math.min(RALLY_AUTO_MAX_SQUADS, Math.max(1, n)) : d.maxSquads,
    heroes: flag(r.heroes, d.heroes),
    keepPct: RALLY_AUTO_KEEP.find((k) => k === r.keepPct) ?? d.keepPct,
  };
}

/** Welche Einstellung für ein Ziel gilt. Vulkan, Nester und Höhlen nie: Dort kämpft man gegen Spieler. */
export function rallyAutoKind(target: Pick<RallyTargetDTO, 'type'>): 'boss' | 'dodo' | null {
  return target.type === 'dodo' ? 'dodo' : target.type === 'dino_boss' || target.type === 'titan' ? 'boss' : null;
}

export const rallyAutoOn = (s: RallyAutoDTO | undefined, nowMs: number): s is RallyAutoDTO => Boolean(s && s.until > nowMs);
