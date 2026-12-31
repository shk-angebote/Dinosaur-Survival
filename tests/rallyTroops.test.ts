import test from 'node:test';
import assert from 'node:assert/strict';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';
import { evaluateRallySquad, mergeReservations, rallyReservation } from '../src/server/rallyTroops.ts';
import { rallyTroopDelta } from '../src/shared/rallyReturn.ts';
import { computeRallyTroopPower, WORLD_RALLY_TARGETS } from '../src/shared/rallyEngine.ts';
import { TROOP_RULES, TROOP_TIER_RULES } from '../src/shared/troopRules.ts';

const calcAvailableTroopCount = (BrowserModule as any).calcAvailableTroopCount;
const NONE = { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } };
const target = WORLD_RALLY_TARGETS[0];
const tiers = (slinger: object = {}, clubman: object = {}, dinorider: object = {}) => ({ slinger, clubman, dinorider });
const ledger = (t = tiers({ 1: 100 }, { 1: 50 }, { 1: 10 }), extra: object = {}) =>
  ({ troops: { tiers: t, away: tiers(), jobs: {} }, vip: { points: 0 }, ...extra }) as any;
const rally = (rallyId: string, participants: object[]) => ({ rallyId, participants }) as any;
const part = (playerId: string, troops: object, extra: object = {}) => ({ playerId, troops, reserved: true, claimed: false, ...extra });

test('Gebunden sind nur eigene, neue und noch nicht abgeholte Rallye-Truppen', () => {
  const list = [
    rally('a', [part('ich', { slinger: 5, rider: 2, clubber: 3 }), part('du', { slinger: 99, rider: 0, clubber: 0 })]),
    rally('b', [part('ich', { slinger: 1, rider: 0, clubber: 0 })]),
    rally('c', [part('ich', { slinger: 50, rider: 0, clubber: 0 }, { claimed: true })]),
    rally('d', [part('ich', { slinger: 70, rider: 0, clubber: 0 }, { reserved: undefined })]),
  ];
  assert.deepEqual(rallyReservation(list, 'ich').troops, { slinger: 6, clubman: 3, dinorider: 2 });
});

test('Bindungen aus Vulkan und Rallye werden zusammengezählt', () => {
  const merged = mergeReservations({ heroIds: ['h'], troops: { slinger: 1, clubman: 2, dinorider: 3 } }, { heroIds: [], troops: { slinger: 10, clubman: 20, dinorider: 30 } });
  assert.deepEqual(merged, { heroIds: ['h'], troops: { slinger: 11, clubman: 22, dinorider: 33 } });
});

test('Mehr Soldaten als frei: abgelehnt (Dorf, Jagd, Bindung, ausstehende Verluste zählen)', () => {
  const ask = (n: number, l = ledger(), reserved: any = NONE) => evaluateRallySquad(l, { slinger: n, rider: 0, clubber: 0 }, reserved, target);
  assert.equal(ask(100).ok, true);
  assert.equal(ask(101).ok, false);
  assert.equal(ask(61, ledger(), { heroIds: [], troops: { slinger: 40, clubman: 0, dinorider: 0 } }).ok, false);
  const hunting = ledger(undefined, { world: { hunts: [{ heroIds: [], troops: { slinger: 30, clubman: 0, dinorider: 0 } }], gathers: [] } });
  assert.equal(ask(71, hunting).ok, false);
  assert.equal(ask(70, hunting).ok, true);
});

test('Ohne Soldaten oder ohne abgeglichene Truppen keine Rallye', () => {
  assert.equal(evaluateRallySquad(ledger(), {}, NONE, target).ok, false);
  assert.equal(evaluateRallySquad({} as any, { slinger: 1 }, NONE, target).ok, false);
  assert.equal(evaluateRallySquad(ledger(), { slinger: -5 }, NONE, target).ok, false);
});

test('Stärke: Truppenstufen und VIP aus dem Buch, Rechnung wie im Browser', () => {
  const l = ledger(tiers({ 1: 10, 3: 10 }, {}, { 2: 4 }));
  const unit = (type: 'slinger' | 'dinorider', t: number) => Math.round(TROOP_RULES[type].powerPerUnit * TROOP_TIER_RULES[t].powerMult);
  const unitPower = { slinger: Math.round((10 * unit('slinger', 1) + 10 * unit('slinger', 3)) / 20), rider: unit('dinorider', 2), clubber: TROOP_RULES.clubman.powerPerUnit };
  const troops = { slinger: 7, rider: 3, clubber: 0 };
  const check = evaluateRallySquad(l, troops, NONE, target);
  assert.ok(check.ok);
  assert.equal(check.power, computeRallyTroopPower(troops, { unitPower, bonusPct: 0, target }));
});

test('Browser: Rallye-Truppen, die im Dorf-Bestand bleiben, sind nicht verfügbar', () => {
  const state = { troops: { slinger: 20, clubman: 0, dinorider: 0 }, inRallyTroops: { neu: { slinger: 8, kept: true }, alt: { slinger: 5 } } };
  assert.equal(calcAvailableTroopCount(state, 'slinger'), 12);
});

test('Rückkehr: blieben die Truppen im Bestand, gehen nur die Verluste ab, sonst kommen Überlebende zurück', () => {
  const outcome = { surviving: { slinger: 6, rider: 2, clubber: 1 }, wounded: { slinger: 3, rider: 1, clubber: 0 }, dead: { slinger: 1, rider: 0, clubber: 0 }, loot: {} } as any;
  assert.deepEqual(rallyTroopDelta(outcome, true), { slinger: -4, clubman: 0, dinorider: -1 });
  assert.deepEqual(rallyTroopDelta(outcome, false), { slinger: 6, clubman: 1, dinorider: 2 });
});

test('Stärke: VIP-Bonus aus dem Buch erhöht die Stärke', () => {
  const troops = { slinger: 50, rider: 0, clubber: 0 };
  const plain = evaluateRallySquad(ledger(), troops, NONE, target);
  const vip = evaluateRallySquad(ledger(undefined, { vip: { points: 100000 } }), troops, NONE, target);
  assert.ok(plain.ok && vip.ok);
  assert.ok(vip.power > plain.power);
});

test('Eigener Rallye-Anteil richtet sich nach den mitgeschickten Helden', () => {
  const l = ledger(tiers({ 1: 5000 }), { heroes: { rexar: { unlocked: true, level: 1, stars: 1, skills: { pvp: [1, 1, 1], pve: [3, 1, 1] } } } });
  const ask = (n: number, heroes: string[] = []) => evaluateRallySquad(l, { slinger: n, rider: 0, clubber: 0 }, NONE, target, heroes) as any;
  assert.equal(ask(1000).ok, true);
  assert.equal(ask(1001).code, 'march_size');
  assert.match(ask(1001).error, /höchstens 1000/);
  assert.equal(ask(2600, ['rexar']).ok, true);
  assert.equal(ask(2601, ['rexar']).ok, false);
  assert.equal(ask(300, ['rexar']).leadSkillPct, 4);
  assert.ok(ask(300, ['rexar']).power > ask(300).power);
  assert.equal(ask(1, ['mira']).code, 'invalid_heroes');
});
