import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riseAt } from '../src/villageFire.ts';

test('Funken und Flammen steigen auf, verlöschen oben und beginnen von vorn', () => {
  const at = (u: number) => riseAt(u * 2, 3, 10, 2);
  assert.equal(at(0).u, 0.3);
  assert.ok(at(0.5).y > at(0.2).y, 'steigt');
  assert.ok(riseAt(1.4 - 0.001, 3, 10, 2).alpha < 0.05, 'oben verloschen');
  assert.ok(riseAt(1.4 + 0.001, 3, 10, 2).alpha < 0.05, 'neu geboren, noch unsichtbar');
  assert.ok(at(0).alpha > 0.5);
  for (let i = 0; i < 40; i++) {
    const p = riseAt(12.3, i, 40, 3);
    assert.ok(p.u >= 0 && p.u < 1 && p.alpha >= 0 && p.alpha <= 1);
  }
});
