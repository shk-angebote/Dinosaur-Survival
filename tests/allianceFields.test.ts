import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLIANCE_HQ_FIELD_SIZE, ALLIANCE_TOTEM_FIELD_SIZE, ALLIANCE_HQ2_BUILD_COST, ALLIANCE_HQ_BUILD_COST,
  ALLIANCE_HQ2_MIN_MEMBERS, ALLIANCE_HQ_MIN_MEMBERS, fieldsConnected, foreignTerritory, isTileInsideField, allianceFieldSize,
  computeAllianceTerritoryStats,
} from '../src/shared/allianceConfig.ts';
import { checkAllianceField } from '../src/shared/worldZones.ts';
import { hqMinMembers } from '../src/server/allianceTest.ts';

test('Feldgrößen: Totem 25×25, Hauptstützpunkte 35×35', () => {
  assert.equal(ALLIANCE_TOTEM_FIELD_SIZE, 25);
  assert.equal(ALLIANCE_HQ_FIELD_SIZE, 35);
  assert.equal(allianceFieldSize('hq'), 35);
  assert.equal(allianceFieldSize('hq2'), 35);
  assert.equal(allianceFieldSize('totem'), 25);
});

test('Zweites HQ: mehr Mitglieder, dreifache Kosten', () => {
  assert.equal(ALLIANCE_HQ_MIN_MEMBERS, 10);
  assert.equal(ALLIANCE_HQ2_MIN_MEMBERS, 25);
  for (const k of ['meat', 'wood', 'stone', 'fur'] as const) assert.equal(ALLIANCE_HQ2_BUILD_COST[k], ALLIANCE_HQ_BUILD_COST[k] * 3);
  assert.equal(hqMinMembers('hq', {}), 10);
  assert.equal(hqMinMembers('hq2', {}), 25);
  assert.equal(hqMinMembers('hq2', { ALLIANCE_TEST_MIN_MEMBERS: '1' }), 1);
  assert.equal(hqMinMembers('hq2', { ALLIANCE_TEST_MIN_MEMBERS: '1', NODE_ENV: 'production' }), 25);
});

test('Felder berühren sich, wenn der Abstand der Mittelpunkte höchstens die halbe Summe der Kantenlängen ist', () => {
  assert.equal(fieldsConnected(0, 0, 25, 0, 25, 25), true);
  assert.equal(fieldsConnected(0, 0, 26, 0, 25, 25), false);
  assert.equal(fieldsConnected(0, 0, 30, 0, 35, 25), true);
  assert.equal(fieldsConnected(0, 0, 31, 0, 35, 25), false);
  assert.equal(fieldsConnected(0, 0, 0, 30, 35, 25), true);
});

test('Feld enthält Kachel: 25er Feld reicht 12 Felder, 35er 17 Felder vom Mittelpunkt', () => {
  assert.equal(isTileInsideField(112, 100, 100, 100, 25), true);
  assert.equal(isTileInsideField(113, 100, 100, 100, 25), false);
  assert.equal(isTileInsideField(117, 100, 100, 100, 35), true);
  assert.equal(isTileInsideField(118, 100, 100, 100, 35), false);
});

test('Fremdes Gebiet für Siedlungen berücksichtigt die neuen Größen', () => {
  const a = { hq: { tileX: 100, tileY: 100 }, hq2: null, totems: [{ tileX: 300, tileY: 100 }] };
  // Siedlung 2×2 an x=118: HQ reicht bis 117 → frei
  assert.equal(foreignTerritory([a], () => false, 118, 100, 2), null);
  assert.equal(foreignTerritory([a], () => false, 117, 100, 2), a);
  // Totem reicht bis 312
  assert.equal(foreignTerritory([a], () => false, 312, 100, 2), a);
  assert.equal(foreignTerritory([a], () => false, 313, 100, 2), null);
  const b = { hq: null, hq2: { tileX: 500, tileY: 500 }, totems: [] };
  assert.equal(foreignTerritory([b], () => false, 517, 500, 2), b);
});

