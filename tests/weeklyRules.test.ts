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
