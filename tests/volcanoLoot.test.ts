import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookVolcanoLoot } from '../src/server/economyVolcano.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const ledger = (inventory?: Record<string, number>) =>
  ({ resources: { meat: 10, wood: 20, stone: 30, fur: 40 }, inventory }) as unknown as EconomyLedgerDTO;

test('Vulkan-Sieg: der Server bucht Rohstoffe und Gegenstände selbst', () => {
  const l = ledger({ goldenBones: 1 });
  const loot = bookVolcanoLoot(l);
  assert.deepEqual(loot, { resources: { meat: 350, wood: 350, stone: 350 }, items: { goldenBones: 3, heroXp: 450 } });
  assert.deepEqual(l.resources, { meat: 360, wood: 370, stone: 380, fur: 40 });
  assert.deepEqual(l.inventory, { goldenBones: 4, heroXp: 450 });
});

test('ohne abgeglichenen Rucksack werden nur die Rohstoffe gebucht', () => {
  const l = ledger();
  assert.deepEqual(bookVolcanoLoot(l).resources, { meat: 350, wood: 350, stone: 350 });
  assert.equal(l.inventory, undefined);
});
