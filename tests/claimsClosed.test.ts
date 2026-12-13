import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';

const T0 = 1_800_000_000_000;
const UID = 'guest_zu1';

function blob(meat: number, extra: Record<string, unknown> = {}) {
  return {
    resources: { meat, wood: 100, stone: 50, fur: 20 },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 2, workers: 0 }, hut: { level: 2, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    ...extra,
  };
}

test('selbst gemeldete Gutschriften werden abgelehnt: Rohstoffe, Gegenstände und Saphire', () => {
  const opts = { authoritative: true, claimsClosed: true };
  const first: any = reconcileEconomy(undefined, blob(100, { inventory: { heroXp: 1 }, sapphires: 5 }), [], UID, T0, opts);
  const cheat = blob(25_100, { inventory: { heroXp: 51 }, sapphires: 105 });
  const claims = [{ id: 'c1', reason: 'crate', amounts: { meat: 25_000 }, items: { heroXp: 50 }, sapphires: 100 }];
  const r: any = reconcileEconomy(first.ledger, cheat, claims, UID, T0 + 1000, opts);
  assert.equal(r.response.claimResults[0].status, 'rejected');
  assert.deepEqual(r.response.acknowledgedClaimIds, ['c1'], 'der Browser darf die Meldung vergessen');
  assert.ok(r.ledger.resources.meat < 101);
  assert.equal(r.ledger.inventory.heroXp, 1);
  assert.equal(r.ledger.sapphires, 5);
  assert.ok(r.response.corrections.meat <= -24_999);
  assert.equal(r.response.inventoryCorrections.heroXp, -50);
});

test('der Spielserver nimmt keine Gutschriften an', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(src, /claimsClosed: true/);
});
