import test from 'node:test';
import assert from 'node:assert/strict';
import { PVP_MIN_BONFIRE, pvpBarricade, pvpCarry, pvpDeadShare, pvpLoot, pvpTargetCheck } from '../src/shared/pvpRules.ts';
import { calcWarehouseSafeCaps } from '../src/shared/warehouseRules.ts';
import { pvpDefender, pvpForce, resolvePvp } from '../src/server/pvpCombat.ts';

const T0 = 1_800_000_000_000;
const tiers = (slinger: number, clubman = 0, dinorider = 0) => ({ slinger: { 1: slinger }, clubman: { 1: clubman }, dinorider: { 1: dinorider } });
const ledger = (over: Record<string, unknown> = {}) =>
  ({
    resources: { meat: 0, wood: 0, stone: 0, fur: 0 },
    buildings: {},
    inputs: { completedTechs: [] },
    troops: { tiers: tiers(0), jobs: {}, away: tiers(0) },
    heroes: {},
    gear: {},
    ...over,
  }) as any;

const check = (over: Record<string, unknown> = {}) =>
  pvpTargetCheck({ attackerUid: 'a', targetUid: 'b', attackerBonfire: 6, targetBonfire: 6, sameAlliance: false, targetShieldUntil: 0, nowMs: T0, ...over });

test('Ziel: Anfängerschutz, Allianz, Feuerwall und das eigene Lager sind tabu', () => {
  assert.equal(PVP_MIN_BONFIRE, 6);
  assert.equal(check({ attackerBonfire: 0, targetBonfire: 0, minBonfire: 0 }).ok, true, 'Testschalter hebt nur den Anfängerschutz auf');
  assert.equal(check({ minBonfire: 0, sameAlliance: true }).ok, false);
  assert.equal(check().ok, true);
  const code = (over: Record<string, unknown>) => {
    const r = check(over);
    return r.ok ? 'ok' : r.code;
  };
  assert.equal(code({ targetUid: 'a' }), 'own_settlement');
  assert.equal(code({ attackerBonfire: 5 }), 'attacker_protected');
  assert.equal(code({ targetBonfire: 5 }), 'target_protected');
  assert.equal(code({ sameAlliance: true }), 'same_alliance');
  assert.equal(code({ targetShieldUntil: T0 + 1 }), 'target_shielded');
  assert.equal(code({ targetShieldUntil: T0 - 1 }), 'ok');
});

test('Beute: ein Viertel vom Ungeschützten, begrenzt durch die Tragkraft', () => {
  const safe = calcWarehouseSafeCaps(1);
  assert.deepEqual(safe, { meat: 500, wood: 500, stone: 350, fur: 250 });
  const res = { meat: 900, wood: 500, stone: 100, fur: 450 };
  assert.deepEqual(pvpLoot(res, 1, 10_000), { meat: 100, wood: 0, stone: 0, fur: 50 });
  assert.deepEqual(pvpLoot(res, 1, 75), { meat: 50, wood: 0, stone: 0, fur: 25 });
  assert.deepEqual(pvpLoot(res, 0, 10_000), { meat: 225, wood: 125, stone: 25, fur: 112 });
  assert.equal(pvpCarry({ slinger: 2, clubman: 1, dinorider: 1 }, 1), 2 * 8 + 11 + 18 + 55);
});

test('Barrikade: die bekannten Werte, ohne Barrikade nichts', () => {
  assert.deepEqual(pvpBarricade(0), { flat: 0, pct: 0, lootCutPct: 0, lossCutPct: 0 });
  assert.deepEqual(pvpBarricade(1), { flat: 42, pct: 4, lootCutPct: 5, lossCutPct: 5 });
  assert.deepEqual(pvpBarricade(5), { flat: 175, pct: 12, lootCutPct: 11, lossCutPct: 9 });
  assert.deepEqual(pvpBarricade(25), { flat: 840, pct: 52, lootCutPct: 41, lossCutPct: 29 });
});

test('Beute mit Barrikade: erst der Schutz, dann die Tragkraft', () => {
  const res = { meat: 1000, wood: 0, stone: 0, fur: 0 };
  assert.equal(pvpLoot(res, 0, 10_000, 5).meat, Math.floor(250 * 0.89));
  assert.equal(pvpLoot(res, 0, 100, 5).meat, 100, 'wer weniger tragen kann, als da ist, bringt trotzdem volle Taschen heim');
});

