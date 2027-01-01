import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookVolcanoLoot } from '../src/server/economyVolcano.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = 1_800_000_000_000;
const UID = 'guest_vulkan1';
const blob = (bones = 1) => ({
  resources: { meat: 100, wood: 100, stone: 50, fur: 20 },
  ember: 80, morale: 100,
  pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: 2, workers: 0 }, hut: { level: 2, workers: 0 } },
  completedTechs: [], fireMode: 'normal', economyInputs: structuredClone(NEUTRAL_INPUTS),
  inventory: { goldenBones: bones },
});
const sync = (ledger: EconomyLedgerDTO | undefined, state: unknown, at: number): any =>
  reconcileEconomy(ledger, state, [], UID, at, { authoritative: true, claimsClosed: true });

test('Vulkan-Beute: die Anzeige nennt genau das, was gebucht wird', () => {
  const ledger = sync(undefined, blob(), T0).ledger;
  assert.deepEqual(bookVolcanoLoot(ledger, 'volc_1', T0), { resources: { meat: 350, wood: 350, stone: 350 }, items: { goldenBones: 3, heroXp: 450 } });
});

test('Vulkan-Beute geht nicht verloren, wenn der Browser beim Abgleich noch nichts von ihr weiß', () => {
  const ledger = sync(undefined, blob(), T0).ledger;
  bookVolcanoLoot(ledger, 'volc_1', T0 + 500);
  const r = sync(ledger, blob(), T0 + 1000);
  assert.equal(r.ledger.inventory.goldenBones, 4);
  assert.equal(r.ledger.inventory.heroXp, 450);
  assert.ok(r.ledger.resources.meat >= 449, String(r.ledger.resources.meat));
  assert.equal(r.response.giftsDelivered.length, 1);
  const again = sync(r.ledger, { ...blob(4), resources: { ...r.ledger.resources }, inventory: { goldenBones: 4, heroXp: 450 } }, T0 + 2000);
  assert.equal(again.ledger.inventory.goldenBones, 4);
  assert.equal(again.response.giftsDelivered, undefined);
});

test('dieselbe Schlacht zahlt nur einmal, zwei Schlachten zahlen zweimal', () => {
  const ledger = sync(undefined, blob(), T0).ledger;
  bookVolcanoLoot(ledger, 'volc_1', T0);
  bookVolcanoLoot(ledger, 'volc_1', T0);
  bookVolcanoLoot(ledger, 'volc_2', T0);
  assert.equal(sync(ledger, blob(), T0 + 1000).ledger.inventory.goldenBones, 7);
});

test('die wartende Beute übersteht einen Neustart, auch das Kennzeichen für Rallyes', () => {
  const ledger = sync(undefined, blob(), T0).ledger;
  bookVolcanoLoot(ledger, 'rally_1', T0, true);
  const loaded = sanitizeLedger(JSON.parse(JSON.stringify(ledger)))!;
  const r = sync(loaded, blob(), T0 + 1000);
  assert.equal(r.ledger.inventory.goldenBones, 4);
  assert.equal(r.response.giftsDelivered[0].quiet, true);
});
