import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { sanitizeNodeWorld, settleNodes } from '../src/server/nodeWorld.ts';
import { sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { gatherCarryCapacity, gatherDurationSec, gatherSpeedMult, rollGatherBonus } from '../src/shared/gatherRules.ts';
import { getVipRule } from '../src/shared/vipRules.ts';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const Browser = BrowserModule as any;
const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);

function blob(over: any = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 }, marketplace: { level: 2, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, inventory: { bones: 1 }, vipPoints: 0,
    troopTiers: { slinger: { 1: 100 }, clubman: {}, dinorider: {} },
    heroes: { zara: { unlocked: true, level: 1, stars: 1 } },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0,
    ...over,
  };
}
const player = (uid: string, over: any = {}): EconomyLedgerDTO => {
  const r: any = reconcileEconomy(undefined, blob(over), [], uid, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
};
const start = (o: any = {}) => ({ type: 'gather_start', expeditionId: 'g1', targetId: 'wood_south', huntTroops: { slinger: 20 }, itemIds: [], travelSec: 60, ...o });
const run = (l: EconomyLedgerDTO, c: any, nodes: any, now = T0 + 1000) => executeEconomyCommand(l, 'u', c, {}, now, sanitizeDinoWorld(undefined, T0), nodes) as any;

test('Regeln: Tragekraft, Geschwindigkeit und Dauer wie im Browser', () => {
  for (const [h, t] of [[0, { slinger: 5 }], [1, {}], [2, { slinger: 10, clubman: 4 }], [3, { dinorider: 30 }], [1, { slinger: 100 }]] as const) {
    for (const cap of [60, 75, 340]) {
      assert.equal(gatherCarryCapacity(cap, h, t), Browser.computeGatherCarryCapacity({ capacity: cap }, new Array(h).fill('x'), t));
    }
  }
  const techs = ['axes', 'wedges', 'flint'];
  for (const res of ['wood', 'stone', 'meat', 'fur']) {
    for (const [vip, tt] of [[0, []], [9, techs], [19, ['axes']]] as const) {
      const hasTech = (id: string) => (tt as readonly string[]).includes(id);
      for (const [h, s] of [[1, 5], [3, 80], [0, 2]]) {
        assert.equal(gatherSpeedMult(res, h, s, vip, [...tt]), Browser.calcGatherSquadSpeedMult({ resource: res, heroIds: new Array(h).fill('x'), troops: { slinger: s }, vipResProdPct: vip, hasTech }));
      }
    }
  }
  const node = { capacity: 230, baseGatherSec: 150, resource: 'wood' };
  for (const amt of [10, 100, 230]) {
    assert.equal(gatherDurationSec(230, 150, amt, 1.3), Browser.calcWorldGatherDurationSec({ nodeInfo: node, amount: amt, heroIds: [], troops: { slinger: 0 }, vipResProdPct: 30, hasTech: () => false }));
  }
  assert.deepEqual(rollGatherBonus(5, () => 0.1), { items: { bones: 1, goldenBones: 1 }, xp: 75 });
  assert.deepEqual(rollGatherBonus(4, () => 0.1), { items: { bones: 1 }, xp: 60 });
  assert.deepEqual(rollGatherBonus(8, () => 0.99), { items: {}, xp: 120 });
});

test('Start: Menge, Zeit und Vorrat kommen vom Server (Browser-Angaben zählen nicht)', () => {
  const nodes = sanitizeNodeWorld(undefined);
  const r = run(player('a'), start({ amount: 99999 }), nodes);
  assert.equal(r.response.ok, true, JSON.stringify(r.response));
  const job = r.ledger.world.gathers[0];
  assert.equal(job.amount, 75, '20 Schleuderer tragen 160, die Stelle hat nur 75');
  assert.equal(nodes.wood_south.remaining, 0);
  assert.equal(job.arriveAt, T0 + 1000 + 60_000);
  assert.ok(job.gatherEndsAt > job.arriveAt);
  assert.equal(job.returnAt, job.gatherEndsAt + 60_000);
  assert.equal(nodes.wood_south.relocateAt, job.gatherEndsAt);
  assert.ok(Math.abs(r.ledger.resources.wood - player('a').resources.wood) < 5, 'noch nichts gutgeschrieben (nur Produktion)');
});

test('Pflicht: ohne Held und ohne Soldat kein Sammeln', () => {
  const nodes = sanitizeNodeWorld(undefined);
  const r = run(player('a'), start({ huntTroops: { slinger: 0 } }), nodes);
  assert.equal(r.response.code, 'no_squad');
  assert.equal(nodes.wood_south.remaining, nodes.wood_south.capacity);
  assert.equal(run(player('a'), start({ huntTroops: {}, itemIds: ['zara'] }), nodes).response.ok, true, 'ein Held allein reicht');
});

test('Prüfung gegen das Buch: fremde Helden, zu viele Soldaten, doppelter Held', () => {
  const nodes = sanitizeNodeWorld(undefined);
  assert.equal(run(player('a'), start({ itemIds: ['brak'] }), nodes).response.code, 'invalid_heroes');
  assert.equal(run(player('a'), start({ itemIds: ['zara', 'zara'] }), nodes).response.code, 'invalid_heroes');
  assert.equal(run(player('a'), start({ huntTroops: { slinger: 101 } }), nodes).response.code, 'invalid_troops');
  assert.equal(run(player('a'), start({ targetId: 'gibt_es_nicht' }), nodes).response.code, 'no_node');
  assert.ok(Object.values(nodes).every((n) => n.remaining === n.capacity), 'nichts reserviert');
});

test('Gemeinsamer Vorrat: zwei Spieler teilen sich eine Stelle, nie mehr als vorhanden', () => {
  const nodes = sanitizeNodeWorld(undefined);
  const a = run(player('a'), start({ targetId: 'stone_se', huntTroops: { slinger: 30 } }), nodes); // trägt 240
  const b = run(player('b'), start({ targetId: 'stone_se', expeditionId: 'g2', huntTroops: { slinger: 30 } }), nodes); // Rest 100
  assert.equal(a.response.ok && b.response.ok, true);
  assert.equal(a.ledger.world.gathers[0].amount, 240);
  assert.equal(b.ledger.world.gathers[0].amount, 100);
  assert.equal(nodes.stone_se.remaining, 0);
  const c = run(player('c'), start({ targetId: 'stone_se', expeditionId: 'g3' }), nodes);
  assert.equal(c.response.code, 'node_empty');
  assert.equal(c.ledger.world.gathers.length, 0);
});

test('Eigener Trupp: gleiche Stelle nicht doppelt, Helden und Soldaten nur einmal unterwegs', () => {
  const nodes = sanitizeNodeWorld(undefined);
  const l = player('a');
  const a = run(l, start({ huntTroops: { slinger: 60 }, itemIds: ['zara'] }), nodes);
  assert.equal(a.response.ok, true);
  assert.equal(run(a.ledger, start({ expeditionId: 'g2' }), nodes).response.code, 'node_own_busy');
  const other = run(a.ledger, start({ expeditionId: 'g2', targetId: 'fur_west', huntTroops: { slinger: 41 } }), nodes);
  assert.equal(other.response.code, 'invalid_troops', '60 von 100 sind unterwegs');
  assert.equal(run(a.ledger, start({ expeditionId: 'g2', targetId: 'fur_west', huntTroops: {}, itemIds: ['zara'] }), nodes).response.code, 'invalid_heroes', 'Held ist unterwegs');
  assert.equal(run(a.ledger, start({ expeditionId: 'g2', targetId: 'fur_west', huntTroops: { slinger: 40 } }), nodes).response.ok, true);
});

test('Abholen: erst bei Rückkehr, genau einmal, Rohstoff und Zusatzbeute werden gutgeschrieben', () => {
  const nodes = sanitizeNodeWorld(undefined);
  const a = run(player('a'), start({ targetId: 'stone_ne', huntTroops: { slinger: 20 } }), nodes);
  const job = a.ledger.world.gathers[0];
  assert.equal(job.amount, 160);
  const early = run(a.ledger, { type: 'gather_collect', expeditionId: 'g1' }, nodes, job.returnAt - 1);
  assert.equal(early.response.code, 'not_ready');
  const stoneBefore = a.ledger.resources.stone;
  const ok = run(a.ledger, { type: 'gather_collect', expeditionId: 'g1' }, nodes, job.returnAt);
  assert.equal(ok.response.ok, true, JSON.stringify(ok.response));
  assert.equal(ok.response.gatherCollected.amount, 160);
  assert.ok(ok.ledger.resources.stone >= stoneBefore + 160, 'Ertrag gutgeschrieben (plus Produktion)');
  assert.equal(ok.ledger.inventory.heroXp, (job.xp || 0) + (a.ledger.inventory.heroXp || 0));
  assert.equal(ok.ledger.world.gathers.length, 0);
  assert.equal(run(ok.ledger, { type: 'gather_collect', expeditionId: 'g1' }, nodes, job.returnAt + 1).response.code, 'no_gather', 'kein zweites Mal');
});

test('Erschöpfte Stelle wird zum Ende der Sammelzeit für alle neu gesetzt', () => {
  const nodes = sanitizeNodeWorld(undefined);
  const a = run(player('a'), start({ targetId: 'fur_west', huntTroops: { slinger: 20 } }), nodes);
  const job = a.ledger.world.gathers[0];
  assert.equal(settleNodes(nodes, job.gatherEndsAt - 1, [], Math.random).length, 0);
  assert.equal(settleNodes(nodes, job.gatherEndsAt, [], Math.random).length, 1);
  assert.equal(nodes.fur_west.remaining, nodes.fur_west.capacity);
  assert.equal(nodes.fur_west.spawnVersion, 1);
});

test('Marschplätze: Jagden und Sammelzüge zählen zusammen (höchstens 6)', () => {
  const nodes = sanitizeNodeWorld(undefined);
  let l = player('a', { troopTiers: { slinger: { 1: 600 }, clubman: {}, dinorider: {} } });
  const ids = ['wood_south', 'fur_west', 'meat_west', 'stone_nw', 'wood_nw', 'fur_se', 'wood_north'];
  const codes: string[] = [];
  ids.forEach((id, i) => {
    const r = run(l, start({ expeditionId: `g${i}`, targetId: id, huntTroops: { slinger: 5 } }), nodes);
    codes.push(r.response.ok ? 'ok' : r.response.code);
    l = r.ledger;
  });
  assert.deepEqual(codes, ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'busy']);
});

