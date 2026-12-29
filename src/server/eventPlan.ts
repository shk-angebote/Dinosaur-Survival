/**
 * Von der Verwaltung geänderte Event-Termine. Der normale Zeitplan steht in den Regeln der Events (src/shared); hier steht nur,
 * welche normalen Termine ausfallen (`skip`) und welche dazukommen (`extra`). Verschieben ist beides zusammen, vorzeitig beenden
 * auch: Der normale Termin fällt aus, derselbe Beginn kommt mit früherem Ende dazu. Reine Funktionen.
 */
import { caveWindow, CAVE_BATTLE, type CaveWindow } from '../shared/caveBattle.ts';
import type { PlannedEvents } from '../shared/eventCalendar.ts';
import { FIRE_RAIN, fireRainWindow, type FireRainWindow } from '../shared/fireRain.ts';
import type { PanelEvent, PanelEventKind } from '../shared/panelTypes.ts';
import { VOLCANO_BATTLE_DURATION_MS, volcanoWindow, type VolcanoWindow } from '../shared/volcanoSchedule.ts';
import { WORLD_BOSS, worldBossWindow, type WorldBossWindow } from '../shared/worldBossRules.ts';
import { zoneStatus, type WorldPhase } from '../shared/worldZones.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export interface EventWindow { startsAt: number; endsAt: number }
export interface EventChanges { skip: number[]; extra: EventWindow[] }
export type EventPlan = Record<PanelEventKind, EventChanges>;
export const EVENT_KINDS: PanelEventKind[] = ['fire_rain', 'caves', 'volcano', 'worldboss'];

/** Übliche, kürzeste und längste Dauer. `phase`: so weit muss die Welt offen sein, sonst liegt der Ort noch im Nebel. */
export const EVENT_RULES: Record<PanelEventKind, { usual: number; min: number; max: number; phase: WorldPhase }> = {
  fire_rain: { usual: FIRE_RAIN.durationMs, min: 10 * MIN, max: 3 * HOUR, phase: 1 },
  caves: { usual: CAVE_BATTLE.durationMs, min: 10 * MIN, max: 3 * HOUR, phase: 2 },
  volcano: { usual: VOLCANO_BATTLE_DURATION_MS, min: 30 * MIN, max: 24 * HOUR, phase: 3 },
  worldboss: { usual: WORLD_BOSS.lengthMs, min: HOUR, max: 72 * HOUR, phase: 1 },
};
/** So viel Pause muss zwischen zwei Terminen desselben Events liegen, damit der erste sicher abgerechnet ist. */
const GAP = 5 * MIN;
const MAX_AHEAD = 60 * DAY;
const HORIZON = 100 * DAY;
/** So viele künftige Änderungen je Event. */
const MAX_CHANGES = 10;
const SHOWN = 4;

export const emptyPlan = (): EventPlan =>
  Object.fromEntries(EVENT_KINDS.map((k) => [k, { skip: [], extra: [] }])) as unknown as EventPlan;

export function sanitizeEventPlan(raw: unknown): EventPlan {
  const plan = emptyPlan();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, Partial<EventChanges> | undefined>;
  const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
  for (const kind of EVENT_KINDS) {
    const { skip, extra } = r[kind] ?? {};
    if (Array.isArray(skip)) plan[kind].skip = skip.filter(isTime);
    if (Array.isArray(extra)) plan[kind].extra = extra.filter((w) => w && isTime(w.startsAt) && isTime(w.endsAt) && w.endsAt > w.startsAt).map(({ startsAt, endsAt }) => ({ startsAt, endsAt }));
  }
  return plan;
}

export interface EventClock { serverStartedAt: number; testPhase: WorldPhase | null }
const phaseAt = (c: EventClock, atMs: number) => zoneStatus(c.serverStartedAt, atMs, c.testPhase).phase;

/** Termine des normalen Zeitplans, die `from` bis `to` berühren. */
export function regularWindows(kind: PanelEventKind, clock: EventClock, from: number, to: number): EventWindow[] {
  const out: EventWindow[] = [];
  const add = (startsAt: number, endsAt: number) => { if (endsAt > from && startsAt < to) out.push({ startsAt, endsAt }); };
  if (kind === 'fire_rain') {
    for (let t = fireRainWindow(from).startsAt; t < to; t = fireRainWindow(t).nextStartsAt) add(t, t + FIRE_RAIN.durationMs);
  } else if (kind === 'volcano') {
    const now = volcanoWindow(clock.serverStartedAt, from);
    for (let t = now.cycleNumber > 0 ? now.cycleStartedAt : now.nextBattleStartAt; t < to; t = volcanoWindow(clock.serverStartedAt, t).nextBattleStartAt) add(t, t + VOLCANO_BATTLE_DURATION_MS);
  } else {
    const next = (t: number): EventWindow | null => (kind === 'worldboss' ? worldBossWindow(t) : caveWindow(t, (at) => phaseAt(clock, at) >= 2));
    for (let w = next(from); w && w.startsAt < to; w = next(w.endsAt)) add(w.startsAt, w.endsAt);
  }
  return out;
}

