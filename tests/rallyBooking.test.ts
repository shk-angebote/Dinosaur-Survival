import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { awayTroops } from '../src/server/economyGather.ts';
import { bookRallyReturn } from '../src/server/rallyTroops.ts';
import { rallyTroopDelta } from '../src/shared/rallyReturn.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_rallybuch';

const blob = (slinger: number, meat = 1000) => ({
  resources: { meat, wood: 1000, stone: 1000, fur: 1000 },
  ember: 80, morale: 100,
  pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: 5, workers: 0 } },
  economyInputs: structuredClone(NEUTRAL_INPUTS),
  sapphires: 0, inventory: {}, vipPoints: 0,
  troopTiers: { slinger: { 1: slinger }, clubman: {}, dinorider: {} },
});
function sync(ledger: any, slinger: number, meat = 1000, now = T0): any {
  const r: any = reconcileEconomy(ledger, blob(slinger, meat), [], UID, now, { authoritative: true });
  assert.ok(r.ok);
  return r;
}
const start = () => sync(undefined, 100).ledger;
const outcome = (wounded: number, dead: number, meat: number) => ({
  surviving: { slinger: 100 - wounded - dead, rider: 0, clubber: 0 },
  wounded: { slinger: wounded, rider: 0, clubber: 0 },
  dead: { slinger: dead, rider: 0, clubber: 0 },
  loot: { meat, wood: 0, stone: 0, fur: 0 },
});

test('Rückkehr: Verluste werden mit genauer Zahl Gefallener vorgemerkt und sind sofort nicht einsetzbar', () => {
  const l = start();
  bookRallyReturn(l, 'r1', UID, outcome(7, 3, 0));
  assert.equal(awayTroops(l).slinger, 10);
  const r = sync(l, 100, 1000, T0 + 10_000);
  const [ev] = r.response.casualties;
  assert.equal(ev.mode, 'rally');
  assert.equal(ev.troops.slinger, 10);
  assert.equal(ev.fallen.slinger, 3);
  assert.equal(r.ledger.troops.tiers.slinger[1], 90);
});

test('Rückkehr: große Beute kommt vollständig an (kein Stundenlimit) und nur einmal', () => {
  const l = start();
  bookRallyReturn(l, 'r1', UID, outcome(0, 0, 6500));
  const before = l.resources.meat;
  const r = sync(l, 100, 1000, T0 + 1000);
  assert.ok(r.response.resources.meat > before + 6490); // abzüglich Verbrauch in 1 s
  assert.equal(r.response.tradeCredits.meat, 6500);
  const again = sync(r.ledger, 100, r.response.resources.meat, T0 + 2000);
  assert.equal(again.response.tradeCredits, undefined);
});

test('Rückkehr: mehrere Gutschriften addieren sich, auch nach dem Speichern und Laden', () => {
  const l = start();
  bookRallyReturn(l, 'r1', UID, outcome(1, 1, 100));
  bookRallyReturn(l, 'r2', UID, outcome(1, 0, 200));
  const loaded = sanitizeLedger(JSON.parse(JSON.stringify(l)))!;
  assert.equal(loaded.pendingCredits?.meat, 300);
  assert.equal(loaded.troops?.pending?.length, 2);
  assert.equal(loaded.troops?.pending?.[0].mode, 'rally');
  assert.equal(loaded.troops?.pending?.[0].fallen?.slinger, 1);
});

test('Browser: bei Server-Buchung ändert er den Bestand nicht selbst', () => {
  const o = { ...outcome(7, 3, 0), serverBooked: true };
  assert.deepEqual(rallyTroopDelta(o, true), { slinger: 0, clubman: 0, dinorider: 0 });
  assert.deepEqual(rallyTroopDelta(o, false), { slinger: 0, clubman: 0, dinorider: 0 });
});
