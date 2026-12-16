import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BONFIRE_BOWL_Y, BONFIRE_MODEL_SCALE, resolveVillageModelsSetting } from '../src/villageModels.ts';

test('Dorf-Modelle: ohne Angabe an, gespeichertes "off" schaltet aus', () => {
  assert.deepEqual(resolveVillageModelsSetting(null, null), { enabled: true, store: null });
  assert.deepEqual(resolveVillageModelsSetting('on', null), { enabled: true, store: null });
  assert.deepEqual(resolveVillageModelsSetting('off', null), { enabled: false, store: null });
});

test('Dorf-Modelle: Adresse ?dorf=alt oder ?dorf=3d gewinnt und wird gemerkt', () => {
  assert.deepEqual(resolveVillageModelsSetting(null, 'alt'), { enabled: false, store: 'off' });
  assert.deepEqual(resolveVillageModelsSetting('off', '3d'), { enabled: true, store: 'on' });
  assert.deepEqual(resolveVillageModelsSetting('on', 'alt'), { enabled: false, store: 'off' });
  // unbekannter Wert in der Adresse ändert nichts
  assert.deepEqual(resolveVillageModelsSetting('off', 'xyz'), { enabled: false, store: null });
});

test('Signalfeuer-Modell: Schale sitzt hoch auf dem Turm und skaliert mit dem Modell', () => {
  assert.ok(BONFIRE_MODEL_SCALE > 1 && BONFIRE_MODEL_SCALE < 2);
  assert.equal(BONFIRE_BOWL_Y, 3.45 * BONFIRE_MODEL_SCALE);
});
