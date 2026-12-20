import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DODO_NEST_MAX_LEVEL,
  DODO_NEST_BUILD_COST,
  dodoNestUpgradeCost,
  checkDodoNestPlacement,
  applyNestUpgrade,
} from '../src/shared/dodoNest.ts';
import { ALLIANCE_TOTEM_FIELD_SIZE, ALLIANCE_HQ_FIELD_SIZE } from '../src/shared/allianceConfig.ts';

const HQ = { tileX: 100, tileY: 100 };
const base = () => ({ hq: HQ, hq2: null, totems: [] as Array<{ tileX: number; tileY: number }>, nest: null, construction: null });
// HQ-Feld 35x35: halbe Kante 17 -> x von 83 bis 117

test('Nest im HQ-Feld: erlaubt, auch genau am Rand', () => {
  assert.deepEqual(checkDodoNestPlacement(base(), 110, 100), { ok: true });
  assert.deepEqual(checkDodoNestPlacement(base(), 117, 100), { ok: true });
});

test('Nest knapp außerhalb des Allianzgebiets: abgelehnt', () => {
  const r = checkDodoNestPlacement(base(), 118, 100);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.code, 'outside_territory');
});

test('Nest ohne Hauptstützpunkt: abgelehnt', () => {
  const r = checkDodoNestPlacement({ ...base(), hq: null }, 100, 100);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.code, 'no_hq');
});

test('Nur ein Nest je Allianz und nicht während einer Baustelle', () => {
  const built = checkDodoNestPlacement({ ...base(), nest: { tileX: 90, tileY: 90 } }, 110, 100);
  assert.equal(built.ok === false && built.code, 'already_built');
  const busy = checkDodoNestPlacement({ ...base(), construction: {} }, 110, 100);
  assert.equal(busy.ok === false && busy.code, 'construction_busy');
});

test('Aktives Totem erweitert das Gebiet, inaktives nicht', () => {
  // Totem-Feld 25x25 (halbe Kante 12), grenzt direkt an das HQ-Feld: Mitte 117+1+12 = 130
  const active = { tileX: 130, tileY: 100 };
  assert.equal(checkDodoNestPlacement({ ...base(), totems: [active] }, 140, 100).ok, true);
  // weit weg vom HQ: hängt nicht an, gilt als inaktiv
  const far = { tileX: 300, tileY: 100 };
  const r = checkDodoNestPlacement({ ...base(), totems: [far] }, 300, 105);
  assert.equal(r.ok === false && r.code, 'outside_territory');
});

test('Mindestabstand 3 Kacheln zu eigenen Bauwerken', () => {
  const r = checkDodoNestPlacement(base(), 102, 101);
  assert.equal(r.ok === false && r.code, 'too_close');
  assert.equal(checkDodoNestPlacement(base(), 103, 100).ok, true);
});

test('Ausbaukosten steigen mit der Stufe, ab Maximum keine', () => {
  assert.equal(DODO_NEST_MAX_LEVEL, 5);
  const c1 = dodoNestUpgradeCost(1)!;
  const c4 = dodoNestUpgradeCost(4)!;
  assert.ok(c4.wood > c1.wood);
  assert.equal(dodoNestUpgradeCost(5), null);
  assert.ok(DODO_NEST_BUILD_COST.wood > 0);
  assert.equal(ALLIANCE_TOTEM_FIELD_SIZE, 25);
  assert.equal(ALLIANCE_HQ_FIELD_SIZE, 35);
});

test('Ausbau bucht Lager ab und hebt die Stufe', () => {
  const cost = dodoNestUpgradeCost(1)!;
  const a: any = { warehouse: { meat: 9999, wood: 9999, stone: 9999, fur: 9999 }, nest: { level: 1 } };
  const r = applyNestUpgrade(a);
  assert.equal(r.ok, true);
  assert.equal(a.nest.level, 2);
  assert.equal(a.warehouse.wood, 9999 - cost.wood);
});

test('Ausbau ohne genug Lager oder über Maximum: abgelehnt, nichts verändert', () => {
  const poor: any = { warehouse: { meat: 0, wood: 0, stone: 0, fur: 0 }, nest: { level: 1 } };
  const r1 = applyNestUpgrade(poor);
  assert.equal(r1.ok === false && r1.code, 'no_resources');
  assert.equal(poor.nest.level, 1);
  const max: any = { warehouse: { meat: 99999, wood: 99999, stone: 99999, fur: 99999 }, nest: { level: 5 } };
  const r2 = applyNestUpgrade(max);
  assert.equal(r2.ok === false && r2.code, 'max_level');
  assert.equal(max.warehouse.wood, 99999);
  const none: any = { warehouse: { meat: 1, wood: 1, stone: 1, fur: 1 }, nest: null };
  assert.equal(applyNestUpgrade(none).ok === false && (applyNestUpgrade(none) as any).code, 'no_nest');
});
