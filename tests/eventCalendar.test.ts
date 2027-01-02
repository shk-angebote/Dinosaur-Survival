import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar, eventsBetween, formatCountdown, type CalendarInput } from '../src/shared/eventCalendar.ts';
import { assertTranslated } from './fixtures/caveFight.ts';

const NOW = 1_800_000_000_000;
const H = 3_600_000;
const base = (): CalendarInput => ({ nowMs: NOW, volcano: null, nextBossUnlockAt: null, nextMarketResetAt: null, dodo: null });

test('Leerer Kalender, wenn nichts bekannt ist', () => {
  assert.deepEqual(buildCalendar(base()), []);
});

test('Vulkan: Frieden zeigt den nächsten Kampf, Kampf zeigt das Ende', () => {
  const peace = buildCalendar({ ...base(), volcano: { phase: 'peace', battleEndsAt: NOW - H, nextBattleStartAt: NOW + 5 * H } });
  assert.equal(peace[0].status, 'upcoming');
  assert.equal(peace[0].at, NOW + 5 * H);
  const battle = buildCalendar({ ...base(), volcano: { phase: 'battle', battleEndsAt: NOW + 2 * H, nextBattleStartAt: NOW + 99 * H } });
  assert.equal(battle[0].status, 'live');
  assert.equal(battle[0].at, NOW + 2 * H);
});

test('Vulkan: Phase "battle" mit abgelaufenem Ende gilt nicht mehr als laufend', () => {
  const e = buildCalendar({ ...base(), volcano: { phase: 'battle', battleEndsAt: NOW - 1, nextBattleStartAt: NOW + H } });
  assert.equal(e[0].status, 'upcoming');
});

test('Termine in der Vergangenheit werden nicht gezeigt', () => {
  const e = buildCalendar({ ...base(), nextBossUnlockAt: NOW - 1, nextMarketResetAt: NOW });
  assert.deepEqual(e, []);
});

test('Dodo-Jagd: bereit, läuft, Wartezeit, kein Nest', () => {
  assert.equal(buildCalendar({ ...base(), dodo: { phase: 'ready', remainingMs: 0 } })[0].status, 'ready');
  const live = buildCalendar({ ...base(), dodo: { phase: 'active', remainingMs: 20 * 60_000 } })[0];
  assert.equal(live.status, 'live');
  assert.equal(live.at, NOW + 20 * 60_000);
  const cd = buildCalendar({ ...base(), dodo: { phase: 'cooldown', remainingMs: 30 * H } })[0];
  assert.equal(cd.status, 'upcoming');
  assert.equal(cd.at, NOW + 30 * H);
  assert.deepEqual(buildCalendar({ ...base(), dodo: { phase: 'no_nest', remainingMs: 0 } }), []);
  const planned = buildCalendar({ ...base(), dodo: { phase: 'cooldown', remainingMs: 30 * H, plannedAt: NOW + 31 * H } })[0];
  assert.equal(planned.at, NOW + 31 * H);
  assert.equal(planned.title, 'Dodo-Jagd startet');
});

test('Reihenfolge: laufend, dann bereit, dann nach Zeit', () => {
  const e = buildCalendar({
    nowMs: NOW,
    volcano: { phase: 'peace', battleEndsAt: NOW - H, nextBattleStartAt: NOW + 200 * H },
    nextBossUnlockAt: NOW + 50 * H,
    nextMarketResetAt: NOW + 3 * H,
    dodo: { phase: 'active', remainingMs: H },
  });
  assert.deepEqual(e.map((x) => x.id), ['dodo', 'market', 'boss', 'volcano']);
  const r = buildCalendar({ ...base(), dodo: { phase: 'ready', remainingMs: 0 }, nextMarketResetAt: NOW + H });
  assert.deepEqual(r.map((x) => x.id), ['dodo', 'market']);
});

test('Restzeit-Anzeige', () => {
  assert.equal(formatCountdown(0), '0:00');
  assert.equal(formatCountdown(65_000), '1:05');
  assert.equal(formatCountdown(3 * H + 12 * 60_000), '3h 12m');
  assert.equal(formatCountdown(2 * 86_400_000 + 5 * H), '2d 5h');
  assert.equal(formatCountdown(-5), '0:00');
});

test('Wochenwechsel erscheint als Termin, vergangener nicht', () => {
  const e = buildCalendar({ ...base(), nextWeekAt: NOW + 4 * H });
  assert.deepEqual(e.map((x) => [x.id, x.status, x.at]), [['week', 'upcoming', NOW + 4 * H]]);
  assert.deepEqual(buildCalendar({ ...base(), nextWeekAt: NOW }), []);
});

