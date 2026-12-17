import test from 'node:test';
import assert from 'node:assert/strict';
import { TROOP_TIER_LEVELS, getMaxUnlockedTroopTier } from '../src/shared/troopRules.ts';

test('8 Truppenstufen über 25 Kasernenstufen, Stufe 8 erst auf 25', () => {
  assert.deepEqual([...TROOP_TIER_LEVELS], [1, 4, 8, 11, 15, 18, 22, 25]);
  TROOP_TIER_LEVELS.forEach((lvl, i) => {
    assert.equal(getMaxUnlockedTroopTier(lvl), i + 1);
    if (i > 0) assert.equal(getMaxUnlockedTroopTier(lvl - 1), i);
  });
  assert.equal(getMaxUnlockedTroopTier(0), 1);
  assert.equal(getMaxUnlockedTroopTier(24), 7);
});
