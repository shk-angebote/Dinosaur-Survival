import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allianceBuildingRule, checkAllianceField } from '../src/shared/worldZones.ts';
import { ALLIANCE_SKILL_MAP, computeAllianceTerritoryStats, getSkillXpRequiredForNextLevel, isSkillPrerequisiteMet } from '../src/shared/allianceConfig.ts';

const lv = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, level]) => [k, { level, xp: 0 }]));

test('Regel je Gebiet: „Totes Land“ Stufe 1 = 2. Gebiet, Stufe 2 = Kampfbereich, Vulkan nie', () => {
  assert.equal(allianceBuildingRule('start', 0), 'allowed');
  assert.equal(allianceBuildingRule('second', 0), 'needs_research');
  assert.equal(allianceBuildingRule('second', 1), 'allowed');
  assert.equal(allianceBuildingRule('battle', 1), 'needs_research');
  assert.equal(allianceBuildingRule('battle', 2), 'allowed');
  assert.equal(allianceBuildingRule('volcano', 2), 'never');
});

test('Baufeld 15×15: gesperrt, solange das Gebiet zu ist, ohne Forschung oder im Vulkan', () => {
  const START = { x: 100, y: 100 };
  const SECOND = { x: 300, y: 600 };
  const BATTLE = { x: 365, y: 600 };
  const VOLCANO = { x: 600, y: 600 };
  const code = (p: { x: number; y: number }, level: number, phase: 1 | 2 | 3) => {
    const r = checkAllianceField(p.x, p.y, level, phase, 'totem');
    return r.ok ? 'ok' : r.code;
  };
  assert.equal(code(START, 0, 1), 'ok');
  assert.equal(code(SECOND, 1, 1), 'zone_closed', 'Gebiet noch im Nebel');
  assert.equal(code(SECOND, 0, 2), 'dead_land');
  assert.equal(code(SECOND, 1, 2), 'ok');
  assert.equal(code(BATTLE, 1, 2), 'zone_closed');
  assert.equal(code(BATTLE, 1, 3), 'dead_land');
  assert.equal(code(BATTLE, 2, 3), 'ok');
  assert.equal(code(VOLCANO, 2, 3), 'volcano');
});

test('Ein Feld, das mit einer Ecke ins innere Gebiet ragt, zählt zum inneren Gebiet', () => {
  // Mittelpunkt 7 Felder vor der Grenze des 2. Gebiets (Abstand 420): Feld reicht hinein
  const r = checkAllianceField(170, 600, 0, 2, 'totem');
  assert.equal(r.ok, false);
});

test('Skills: Totes Land (2 Stufen) und Ahnen-Totems (+2 Totempfähle je Stufe)', () => {
  const dead = ALLIANCE_SKILL_MAP.territory_deadland;
  assert.equal(dead.branch, 'territory');
  assert.equal(dead.maxLevel, 2);
  assert.ok(getSkillXpRequiredForNextLevel('territory_deadland', 0) > getSkillXpRequiredForNextLevel('territory_fortress', 0));
  assert.equal(isSkillPrerequisiteMet('territory_deadland', lv({})).met, false);
  assert.equal(isSkillPrerequisiteMet('territory_deadland', lv({ territory_hq: 1 })).met, true);

  const anc = ALLIANCE_SKILL_MAP.territory_ancestors;
  assert.equal(anc.maxLevel, 5);
  assert.equal(isSkillPrerequisiteMet('territory_ancestors', lv({ territory_totems: 4 })).met, false);
  assert.equal(isSkillPrerequisiteMet('territory_ancestors', lv({ territory_totems: 5 })).met, true);

  assert.equal(computeAllianceTerritoryStats(lv({ territory_totems: 5 })).maxTotems, 15);
  const s = computeAllianceTerritoryStats(lv({ territory_totems: 5, territory_ancestors: 5, territory_deadland: 2 }));
  assert.equal(s.maxTotems, 25);
  assert.equal(s.deadLandLevel, 2);
  assert.equal(computeAllianceTerritoryStats(undefined).deadLandLevel, 0);
});
