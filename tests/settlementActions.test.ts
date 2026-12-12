import test from 'node:test';
import assert from 'node:assert/strict';
import { isSettlementActionAvailable } from '../src/shared/settlementActions.ts';

test('Siedlungen: nur Spähen ist möglich, Angriff und Verstärkung sind gesperrt', () => {
  assert.equal(isSettlementActionAvailable('scout'), true);
  assert.equal(isSettlementActionAvailable('attack'), false);
  assert.equal(isSettlementActionAvailable('reinforce'), false);
  assert.equal(isSettlementActionAvailable('irgendwas'), false);
});
