import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLIANCE_EP_CAP,
  ALLIANCE_LEVEL_EP,
  ALLIANCE_MAX_LEVEL,
  addAllianceEp,
  allianceLevelBonuses,
  allianceLevelForEp,
  allianceLevelProgress,
  applyAllianceLevel,
  epForEvent,
  startEpForExistingAlliance,
} from '../src/shared/allianceLevel.ts';
import { ALLIANCE_WAREHOUSE_BASE_CAPACITY, computeAllianceTerritoryStats } from '../src/shared/allianceConfig.ts';

test('Allianz-Level: die Tabelle hat 10 Stufen und steigt streng an', () => {
  assert.equal(ALLIANCE_LEVEL_EP.length, ALLIANCE_MAX_LEVEL);
  assert.equal(ALLIANCE_LEVEL_EP[0], 0);
  for (let i = 1; i < ALLIANCE_LEVEL_EP.length; i++) assert.ok(ALLIANCE_LEVEL_EP[i] > ALLIANCE_LEVEL_EP[i - 1]);
});

test('Allianz-Level: genau an der Grenze steigt das Level, eine EP davor noch nicht', () => {
  assert.equal(allianceLevelForEp(0), 1);
  assert.equal(allianceLevelForEp(1_999), 1);
  assert.equal(allianceLevelForEp(2_000), 2);
  assert.equal(allianceLevelForEp(249_999), 9);
  assert.equal(allianceLevelForEp(250_000), 10);
  assert.equal(allianceLevelForEp(99_999_999), 10);
});

test('Allianz-Level: ungültige EP zählen als 0', () => {
  for (const bad of [-5, NaN, Infinity, 'abc', null, undefined, {}]) assert.equal(allianceLevelForEp(bad), 1);
});

test('Allianz-Level: Fortschritt bis zum nächsten Level', () => {
  const p = allianceLevelProgress(4_000); // Level 2 geht von 2.000 bis 6.000
  assert.equal(p.level, 2);
  assert.equal(p.epIntoLevel, 2_000);
  assert.equal(p.epForLevel, 4_000);
  assert.equal(p.ratio, 0.5);
  assert.equal(p.maxed, false);
});

test('Allianz-Level: Höchstlevel hat vollen Balken und keinen nächsten Schritt', () => {
  const p = allianceLevelProgress(300_000);
  assert.deepEqual({ level: p.level, ratio: p.ratio, maxed: p.maxed, epForLevel: p.epForLevel }, { level: 10, ratio: 1, maxed: true, epForLevel: 0 });
});

test('Allianz-EP: Ereignisse werden gedeckelt und ungültige Mengen ergeben nichts', () => {
  assert.equal(epForEvent('structure', 1), 1_500);
  assert.equal(epForEvent('structure', 99), 3_000); // Obergrenze je Ereignis
  assert.equal(epForEvent('donation', 35), 35);
  assert.equal(epForEvent('donation', 999_999), 25_000);
  assert.equal(epForEvent('boss', -3), 0);
  assert.equal(epForEvent('boss', NaN), 0);
  assert.equal(epForEvent('unbekannt' as never, 5), 0);
});

test('Allianz-EP: Gutschrift addiert, geht nie unter 0 und nie über die Obergrenze', () => {
  assert.equal(addAllianceEp(100, 50), 150);
  assert.equal(addAllianceEp(100, -50), 100);
  assert.equal(addAllianceEp('x', 50), 50);
  assert.equal(addAllianceEp(ALLIANCE_EP_CAP - 10, 1_000_000), ALLIANCE_EP_CAP);
});

test('Level-Boni: Level 1 gibt nichts, Level 10 gibt die Höchstwerte', () => {
  assert.deepEqual(allianceLevelBonuses(1), { memberSlots: 0, warehouseCapacityPct: 0, extraTotems: 0, territoryRadius: 0, memberBonusPct: 0 });
  assert.deepEqual(allianceLevelBonuses(10), { memberSlots: 18, warehouseCapacityPct: 45, extraTotems: 3, territoryRadius: 9, memberBonusPct: 9 });
  assert.deepEqual(allianceLevelBonuses(99), allianceLevelBonuses(10));
  assert.deepEqual(allianceLevelBonuses(-3), allianceLevelBonuses(1));
});

test('Level-Boni: zusätzliche Totems kommen bei Level 4, 7 und 10', () => {
  const totems = Array.from({ length: 10 }, (_, i) => allianceLevelBonuses(i + 1).extraTotems);
  assert.deepEqual(totems, [0, 0, 0, 1, 1, 1, 2, 2, 2, 3]);
});

test('Level auf Forschungswerte legen: addiert, ohne die Eingabe zu verändern', () => {
  const base = computeAllianceTerritoryStats({ territory_capacity: { level: 2, xp: 0 }, territory_totems: { level: 1, xp: 0 } });
  const copy = structuredClone(base);
  const out = applyAllianceLevel(base, 4, ALLIANCE_WAREHOUSE_BASE_CAPACITY);
  assert.deepEqual(base, copy);
  assert.equal(out.memberLimit, base.memberLimit + 6);
  assert.equal(out.warehouseCapacity, base.warehouseCapacity + 1_500); // +15 % von 10.000
  assert.equal(out.maxTotems, base.maxTotems + 1);
  assert.equal(out.territoryRadius, base.territoryRadius + 3);
  assert.equal(out.woodStoneBonusPct, base.woodStoneBonusPct + 3);
  assert.equal(out.healingBonusPct, base.healingBonusPct + 3);
  assert.equal(out.defenseBonusPct, base.defenseBonusPct); // andere Werte bleiben gleich
});

test('Level auf Forschungswerte legen: ohne freigeschaltete Totems gibt es auch keine Zusatz-Totems', () => {
  const base = computeAllianceTerritoryStats({});
  assert.equal(base.totemUnlocked, false);
  assert.equal(applyAllianceLevel(base, 10, ALLIANCE_WAREHOUSE_BASE_CAPACITY).maxTotems, base.maxTotems);
});

test('Start-EP bestehender Allianzen: aus Spenden, Forschung und Mitgliedern, aber unter Level 6', () => {
  assert.equal(startEpForExistingAlliance({ totalDonated: 0, totalSkillLevels: 0, memberCount: 0 }), 0);
  assert.equal(startEpForExistingAlliance({ totalDonated: 1_000, totalSkillLevels: 5, memberCount: 4 }), 900 + 1_000 + 200);
  const huge = startEpForExistingAlliance({ totalDonated: 99_999_999, totalSkillLevels: 500, memberCount: 100 });
  assert.equal(allianceLevelForEp(huge), 5);
  assert.equal(startEpForExistingAlliance({ totalDonated: -5, totalSkillLevels: NaN, memberCount: 'x' }), 0);
});