/** Was wirklich stattfindet, nach Beginn sortiert. */
export function plannedWindows(plan: EventPlan, kind: PanelEventKind, clock: EventClock, from: number, to: number): EventWindow[] {
  const { skip, extra } = plan[kind];
  return [
    ...regularWindows(kind, clock, from, to).filter((w) => !skip.includes(w.startsAt)),
    ...extra.filter((w) => w.endsAt > from && w.startsAt < to),
  ].sort((a, b) => a.startsAt - b.startsAt);
}

export const hasChanges = (plan: EventPlan, kind: PanelEventKind): boolean => plan[kind].skip.length + plan[kind].extra.length > 0;

// Dieselben Antworten wie die Regeln der Events. Ohne Änderungen rechnen die Regeln selbst.
export function plannedFireRain(plan: EventPlan, clock: EventClock, nowMs: number): FireRainWindow {
  if (!hasChanges(plan, 'fire_rain')) return fireRainWindow(nowMs);
  const all = plannedWindows(plan, 'fire_rain', clock, nowMs - 3 * DAY, nowMs + HORIZON);
  const last = all.filter((w) => w.startsAt <= nowMs).at(-1) ?? { startsAt: 0, endsAt: 0 };
  return { active: nowMs < last.endsAt, ...last, nextStartsAt: all.find((w) => w.startsAt > nowMs)?.startsAt ?? 0 };
}
/** Laufender oder nächster Termin. */
const runningOrNext = (plan: EventPlan, kind: PanelEventKind, clock: EventClock, nowMs: number): EventWindow | null =>
  plannedWindows(plan, kind, clock, nowMs, nowMs + HORIZON)[0] ?? null;
export function plannedCaves(plan: EventPlan, clock: EventClock, nowMs: number): CaveWindow | null {
  return hasChanges(plan, 'caves') ? runningOrNext(plan, 'caves', clock, nowMs) : caveWindow(nowMs, (t) => phaseAt(clock, t) >= 2);
}
export function plannedWorldBoss(plan: EventPlan, clock: EventClock, nowMs: number): WorldBossWindow | null {
  if (!hasChanges(plan, 'worldboss')) return worldBossWindow(nowMs);
  const w = runningOrNext(plan, 'worldboss', clock, nowMs);
  return w && { open: nowMs >= w.startsAt, ...w };
}
/** Der Zyklus zählt alle Schlachten seit dem Serverstart, deshalb werden alte Änderungen am Vulkan nie gelöscht. */
export function plannedVolcano(plan: EventPlan, clock: EventClock, nowMs: number): VolcanoWindow {
  const usual = volcanoWindow(clock.serverStartedAt, nowMs);
  if (!hasChanges(plan, 'volcano')) return usual;
  const all = plannedWindows(plan, 'volcano', clock, clock.serverStartedAt, nowMs + HORIZON);
  const begun = all.filter((w) => w.startsAt <= nowMs);
  const last = begun.at(-1) ?? { startsAt: clock.serverStartedAt, endsAt: clock.serverStartedAt };
  return {
    cycleNumber: begun.length, phase: nowMs < last.endsAt ? 'battle' : 'peace', cycleStartedAt: last.startsAt, battleEndsAt: last.endsAt,
    nextBattleStartAt: all.find((w) => w.startsAt > nowMs)?.startsAt ?? usual.nextBattleStartAt,
  };
}

/** Termine für das Monatsblatt im Spiel, nur für geänderte Events. Alles andere schreibt der Browser selbst fort. */
export function plannedForCalendar(plan: EventPlan, clock: EventClock, nowMs: number): PlannedEvents {
  const out: PlannedEvents = {};
  for (const kind of ['volcano', 'caves', 'worldboss'] as const) {
    if (hasChanges(plan, kind)) out[kind] = plannedWindows(plan, kind, clock, nowMs, nowMs + HORIZON);
  }
  return out;
}

