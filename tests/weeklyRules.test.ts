import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEEKLY_GOALS, weekIndex, weekEndsAt, weeklyBump, weeklyView } from '../src/shared/weeklyRules.ts';

const DAY = 86_400_000;
// Montag, 21.12.2026 00:00 UTC
const MON = Date.UTC(2026, 11, 21);

test('Woche beginnt Montag 00:00 UTC', () => {
  assert.equal(new Date(weekEndsAt(weekIndex(MON + 3 * DAY))).getUTCDay(), 1);
  assert.equal(weekIndex(MON), weekIndex(MON + 6 * DAY + 86_399_999));
  assert.equal(weekIndex(MON + 7 * DAY), weekIndex(MON) + 1);
  assert.equal(weekIndex(MON - 1), weekIndex(MON) - 1);
  assert.equal(weekEndsAt(weekIndex(MON)), MON + 7 * DAY);
});

test('Zähler zählt hoch und gehört zur Woche', () => {
  let w = weeklyBump(undefined, 'hunts', 1, MON + DAY);
  w = weeklyBump(w, 'hunts', 2, MON + 2 * DAY);
  assert.equal(w.counts.hunts, 3);
  assert.equal(w.week, weekIndex(MON));
});

test('Neue Woche setzt die Zähler zurück', () => {
  let w = weeklyBump(undefined, 'hunts', 5, MON);
  w = weeklyBump(w, 'gathers', 1, MON + 8 * DAY);
  assert.deepEqual(w.counts, { gathers: 1 });
  assert.equal(w.week, weekIndex(MON) + 1);
});

test('Ungültige Mengen und unbekannte Ziele werden ignoriert', () => {
  const base = weeklyBump(undefined, 'hunts', 1, MON);
  assert.equal(weeklyBump(base, 'hunts', 0, MON).counts.hunts, 1);
  assert.equal(weeklyBump(base, 'hunts', -3, MON).counts.hunts, 1);
  assert.equal(weeklyBump(base, 'hunts', NaN, MON).counts.hunts, 1);
  assert.equal(weeklyBump(base, 'cheat', 99, MON).counts.cheat, undefined);
});

test('Zähler hat eine Obergrenze', () => {
  const w = weeklyBump(undefined, 'troops', 99_999_999, MON);
  assert.ok(w.counts.troops <= 1_000_000);
});

test('Ansicht: Fortschritt auf das Ziel begrenzt, Punkte aus erledigten Zielen', () => {
  const g = WEEKLY_GOALS[0];
  let w = weeklyBump(undefined, g.id, g.target * 3, MON);
  const v = weeklyView(w, MON + DAY);
  const first = v.goals.find((x) => x.id === g.id)!;
  assert.equal(first.progress, g.target);
  assert.equal(first.done, true);
  assert.equal(v.points, 1);
  assert.equal(v.goals.length, WEEKLY_GOALS.length);
  assert.equal(v.endsAt, MON + 7 * DAY);
});

test('Ansicht ohne Daten oder aus alter Woche ist leer', () => {
  assert.equal(weeklyView(undefined, MON).points, 0);
  const old = weeklyBump(undefined, WEEKLY_GOALS[0].id, 999, MON);
  const v = weeklyView(old, MON + 8 * DAY);
  assert.equal(v.points, 0);
  assert.ok(v.goals.every((x) => x.progress === 0));
});

import { WEEKLY_TIERS, weeklyReward, weeklyClaim } from '../src/shared/weeklyRules.ts';

const HOURLY = { meat: 1000, wood: 4000, stone: 0, fur: 100 };

test('Belohnung: Minuten der Stundenproduktion, mindestens der Festwert', () => {
  const t1 = weeklyReward(0, HOURLY, 0)!;
  assert.deepEqual(t1.resources, { meat: 1500, wood: 2000, stone: 1500, fur: 1500 });
  assert.equal(t1.sapphires, 0);
  const t3 = weeklyReward(2, HOURLY, 0)!;
  assert.deepEqual(t3.resources, { meat: 5000, wood: 8000, stone: 5000, fur: 5000 });
  assert.equal(t3.sapphires, 40);
  assert.deepEqual(t3.items, { goldenBones: 2, vipToken500: 1, march_boost_50: 1 });
  const kinds = new Set([0, 1, 2, 3, 4].map((w) => Object.keys(weeklyReward(1, HOURLY, w)!.items).join()));
  assert.equal(kinds.size, 5, 'der Beschleuniger wechselt jede Woche');
});

test('Belohnung: Saphire 20/40, Knochen nur in Stufe 3, Punkte 2/4/6', () => {
  assert.deepEqual(WEEKLY_TIERS.map((t) => t.points), [2, 4, 6]);
  assert.deepEqual(WEEKLY_TIERS.map((t) => t.sapphires), [0, 20, 40]);
  assert.deepEqual(WEEKLY_TIERS.map((t) => t.goldenBones), [0, 0, 2]);
});

test('Belohnung: unsinnige Produktion wird begrenzt, ungültige Stufe gibt nichts', () => {
  const huge = weeklyReward(0, { meat: 1e12, wood: NaN, stone: -5, fur: Infinity }, 0)!;
  assert.ok(huge.resources.meat <= 200_000);
  assert.equal(huge.resources.wood, 1500);
  assert.equal(huge.resources.stone, 1500);
  assert.ok(Number.isFinite(huge.resources.fur));
  assert.equal(weeklyReward(3, HOURLY, 0), null);
  assert.equal(weeklyReward(-1, HOURLY, 0), null);
  assert.equal(weeklyReward(0.5, HOURLY, 0), null);
});

function pointsState(points: number) {
  let w = undefined as ReturnType<typeof weeklyBump> | undefined;
  for (const g of WEEKLY_GOALS.slice(0, points)) w = weeklyBump(w, g.id, g.target, MON);
  return w;
}

test('Abholen: nur mit genug Punkten, nur einmal pro Stufe, nur in dieser Woche', () => {
  const none = weeklyClaim(pointsState(1), 0, MON + DAY);
  assert.equal(none.ok, false);
  const ok = weeklyClaim(pointsState(2), 0, MON + DAY);
  assert.equal(ok.ok, true);
  const again = weeklyClaim(ok.ok ? ok.state : undefined, 0, MON + 2 * DAY);
  assert.equal(again.ok, false);
  assert.equal(weeklyClaim(ok.ok ? ok.state : undefined, 1, MON + DAY).ok, false, 'Stufe 2 braucht 4 Punkte');
  assert.equal(weeklyClaim(pointsState(6), 2, MON + DAY).ok, true);
  assert.equal(weeklyClaim(pointsState(2), 0, MON + 8 * DAY).ok, false, 'Nächste Woche zählt der alte Stand nicht');
  assert.equal(weeklyClaim(pointsState(6), 7, MON + DAY).ok, false);
});

test('Abgeholte Stufe bleibt innerhalb der Woche erhalten, neue Woche setzt sie zurück', () => {
  const c = weeklyClaim(pointsState(2), 0, MON + DAY);
  assert.ok(c.ok);
  const st = c.ok ? c.state : undefined;
  const after = weeklyBump(st, 'hunts', 1, MON + 2 * DAY);
  assert.deepEqual(after.claimed, [0]);
  const next = weeklyBump(st, 'hunts', 1, MON + 8 * DAY);
  assert.equal(next.claimed, undefined);
  const v = weeklyView(after, MON + 3 * DAY, HOURLY);
  assert.equal(v.tiers[0].claimed, true);
  assert.equal(v.tiers[1].unlocked, false);
  assert.equal(v.tiers[0].reward.resources.wood, 2000);
});
