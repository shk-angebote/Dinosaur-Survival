import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zoneAt, zoneOfArea, isZoneOpen, worldPhase, allianceBuildingRule } from '../src/shared/worldZones.ts';
import { firstVolcanoBattleAt } from '../src/shared/volcanoSchedule.ts';

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 5, 9, 30);

test('Vier eckige Gebiete rund um die Kartenmitte', () => {
  assert.equal(zoneAt(600, 600), 'volcano');
  assert.equal(zoneAt(600, 399.5), 'battle'); // 200,5 Felder über der Mitte
  assert.equal(zoneAt(600, 400.5), 'volcano');
  assert.equal(zoneAt(600, 299.5), 'second');
  assert.equal(zoneAt(600, 179.5), 'start');
  assert.equal(zoneAt(0, 0), 'start');
  assert.equal(zoneAt(1199, 1199), 'start');
  // Eckig: In der Ecke zählt der größere Abstand, nicht die Luftlinie
  assert.equal(zoneAt(405, 405), 'volcano');
});

test('Eine 6×6-Fläche gehört zum innersten Gebiet, das sie berührt', () => {
  assert.equal(zoneOfArea(100, 100, 6), 'start');
  assert.equal(zoneOfArea(600, 174, 6), 'start'); // Unterkante genau an der Grenze bei 180
  assert.equal(zoneOfArea(600, 175, 6), 'second');
  assert.equal(zoneOfArea(1018, 600, 6), 'second'); // Ostseite: linke Kante 418 Felder von der Mitte
  assert.equal(zoneOfArea(1020, 600, 6), 'start');
  assert.equal(zoneOfArea(597, 597, 6), 'volcano');
});

test('Welche Gebiete in welcher Phase offen sind', () => {
  assert.deepEqual(['start', 'second', 'battle', 'volcano'].map((z) => isZoneOpen(z as 'start', 1)), [true, false, false, false]);
  assert.deepEqual(['start', 'second', 'battle', 'volcano'].map((z) => isZoneOpen(z as 'start', 2)), [true, true, false, false]);
  assert.deepEqual(['start', 'second', 'battle', 'volcano'].map((z) => isZoneOpen(z as 'start', 3)), [true, true, true, true]);
});

test('Phase 2 nach zwei Wochen, Phase 3 am Tag des ersten Vulkankampfes und dauerhaft', () => {
  assert.equal(worldPhase(START, START), 1);
  assert.equal(worldPhase(START, START + 14 * DAY - 1), 1);
  assert.equal(worldPhase(START, START + 14 * DAY), 2);
  const battle = new Date(firstVolcanoBattleAt(START));
  const dayStart = Date.UTC(battle.getUTCFullYear(), battle.getUTCMonth(), battle.getUTCDate());
  assert.equal(worldPhase(START, dayStart - 1), 2);
  assert.equal(worldPhase(START, dayStart), 3);
  assert.equal(worldPhase(START, dayStart + 200 * DAY), 3);
});

test('Allianzgebäude: Startgebiet frei, 2. Gebiet nur mit „Totes Land“, weiter innen nie', () => {
  assert.equal(allianceBuildingRule('start', false), 'allowed');
  assert.equal(allianceBuildingRule('second', false), 'needs_research');
  assert.equal(allianceBuildingRule('second', true), 'allowed');
  assert.equal(allianceBuildingRule('battle', true), 'never');
  assert.equal(allianceBuildingRule('volcano', true), 'never');
});
