import test from 'node:test';
import assert from 'node:assert/strict';
import { calcDeployedHeroIds } from '../src/game/worldHuntAndCombat.js';

test('Helden in einer Rally gelten als unterwegs', () => {
  const state = { worldMarches: [], inRallyTroops: { r1: { kept: true, heroes: ['rexar'] }, r2: { kept: true } } };
  assert.deepEqual([...calcDeployedHeroIds(state)], ['rexar']);
});
