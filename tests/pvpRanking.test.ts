/** PvP-Monatsrangliste (29.12.2026): Punkte nur für echte Kämpfe, nicht für Schwache oder Absprachen. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadPvpScores, renamePvpUid, pvpPoints, pvpSeason, recordPvpBattle, scoresOfSeason, emptyPvpScores } from '../src/shared/pvpRanking.ts';

const NOW = Date.UTC(2026, 11, 10, 12);
const HOUR = 3_600_000;
const battle = (o: Partial<Parameters<typeof recordPvpBattle>[1]> = {}) => ({
  attackerUid: 'a', defenderUid: 'b', won: true, attackerTotal: 1000, defenderTotal: 1000, squadPower: 800, defencePower: 800,
  defenderHomeShare: 1, nowMs: NOW, ...o,
});
const run = (...list: Parameters<typeof recordPvpBattle>[1][]) => list.reduce(recordPvpBattle, emptyPvpScores(NOW));

test('Punkte: Angriff 100 je gleich starkem Gegner, Verteidigung 60, unter der Hälfte 0, höchstens doppelt', () => {
  assert.equal(pvpPoints(1000, 1000, true), 100);
  assert.equal(pvpPoints(1000, 9000, true), 200);
  assert.equal(pvpPoints(1000, 500, true), 50);
  assert.equal(pvpPoints(1000, 499, true), 0);
  assert.equal(pvpPoints(1000, 1000, false), 60);
  assert.equal(pvpPoints(1000, 9000, false), 120);
});

test('Sieger bekommt Punkte, auch bei erfolgreicher Verteidigung', () => {
  assert.deepEqual(run(battle()).scores, { a: 100 });
  assert.deepEqual(run(battle({ won: false })).scores, { b: 60 });
});

test('Dasselbe Paar: 24 Stunden Pause in beide Richtungen, dann 50 %, 25 %, danach nichts', () => {
  assert.deepEqual(run(battle(), battle({ nowMs: NOW + HOUR }), battle({ attackerUid: 'b', defenderUid: 'a', nowMs: NOW + 2 * HOUR })).scores, { a: 100 });
  const many = [0, 1, 2, 3, 4].map((d) => battle({ nowMs: NOW + d * 25 * HOUR }));
  assert.deepEqual(run(...many).scores, { a: 100 + 50 + 25 });
});

test('Höchstens 10 gewertete Kämpfe je Tag', () => {
  const list = Array.from({ length: 12 }, (_, i) => battle({ defenderUid: 'v' + i, nowMs: NOW + i * 1000 }));
  assert.deepEqual(run(...list).scores, { a: 1000 });
  assert.deepEqual(run(...list, battle({ defenderUid: 'z', nowMs: NOW + 24 * HOUR })).scores, { a: 1100 });
});

test('Keine Punkte: eigener zweiter Charakter, leeres Dorf, Mini-Trupp bei der Verteidigung', () => {
  assert.deepEqual(run(battle({ defenderUid: 'a_c2' })).scores, {});
  assert.deepEqual(run(battle({ defenderHomeShare: 0.2 })).scores, {});
  assert.deepEqual(run(battle({ won: false, squadPower: 399 })).scores, {});
  assert.deepEqual(run(battle({ won: false, squadPower: 400 })).scores, { b: 60 });
});

test('Monatswechsel: neu bei null, die besten drei bleiben sichtbar', () => {
  let s = emptyPvpScores(NOW);
  s = { ...s, scores: { a: 50, b: 40, c: 30, d: 20 } };
  const jan = Date.UTC(2027, 0, 2);
  assert.equal(pvpSeason(jan), '2027-01');
  const now = scoresOfSeason(s, jan);
  assert.deepEqual(now.scores, {});
  assert.deepEqual(now.previous, { season: '2026-12', top: [{ uid: 'a', points: 50 }, { uid: 'b', points: 40 }, { uid: 'c', points: 30 }] });
  assert.equal(scoresOfSeason(s, NOW), s);
});

test('Gast wird Google-Konto: auch die Paar-Schlüssel ziehen um', () => {
  const s = run(battle());
  renamePvpUid(s, 'a', 'zz');
  assert.deepEqual(s.scores, { zz: 100 });
  assert.deepEqual(Object.keys(s.pairs), ['b|zz']);
  assert.deepEqual(Object.keys(s.days), ['zz']);
});

test('Gespeicherte Daten werden gesäubert', () => {
  assert.deepEqual(loadPvpScores(undefined, NOW).scores, {});
  const s = loadPvpScores({ season: '2026-12', scores: { a: 5, b: -3, c: 'x' }, pairs: { 'a|b': { at: NOW, n: 2 }, x: 'y' }, days: { a: { day: '2026-12-10', n: 3 }, b: 1 } }, NOW);
  assert.deepEqual(s.scores, { a: 5 });
  assert.deepEqual(s.pairs, { 'a|b': { at: NOW, n: 2 } });
  assert.deepEqual(s.days, { a: { day: '2026-12-10', n: 3 } });
});

import { startPvpAttack, tickPvp, pvpReservation, type PvpContext } from '../src/server/pvpAttacks.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';

function ledger(slinger: number): any {
  const res = { meat: 10_000, wood: 10_000, stone: 10_000, fur: 10_000 };
  const r: any = reconcileEconomy(undefined, {
    resources: res, ember: 50, morale: 90, pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 8, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS), inventory: {}, sapphires: 0,
    troopTiers: { slinger: { 1: slinger }, clubman: {}, dinorider: {} },
  } as never, [], 'x', NOW, { authoritative: true });
  return r.ledger;
}

test('Ein Kampf um eine Siedlung wird mit beiden Gesamtstärken gemeldet', () => {
  const ledgers = new Map<string, any>([['a', ledger(300)], ['b', ledger(100)]]);
  const seen: unknown[] = [];
  const ctx: PvpContext = {
    attacks: new Map(), ledger: (u) => ledgers.get(u), putLedger: (u, l) => void ledgers.set(u, l),
    settlement: () => ({ tileX: 1, tileY: 1, tribeName: 'X' }), sameAlliance: () => false,
    reserved: (u) => pvpReservation(ctx.attacks.values(), u), travelSec: () => 60, mail: () => {}, rand: () => 0.5,
    battle: (b) => void seen.push(b),
  };
  startPvpAttack(ctx, { attackerUid: 'a', targetUid: 'b', heroIds: [], troops: { slinger: 300, clubman: 0, dinorider: 0 } }, NOW);
  tickPvp(ctx, NOW + 60_000);
  assert.equal(seen.length, 1);
  const b = seen[0] as Record<string, number | string | boolean>;
  assert.equal(b.attackerUid, 'a');
  assert.equal(b.defenderHomeShare, 1);
  assert.equal(b.won, true);
  assert.ok((b.attackerTotal as number) > (b.defenderTotal as number));
  assert.ok((b.squadPower as number) > 0 && (b.defencePower as number) > 0);
  assert.equal(b.nowMs, NOW + 60_000);
});
