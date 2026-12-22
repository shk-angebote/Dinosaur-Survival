import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_MODELS } from '../src/villageModels.ts';

test('3D-Gebäude: je sechs Stufen mit vorhandener Datei, werden nicht kleiner', () => {
  assert.deepEqual(Object.keys(SITE_MODELS).sort(), ['graveyard', 'hero_cave', 'hunter', 'hut', 'infirmary', 'lumber', 'marketplace', 'quarry', 'scout', 'warehouse']);
  for (const list of Object.values(SITE_MODELS)) {
    assert.equal(list.length, 6);
    for (let i = 0; i < 6; i++) {
      assert.ok(existsSync(join(import.meta.dirname, '..', 'public', list[i].file)), list[i].file);
      if (i > 0) assert.ok(list[i].scale >= list[i - 1].scale);
    }
  }
});

test('Feuerstellen: jedes Wohnhaus hat welche innerhalb des Modells, die Arbeitsplätze keine', () => {
  for (const def of SITE_MODELS.hut) {
    assert.ok(def.firePits.length >= 1);
    for (const [x, y, z] of def.firePits) assert.ok(Math.abs(x) < 0.95 && Math.abs(z) < 0.95 && y > 0 && y < 0.5);
  }
  for (const def of [...SITE_MODELS.lumber, ...SITE_MODELS.quarry]) assert.equal(def.firePits.length, 0);
});

test('Jagdhütte: Feuerstellen in allen Stufen außer der zweiten', () => {
  assert.deepEqual(SITE_MODELS.hunter.map((d) => d.firePits.length), [1, 0, 1, 1, 2, 2]);
});

test('Heldenhöhle: ein Modell für alle Stufen, mit Feuerschale', () => {
  assert.deepEqual([...new Set(SITE_MODELS.hero_cave.map((d) => d.file))], ['assets/models/village/hero_cave.glb']);
  for (const d of SITE_MODELS.hero_cave) assert.equal(d.firePits.length, 1);
});

test('Marktplatz: ein Modell für alle Stufen, mit Feuerstelle', () => {
  assert.deepEqual([...new Set(SITE_MODELS.marketplace.map((d) => d.file))], ['assets/models/village/marketplace.glb']);
  for (const d of SITE_MODELS.marketplace) assert.equal(d.firePits.length, 2);
});

test('Friedhof: je Stufe eigene Datei mit Feuerstellen', () => {
  assert.equal(new Set(SITE_MODELS.graveyard.map((d) => d.file)).size, 6);
  assert.deepEqual(SITE_MODELS.graveyard.map((d) => d.firePits.length), [1, 1, 1, 2, 2, 1]);
});

test('Späherturm und Lagerhaus: ein Modell für alle Stufen, nur der Turm hat ein Feuer', () => {
  for (const id of ['scout', 'warehouse'] as const) {
    assert.deepEqual([...new Set(SITE_MODELS[id].map((d) => d.file))], [`assets/models/village/${id}.glb`]);
  }
  for (const d of SITE_MODELS.scout) assert.equal(d.firePits.length, 1);
  for (const d of SITE_MODELS.warehouse) assert.equal(d.firePits.length, 0);
});
