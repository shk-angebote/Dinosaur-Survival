import test from 'node:test';
import assert from 'node:assert/strict';
import { rallyReservation } from '../src/server/rallyTroops.ts';
import { volcanoRallyTarget } from '../src/server/volcanoRally.ts';

test('Nach dem Vulkan-Kampf bindet die Rally nur noch Zuspätkommende', () => {
  const p = (playerId: string, over = {}) => ({ playerId, reserved: true, claimed: false, joinedAt: 0, troops: { slinger: 5, rider: 0, clubber: 0 }, ...over });
  const rally = { volcanoBooked: true, gatherEndsAt: 1000, participants: [p('a'), p('late', { travelMs: 5000 })] } as any;
  assert.equal(rallyReservation([rally], 'a').troops.slinger, 0);
  assert.equal(rallyReservation([rally], 'late').troops.slinger, 5);
});

test('Vulkan als Rally-Ziel nur während der Schlacht; Stärke kommt vom Server', () => {
  const v = { phase: 'battle', garrisonPower: 900 } as any;
  const t = volcanoRallyTarget(v)!;
  assert.deepEqual([t.targetId, t.type, t.x, t.y, t.power], ['volcano', 'volcano', 600, 600, 900]);
  assert.equal(volcanoRallyTarget({ phase: 'peace' } as any), null);
});