test('Verteidiger: nur freie Truppen, noch nicht gebuchte Verluste zählen nicht mit', () => {
  const l = ledger({ troops: { tiers: tiers(100, 20), jobs: {}, away: tiers(0), pending: [{ id: 'x', mode: 'infirmary', troops: { slinger: 30, clubman: 0, dinorider: 0 } }] } });
  const d = pvpDefender(l, { heroIds: [], troops: { slinger: 10, clubman: 25, dinorider: 0 } });
  assert.deepEqual(d.troops, { slinger: 60, clubman: 0, dinorider: 0 });
});

test('Höhere Truppenstufen sind stärker', () => {
  const low = ledger({ troops: { tiers: tiers(50), jobs: {}, away: tiers(0) } });
  const high = ledger({ troops: { tiers: { slinger: { 4: 50 }, clubman: {}, dinorider: {} }, jobs: {}, away: tiers(0) } });
  const troops = { slinger: 50, clubman: 0, dinorider: 0 };
  assert.ok(pvpForce(high, troops, []).troopBase > pvpForce(low, troops, []).troopBase);
});

const force = (n: number, over: Record<string, unknown> = {}) => pvpForce(ledger({ troops: { tiers: tiers(n), jobs: {}, away: tiers(0) }, ...over }), { slinger: n, clubman: 0, dinorider: 0 }, []);
const fight = (a: number, d: number, over: Record<string, unknown> = {}) =>
  resolvePvp({
    attacker: force(a),
    defender: force(d),
    barricadeLevel: 0,
    warehouseLevel: 0,
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    rand: () => 0.5,
    ...over,
  });

test('Sieg: beide verlieren Truppen, der Angreifer nimmt Beute mit', () => {
  const r = fight(400, 100);
  assert.equal(r.won, true);
  assert.ok(r.attackerLost.slinger > 0 && r.attackerLost.slinger < r.defenderLost.slinger * 4);
  assert.ok(r.defenderLost.slinger >= 16 && r.defenderLost.slinger <= 32);
  assert.ok(r.loot.meat > 0);
  const carried = r.loot.meat + r.loot.wood + r.loot.stone + r.loot.fur;
  assert.ok(carried <= pvpCarry({ slinger: 400 - r.attackerLost.slinger, clubman: 0, dinorider: 0 }, 0));
});

test('Niederlage: keine Beute; die Barrikade kann den Ausschlag geben', () => {
  assert.deepEqual(fight(50, 300).loot, { meat: 0, wood: 0, stone: 0, fur: 0 });
  assert.equal(fight(110, 100).won, true);
  assert.equal(fight(110, 100, { barricadeLevel: 5 }).won, false);
});

test('Barrikade: Auch ein klarer Sieger nimmt weniger mit und verwundet weniger', () => {
  const open = fight(40_000, 1000);
  const walled = fight(40_000, 1000, { barricadeLevel: 12 });
  assert.equal(walled.won, true);
  assert.deepEqual([open.loot.meat, walled.loot.meat], [250, Math.floor(250 * 0.79)]);
  assert.equal(walled.defenderLossRate, open.defenderLossRate, 'gleiches Kräfteverhältnis, nur die Barrikade unterscheidet sich');
  assert.deepEqual([open.defenderLost.slinger, walled.defenderLost.slinger], [320, Math.round(320 * 0.84)]);
  assert.equal(walled.attackerLost.slinger, open.attackerLost.slinger);
});

test('Gefallene des Angreifers: immer ein Teil, bei klarer Überlegenheit bis 0', () => {
  assert.equal(pvpDeadShare(100, 400), 0.5);
  assert.equal(pvpDeadShare(100, 100), 0.5);
  assert.equal(pvpDeadShare(300, 100), 0.25);
  assert.equal(pvpDeadShare(500, 100), 0);
  assert.equal(pvpDeadShare(9000, 100), 0);
  const even = fight(100, 100);
  assert.equal(even.attackerFallen.slinger, Math.ceil(even.attackerLost.slinger * 0.5));
  const crushed = fight(50, 300);
  assert.equal(crushed.attackerFallen.slinger, Math.ceil(crushed.attackerLost.slinger / 2));
  const overwhelming = fight(2000, 20);
  assert.ok(overwhelming.attackerLost.slinger > 0);
  assert.equal(overwhelming.attackerFallen.slinger, 0);
});

test('Kleine Angriffe verwunden den Verteidiger kaum (Verlust wächst mit der Stärke des Angreifers)', () => {
  assert.deepEqual(fight(1, 400).defenderLost, { slinger: 0, clubman: 0, dinorider: 0 }, 'ein einzelner Soldat richtet nichts an');
  const weak = fight(50, 300).defenderLost.slinger;
  const strong = fight(250, 300).defenderLost.slinger;
  assert.ok(weak < strong, 'schwächerer Angreifer, weniger Verwundete');
  assert.ok(fight(400, 100).defenderLost.slinger >= 16, 'bei Sieg unverändert');
});
