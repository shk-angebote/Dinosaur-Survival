import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand, SPEEDUP_ITEMS } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { planSpeedups } from '../src/shared/speedupPlan.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const H = 3600;
const stock = (have: Record<string, number>) => Object.entries(SPEEDUP_ITEMS).map(([id, d]) => ({ id, seconds: d.seconds, target: d.target, have: have[id] ?? 0 }));
const plan = (have: Record<string, number>, sec: number, general = false) => planSpeedups(stock(have), 'build', sec, general);
const counts = (list: { itemId: string; count: number }[]) => Object.fromEntries(list.map((u) => [u.itemId, u.count]));
const secondsOf = (list: { itemId: string; count: number }[]) => list.reduce((n, u) => n + SPEEDUP_ITEMS[u.itemId].seconds * u.count, 0);

test('Passende reichen: allgemeine bleiben liegen, auch wenn sie erlaubt sind', () => {
  const p = plan({ speedup_build_8h: 1, speedup_build_1h: 5, speedup5m: 9, speedup_general_1h: 9 }, 10 * H, true);
  assert.deepEqual(counts(p.used), { speedup_build_8h: 1, speedup_build_1h: 2 });
  assert.equal(p.finishes, true);
});

test('Passende reichen nicht: ohne Erlaubnis bleibt Zeit übrig, mit Erlaubnis wird aufgefüllt', () => {
  const have = { speedup_build_1h: 2, speedup_general_1h: 3, speedup_train_24h: 1 };
  const own = plan(have, 4 * H);
  assert.deepEqual(counts(own.used), { speedup_build_1h: 2 });
  assert.deepEqual([own.finishes, own.leftSec], [false, 2 * H]);
  const all = plan(have, 4 * H, true);
  assert.deepEqual(counts(all.used), { speedup_build_1h: 2, speedup_general_1h: 2 });
  assert.equal(all.finishes, true);
  assert.equal(plan({ speedup_general_1h: 1 }, 4 * H, true).leftSec, 3 * H);
  assert.deepEqual(plan({ speedup_train_24h: 5 }, H, true).used, []);
});

test('Nichts Überflüssiges: Der Schluss-Beschleuniger macht die kleinen davor unnötig', () => {
  const p = plan({ speedup15m: 3, speedup_general_1h: 1 }, 50 * 60, true);
  assert.deepEqual(counts(p.used), { speedup_general_1h: 1 });
  assert.deepEqual(counts(p.refunds), { speedup5m: 2 });
});

test('Zufallsprobe: nie mehr als vorhanden, nichts Unnötiges, höchstens 5 Minuten verloren', () => {
  let seed = 5;
  const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  for (let i = 0; i < 5000; i++) {
    const have = Object.fromEntries(Object.keys(SPEEDUP_ITEMS).map((id) => [id, rnd(4)]));
    const need = 1 + rnd(5 * 24 * H);
    const p = plan(have, need, i % 2 === 0);
    for (const u of p.used) assert.ok(u.count > 0 && u.count <= have[u.itemId]);
    const total = secondsOf(p.used);
    assert.equal(p.finishes, total >= need);
    if (!p.finishes) { assert.equal(p.leftSec, need - total); assert.deepEqual(p.refunds, []); continue; }
    const lost = total - secondsOf(p.refunds) - need;
    assert.ok(lost >= 0 && lost < 300, `verloren ${lost}`);
  }
});

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_tempo';
function ledger(inventory: Record<string, number>): EconomyLedgerDTO {
  const b = (level: number) => ({ level, workers: 0 });
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 5e5, wood: 5e5, stone: 5e5, fur: 5e5 }, ember: 80, morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: b(12), hut: b(11), hunter: b(11), lumber: b(11), quarry: b(11), workshop: b(11), slinger: b(11), infirmary: b(11) },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 0, inventory, vipPoints: 0, completedTechs: [], activeResearch: null,
    troopTiers: { slinger: { 1: 50 }, clubman: { 1: 0 }, dinorider: { 1: 0 } }, activeTrainings: { slinger: null, clubman: null, dinorider: null },
  }, [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now: number) => executeEconomyCommand(l, UID, c, {}, now) as any;

for (const [kind, start, extra] of [
  ['build', { type: 'build_start', buildingId: 'hunter' }, { buildingId: 'hunter' }],
  ['research', { type: 'research_start', techId: 'smoking' }, {}],
  ['train', { type: 'troop_train', troopType: 'slinger', count: 30 }, { troopType: 'slinger' }],
] as const) {
  test(`Server: ${kind} wird mit einem Befehl fertig, bezahlt nur aus dem Server-Rucksack`, () => {
    const s = cmd(ledger({ [`speedup_${kind}_24h`]: 3, speedup_general_24h: 3, speedup5m: 5 }), start, T0 + 1000);
    assert.equal(s.response.ok, true, s.response.error);
    const r = cmd(s.ledger, { type: 'speedup_all', speedupKind: kind, ...extra }, T0 + 2000);
    assert.equal(r.response.ok, true, r.response.error);
    assert.deepEqual(Object.keys(counts(r.response.speedupsUsed)), [`speedup_${kind}_24h`]);
    assert.equal(r.ledger.inventory.speedup_general_24h, 3);
    const back = counts(r.response.speedupRefunds)[`speedup_${kind}_24h`] ?? 0;
    assert.equal(r.ledger.inventory[`speedup_${kind}_24h`], 3 - r.response.speedupsUsed[0].count + back);
    for (const [id, n] of Object.entries(counts(r.response.speedupRefunds))) if (id !== `speedup_${kind}_24h`) assert.equal(r.ledger.inventory[id], (id === 'speedup5m' ? 5 : 0) + n);
    const running = kind === 'build' ? r.ledger.build.slot1 : kind === 'research' ? r.ledger.research.active : r.ledger.troops.jobs.slinger;
    assert.equal(running, null);
  });
}

test('Server: allgemeine nur mit ausdrücklicher Erlaubnis; ohne Vorrat oder Vorgang passiert nichts', () => {
  const s = cmd(ledger({ speedup_general_24h: 9 }), { type: 'build_start', buildingId: 'hunter' }, T0 + 1000);
  const go = (extra: object) => cmd(s.ledger, { type: 'speedup_all', speedupKind: 'build', buildingId: 'hunter', ...extra }, T0 + 2000);
  assert.equal(go({}).response.code, 'no_item');
  assert.equal(go({ allowGeneral: 'ja' }).response.code, 'no_item');
  assert.equal(go({}).ledger.inventory.speedup_general_24h, 9);
  assert.equal(go({ allowGeneral: true }).response.ok, true);
  assert.equal(go({ allowGeneral: true, buildingId: 'hut' }).response.code, 'no_job');
  assert.equal(cmd(s.ledger, { type: 'speedup_all', allowGeneral: true }, T0 + 2000).response.code, 'no_job');
});
