/**
 * Eventkalender: sammelt die nächsten Termine des Spiels für die Anzeige im Events-Fenster.
 *
 * Reine Rechnung aus vorhandenen Regeln (Vulkan-Zeitplan, Boss-Freischaltung, Dodo-Jagd, Marktplatz-Reset, Glutregen, Höhlenkampf).
 * Es wird nichts gespeichert, und es ändert sich nichts am Spielablauf.
 */
import type { CavesDTO } from './apiTypes.ts';
import type { FireRainWindow } from './fireRain.ts';
import { VOLCANO_CYCLE_INTERVAL_MS } from './volcanoSchedule.ts';

export type CalendarKind = 'volcano' | 'boss' | 'market' | 'dodo' | 'week' | 'fire_rain' | 'caves' | 'worldboss';

/** Von der Verwaltung geänderte Termine, je Event die ganze Liste. Fehlt ein Event, gilt sein normaler Zeitplan. */
export type PlannedEvents = Partial<Record<'volcano' | 'caves' | 'worldboss', { startsAt: number; endsAt: number }[]>>;

export interface CalendarInput {
  planned?: PlannedEvents;
  /** Fenster des Weltboss (worldBossRules.ts), ohne Angabe wenn abgeschaltet. */
  worldBoss?: { open: boolean; startsAt: number; endsAt: number } | null;
  nowMs: number;
  /** Vulkan: Phase und Zeitpunkte (vom Server), oder null, wenn unbekannt. */
  volcano: { phase: 'battle' | 'peace'; battleEndsAt: number; nextBattleStartAt: number } | null;
  /** Zeitpunkt, an dem neue Boss-Dinos erscheinen (null = keine mehr). */
  nextBossUnlockAt: number | null;
  /** Nächster Marktplatz-Reset (Ausdauer), oder null. */
  nextMarketResetAt: number | null;
  /** Beginn der nächsten Woche (neue Wochenziele), optional. */
  nextWeekAt?: number | null;
  /** Glutregen: Zeiten vom Server. Fehlt, wenn er abgeschaltet ist. */
  fireRain?: Pick<FireRainWindow, 'startsAt' | 'endsAt' | 'nextStartsAt'> | null;
  /** Kampf um die Dino-Höhlen: Zeiten vom Server. Fehlt, wenn die Höhlen abgeschaltet sind. */
  caves?: Pick<CavesDTO, 'fight' | 'nextStartsAt'> | null;
  /** Dodo-Jagd der eigenen Allianz: Phase und Restzeit. null = keine Allianz. */
  dodo: { phase: 'no_nest' | 'ready' | 'active' | 'cooldown'; remainingMs: number; plannedAt?: number | null } | null;
}

export interface CalendarEntry {
  id: string;
  kind: CalendarKind;
  /** Deutscher Anzeigetext (wird im Browser übersetzt). */
  title: string;
  /** Läuft gerade, bald oder jetzt möglich. */
  status: 'live' | 'ready' | 'upcoming';
  /** Zeitpunkt, auf den heruntergezählt wird (Ende bei "live", Start bei "upcoming"). */
  at: number | null;
}

const rank = (e: CalendarEntry) => (e.status === 'live' ? 0 : e.status === 'ready' ? 1 : 2);

