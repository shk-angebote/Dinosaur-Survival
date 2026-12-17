import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyVillageOverride, TEST_LEVELS } from '../src/villageTestMode.ts';

const base = () => ({
  ember: 55,
  overheat: false,
  autoFeedActive: true,
  buildings: [
    { id: 'bonfire', level: 3, isBuilding: true },
    { id: 'hut', level: 2 },
    { id: 'workshop', level: 2 }
  ]
});

test('Testwerte: ohne Auswahl bleibt der Schnappschuss derselbe', () => {
  const s = base();
  assert.equal(applyVillageOverride(s, { level: null, fire: null }), s);
});

test('Testwerte: Stufe gilt nur für Gebäude mit 3D-Modell, das Original wird nicht verändert', () => {
  const s = base();
  const o = applyVillageOverride(s, { level: 20, fire: null });
  assert.equal(o.buildings[0].level, 20);
  assert.equal(o.buildings[0].isBuilding, false);
  assert.equal(o.buildings[1].level, 20);
  assert.equal(o.buildings[2].level, 2);
  assert.equal(s.buildings[0].level, 3, 'Original unverändert');
  assert.equal(o.ember, 55);
});

test('Testwerte: Feuer aus, normal, max', () => {
  const aus = applyVillageOverride(base(), { level: null, fire: 'aus' });
  assert.deepEqual([aus.autoFeedActive, aus.overheat, aus.ember <= 10], [false, false, true]);
  const normal = applyVillageOverride(base(), { level: null, fire: 'normal' });
  assert.deepEqual([normal.autoFeedActive, normal.overheat, normal.ember], [true, false, 80]);
  const max = applyVillageOverride(base(), { level: null, fire: 'max' });
  assert.deepEqual([max.autoFeedActive, max.overheat, max.ember], [true, true, 100]);
});

test('Testwerte: die sechs Stufen entsprechen den sechs Ausbau-Modellen', () => {
  assert.deepEqual(TEST_LEVELS.map((l) => Math.min(5, Math.floor(l / 5))), [0, 1, 2, 3, 4, 5]);
});
