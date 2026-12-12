import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { awayTotal, queueCasualties, takeFromAway } from '../src/server/economyTroops.ts';
import { awayTroops } from '../src/server/economyGather.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_cas1';

const blob = (slinger: Record<number, number>) => ({
  resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
  ember: 80, morale: 100,
  pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: 5, workers: 0 } },
  economyInputs: structuredClone(NEUTRAL_INPUTS),
  sapphires: 0, inventory: {}, vipPoints: 0,
  troopTiers: { slinger, clubman: {}, dinorider: {} },
});
function sync(ledger: any, slinger: Record<number, number>, now = T0): any {
  const r: any = reconcileEconomy(ledger, blob(slinger), [], UID, now, { authoritative: true });
  assert.ok(r.ok);
  return r;
}
const start = () => sync(undefined, { 1: 30, 2: 20 }).ledger;
const loss = (n: number, id = 'b1') => ({ id, mode: 'capacity' as const, troops: { slinger: n, clubman: 0, dinorider: 0 } });
const total = (m: Record<number, number>) => Object.values(m).reduce((a, b) => a + b, 0);

test('Verlust: beim Abgleich niedrigste Stufe zuerst abgezogen und einmal gemeldet', () => {
  const l = start();
  queueCasualties(l, loss(35));
  assert.equal(total(l.troops.tiers.slinger), 50);
  const r = sync(l, { 1: 30, 2: 20 }, T0 + 10_000);
  assert.deepEqual([r.ledger.troops.tiers.slinger[1], r.ledger.troops.tiers.slinger[2]], [0, 15]);
  const ev = r.ledger.troops.justCasualties;
  assert.equal(ev.length, 1);
  assert.equal(ev[0].troops.slinger, 35);
  assert.deepEqual([ev[0].byTier.slinger[1], ev[0].byTier.slinger[2]], [30, 5]);
  assert.equal(ev[0].mode, 'capacity');
  // Browser hat abgezogen: keine Korrektur, keine zweite Meldung
  const again = sync(r.ledger, { 2: 15 }, T0 + 20_000);
  assert.equal(total(again.ledger.troops.tiers.slinger), 15);
  assert.equal(again.ledger.troops.justCasualties?.length ?? 0, 0);
  assert.equal(again.ledger.troops.casualties.slinger[1], 30);
});

test('Verlust: wer nicht abzieht, bekommt die Truppen nicht zurück', () => {
  const l = start();
  queueCasualties(l, loss(20));
  const r = sync(l, { 1: 30, 2: 20 }, T0 + 10_000);
  const cheat = sync(r.ledger, { 1: 30, 2: 20 }, T0 + 20_000);
  assert.equal(total(cheat.ledger.troops.tiers.slinger), 30);
});

test('Verlust: heilbar (Verwundete zuerst), nicht mehr als vorhanden, bis dahin nicht einsetzbar', () => {
  const l = start();
  queueCasualties(l, loss(999));
  assert.equal(awayTroops(l).slinger, 999);
  const r = sync(l, { 1: 30, 2: 20 }, T0 + 10_000);
  assert.equal(total(r.ledger.troops.tiers.slinger), 0);
  assert.equal(r.ledger.troops.justCasualties[0].troops.slinger, 50);
  assert.equal(awayTotal(r.ledger.troops, 'slinger'), 50);
  assert.equal(total(takeFromAway(r.ledger.troops, 'slinger', 40)), 40);
  assert.equal(awayTotal(r.ledger.troops, 'slinger'), 10);
});

test('Verlust: übersteht Speichern und Laden, jede Schlacht nur einmal', () => {
  const l = start();
  queueCasualties(l, loss(5));
  queueCasualties(l, loss(5));
  queueCasualties(l, loss(3, 'b2'));
  queueCasualties(l, loss(0, 'b3'));
  const loaded: any = sanitizeLedger(JSON.parse(JSON.stringify(l)));
  assert.equal(loaded.troops.pending.length, 2);
  const r = sync(loaded, { 1: 30, 2: 20 }, T0 + 10_000);
  assert.equal(total(r.ledger.troops.tiers.slinger), 42);
  const stored: any = sanitizeLedger(JSON.parse(JSON.stringify(r.ledger)));
  assert.equal(stored.troops.casualties.slinger[1], 8);
});
