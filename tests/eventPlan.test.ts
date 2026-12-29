import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  changeEvent, describeEvent, emptyPlan, EVENT_KINDS, plannedCaves, plannedFireRain, plannedForCalendar, plannedVolcano, plannedWorldBoss,
  regularWindows, sanitizeEventPlan, type EventPlan,
} from '../src/server/eventPlan.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { caveWindow } from '../src/shared/caveBattle.ts';
import { eventsBetween } from '../src/shared/eventCalendar.ts';
import { fireRainWindow } from '../src/shared/fireRain.ts';
import type { PanelEventKind } from '../src/shared/panelTypes.ts';
import { firstVolcanoBattleAt, volcanoWindow } from '../src/shared/volcanoSchedule.ts';
import { worldBossWindow } from '../src/shared/worldBossRules.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2027, 3, 7, 13); // ein Mittwoch, zwischen zwei Glutregen
const clock = { serverStartedAt: Date.UTC(2026, 11, 1), testPhase: null };
const change = (plan: EventPlan, kind: PanelEventKind, body: Record<string, unknown>, nowMs = T0) => {
  const r = changeEvent(plan, kind, body, clock, nowMs);
  assert.ok(r.ok, r.ok ? '' : r.code);
  return r.plan;
};
const refused = (plan: EventPlan, kind: PanelEventKind, body: Record<string, unknown>, nowMs = T0, c = clock) => {
  const r = changeEvent(plan, kind, body, c, nowMs);
  return r.ok ? 'ok' : r.code;
};

test('Die Terminliste stimmt mit den Regeln der Events überein', () => {
  for (let t = T0; t < T0 + 40 * DAY; t += 7 * HOUR + 13 * MIN) {
    const at = (kind: PanelEventKind) => regularWindows(kind, clock, t, t + 60 * DAY)[0];
    const rain = fireRainWindow(t);
    assert.equal(at('fire_rain').startsAt, rain.active ? rain.startsAt : rain.nextStartsAt);
    assert.deepEqual(at('caves'), caveWindow(t, () => true));
    const { startsAt, endsAt } = worldBossWindow(t);
    assert.deepEqual(at('worldboss'), { startsAt, endsAt });
    const v = volcanoWindow(clock.serverStartedAt, t);
    assert.equal(at('volcano').startsAt, v.phase === 'battle' ? v.cycleStartedAt : v.nextBattleStartAt);
  }
});

test('Eine Änderung in ferner Zukunft ändert heute nichts, der Vulkan zählt gleich weiter', () => {
  let plan = emptyPlan();
  for (const kind of EVENT_KINDS) plan = change(plan, kind, { action: 'cancel', start: regularWindows(kind, clock, T0, T0 + 90 * DAY)[2].startsAt });
  assert.deepEqual(plannedFireRain(plan, clock, T0), fireRainWindow(T0));
  assert.deepEqual(plannedCaves(plan, clock, T0), caveWindow(T0, () => true));
  assert.deepEqual(plannedWorldBoss(plan, clock, T0), worldBossWindow(T0));
  assert.deepEqual(plannedVolcano(plan, clock, T0), volcanoWindow(clock.serverStartedAt, T0));
});

test('Starten: läuft sofort und zählt als eigener Termin, danach gilt wieder der Zeitplan', () => {
  const plan = change(emptyPlan(), 'fire_rain', { action: 'start', minutes: 30 });
  const w = plannedFireRain(plan, clock, T0);
  assert.deepEqual([w.active, w.startsAt, w.endsAt], [true, T0, T0 + 30 * MIN]);
  assert.equal(w.nextStartsAt, fireRainWindow(T0).nextStartsAt);
  assert.equal(plannedFireRain(plan, clock, T0 + 30 * MIN).active, false);
  assert.equal(plannedFireRain(plan, clock, w.nextStartsAt).startsAt, w.nextStartsAt);
  assert.equal(refused(plan, 'fire_rain', { action: 'start', minutes: 30 }, T0 + MIN), 'overlap');
});

