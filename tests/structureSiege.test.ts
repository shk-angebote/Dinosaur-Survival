import test from 'node:test';
import assert from 'node:assert/strict';
import { CONSTRUCTION_WORK } from '../src/shared/allianceConstruction.ts';
import {
  SIEGE_DAMAGE_PER_POWER,
  isAdjacentToAlliance,
  siegeCheck,
  splitLosses,
  structureHpMax,
  structureHpNow,
} from '../src/shared/structureSiege.ts';
import { resolveSiege } from '../src/server/structureSiege.ts';
import type { PvpForce } from '../src/server/pvpCombat.ts';

const force = (power: number, troops = { slinger: 100, clubman: 0, dinorider: 0 }): PvpForce => ({
  heroIds: [],
  troops,
  heroBase: 0,
  troopBase: power,
  bonusPct: 0,
  lossFactor: 1,
});
const fixed = (v: number) => () => v;

test('Höchste HP je Bauwerk entspricht dem Bauaufwand', () => {
  assert.equal(structureHpMax('totem'), CONSTRUCTION_WORK.totem / 1000);
  assert.equal(structureHpMax('hq'), 36000);
  assert.equal(structureHpMax('hq2'), 108000);
});

test('HP: ohne Schaden voll, mit Besatzung wächst sie nach, ohne Besatzung nicht', () => {
  const now = 10_000_000;
  assert.equal(structureHpNow({}, 'totem', 0, now), 10800);
  const damaged = { hp: 1000, hpAt: now - 1_000_000 };
  assert.equal(structureHpNow(damaged, 'totem', 0, now), 1000, 'keine Besatzung, keine Reparatur');
  // 100 Soldaten x 1000 s = 100.000 Soldaten-Sekunden = 100 HP
  assert.equal(structureHpNow(damaged, 'totem', 100, now), 1100);
  assert.equal(structureHpNow({ hp: 10_000, hpAt: 0 }, 'totem', 5000, now), 10800, 'nie über dem Höchstwert');
  assert.equal(structureHpNow({ hp: 0, hpAt: 0 }, 'totem', 5000, now), 0, 'Zerstörtes repariert sich nicht');
});

test('Angriffsprüfung: Allianz, Signalfeuer, eigene Allianz, Angrenzen', () => {
  const base = { attackerAllianceId: 'A', targetAllianceId: 'B', attackerBonfire: 6, adjacent: true };
  assert.deepEqual(siegeCheck(base), { ok: true });
  const code = (o: object) => {
    const r = siegeCheck({ ...base, ...o });
    return r.ok ? 'ok' : r.code;
  };
  assert.equal(code({ attackerAllianceId: null }), 'no_alliance');
  assert.equal(code({ attackerBonfire: 5 }), 'attacker_protected');
  assert.equal(code({ attackerBonfire: 3, minBonfire: 3 }), 'ok', 'Testschalter');
  assert.equal(code({ targetAllianceId: 'A' }), 'own_alliance');
  assert.equal(code({ adjacent: false }), 'not_adjacent');
});

test('Angrenzen: eigenes Feld muss das Zielfeld berühren oder überlappen', () => {
  // Totem-Felder sind 25x25, Mittelpunkte 25 Felder auseinander berühren sich
  const mine = { totems: [{ tileX: 100, tileY: 100 }] };
  const target = (x: number, y: number) => ({ tileX: x, tileY: y, kind: 'totem' as const });
  assert.equal(isAdjacentToAlliance(mine, target(125, 100)), true, 'berührt');
  assert.equal(isAdjacentToAlliance(mine, target(110, 100)), true, 'überlappt');
  assert.equal(isAdjacentToAlliance(mine, target(126, 100)), false, 'eine Kachel Abstand');
  assert.equal(isAdjacentToAlliance({}, target(100, 100)), false, 'keine eigenen Bauwerke');
  assert.equal(isAdjacentToAlliance({ hq: { tileX: 0, tileY: 0 } }, target(200, 0)), false);
});

test('Kampf: Sieg zieht 10 % der überlebenden Angreiferkraft als HP ab, höchstens die vorhandene HP', () => {
  const r = resolveSiege({ attacker: force(100_000), defenderPower: 20_000, defenderTroops: { slinger: 50, clubman: 0, dinorider: 0 }, hp: 10_800, rand: fixed(0.5) });
  assert.equal(r.won, true);
  const survivors = r.attackerPower * (1 - r.attackerLossRate);
  assert.equal(r.hpDamage, Math.round(survivors * SIEGE_DAMAGE_PER_POWER));
  assert.equal(r.hpAfter, 10_800 - r.hpDamage);
  assert.equal(r.destroyed, false);

  const kill = resolveSiege({ attacker: force(1_000_000), defenderPower: 20_000, defenderTroops: { slinger: 50, clubman: 0, dinorider: 0 }, hp: 500, rand: fixed(0.5) });
  assert.equal(kill.hpDamage, 500);
  assert.equal(kill.hpAfter, 0);
  assert.equal(kill.destroyed, true);
});