test('Hauptstützpunkt nur im Startgebiet, zweites HQ nur im 2. Gebiet', () => {
  const START = { x: 100, y: 100 };
  const SECOND = { x: 300, y: 600 };
  const BATTLE = { x: 365, y: 600 };
  const code = (k: 'hq' | 'hq2' | 'totem', p: { x: number; y: number }, level: number, phase: 1 | 2 | 3) => {
    const r = checkAllianceField(p.x, p.y, level, phase, k);
    return r.ok ? 'ok' : r.code;
  };
  assert.equal(code('hq', START, 0, 1), 'ok');
  assert.equal(code('hq', SECOND, 2, 3), 'hq_zone', 'das normale HQ nur im Startgebiet, auch mit Totes Land');
  assert.equal(code('hq2', START, 2, 3), 'hq2_zone', 'das zweite HQ nie im Startgebiet');
  assert.equal(code('hq2', SECOND, 1, 1), 'zone_closed');
  assert.equal(code('hq2', SECOND, 0, 2), 'dead_land');
  assert.equal(code('hq2', SECOND, 1, 2), 'ok');
  assert.equal(code('hq2', BATTLE, 1, 3), 'hq2_zone', 'das zweite HQ nur im 2. Gebiet, nie im Kampfbereich');
  assert.equal(code('hq2', BATTLE, 2, 3), 'hq2_zone');
  assert.equal(code('totem', START, 0, 1), 'ok');
  assert.equal(code('hq', { x: 600, y: 600 }, 2, 3), 'hq_zone');
  assert.equal(code('hq2', { x: 600, y: 600 }, 2, 3), 'volcano');
});

test('Ein 35er Feld, das ins zweite Gebiet ragt, ist kein Startgebiet mehr', () => {
  // Mitte im Startgebiet (Abstand 430), Rand reicht in das zweite Gebiet
  const r = checkAllianceField(170, 600, 0, 2, 'hq');
  assert.equal(r.ok, false);
  assert.equal(computeAllianceTerritoryStats(undefined).deadLandLevel, 0);
});

test('Gebiete verschiedener Allianzen dürfen sich nicht überlappen, nur berühren', async () => {
  const { fieldsOverlap, connectedTotems, structureFields } = await import('../src/shared/allianceConfig.ts');
  assert.equal(fieldsOverlap(0, 0, 25, 24, 0, 25), true);
  assert.equal(fieldsOverlap(0, 0, 25, 25, 0, 25), false);
  assert.equal(fieldsOverlap(0, 0, 35, 29, 0, 25), true);
  assert.equal(fieldsOverlap(0, 0, 35, 30, 0, 25), false);
  const a = { hq: { tileX: 0, tileY: 0 }, hq2: { tileX: 200, tileY: 0 }, totems: [{ tileX: 100, tileY: 0 }] };
  assert.deepEqual(structureFields(a).map((f) => f.size), [35, 35, 25]);
  // Totems, die nur über das zweite HQ hängen, fallen weg, wenn es abgebaut wird
  const totems = [
    { totemId: 'a', tileX: 28, tileY: 0 },   // am HQ (Abstand 28 ≤ 30)
    { totemId: 'b', tileX: 53, tileY: 0 },   // an Totem a (25)
    { totemId: 'c', tileX: 200, tileY: 25 }, // am zweiten HQ
    { totemId: 'd', tileX: 400, tileY: 0 },  // an nichts
  ];
  const kept = connectedTotems([{ tileX: 0, tileY: 0, size: 35 }], totems).map((t) => t.totemId);
  assert.deepEqual(kept, ['a', 'b']);
  const both = connectedTotems(structureFields({ hq: { tileX: 0, tileY: 0 }, hq2: { tileX: 200, tileY: 0 } }), totems).map((t) => t.totemId);
  assert.deepEqual(both, ['a', 'b', 'c']);
});
