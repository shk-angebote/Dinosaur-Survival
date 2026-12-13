import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampMapCenter } from '../src/worldCameraBounds.ts';

test('Die Kartenmitte lässt sich bis an jeden Rand schieben, aber nicht darüber hinaus', () => {
  assert.equal(clampMapCenter(0, 1200, 200), 0);
  assert.equal(clampMapCenter(1200, 1200, 200), 1200);
  assert.equal(clampMapCenter(-50, 1200, 200), 0);
  assert.equal(clampMapCenter(1300, 1200, 200), 1200);
  assert.equal(clampMapCenter(347, 1200, 200), 347);
});

test('Passt die ganze Karte auf den Bildschirm, bleibt sie in der Mitte', () => {
  assert.equal(clampMapCenter(100, 1200, 1500), 600);
});
