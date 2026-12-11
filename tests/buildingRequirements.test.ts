import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_ORDER, createBuildingRegistry, evaluateVillageBuildingRequirements } from '../src/game/villageBuildings.js';
import { BUILDING_RULES, MAX_LEVEL } from '../src/shared/buildingRules.ts';
import { evaluateBuildingRequirements, getBonfireSecondReq } from '../src/shared/buildingRequirements.ts';

const ids = Object.keys(BUILDING_RULES);

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('Voraussetzungen: neue Funktion liefert dasselbe wie die Browser-Version (ca. 20.000 Zustände)', () => {
  const rand = rng(12345);
  let checked = 0;
  for (let i = 0; i < 2000; i++) {
    const levels: Record<string, number> = {};
    const maxLvl = 1 + Math.floor(rand() * MAX_LEVEL);
    for (const id of ids) levels[id] = Math.floor(rand() * (maxLvl + 1));
    if (i % 5 === 0) levels.bonfire = MAX_LEVEL;
    const state = { buildings: Object.fromEntries(ids.map((id) => [id, { level: levels[id] }])) };
    const registry = createBuildingRegistry(() => state);
    for (const id of ids) {
      const oldR: any = evaluateVillageBuildingRequirements(state, id, registry);
      const newR = evaluateBuildingRequirements(levels, id);
      assert.equal(newR.isMax, oldR.isMax, `${id} isMax`);
      assert.equal(newR.targetLevel, oldR.targetLevel, `${id} targetLevel`);
      assert.equal(newR.allMet, oldR.allMet, `${id} allMet ${JSON.stringify(levels)}`);
      assert.deepEqual(
        newR.checks.map((c) => [c.buildingId, c.neededLevel, c.met]),
        oldR.checks.map((c: any) => [c.targetBuildingId, c.neededLevel, c.met]),
        `${id} checks`
      );
      checked++;
    }
  }
  assert.ok(checked >= 10_000);
});

test('Voraussetzungen: alle Gebäude der Reihenfolge sind abgedeckt, Signalfeuer-Rotation stimmt', () => {
  for (const id of BUILDING_ORDER) assert.ok(id in BUILDING_RULES, id);
  assert.equal(getBonfireSecondReq(1).buildingId, 'hunter');
  assert.equal(getBonfireSecondReq(4).buildingId, 'workshop');
  assert.equal(getBonfireSecondReq(5).buildingId, 'hunter');
});

test('Voraussetzungen: Beispiele', () => {
  const lv = (o: Record<string, number>) => ({ bonfire: 1, hut: 1, ...o });
  assert.equal(evaluateBuildingRequirements(lv({ bonfire: 0 }), 'bonfire').allMet, true);
  assert.equal(evaluateBuildingRequirements(lv({}), 'bonfire').allMet, false); // Jagdhütte fehlt
  assert.equal(evaluateBuildingRequirements(lv({ hunter: 1 }), 'bonfire').allMet, true);
  assert.equal(evaluateBuildingRequirements(lv({ hut: MAX_LEVEL }), 'hut').isMax, true);
});