test('Beenden: auch ein normaler Termin hört sofort auf, ein neuer braucht 5 Minuten Abstand', () => {
  const start = regularWindows('worldboss', clock, T0, T0 + 9 * DAY)[0].startsAt;
  const now = start + 3 * HOUR;
  assert.equal(refused(emptyPlan(), 'worldboss', { action: 'end' }), 'not_running');
  const plan = change(emptyPlan(), 'worldboss', { action: 'end' }, now);
  assert.deepEqual(plannedWorldBoss(plan, clock, now), { ...worldBossWindow(start + 7 * DAY - 1), open: false });
  assert.equal(refused(plan, 'worldboss', { action: 'end' }, now + 1), 'not_running');
  assert.equal(refused(plan, 'worldboss', { action: 'start', minutes: 60 }, now + MIN), 'overlap');
  assert.equal(refused(plan, 'worldboss', { action: 'start', minutes: 60 }, now + 6 * MIN), 'ok');
});

test('Verschieben, absagen und wieder ansetzen', () => {
  const [first, second] = regularWindows('caves', clock, T0, T0 + 15 * DAY);
  const at = first.startsAt + DAY;
  const moved = change(emptyPlan(), 'caves', { action: 'move', start: first.startsAt, at, minutes: 45 });
  assert.deepEqual(plannedCaves(moved, clock, T0), { startsAt: at, endsAt: at + 45 * MIN });
  assert.deepEqual(plannedCaves(moved, clock, at + 45 * MIN), second);
  assert.deepEqual(describeEvent(moved, 'caves', clock, T0, 'on').upcoming.slice(0, 3).map((w) => [w.startsAt, w.status]), [[first.startsAt, 'cancelled'], [at, 'extra'], [second.startsAt, 'regular']]);
  // Zurück auf den alten Platz: Es bleibt keine Änderung übrig
  assert.deepEqual(change(moved, 'caves', { action: 'move', start: at, at: first.startsAt, minutes: 30 }), emptyPlan());
  const cancelled = change(emptyPlan(), 'caves', { action: 'cancel', start: first.startsAt });
  assert.deepEqual(plannedCaves(cancelled, clock, T0), second);
  assert.deepEqual(change(cancelled, 'caves', { action: 'restore', start: first.startsAt }), emptyPlan());
  assert.equal(refused(emptyPlan(), 'caves', { action: 'restore', start: first.startsAt }), 'unknown_date');
  assert.equal(refused(emptyPlan(), 'caves', { action: 'cancel', start: first.startsAt + 1 }), 'unknown_date');
  assert.equal(refused(emptyPlan(), 'caves', { action: 'move', start: first.startsAt, at: second.startsAt, minutes: 30 }), 'overlap');
});

test('Unsinnige Angaben und verschlossene Gebiete werden abgelehnt', () => {
  const plan = emptyPlan();
  for (const at of [undefined, null, '5', NaN, T0, T0 - 1, T0 + 61 * DAY, T0 + 0.5]) assert.equal(refused(plan, 'fire_rain', { action: 'add', at, minutes: 30 }), 'bad_time');
  for (const minutes of [undefined, '30', 0, -5, 9, 181, 30.5]) assert.equal(refused(plan, 'fire_rain', { action: 'start', minutes }), 'bad_duration');
  assert.equal(refused(plan, 'fire_rain', { action: 'weg' }), 'bad_action');
  const young = { serverStartedAt: T0 - DAY, testPhase: null };
  assert.equal(refused(plan, 'caves', { action: 'start', minutes: 30 }, T0, young), 'zone_closed');
  assert.equal(refused(plan, 'volcano', { action: 'start', minutes: 60 }, T0, young), 'zone_closed');
  assert.equal(refused(plan, 'volcano', { action: 'add', at: T0 + 20 * DAY, minutes: 60 }, T0, young), 'zone_closed');
  assert.equal(describeEvent(plan, 'volcano', young, T0, 'on').locked, true);
});

test('Vulkan: Eine zusätzliche Schlacht zählt als eigener Zyklus, auch Monate später', () => {
  const plan = change(emptyPlan(), 'volcano', { action: 'start', minutes: 60 });
  const before = volcanoWindow(clock.serverStartedAt, T0);
  const w = plannedVolcano(plan, clock, T0);
  assert.deepEqual([w.cycleNumber, w.phase, w.nextBattleStartAt], [before.cycleNumber + 1, 'battle', before.nextBattleStartAt]);
  const later = T0 + 300 * DAY;
  const kept = change(plan, 'volcano', { action: 'add', at: later + DAY, minutes: 60 }, later);
  assert.equal(plannedVolcano(kept, clock, later).cycleNumber, volcanoWindow(clock.serverStartedAt, later).cycleNumber + 1);
});

