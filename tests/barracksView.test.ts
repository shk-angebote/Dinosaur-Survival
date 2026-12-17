import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barracksTabs, upgradeSources } from '../src/game/barracksView.ts';

test('Aufwerten bietet nur niedrigere Stufen an, auf denen Soldaten stehen', () => {
  assert.deepEqual(upgradeSources({ 1: 0, 2: 7, 4: 3, 5: 812 }, 5), [{ tier: 2, count: 7 }, { tier: 4, count: 3 }]);
  assert.deepEqual(upgradeSources({ 5: 812 }, 5), []);
  assert.deepEqual(upgradeSources({}, 1), []);
});

test('Drei Reiter; „Aufwerten“ meldet, wenn es etwas zu tun gibt', () => {
  assert.deepEqual(barracksTabs(false).map((t) => t.id), ['train', 'upgrade', 'troops']);
  assert.equal(barracksTabs(false).some((t) => t.dot), false);
  assert.deepEqual(barracksTabs(true).filter((t) => t.dot).map((t) => t.id), ['upgrade']);
});