test('Kampf: bei Niederlage kein Schaden, Besatzung ohne Truppen verliert nicht', () => {
  const lost = resolveSiege({ attacker: force(1_000), defenderPower: 50_000, defenderTroops: { slinger: 500, clubman: 0, dinorider: 0 }, hp: 10_800, rand: fixed(0.5) });
  assert.equal(lost.won, false);
  assert.equal(lost.hpDamage, 0);
  assert.equal(lost.hpAfter, 10_800);
  assert.equal(lost.destroyed, false);
  assert.ok(lost.defenderLostTotal > 0);

  const empty = resolveSiege({ attacker: force(5_000), defenderPower: 0, defenderTroops: { slinger: 0, clubman: 0, dinorider: 0 }, hp: 10_800, rand: fixed(0.5) });
  assert.equal(empty.won, true, 'leere Besatzung: Angreifer gewinnt');
  assert.equal(empty.defenderLostTotal, 0);
  assert.ok(empty.hpDamage > 0);
});

test('Angreiferstrafe: ein Teil der Verluste fällt, bei klarer Überlegenheit niemand', () => {
  const even = resolveSiege({ attacker: force(10_000, { slinger: 1000, clubman: 0, dinorider: 0 }), defenderPower: 10_000, defenderTroops: { slinger: 1, clubman: 0, dinorider: 0 }, hp: 10_800, rand: fixed(0.9) });
  assert.ok(even.attackerFallen.slinger > 0);
  const strong = resolveSiege({ attacker: force(1_000_000, { slinger: 1000, clubman: 0, dinorider: 0 }), defenderPower: 10_000, defenderTroops: { slinger: 1, clubman: 0, dinorider: 0 }, hp: 10_800, rand: fixed(0.5) });
  assert.equal(strong.attackerFallen.slinger, 0);
});

test('Verluste der Besatzung verteilen sich anteilig, Summe stimmt', () => {
  const squads = [
    { slinger: 100, clubman: 0, dinorider: 0 },
    { slinger: 50, clubman: 50, dinorider: 0 },
    { slinger: 0, clubman: 0, dinorider: 10 },
  ];
  const total = { slinger: 31, clubman: 10, dinorider: 3 };
  const parts = splitLosses(squads, total);
  assert.equal(parts.length, 3);
  for (const k of ['slinger', 'clubman', 'dinorider'] as const) {
    assert.equal(parts.reduce((a, p) => a + p[k], 0), total[k], k);
    parts.forEach((p, i) => assert.ok(p[k] <= squads[i][k], `${k} Trupp ${i}`));
  }
  assert.deepEqual(splitLosses([], total), []);
  assert.deepEqual(splitLosses(squads, { slinger: 0, clubman: 0, dinorider: 0 }).map((p) => p.slinger + p.clubman + p.dinorider), [0, 0, 0]);
});

test('Dodonest: HP gleich Bauaufwand, angreifbar wie ein Totem-Feld, nach Zerstörung weg', async () => {
  const { removeDestroyedStructure } = await import('../src/shared/structureSiege.ts');
  const { structureLabel } = await import('../src/server/structureReports.ts');
  assert.equal(structureHpMax('nest'), CONSTRUCTION_WORK.nest / 1000);
  assert.equal(structureHpMax('nest'), 21600);
  // Ein eigenes Totem-Feld (25) direkt neben dem Nest grenzt an: Mitte 14 Kacheln entfernt berührt das Nest-Feld (25)
  assert.equal(isAdjacentToAlliance({ totems: [{ tileX: 100, tileY: 100 }] }, { tileX: 120, tileY: 100, kind: 'nest' }), true);
  assert.equal(isAdjacentToAlliance({ totems: [{ tileX: 100, tileY: 100 }] }, { tileX: 140, tileY: 100, kind: 'nest' }), false);
  const al: any = { hq: { tileX: 1, tileY: 1 }, hq2: null, totems: [], nest: { tileX: 5, tileY: 5 } };
  const gone = removeDestroyedStructure(al, 'nest', undefined);
  assert.equal(gone.length, 1);
  assert.equal(al.nest, null);
  assert.deepEqual(al.hq, { tileX: 1, tileY: 1 }); // HQ bleibt stehen
  assert.equal(structureLabel('nest'), 'Dodonest');
});

test('Ein voller Marsch bei Signalfeuer 15 (4 Mio.) macht 60.000 Schaden am Bauwerk', () => {
  assert.equal(Math.round(4_000_000 * SIEGE_DAMAGE_PER_POWER), 60_000);
});
