import test from 'node:test';
import assert from 'node:assert/strict';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';
import { WORLD_RALLY_TARGETS } from '../src/shared/rallyEngine.ts';
import { isSettlementActionAvailable, isSettlementRallyTarget } from '../src/shared/settlementActions.ts';

const buildSettlementRallyTarget = (BrowserModule as any).buildSettlementRallyTarget;

test('Siedlungen: nur Spähen ist möglich, Angriff und Verstärkung sind gesperrt', () => {
  assert.equal(isSettlementActionAvailable('scout'), false, 'Spähen läuft über den Server');
  assert.equal(isSettlementActionAvailable('attack'), false);
  assert.equal(isSettlementActionAvailable('reinforce'), false);
  assert.equal(isSettlementActionAvailable('irgendwas'), false);
});

test('Rallyes: Siedlungen sind als Ziel erkennbar, Dino-Ziele bleiben erlaubt', () => {
  const player = buildSettlementRallyTarget({ uid: 'abc', tileX: 1, tileY: 2, bonfireLevel: 3, power: 500, playerName: 'X' });
  assert.equal(isSettlementRallyTarget(player), true);
  assert.equal(isSettlementRallyTarget({ targetId: 'anders', icon: 'settlement' }), true);
  assert.equal(isSettlementRallyTarget({ targetId: 'settlement_abc', icon: 'dino' }), true);
  for (const t of WORLD_RALLY_TARGETS) assert.equal(isSettlementRallyTarget(t), false, t.targetId);
  assert.equal(isSettlementRallyTarget(undefined), false);
});
