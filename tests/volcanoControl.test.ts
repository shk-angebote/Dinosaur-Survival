import test from 'node:test';
import assert from 'node:assert/strict';
import { creditHold, holdStandings, takeHold, volcanoSide, volcanoWinner, type VolcanoControl } from '../src/shared/volcanoControl.ts';

const fresh = (): VolcanoControl => ({ phase: 'battle', battleEndsAt: 100_000 });
const solo = volcanoSide('u1', 'Wolfsstamm', null);
const ally = volcanoSide('u2', 'Bärenstamm', { allianceId: 'a1', tag: 'PHX', name: 'Phoenix' });

test('Allianzlose zählen selbst, Mitglieder für ihre Allianz', () => {
  assert.deepEqual(solo, { key: 'u:u1', name: 'Wolfsstamm' });
  assert.deepEqual(ally, { key: 'a:a1', name: '[PHX] Phoenix' });
  assert.equal(volcanoSide('u3', 'Dachs', { allianceId: 'a1', tag: 'PHX', name: 'Phoenix' }).key, 'a:a1');
});

test('Die Besetzungszeit wird je Seite zusammengezählt', () => {
  const v = fresh();
  takeHold(v, solo, 10_000);
  takeHold(v, ally, 40_000);
  takeHold(v, solo, 50_000);
  creditHold(v, 70_000);
  assert.deepEqual(holdStandings(v, 70_000), [
    { key: 'u:u1', name: 'Wolfsstamm', ms: 50_000 },
    { key: 'a:a1', name: '[PHX] Phoenix', ms: 10_000 },
  ]);
});

test('Die Anzeige rechnet die laufende Zeit mit, ohne den Stand zu ändern', () => {
  const v = fresh();
  takeHold(v, solo, 10_000);
  assert.equal(holdStandings(v, 25_000)[0].ms, 15_000);
  assert.equal(v.holds?.['u:u1'].ms, 0);
});

test('Nach Schlachtende zählt nichts mehr dazu', () => {
  const v = fresh();
  takeHold(v, solo, 90_000);
  creditHold(v, 500_000);
  creditHold(v, 900_000);
  assert.equal(v.holds?.['u:u1'].ms, 10_000);
});

test('Sieger ist die meiste Zeit, nicht wer zuletzt drin sitzt', () => {
  const v = fresh();
  takeHold(v, ally, 0);
  takeHold(v, solo, 80_000);
  creditHold(v, 100_000);
  assert.equal(volcanoWinner(v)?.key, 'a:a1');
});

test('Bei Gleichstand gewinnt die Seite im Vulkan; ohne Besetzung niemand', () => {
  const v = fresh();
  takeHold(v, ally, 0);
  takeHold(v, solo, 50_000);
  creditHold(v, 100_000);
  assert.equal(volcanoWinner(v)?.key, 'u:u1');
  assert.equal(volcanoWinner(fresh()), null);
});

test('Im Frieden wird nicht gezählt', () => {
  const v: VolcanoControl = { phase: 'peace', battleEndsAt: 100_000 };
  takeHold(v, solo, 10_000);
  creditHold(v, 60_000);
  assert.deepEqual(holdStandings(v, 60_000), [{ key: 'u:u1', name: 'Wolfsstamm', ms: 0 }]);
});