test('Ohne Sammelstellen-Welt (Tests/Altmodus) lehnt der Befehl sauber ab', () => {
  assert.equal(run(player('a'), start(), undefined).response.code, 'no_node');
});

test('Sammelzeit richtet sich nach der wirklich genommenen Menge, nicht nach der Tragekraft', () => {
  const nodes = sanitizeNodeWorld(undefined);
  const r = run(player('a'), start({ huntTroops: { slinger: 100 } }), nodes); // trägt 800, Stelle hat 75
  const job = r.ledger.world.gathers[0];
  const speed = gatherSpeedMult('wood', 0, 100, getVipRule(0).resProdPct, []);
  assert.equal((job.gatherEndsAt - job.arriveAt) / 1000, gatherDurationSec(75, 62, 75, speed));
});

test('Marschzeit: mindestens 20 Sekunden, auch wenn der Browser weniger meldet', () => {
  const r = run(player('a'), start({ travelSec: 1 }), sanitizeNodeWorld(undefined));
  assert.equal(r.ledger.world.gathers[0].arriveAt - (T0 + 1000), 20_000);
});

test('Abholen: genau die reservierte Menge wird gutgeschrieben (nicht mehr)', () => {
  const nodes = sanitizeNodeWorld(undefined);
  const a = run(player('a'), start({ targetId: 'stone_ne', huntTroops: { slinger: 20 } }), nodes);
  const job = a.ledger.world.gathers[0];
  const at = job.returnAt;
  const base = run(a.ledger, { type: 'stamina_claim' }, nodes, at); // gleicher Zeitpunkt ohne Abholen (Produktion gleich)
  const ok = run(a.ledger, { type: 'gather_collect', expeditionId: 'g1' }, nodes, at);
  assert.ok(Math.abs(ok.ledger.resources.stone - base.ledger.resources.stone - 160) < 0.01, `${ok.ledger.resources.stone} vs ${base.ledger.resources.stone}`);
});

test('Jagd mit sechs Sammelzügen unterwegs: kein siebter Marsch', () => {
  const nodes = sanitizeNodeWorld(undefined);
  let l = player('a', { troopTiers: { slinger: { 1: 600 }, clubman: {}, dinorider: {} } });
  ['wood_south', 'fur_west', 'meat_west', 'stone_nw', 'wood_nw', 'fur_se'].forEach((id, i) => {
    l = run(l, start({ expeditionId: `g${i}`, targetId: id, huntTroops: { slinger: 5 } }), nodes).ledger;
  });
  const h = executeEconomyCommand(l, 'u', { type: 'hunt_start', expeditionId: 'h1', targetId: 'dino_1', huntTroops: { slinger: 50 }, itemIds: [], travelSec: 60 } as any, {}, T0 + 1000, sanitizeDinoWorld(undefined, T0)) as any;
  assert.equal(h.response.code, 'busy');
});
