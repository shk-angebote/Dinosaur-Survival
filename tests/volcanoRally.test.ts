import test from 'node:test';
import assert from 'node:assert/strict';
import { fortressOutcomes, rallyReservation } from '../src/server/rallyTroops.ts';
import { volcanoRallyTarget } from '../src/server/volcanoRally.ts';

test('Nach dem Vulkan-Kampf bindet die Rally nur noch Zuspätkommende', () => {
  const p = (playerId: string, over = {}) => ({ playerId, reserved: true, claimed: false, joinedAt: 0, troops: { slinger: 5, rider: 0, clubber: 0 }, ...over });
  const rally = { volcanoBooked: true, gatherEndsAt: 1000, participants: [p('a'), p('late', { travelMs: 5000 })] } as any;
  assert.equal(rallyReservation([rally], 'a').troops.slinger, 0);
  assert.equal(rallyReservation([rally], 'late').troops.slinger, 5);
});

test('Der Rallye-Bericht an Vulkan, Nest und Höhle nennt die Verluste so, wie der Server sie bucht', () => {
  const p = (playerId: string) => ({ playerId, troops: { slinger: 100, rider: 0, clubber: 40 } });
  const after = (won: boolean) => fortressOutcomes([p('a'), p('b')] as any, { won, attackerLost: { a: { slinger: 40, clubman: 20, dinorider: 0 } } });
  const only = (slinger: number, clubber: number) => ({ slinger, rider: 0, clubber });
  const loot = { meat: 0, wood: 0, stone: 0, fur: 0 };
  assert.deepEqual(after(true).a, { surviving: only(60, 20), wounded: only(40, 20), dead: only(0, 0), loot }, 'Sieger haben nur Verletzte');
  assert.deepEqual(after(false).a, { surviving: only(60, 20), wounded: only(38, 19), dead: only(2, 1), loot }, 'bei Verlierern fallen 5 %');
  assert.deepEqual(after(false).b.surviving, only(100, 40), 'jeder sieht nur seine eigenen Verluste');
  assert.deepEqual(fortressOutcomes([p('a')] as any, null).a.surviving, only(100, 40), 'kein Kampf, keine Verluste');
});

test('Vulkan als Rally-Ziel nur während der Schlacht; Stärke kommt vom Server', () => {
  const v = { phase: 'battle', garrisonPower: 900 } as any;
  const t = volcanoRallyTarget(v)!;
  assert.deepEqual([t.targetId, t.type, t.x, t.y, t.power], ['volcano', 'volcano', 600, 600, 900]);
  assert.equal(volcanoRallyTarget({ phase: 'peace' } as any), null);
});
