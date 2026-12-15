import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zoneAt, zoneOfArea, isZoneOpen, worldPhase, allianceBuildingRule, zoneStatus, testPhaseFrom, fogHalfSize } from '../src/shared/worldZones.ts';
import { firstVolcanoBattleAt } from '../src/shared/volcanoSchedule.ts';

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 5, 9, 30);

test('Vier eckige Gebiete rund um die Kartenmitte', () => {
  assert.equal(zoneAt(600, 600), 'volcano');
  assert.equal(zoneAt(600, 399.5), 'battle'); // 200,5 Felder über der Mitte
  assert.equal(zoneAt(600, 400.5), 'volcano');
  assert.equal(zoneAt(600, 350.5), 'battle'); // Kampfbereich reicht 250 Felder weit
  assert.equal(zoneAt(600, 349.5), 'second');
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

test('Allianzgebäude: Startgebiet frei, 2. Gebiet mit „Totes Land“ 1, Kampfbereich mit 2, Vulkan nie', () => {
  assert.equal(allianceBuildingRule('start', 0), 'allowed');
  assert.equal(allianceBuildingRule('second', 0), 'needs_research');
  assert.equal(allianceBuildingRule('second', 1), 'allowed');
  assert.equal(allianceBuildingRule('battle', 1), 'needs_research');
  assert.equal(allianceBuildingRule('volcano', 2), 'never');
});

test('Stand der Gebiete: offene Gebiete und nächster Phasenwechsel', () => {
  assert.deepEqual(zoneStatus(START, START), { phase: 1, openZones: ['start'], nextPhaseAt: START + 14 * DAY, test: false });
  const second = zoneStatus(START, START + 14 * DAY);
  assert.deepEqual(second.openZones, ['start', 'second']);
  assert.equal(worldPhase(START, second.nextPhaseAt! - 1), 2);
  assert.equal(worldPhase(START, second.nextPhaseAt!), 3);
  const last = zoneStatus(START, START + 100 * DAY);
  assert.deepEqual(last.openZones, ['start', 'second', 'battle', 'volcano']);
  assert.equal(last.nextPhaseAt, null);
});

test('Testschalter WORLD_PHASE setzt die Phase, im Livebetrieb nie', () => {
  assert.equal(testPhaseFrom('2', false), 2);
  assert.equal(testPhaseFrom('3', false), 3);
  assert.equal(testPhaseFrom('2', true), null);
  assert.equal(testPhaseFrom('4', false), null);
  assert.equal(testPhaseFrom(undefined, false), null);
  assert.deepEqual(zoneStatus(START, START, 3), { phase: 3, openZones: ['start', 'second', 'battle', 'volcano'], nextPhaseAt: null, test: true });
});

test('Nebelfläche: in Phase 1 ab dem 2. Gebiet, in Phase 2 ab dem Kampfbereich, in Phase 3 keine', () => {
  assert.equal(fogHalfSize(['start']), 420);
  assert.equal(fogHalfSize(['start', 'second']), 250);
  assert.equal(fogHalfSize(['start', 'second', 'battle', 'volcano']), 0);
});