test('Monatsblatt: Nach dem verschobenen Termin gilt wieder der normale Wochentag', () => {
  const [first, second] = regularWindows('caves', clock, T0, T0 + 15 * DAY);
  const at = first.startsAt + DAY;
  const plan = change(emptyPlan(), 'caves', { action: 'move', start: first.startsAt, at, minutes: 30 });
  const input = { nowMs: T0, volcano: null, nextBossUnlockAt: null, nextMarketResetAt: null, caves: { fighting: false, endsAt: 0, nextStartsAt: at }, dodo: null, worldBoss: null, planned: plannedForCalendar(plan, clock, T0) };
  const days = eventsBetween(input as unknown as Parameters<typeof eventsBetween>[0], T0, T0 + 14 * DAY).filter((e) => e.kind === 'caves').map((e) => e.at);
  assert.deepEqual(days, [at, second.startsAt]);
  assert.deepEqual(plannedForCalendar(emptyPlan(), clock, T0), {});
});

test('Gespeicherter Plan: Unbrauchbares fällt weg', () => {
  assert.deepEqual(sanitizeEventPlan(null), emptyPlan());
  assert.deepEqual(sanitizeEventPlan({ caves: { skip: [1, 'x', NaN], extra: [{ startsAt: 5, endsAt: 4 }, null, { startsAt: 5, endsAt: 9, x: 1 }] } }).caves, { skip: [1], extra: [{ startsAt: 5, endsAt: 9 }] });
});

test('Welt: beendete Events werden normal ausgewertet, der Plan übersteht einen Neustart', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'ash-')), 'welt.json');
  const open = () => new PersistentWorldStore(new FileWorldPersistence(file));
  const store = open();
  store.bossWorld.startedAt = clock.serverStartedAt;
  const now = firstVolcanoBattleAt(clock.serverStartedAt) + 10 * DAY + 13 * HOUR;

  store.syncVolcanoCycle(now);
  assert.deepEqual(store.changeEvent('volcano', { action: 'start', minutes: 60 }, now), { ok: true });
  assert.equal(store.syncVolcanoCycle(now).state.phase, 'battle');
  assert.deepEqual(store.changeEvent('volcano', { action: 'end' }, now + 10 * MIN), { ok: true });
  const done = store.syncVolcanoCycle(now + 10 * MIN);
  assert.deepEqual([done.state.phase, done.state.battleEndsAt], ['peace', now + 10 * MIN]);
  assert.ok(done.announcement);

  assert.deepEqual(store.changeEvent('caves', { action: 'start', minutes: 30 }, now), { ok: true });
  assert.deepEqual(store.settleCaveWorld(now).events.map((e) => e.type), ['start']);
  assert.deepEqual(store.changeEvent('caves', { action: 'end' }, now + 10 * MIN), { ok: true });
  assert.deepEqual(store.settleCaveWorld(now + 10 * MIN).events.map((e) => e.type), ['result']);

  assert.deepEqual(store.changeEvent('fire_rain', { action: 'start', minutes: 30 }, now), { ok: true });
  assert.equal(store.settleFireRainWorld(now), true);
  assert.ok(store.fireRain.chunks.length > 0);
  assert.deepEqual(store.changeEvent('fire_rain', { action: 'end' }, now + 10 * MIN), { ok: true });
  store.settleFireRainWorld(now + 10 * MIN);
  assert.equal(store.fireRain.chunks.length, 0);

  store.flushSync();
  assert.deepEqual(open().eventPlan, store.eventPlan);
});

test('Abgeschaltete Events lassen sich nicht ändern', () => {
  const store = new PersistentWorldStore(new FileWorldPersistence(join(mkdtempSync(join(tmpdir(), 'ash-')), 'w.json')));
  process.env.FIRE_RAIN = 'off';
  try {
    assert.deepEqual(store.changeEvent('fire_rain', { action: 'start', minutes: 30 }, T0), { ok: false, code: 'event_off' });
  } finally {
    delete process.env.FIRE_RAIN;
  }
});