export function buildCalendar(input: CalendarInput): CalendarEntry[] {
  const { nowMs } = input;
  const out: CalendarEntry[] = [];

  const v = input.volcano;
  if (v) {
    if (v.phase === 'battle' && nowMs < v.battleEndsAt) {
      out.push({ id: 'volcano', kind: 'volcano', title: 'Vulkan-Kampf läuft', status: 'live', at: v.battleEndsAt });
    } else if (v.nextBattleStartAt > nowMs) {
      out.push({ id: 'volcano', kind: 'volcano', title: 'Nächster Vulkan-Kampf', status: 'upcoming', at: v.nextBattleStartAt });
    }
  }

  const rain = input.fireRain;
  if (rain) {
    if (nowMs >= rain.startsAt && nowMs < rain.endsAt) {
      out.push({ id: 'fire_rain', kind: 'fire_rain', title: 'Glutregen läuft', status: 'live', at: rain.endsAt });
    } else if (rain.nextStartsAt > nowMs) {
      out.push({ id: 'fire_rain', kind: 'fire_rain', title: 'Nächster Glutregen', status: 'upcoming', at: rain.nextStartsAt });
    }
  }

  const caves = input.caves;
  if (caves?.fight && nowMs < caves.fight.endsAt) {
    out.push({ id: 'caves', kind: 'caves', title: 'Höhlenkampf läuft', status: 'live', at: caves.fight.endsAt });
  } else if (caves?.nextStartsAt && caves.nextStartsAt > nowMs) {
    out.push({ id: 'caves', kind: 'caves', title: 'Nächster Höhlenkampf', status: 'upcoming', at: caves.nextStartsAt });
  }

  const wb = input.worldBoss;
  if (wb) {
    if (wb.open) out.push({ id: 'worldboss', kind: 'worldboss', title: 'Weltboss ist da', status: 'live', at: wb.endsAt });
    else out.push({ id: 'worldboss', kind: 'worldboss', title: 'Nächster Weltboss', status: 'upcoming', at: wb.startsAt });
  }

  if (input.nextBossUnlockAt != null && input.nextBossUnlockAt > nowMs) {
    out.push({ id: 'boss', kind: 'boss', title: 'Neue Boss-Dinos erscheinen', status: 'upcoming', at: input.nextBossUnlockAt });
  }

  if (input.nextMarketResetAt != null && input.nextMarketResetAt > nowMs) {
    out.push({ id: 'market', kind: 'market', title: 'Marktplatz-Reset (Ausdauer)', status: 'upcoming', at: input.nextMarketResetAt });
  }

  if (input.nextWeekAt != null && input.nextWeekAt > nowMs) {
    out.push({ id: 'week', kind: 'week', title: 'Neue Wochenziele', status: 'upcoming', at: input.nextWeekAt });
  }

  const d = input.dodo;
  if (d && d.phase !== 'no_nest') {
    if (d.phase === 'active') out.push({ id: 'dodo', kind: 'dodo', title: 'Dodo-Jagd läuft', status: 'live', at: nowMs + d.remainingMs });
    else if (d.plannedAt && d.plannedAt > nowMs) out.push({ id: 'dodo', kind: 'dodo', title: 'Dodo-Jagd startet', status: 'upcoming', at: d.plannedAt });
    else if (d.phase === 'cooldown') out.push({ id: 'dodo', kind: 'dodo', title: 'Dodo-Jagd wieder möglich', status: 'upcoming', at: nowMs + d.remainingMs });
    else out.push({ id: 'dodo', kind: 'dodo', title: 'Dodo-Jagd kann gestartet werden', status: 'ready', at: null });
  }

  return out.sort((a, b) => rank(a) - rank(b) || (a.at ?? 0) - (b.at ?? 0));
}

/** Kurze Restzeit für die Anzeige: "2d 5h", "3h 12m" oder "12:05". */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export interface DayEvent {
  at: number;
  kind: CalendarKind;
  title: string;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Alle Termine in einem Zeitraum für das Monatsblatt, ab jetzt. Wiederkehrendes wird fortgeschrieben.
 * Tägliches (Glutregen, Marktplatz) fehlt absichtlich, es stünde sonst an jedem Tag.
 */
export function eventsBetween(input: CalendarInput, fromMs: number, toMs: number): DayEvent[] {
  const { nowMs } = input;
  const out: DayEvent[] = [];
  const add = (at: number, kind: CalendarKind, title: string) => {
    if (at >= Math.max(fromMs, nowMs) && at < toMs) out.push({ at, kind, title });
  };
  const repeat = (first: number, every: number, kind: CalendarKind, title: string) => {
    for (let at = first; at < toMs; at += every) add(at, kind, title);
  };

  const v = input.volcano;
  if (v) {
    if (v.phase === 'battle' && nowMs < v.battleEndsAt) add(nowMs, 'volcano', 'Vulkan-Kampf');
    if (input.planned?.volcano) for (const w of input.planned.volcano) add(w.startsAt, 'volcano', 'Vulkan-Kampf');
    else if (v.nextBattleStartAt > nowMs) repeat(v.nextBattleStartAt, VOLCANO_CYCLE_INTERVAL_MS, 'volcano', 'Vulkan-Kampf');
  }
  const caves = input.caves;
  if (caves?.fight && nowMs < caves.fight.endsAt) add(nowMs, 'caves', 'Höhlenkampf');
  if (caves && input.planned?.caves) for (const w of input.planned.caves) add(w.startsAt, 'caves', 'Höhlenkampf');
  else if (caves?.nextStartsAt && caves.nextStartsAt > nowMs) repeat(caves.nextStartsAt, WEEK_MS, 'caves', 'Höhlenkampf');

  const wb = input.worldBoss;
  if (wb && input.planned?.worldboss) {
    for (const w of input.planned.worldboss) {
      add(w.startsAt, 'worldboss', 'Weltboss beginnt');
      add(w.endsAt, 'worldboss', 'Weltboss endet');
    }
  } else if (wb) {
    repeat(wb.startsAt, WEEK_MS, 'worldboss', 'Weltboss beginnt');
    repeat(wb.endsAt, WEEK_MS, 'worldboss', 'Weltboss endet');
  }
  if (input.nextWeekAt != null) repeat(input.nextWeekAt, WEEK_MS, 'week', 'Neue Wochenziele');
  if (input.nextBossUnlockAt != null) add(input.nextBossUnlockAt, 'boss', 'Neue Boss-Dinos erscheinen');
  const d = input.dodo;
  if (d?.plannedAt && d.phase !== 'no_nest') add(d.plannedAt, 'dodo', 'Dodo-Jagd startet');
  else if (d?.phase === 'cooldown') add(nowMs + d.remainingMs, 'dodo', 'Dodo-Jagd wieder möglich');

  return out.sort((a, b) => a.at - b.at);
}