export function describeEvent(plan: EventPlan, kind: PanelEventKind, clock: EventClock, nowMs: number, state: PanelEvent['state']): PanelEvent {
  const { usual, min, max, phase } = EVENT_RULES[kind];
  const all = plannedWindows(plan, kind, clock, nowMs, nowMs + HORIZON);
  const coming = all.filter((w) => w.startsAt > nowMs).slice(0, SHOWN);
  const until = coming.at(-1)?.startsAt ?? Infinity;
  const dropped = regularWindows(kind, clock, nowMs, nowMs + HORIZON).filter((w) => w.startsAt > nowMs && w.startsAt < until && plan[kind].skip.includes(w.startsAt) && !coming.some((c) => c.startsAt === w.startsAt));
  return {
    kind, state, locked: phaseAt(clock, nowMs) < phase,
    minutes: { usual: usual / MIN, min: min / MIN, max: max / MIN },
    running: all.find((w) => w.startsAt <= nowMs) ?? null,
    upcoming: [
      ...coming.map((w) => ({ ...w, status: plan[kind].extra.some((e) => e.startsAt === w.startsAt) ? ('extra' as const) : ('regular' as const) })),
      ...dropped.map((w) => ({ ...w, status: 'cancelled' as const })),
    ].sort((a, b) => a.startsAt - b.startsAt),
  };
}

export type EventResult = { ok: true; plan: EventPlan; ended?: boolean } | { ok: false; code: string };

/**
 * start: jetzt beginnen. add: zusätzlicher Termin. move: künftigen Termin verlegen. cancel: künftigen Termin ausfallen lassen.
 * restore: einen ausgefallenen normalen Termin wieder einsetzen. end: den laufenden sofort beenden.
 */
export function changeEvent(plan: EventPlan, kind: PanelEventKind, body: Record<string, unknown>, clock: EventClock, nowMs: number): EventResult {
  const no = (code: string): EventResult => ({ ok: false, code });
  const rules = EVENT_RULES[kind];
  const next = structuredClone(plan);
  const mine = next[kind];
  // Der Vulkan zählt seine Zyklen daraus (siehe plannedVolcano)
  if (kind !== 'volcano') {
    mine.skip = mine.skip.filter((t) => t > nowMs - 7 * DAY);
    mine.extra = mine.extra.filter((w) => w.endsAt > nowMs - 7 * DAY);
  }
  const { action, start } = body;
  const planned = plannedWindows(next, kind, clock, nowMs, nowMs + HORIZON);

  if (action === 'end') {
    const w = planned.find((x) => x.startsAt < nowMs);
    if (!w) return no('not_running');
    if (!mine.extra.some((e) => e.startsAt === w.startsAt)) mine.skip.push(w.startsAt);
    mine.extra = [...mine.extra.filter((e) => e.startsAt !== w.startsAt), { startsAt: w.startsAt, endsAt: nowMs }];
    return { ok: true, plan: next, ended: true };
  }

  const clash = (w: EventWindow) => {
    // Auch der gerade beendete Termin zählt, deshalb etwas früher anfangen
    const others = plannedWindows(next, kind, clock, nowMs - DAY, nowMs + HORIZON);
    return others.some((o) => w.startsAt < o.endsAt + GAP && o.startsAt < w.endsAt + GAP);
  };
  if (action === 'restore') {
    const w = regularWindows(kind, clock, nowMs, nowMs + HORIZON).find((x) => x.startsAt === start && x.startsAt > nowMs);
    if (!w || !mine.skip.includes(w.startsAt)) return no('unknown_date');
    if (clash(w)) return no('overlap');
    mine.skip = mine.skip.filter((t) => t !== w.startsAt);
    return { ok: true, plan: next };
  }
  if (action === 'cancel' || action === 'move') {
    const w = planned.find((x) => x.startsAt === start && x.startsAt > nowMs);
    if (!w) return no('unknown_date');
    if (mine.extra.some((e) => e.startsAt === w.startsAt)) mine.extra = mine.extra.filter((e) => e.startsAt !== w.startsAt);
    else mine.skip.push(w.startsAt);
  }
  if (action === 'start' || action === 'add' || action === 'move') {
    const startsAt = action === 'start' ? nowMs : Number(body.at);
    const length = Number(body.minutes) * MIN;
    if (!Number.isInteger(body.minutes) || length < rules.min || length > rules.max) return no('bad_duration');
    if (!Number.isInteger(startsAt) || (action !== 'start' && startsAt <= nowMs) || startsAt > nowMs + MAX_AHEAD) return no('bad_time');
    if (phaseAt(clock, startsAt) < rules.phase) return no('zone_closed');
    const w = { startsAt, endsAt: startsAt + length };
    if (clash(w)) return no('overlap');
    // Zurück auf den ausgefallenen normalen Termin: beides hebt sich auf
    const same = regularWindows(kind, clock, startsAt, startsAt + 1).find((r) => r.startsAt === startsAt);
    if (same?.endsAt === w.endsAt) mine.skip = mine.skip.filter((t) => t !== startsAt);
    else mine.extra.push(w);
  } else if (action !== 'cancel') {
    return no('bad_action');
  }
  if (mine.skip.filter((t) => t > nowMs).length > MAX_CHANGES || mine.extra.filter((w) => w.startsAt > nowMs).length > MAX_CHANGES) return no('too_many_changes');
  return { ok: true, plan: next };
}