test('Glutregen: läuft bis zum Ende, danach steht der nächste im Kalender', () => {
  const rain = { startsAt: NOW - H / 2, endsAt: NOW + H / 2, nextStartsAt: NOW + 6 * H };
  const at = (nowMs: number) => buildCalendar({ ...base(), nowMs, fireRain: rain }).map((x) => [x.id, x.title, x.status, x.at]);
  assert.deepEqual(at(NOW), [['fire_rain', 'Glutregen läuft', 'live', rain.endsAt]]);
  assert.deepEqual(at(rain.endsAt), [['fire_rain', 'Nächster Glutregen', 'upcoming', rain.nextStartsAt]]);
  // Zeiten sind veraltet, bis der Server den neuen Regen meldet
  assert.deepEqual(at(rain.nextStartsAt), []);
});

test('Glutregen: ohne Angabe vom Server (abgeschaltet) kein Termin', () => {
  assert.deepEqual(buildCalendar({ ...base(), fireRain: null }), []);
});

test('Höhlenkampf: läuft bis zum Ende, sonst steht der nächste im Kalender', () => {
  const caves = { fight: { startsAt: NOW, endsAt: NOW + H / 2 }, nextStartsAt: NOW + 168 * H };
  const at = (nowMs: number, over: Partial<CalendarInput['caves']> = {}) =>
    buildCalendar({ ...base(), nowMs, caves: { ...caves, ...over } }).map((x) => [x.kind, x.title, x.status, x.at]);
  assert.deepEqual(at(NOW), [['caves', 'Höhlenkampf läuft', 'live', caves.fight.endsAt]]);
  assert.deepEqual(at(caves.fight.endsAt), [['caves', 'Nächster Höhlenkampf', 'upcoming', caves.nextStartsAt]], 'vorbei, der Server hat es nur noch nicht gemeldet');
  assert.deepEqual(at(NOW, { fight: null }), [['caves', 'Nächster Höhlenkampf', 'upcoming', caves.nextStartsAt]]);
  assert.deepEqual(at(NOW, { fight: null, nextStartsAt: null }), [], 'der Server kennt noch keinen Termin');
  assert.deepEqual(at(caves.nextStartsAt), [], 'veraltet, bis der Server den neuen Kampf meldet');
  for (const title of ['Höhlenkampf läuft', 'Nächster Höhlenkampf']) assertTranslated(title);
});

test('Höhlenkampf: ohne Angabe vom Server (abgeschaltet) kein Termin', () => {
  assert.deepEqual(buildCalendar({ ...base(), caves: null }), []);
});

const DAY = 24 * H;

test('Monatsblatt: wöchentliche Termine wiederholen sich, der Vulkan alle 28 Tage', () => {
  const e = eventsBetween({
    ...base(),
    volcano: { phase: 'peace', battleEndsAt: NOW - H, nextBattleStartAt: NOW + 2 * DAY },
    caves: { fight: null, nextStartsAt: NOW + DAY },
    worldBoss: { open: false, startsAt: NOW + 3 * DAY, endsAt: NOW + 3 * DAY + 32 * H },
    nextWeekAt: NOW + 5 * DAY,
  }, NOW, NOW + 31 * DAY);
  const days = (kind: string) => e.filter((x) => x.kind === kind).map((x) => Math.round((x.at - NOW) / DAY));
  assert.deepEqual(days('volcano'), [2, 30]);
  assert.deepEqual(days('caves'), [1, 8, 15, 22, 29]);
  assert.deepEqual(days('week'), [5, 12, 19, 26]);
  assert.equal(e.filter((x) => x.title === 'Weltboss beginnt').length, 4);
  assert.equal(e.filter((x) => x.title === 'Weltboss endet').length, 4);
  assert.deepEqual([...e].sort((a, b) => a.at - b.at), e);
});

test('Monatsblatt: Laufendes steht bei jetzt, nichts liegt außerhalb des Zeitraums, Tägliches fehlt', () => {
  const e = eventsBetween({
    ...base(),
    volcano: { phase: 'battle', battleEndsAt: NOW + H, nextBattleStartAt: NOW + 28 * DAY },
    worldBoss: { open: true, startsAt: NOW - 5 * H, endsAt: NOW + 27 * H },
    nextMarketResetAt: NOW + H,
    fireRain: { startsAt: NOW + H, endsAt: NOW + 2 * H, nextStartsAt: NOW + H },
  }, NOW, NOW + 7 * DAY);
  assert.equal(e[0].at, NOW);
  assert.equal(e[0].title, 'Vulkan-Kampf');
  assert.ok(e.every((x) => x.at >= NOW && x.at < NOW + 7 * DAY));
  assert.ok(!e.some((x) => x.kind === 'market' || x.kind === 'fire_rain'));
  assert.equal(e.filter((x) => x.title === 'Weltboss endet')[0].at, NOW + 27 * H);
});

test('Monatsblatt: alle Titel sind in 8 Sprachen vorhanden', () => {
  for (const t of ['Vulkan-Kampf', 'Höhlenkampf', 'Weltboss beginnt', 'Weltboss endet', 'Jeden Tag: Glutregen und Marktplatz-Reset', 'An diesem Tag ist nichts geplant.', 'Demnächst', 'Woche', 'Voriger Monat', 'Nächster Monat']) assertTranslated(t);
});
