import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_MODELS } from '../src/villageModels.ts';

test('Wohnhaus, Holzfäller und Steinbruch: je sechs Stufen mit vorhandener Datei, werden nicht kleiner', () => {
  assert.deepEqual(Object.keys(SITE_MODELS).sort(), ['hut', 'lumber', 'quarry']);
  for (const list of Object.values(SITE_MODELS)) {
    assert.equal(list.length, 6);
    for (let i = 0; i < 6; i++) {
      assert.ok(existsSync(join(import.meta.dirname, '..', 'public', list[i].file)), list[i].file);
      if (i > 0) assert.ok(list[i].scale >= list[i - 1].scale);
    }
  }
});
