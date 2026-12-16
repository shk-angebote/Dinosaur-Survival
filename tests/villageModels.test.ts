import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BONFIRE_TIER_MODELS, pickLoadedTier, resolveVillageModelsSetting } from '../src/villageModels.ts';

test('Dorf-Modelle: ohne Angabe an, gespeichertes "off" schaltet aus', () => {
  assert.deepEqual(resolveVillageModelsSetting(null, null), { enabled: true, store: null });
  assert.deepEqual(resolveVillageModelsSetting('on', null), { enabled: true, store: null });
  assert.deepEqual(resolveVillageModelsSetting('off', null), { enabled: false, store: null });
});

test('Dorf-Modelle: Adresse ?dorf=alt oder ?dorf=3d gewinnt und wird gemerkt', () => {
  assert.deepEqual(resolveVillageModelsSetting(null, 'alt'), { enabled: false, store: 'off' });
  assert.deepEqual(resolveVillageModelsSetting('off', '3d'), { enabled: true, store: 'on' });
  assert.deepEqual(resolveVillageModelsSetting('on', 'alt'), { enabled: false, store: 'off' });
  assert.deepEqual(resolveVillageModelsSetting('off', 'xyz'), { enabled: false, store: null });
});

test('Signalfeuer: sechs Stufen, je eine eigene Datei, die Festungen sind größer als der Turm', () => {
  assert.equal(BONFIRE_TIER_MODELS.length, 6);
  assert.equal(new Set(BONFIRE_TIER_MODELS.map((m) => m.file)).size, 6);
  for (let i = 1; i < 6; i++) assert.ok(BONFIRE_TIER_MODELS[i].scale >= BONFIRE_TIER_MODELS[i - 1].scale, 'wird nicht kleiner');
  for (const m of BONFIRE_TIER_MODELS) assert.ok(m.bowlFrac > 0.5 && m.bowlFrac < 1);
});

test('Signalfeuer: gewünschte Stufe wenn geladen, sonst die nächstliegende, sonst keine', () => {
  assert.equal(pickLoadedTier(3, new Set([3])), 3);
  assert.equal(pickLoadedTier(3, new Set([0, 1])), 1);
  assert.equal(pickLoadedTier(2, new Set([0, 4])), 0, 'gleich weit: die niedrigere');
  assert.equal(pickLoadedTier(5, new Set([0])), 0);
  assert.equal(pickLoadedTier(2, new Set()), null);
  assert.equal(pickLoadedTier(99, new Set([5])), 5, 'zu hohe Stufe wird begrenzt');
  assert.equal(pickLoadedTier(-3, new Set([0])), 0);
});
