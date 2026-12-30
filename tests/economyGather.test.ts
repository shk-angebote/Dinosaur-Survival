import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { sanitizeNodeWorld, settleNodes } from '../src/server/nodeWorld.ts';
import { resolveNodeArrivals, type NodeFight } from '../src/server/nodeArrivals.ts';
import { awayTroops } from '../src/server/economyGather.ts';
import { gatherFightMails } from '../src/server/gatherReports.ts';
import { localizeMail } from '../src/shared/mailI18n.ts';
import { sanitizeMail } from '../src/shared/mailSync.ts';
import { sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { gatherCarryCapacity, gatherDurationSec, gatherSpeedMult, gatherTierBonus, gatherTierBonusPct, rollGatherBonus } from '../src/shared/gatherRules.ts';
import { sanitizeCompanions } from '../src/shared/companionRules.ts';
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
const run = (l: EconomyLedgerDTO, c: any, nodes: any, now = T0 + 1000, uid = 'u') => executeEconomyCommand(l, uid, c, {}, now, sanitizeDinoWorld(undefined, T0), nodes) as any;

/** Kleine Testwelt: Stellen, Spieler-Bücher, Auswertung der Ankünfte. */
function world(...uids: string[]) {
  const nodes = sanitizeNodeWorld(undefined);
  const books = new Map<string, EconomyLedgerDTO>(uids.map((u) => [u, player(u)]));
  const access = { get: (u: string) => books.get(u), put: (u: string, l: EconomyLedgerDTO) => void books.set(u, l) };
  const cmd = (uid: string, c: any, now = T0 + 1000) => {
    const r = run(books.get(uid)!, c, nodes, now, uid);
    books.set(uid, r.ledger);
    return r.response;
  };
  const settle = (now: number, rand: () => number = Math.random, onFight?: (fight: NodeFight) => void) => resolveNodeArrivals(nodes, now, [], rand, access, undefined, undefined, onFight);
  const job = (uid: string, id: string) => books.get(uid)!.world!.gathers!.find((g) => g.id === id)!;
  return { nodes, books, cmd, settle, job };
}
const lowRoll = () => 0; // Angreifer würfelt 0,88, Verteidiger 0,88: es zählt nur die Kampfkraft


test('Regeln: Tragekraft, Geschwindigkeit und Dauer wie im Browser', () => {
  for (const [h, t] of [[0, { slinger: 5 }], [1, {}], [2, { slinger: 10, clubman: 4 }], [3, { dinorider: 30 }], [1, { slinger: 100 }]] as const) {
    for (const cap of [60, 75, 340]) {
      assert.equal(gatherCarryCapacity(cap, h, t), Browser.computeGatherCarryCapacity({ capacity: cap }, new Array(h).fill('x'), t));
    }
  }
  const techs = ['axes', 'wedges', 'flint'];
  for (const res of ['wood', 'stone', 'meat', 'fur']) {
    for (const [vip, tt] of [[0, []], [9, techs], [19, ['axes']]] as const) {
      for (const [h, s] of [[1, 5], [3, 80], [0, 2]]) {
        assert.equal(gatherSpeedMult(res, h, s, vip, [...tt]), Browser.calcGatherSquadSpeedMult({ resource: res, heroIds: new Array(h).fill('x'), troops: { slinger: s }, vipResProdPct: vip, completedTechs: [...tt] }));
      }
    }
  }
  const node = { capacity: 230, baseGatherSec: 150, resource: 'wood' };
  for (const amt of [10, 100, 230]) {
    assert.equal(gatherDurationSec(230, 150, amt, 1.3), Browser.calcWorldGatherDurationSec({ nodeInfo: node, amount: amt, heroIds: [], troops: { slinger: 0 }, vipResProdPct: 30 }));
  }
  assert.deepEqual(rollGatherBonus(5, () => 0.1), { items: { bones: 1, goldenBones: 1 }, xp: 75 });
  assert.deepEqual(rollGatherBonus(4, () => 0.1), { items: { bones: 1 }, xp: 60 });
  assert.deepEqual(rollGatherBonus(8, () => 0.99), { items: {}, xp: 120 });
});

test('Start: noch nichts reserviert, Menge und Zeiten stehen erst nach der Ankunft fest', () => {
  const w = world('a');
  const r = w.cmd('a', start({ amount: 99999 }));
  assert.equal(r.ok, true, JSON.stringify(r));
  const j = w.job('a', 'g1');
  assert.equal(j.resolved, false);
  assert.equal(j.amount, 0);
  assert.equal(j.arriveAt, T0 + 1000 + 60_000);
  assert.equal(w.nodes.wood_south.remaining, 75, 'Vorrat unberührt');
  assert.deepEqual(w.nodes.wood_south.pending, [{ uid: 'a', marchId: 'g1', arriveAt: j.arriveAt }]);
  assert.equal(w.cmd('a', { type: 'gather_collect', expeditionId: 'g1' }, j.returnAt + 99_000_000).code, 'not_ready', 'unausgewertet: kein Abholen');
});

test('Ankunft an freier Stelle: besetzen, Menge und Zeit vom Server', () => {
  const w = world('a');
  w.cmd('a', start({ huntTroops: { slinger: 20 } }));
  assert.equal(w.settle(T0 + 1000 + 59_999).length, 0, 'zu früh');
  assert.equal(w.job('a', 'g1').resolved, false);
  w.settle(T0 + 1000 + 60_000);
  const j = w.job('a', 'g1');
  assert.equal(j.resolved, true);
  assert.equal(j.amount, 83, '20 Schleuderer tragen 160, die Stelle hat nur 75, dazu 11 % für die passende Stufe');
  assert.equal(w.nodes.wood_south.remaining, 0);
  assert.equal((j.gatherEndsAt - j.arriveAt) / 1000, gatherDurationSec(75, 62, 75, gatherSpeedMult('wood', 0, 20, getVipRule(0).resProdPct, [])));
  assert.equal(j.returnAt, j.gatherEndsAt + 60_000);
  assert.deepEqual(w.nodes.wood_south.holder, { uid: 'a', marchId: 'g1', arriveAt: j.arriveAt, gatherEndsAt: j.gatherEndsAt });
  assert.equal(w.nodes.wood_south.relocateAt, j.gatherEndsAt);
  assert.equal(w.nodes.wood_south.pending, undefined);
});

test('Pflicht: ohne Held und ohne Soldat kein Sammeln', () => {
  const w = world('a');
  assert.equal(w.cmd('a', start({ huntTroops: { slinger: 0 } })).code, 'no_squad');
  assert.equal(w.nodes.wood_south.pending, undefined);
  assert.equal(w.cmd('a', start({ huntTroops: {}, itemIds: ['zara'] })).ok, true, 'ein Held allein reicht');
});

test('Prüfung gegen das Buch: fremde Helden, zu viele Soldaten, doppelter Held, unbekannte Stelle', () => {
  const w = world('a');
  assert.equal(w.cmd('a', start({ itemIds: ['brak'] })).code, 'invalid_heroes');
  assert.equal(w.cmd('a', start({ itemIds: ['zara', 'zara'] })).code, 'invalid_heroes');
  assert.equal(w.cmd('a', start({ huntTroops: { slinger: 101 } })).code, 'invalid_troops');
  assert.equal(w.cmd('a', start({ targetId: 'gibt_es_nicht' })).code, 'no_node');
  assert.ok(Object.values(w.nodes).every((n) => !n.pending), 'nichts vorgemerkt');
});

test('Eigener Trupp: gleiche Stelle nicht doppelt, Helden und Soldaten nur einmal unterwegs', () => {
  const w = world('a');
  assert.equal(w.cmd('a', start({ huntTroops: { slinger: 60 }, itemIds: ['zara'] })).ok, true);
  assert.equal(w.cmd('a', start({ expeditionId: 'g2' })).code, 'node_own_busy');
  assert.equal(w.cmd('a', start({ expeditionId: 'g2', targetId: 'fur_west', huntTroops: { slinger: 41 } })).code, 'invalid_troops', '60 von 100 sind unterwegs');
  assert.equal(w.cmd('a', start({ expeditionId: 'g2', targetId: 'fur_west', huntTroops: {}, itemIds: ['zara'] })).code, 'invalid_heroes', 'Held ist unterwegs');
  assert.equal(w.cmd('a', start({ expeditionId: 'g2', targetId: 'fur_west', huntTroops: { slinger: 40 } })).ok, true);
});

test('Kampf: schwächerer Angreifer verliert, kehrt ohne Beute zurück, Besetzer behält alles', () => {
  const w = world('a', 'b');
  w.cmd('a', start({ targetId: 'stone_se', huntTroops: { slinger: 90 } }));              // kommt nach 60 s, trägt 340
  w.cmd('b', start({ expeditionId: 'gb', targetId: 'stone_se', huntTroops: { slinger: 5 }, travelSec: 120 })); // kommt nach 120 s
  w.settle(T0 + 1000 + 60_000, lowRoll);
  const a = w.job('a', 'g1');
  assert.equal(a.amount, 340);
  assert.ok(a.gatherEndsAt > T0 + 1000 + 120_000, 'Besetzer sammelt noch, wenn der Angreifer ankommt');
  w.settle(T0 + 1000 + 120_000, lowRoll);
  const b = w.job('b', 'gb');
  assert.equal(b.resolved, true);
  assert.equal(b.amount, 0);
  assert.equal(b.contest!.won, false);
  assert.equal(b.contest!.role, 'attacker');
  assert.equal(b.returnAt, T0 + 1000 + 120_000 + 120_000);
  assert.equal(w.job('a', 'g1').amount, 340, 'Besetzer unberührt');
  assert.equal(w.job('a', 'g1').contest!.won, true);
  assert.equal(w.nodes.stone_se.holder!.uid, 'a');
});

test('Kampf: stärkerer Angreifer vertreibt den Besetzer, der behält nur seinen Fortschritt', () => {
  const w = world('a', 'b');
  w.cmd('a', start({ targetId: 'stone_se', huntTroops: { slinger: 5 }, travelSec: 20 })); // trägt 60 von 340
  w.cmd('b', start({ expeditionId: 'gb', targetId: 'stone_se', huntTroops: { slinger: 95 }, travelSec: 40 }));
  w.settle(T0 + 1000 + 20_000, lowRoll);
  const a0 = { ...w.job('a', 'g1') };
  assert.equal(a0.amount, 60);
  const t = T0 + 1000 + 40_000;
  assert.ok(a0.gatherEndsAt > t);
  w.settle(t, lowRoll);
  const a = w.job('a', 'g1');
  const b = w.job('b', 'gb');
  const progress = (t - a0.arriveAt) / (a0.gatherEndsAt - a0.arriveAt);
  assert.equal(a.amount, Math.floor(60 * progress), 'Fortschritt des Besetzers');
  assert.equal(a.gatherEndsAt, t);
  assert.equal(a.returnAt, t + 20_000);
  assert.equal(a.contest!.role, 'defender');
  assert.equal(a.contest!.won, false);
  assert.equal(b.contest!.won, true);
  assert.equal(b.amount, 340 - a.amount < 95 * 8 ? 340 - a.amount : 95 * 8, 'Angreifer bekommt den Rest, höchstens seine Tragekraft');
  assert.equal(w.nodes.stone_se.holder!.uid, 'b');
  assert.equal(w.nodes.stone_se.remaining, 340 - a.amount - b.amount, 'Vorrat stimmt: nichts verloren, nichts doppelt');
});

test('Stelle nach dem Besetzer wieder frei: später ankommender Trupp besetzt sie ohne Kampf', () => {
  const w = world('a', 'b');
  w.cmd('a', start({ targetId: 'stone_se', huntTroops: { slinger: 5 }, travelSec: 20 })); // trägt 60 von 340
  w.cmd('b', start({ expeditionId: 'gb', targetId: 'stone_se', huntTroops: { slinger: 5 }, travelSec: 3000 }));
  w.settle(T0 + 1000 + 3_000_000, lowRoll);
  const b = w.job('b', 'gb');
  assert.equal(b.contest, undefined, 'kein Kampf');
  assert.equal(b.amount, 60);
  assert.equal(w.nodes.stone_se.remaining, 340 - 120);
  assert.equal(w.job('a', 'g1').amount, 60, 'erster Trupp behält alles');
});

test('Stelle zwischenzeitlich neu gesetzt: Trupp kommt mit leeren Händen zurück', () => {
  const w = world('a', 'b');
  w.cmd('a', start({ huntTroops: { slinger: 20 }, travelSec: 20 })); // leert wood_south
  w.cmd('b', start({ expeditionId: 'gb', huntTroops: { slinger: 5 }, travelSec: 3000 }));
  w.settle(T0 + 1000 + 3_000_000);
  const b = w.job('b', 'gb');
  assert.equal(b.resolved, true);
  assert.equal(b.amount, 0);
  assert.equal(b.items.bones, undefined);
  assert.equal(b.xp, 0);
  assert.equal(w.nodes.wood_south.spawnVersion, 1);
  assert.equal(w.nodes.wood_south.holder, undefined, 'neue Stelle ist unbesetzt');
});

test('Abholen: erst nach Auswertung und Rückkehr, genau einmal, Rohstoff und Zusatzbeute werden gutgeschrieben', () => {
  const w = world('a');
  w.cmd('a', start({ targetId: 'stone_ne', huntTroops: { slinger: 20 } }));
  w.settle(T0 + 1000 + 60_000);
  const job = w.job('a', 'g1');
  assert.equal(job.amount, 160);
  assert.equal(w.cmd('a', { type: 'gather_collect', expeditionId: 'g1' }, job.returnAt - 1).code, 'not_ready');
  const base = w.cmd('a', { type: 'stamina_claim' }, job.returnAt);
  const stoneBase = base.ok ? w.books.get('a')!.resources.stone : 0;
  const xpBase = w.books.get('a')!.inventory!.heroXp || 0;
  const ok = w.cmd('a', { type: 'gather_collect', expeditionId: 'g1' }, job.returnAt);
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.gatherCollected.amount, 160);
  assert.ok(Math.abs(w.books.get('a')!.resources.stone - stoneBase - 160) < 0.01);
  assert.equal(w.books.get('a')!.inventory!.heroXp, xpBase + job.xp);
  assert.equal(w.books.get('a')!.world!.gathers!.length, 0);
  assert.equal(w.cmd('a', { type: 'gather_collect', expeditionId: 'g1' }, job.returnAt + 1).code, 'no_gather', 'kein zweites Mal');
});

test('Erschöpfte Stelle wird zum Ende der Sammelzeit des Besetzers für alle neu gesetzt', () => {
  const w = world('a');
  w.cmd('a', start({ targetId: 'fur_west', huntTroops: { slinger: 20 } }));
  w.settle(T0 + 1000 + 60_000);
  const job = w.job('a', 'g1');
  assert.equal(w.nodes.fur_west.remaining, 0);
  w.settle(job.gatherEndsAt - 1);
  assert.equal(w.nodes.fur_west.spawnVersion, 0);
  w.settle(job.gatherEndsAt);
  assert.equal(w.nodes.fur_west.spawnVersion, 1);
  assert.equal(w.nodes.fur_west.remaining, w.nodes.fur_west.capacity);
});

test('Marschplätze: Jagden und Sammelzüge zählen zusammen (höchstens 6)', () => {
  const nodes = sanitizeNodeWorld(undefined);
  let l = player('a', { troopTiers: { slinger: { 1: 600 }, clubman: {}, dinorider: {} } });
  const codes: string[] = [];
  ['wood_south', 'fur_west', 'meat_west', 'stone_nw', 'wood_nw', 'fur_se', 'wood_north'].forEach((id, i) => {
    const r = run(l, start({ expeditionId: `g${i}`, targetId: id, huntTroops: { slinger: 5 } }), nodes);
    codes.push(r.response.ok ? 'ok' : r.response.code);
    l = r.ledger;
  });
  assert.deepEqual(codes, ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'busy']);
  const h = executeEconomyCommand(l, 'u', { type: 'hunt_start', expeditionId: 'h1', targetId: 'dino_1', huntTroops: { slinger: 50 }, itemIds: [], travelSec: 60 } as any, {}, T0 + 1000, sanitizeDinoWorld(undefined, T0)) as any;
  assert.equal(h.response.code, 'busy');
});

test('Ohne Sammelstellen-Welt (Tests/Altmodus) lehnt der Befehl sauber ab', () => {
  assert.equal(run(player('a'), start(), undefined).response.code, 'no_node');
});

test('Sammelzeit richtet sich nach der wirklich genommenen Menge, nicht nach der Tragekraft', () => {
  const w = world('a');
  w.cmd('a', start({ huntTroops: { slinger: 100 } })); // trägt 800, Stelle hat 75
  w.settle(T0 + 1000 + 60_000);
  const job = w.job('a', 'g1');
  const speed = gatherSpeedMult('wood', 0, 100, getVipRule(0).resProdPct, []);
  assert.equal((job.gatherEndsAt - job.arriveAt) / 1000, gatherDurationSec(75, 62, 75, speed));
});

test('Marschzeit: mindestens 20 Sekunden, auch wenn der Browser weniger meldet', () => {
  const w = world('a');
  w.cmd('a', start({ travelSec: 1 }));
  assert.equal(w.job('a', 'g1').arriveAt - (T0 + 1000), 20_000);
});

test('Reihenfolge: Ankünfte werden nach Ankunftszeit ausgewertet, nicht nach Startzeit', () => {
  const w = world('a', 'b');
  w.cmd('b', start({ expeditionId: 'gb', targetId: 'stone_se', huntTroops: { slinger: 5 }, travelSec: 3000 }), T0 + 1000);   // startet zuerst, kommt zuletzt
  w.cmd('a', start({ targetId: 'stone_se', huntTroops: { slinger: 5 }, travelSec: 20 }), T0 + 2000);                         // startet später, kommt zuerst
  w.settle(T0 + 4_000_000, lowRoll);
  assert.equal(w.job('a', 'g1').amount, 60);
  assert.equal(w.job('a', 'g1').contest, undefined);
  assert.equal(w.job('b', 'gb').contest, undefined, 'Besetzer war längst fertig: kein Kampf');
  assert.equal(w.job('b', 'gb').amount, 60);
});

test('Forschung und VIP verkürzen die Sammelzeit auf dem Server', () => {
  const plain = world('a');
  plain.cmd('a', start({ huntTroops: { slinger: 20 } }));
  plain.settle(T0 + 1000 + 60_000);
  const techs = world('a');
  techs.books.set('a', player('a', { economyInputs: { ...structuredClone(NEUTRAL_INPUTS), completedTechs: ['axes'] } }));
  techs.cmd('a', start({ huntTroops: { slinger: 20 } }));
  techs.settle(T0 + 1000 + 60_000);
  const t1 = plain.job('a', 'g1');
  const t2 = techs.job('a', 'g1');
  assert.ok(t2.gatherEndsAt - t2.arriveAt < t1.gatherEndsAt - t1.arriveAt, 'Axt-Forschung macht Holz schneller');
  assert.equal((t2.gatherEndsAt - t2.arriveAt) / 1000, gatherDurationSec(75, 62, 75, gatherSpeedMult('wood', 0, 20, getVipRule(0).resProdPct, ['axes'])));
});

test('Kampf: bei gleicher Kraft entscheidet der Glücksfaktor (±12 %), nie die Anfrage', () => {
  const hi = () => 0.99;
  const w = world('a', 'b');
  w.cmd('a', start({ targetId: 'stone_se', huntTroops: { slinger: 50 }, travelSec: 20 }));
  w.cmd('b', start({ expeditionId: 'gb', targetId: 'stone_se', huntTroops: { slinger: 50 }, travelSec: 40 }));
  // Angreifer würfelt zuerst, danach der Besetzer: 0,99 beim Angreifer, 0,01 beim Besetzer wäre ein Sieg; hier gleiche Würfe = Gleichstand = Sieg des Angreifers
  w.settle(T0 + 1000 + 40_000, hi);
  assert.equal(w.job('b', 'gb').contest!.won, true, 'Gleichstand geht an den Angreifer');
  assert.equal(w.job('b', 'gb').contest!.ownPower, w.job('a', 'g1').contest!.ownPower);
});

test('Eigener Trupp: wartet ein fertiger, noch nicht abgeholter Trupp an der Stelle, darf ein neuer starten', () => {
  const w = world('a');
  w.cmd('a', start({ targetId: 'stone_se', huntTroops: { slinger: 5 }, travelSec: 20 }), T0 + 1000);
  w.settle(T0 + 1000 + 20_000);
  const j = w.job('a', 'g1');
  assert.equal(w.cmd('a', start({ expeditionId: 'g2', targetId: 'stone_se', huntTroops: { slinger: 5 } }), j.arriveAt + 1000).code, 'node_own_busy', 'sammelt noch');
  assert.equal(w.cmd('a', start({ expeditionId: 'g2', targetId: 'stone_se', huntTroops: { slinger: 5 } }), j.gatherEndsAt + 1000).ok, true, 'fertig, nur noch nicht abgeholt');
});

test('Feuerring: Sammeln an einer besetzten Stelle ist ein Angriff, an einer freien nicht', () => {
  const w = world('a', 'b');
  w.books.get('b')!.shieldUntil = T0 + 3_600_000;
  w.cmd('a', start({ targetId: 'stone_se', huntTroops: { slinger: 90 } }));
  w.settle(T0 + 1000 + 60_000, lowRoll);
  const at = T0 + 1000 + 61_000;
  const attack = start({ expeditionId: 'gb', targetId: 'stone_se', huntTroops: { slinger: 5 }, travelSec: 120 });
  assert.equal(w.cmd('b', attack, at).code, 'shield_warning');
  assert.equal(w.books.get('b')!.shieldUntil, T0 + 3_600_000);
  assert.equal(w.cmd('b', { ...attack, acceptShieldLoss: true }, at).ok, true);
  assert.equal(w.books.get('b')!.shieldUntil, 0);
  assert.equal(w.books.get('b')!.shieldLockUntil, at + 30 * 60_000);
  // Freie Stelle: kein Angriff, der Ring bleibt
  w.books.get('a')!.shieldUntil = T0 + 3_600_000;
  assert.equal(w.cmd('a', start({ expeditionId: 'g2', targetId: 'wood_south', huntTroops: { slinger: 5 } }), at).ok, true);
  assert.equal(w.books.get('a')!.shieldUntil, T0 + 3_600_000);
});

test('Feuerring: Kommt es erst bei der Ankunft zum Kampf, erlischt der Ring des Angreifers dann', () => {
  const w = world('a', 'b');
  w.books.get('b')!.shieldUntil = T0 + 3_600_000;
  w.cmd('a', start({ targetId: 'stone_se', huntTroops: { slinger: 90 } }));
  assert.equal(w.cmd('b', start({ expeditionId: 'gb', targetId: 'stone_se', huntTroops: { slinger: 5 }, travelSec: 120 })).ok, true);
  w.settle(T0 + 1000 + 60_000, lowRoll);
  assert.equal(w.books.get('b')!.shieldUntil, T0 + 3_600_000, 'unterwegs brennt er noch');
  w.settle(T0 + 1000 + 120_000, lowRoll);
  assert.equal(w.books.get('b')!.shieldUntil, 0);
  assert.equal(w.books.get('b')!.shieldLockUntil, T0 + 1000 + 120_000 + 30 * 60_000);
  assert.equal(w.books.get('a')!.shieldLockUntil, undefined, 'der Verteidiger verliert nichts');
});

// ---- Rückruf (Befehl gather_recall) ----
const recall = (id = 'g1') => ({ type: 'gather_recall', expeditionId: id });
const collect = (id = 'g1') => ({ type: 'gather_collect', expeditionId: id });

test('Rückruf auf dem Hinweg: Der Trupp dreht um, wo er ist, und an der Stelle ändert sich nichts', () => {
  const w = world('a');
  w.cmd('a', start({ itemIds: ['zara'], huntTroops: { slinger: 100 } }));
  const t = T0 + 1000 + 20_000;
  assert.equal(w.cmd('a', recall(), t).ok, true);
  const { arriveAt, gatherEndsAt, returnAt, resolved, amount, items, xp } = w.job('a', 'g1');
  assert.deepEqual([arriveAt, gatherEndsAt, returnAt, resolved, amount, items, xp], [t, t, t + 20_000, true, 0, {}, 0]);
  assert.deepEqual([w.nodes.wood_south.pending, w.nodes.wood_south.holder, w.nodes.wood_south.remaining], [undefined, undefined, 75]);
  assert.deepEqual(w.settle(T0 + 1000 + 60_000), [], 'auch zur geplanten Ankunft passiert dort nichts');
  assert.equal(w.cmd('a', collect(), t + 19_999).code, 'not_ready');
  const back = w.cmd('a', collect(), t + 20_000);
  assert.deepEqual([back.ok, back.gatherCollected.amount, back.gatherCollected.items, back.gatherCollected.xp], [true, 0, {}, 0]);
  assert.equal(w.books.get('a')!.weekly, undefined, 'zählt nicht als Sammelauftrag der Woche');
  assert.equal(w.cmd('a', start({ expeditionId: 'g2', itemIds: ['zara'], huntTroops: { slinger: 100 } }), t + 20_000).ok, true, 'alle sind gleich wieder einsatzbereit');
});

test('Rückruf gleich nach dem Losschicken: Der Heimweg dauert mindestens anderthalb Sekunden', () => {
  const w = world('a');
  w.cmd('a', start());
  w.cmd('a', recall(), T0 + 1100);
  assert.equal(w.job('a', 'g1').returnAt, T0 + 1100 + 1500);
});

test('Rückruf beim Sammeln: Er bringt mit, was er schon hat, der Rest gehört wieder der Stelle, und sie ist frei', () => {
  const w = world('a', 'b');
  w.books.get('a')!.heroes!.krag = { unlocked: true, level: 1, stars: 1, skills: { pvp: [1, 1, 1], pve: [1, 1, 6] } } as never;
  w.cmd('a', start({ targetId: 'stone_se', itemIds: ['krag'], huntTroops: { slinger: 60 } }));
  w.settle(T0 + 1000 + 60_000);
  const before = { ...w.job('a', 'g1') };
  assert.deepEqual([before.amount, w.nodes.stone_se.remaining], [449, 0], '340 aus der Stelle, dazu 32 % von Krag');
  const half = before.arriveAt + (before.gatherEndsAt - before.arriveAt) / 2;
  assert.equal(w.cmd('a', recall(), half).ok, true);
  const job = w.job('a', 'g1');
  assert.deepEqual([job.amount, job.gatherEndsAt, job.returnAt], [Math.round(170 * 1.32), half, half + 60_000]);
  assert.deepEqual([job.items, job.xp], [{}, Math.floor(before.xp / 2)], 'Knochen gibt es nur für einen vollen Sammelzug');
  assert.deepEqual([w.nodes.stone_se.remaining, w.nodes.stone_se.holder, w.nodes.stone_se.relocateAt], [170, undefined, undefined]);
  // Die Stelle bleibt, wo sie ist, und der nächste Trupp findet sie frei
  w.settle(before.gatherEndsAt + 1);
  assert.equal(w.nodes.stone_se.spawnVersion, 0);
  w.cmd('b', start({ expeditionId: 'gb', targetId: 'stone_se', huntTroops: { slinger: 5 } }), half + 1000);
  w.settle(half + 61_000);
  assert.deepEqual([w.job('b', 'gb').contest, w.job('b', 'gb').amount], [undefined, 60]);
  const stone = w.books.get('a')!.resources.stone;
  const back = w.cmd('a', collect(), job.returnAt);
  assert.equal(back.gatherCollected.amount, 224);
  assert.ok(Math.abs(w.books.get('a')!.resources.stone - stone - 224) < 1);
  assert.equal(w.books.get('a')!.weekly, undefined, 'ein abgebrochener Sammelzug zählt nicht für die Woche');
});

test('Rückruf: nach dem Sammeln, beim zweiten Mal und bei fremden Trupps geht es nicht mehr', () => {
  const w = world('a', 'b');
  w.cmd('a', start({ targetId: 'stone_se' }));
  w.settle(T0 + 1000 + 60_000);
  const job = structuredClone(w.job('a', 'g1'));
  assert.equal(w.cmd('b', recall(), job.arriveAt + 1000).code, 'no_gather', 'ein fremder Trupp');
  assert.equal(w.cmd('a', recall('gibt_es_nicht'), job.arriveAt + 1000).code, 'no_gather');
  assert.equal(w.cmd('a', recall(), job.gatherEndsAt).code, 'too_late');
  assert.deepEqual(w.job('a', 'g1'), job, 'der Sammelzug läuft unverändert weiter');
  w.cmd('a', start({ expeditionId: 'g2' }), job.gatherEndsAt);
  w.cmd('a', recall('g2'), job.gatherEndsAt + 5000);
  const turned = structuredClone(w.job('a', 'g2'));
  assert.equal(w.cmd('a', recall('g2'), job.gatherEndsAt + 6000).code, 'too_late');
  assert.deepEqual(w.job('a', 'g2'), turned);
});

test('Rückruf: Der Stand übersteht das Speichern, und ein voller Sammelzug zählt weiter für die Woche', () => {
  const w = world('a');
  w.cmd('a', start());
  w.cmd('a', recall(), T0 + 5000);
  const saved = sanitizeLedger(JSON.parse(JSON.stringify(w.books.get('a'))))!;
  assert.deepEqual(saved.world!.gathers, w.books.get('a')!.world!.gathers);
  const v = world('a');
  v.cmd('a', start());
  v.settle(T0 + 1000 + 60_000);
  v.cmd('a', collect(), v.job('a', 'g1').returnAt);
  assert.equal(v.books.get('a')!.weekly!.counts.gathers, 1);
});

test('server.ts: Der Rückruf ist als Befehl freigeschaltet, und alle erfahren, dass die Stelle wieder frei ist', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(server, /const COMMAND_TYPES = \[[^\]]*'gather_recall',/);
  assert.match(server, /type === 'gather_recall' \? result\.ledger\.world\?\.gathers[\s\S]{0,420}?nodeToSpawn\(x\) \}\);\s+syncNodeOccupant\(x, Date\.now\(\)\);/);
});

// ---- Zuschlag für Soldaten, deren Stufe zur Stelle passt ----
test('Passende Soldatenstufe: Soldaten ab der Stufe der Stelle bringen mehr heim, im Trupp zählt ihr Anteil', () => {
  assert.deepEqual([1, 4, 7, 8].map(gatherTierBonusPct), [11, 20, 29, 32]);
  // Losgeschickt wird nach Art, nicht nach Stufe: Es zählt, wie viele Soldaten dieser Art im Dorf die Stufe haben
  const tiers = { slinger: { 1: 50, 4: 30, 6: 20 }, clubman: { 4: 10 }, dinorider: { 3: 10 } };
  const bonus = (troops: object, level = 4) => Number(gatherTierBonus(level, troops, tiers).toFixed(4));
  assert.equal(bonus({ clubman: 10 }), 0.2);
  assert.equal(bonus({ slinger: 10 }), 0.1, 'jeder zweite Schleuderer hat Stufe 4');
  assert.equal(bonus({ dinorider: 5 }), 0);
  assert.equal(bonus({ clubman: 5, dinorider: 15 }), 0.05);
  assert.equal(bonus({ dinorider: 5 }, 1), 0.11, 'an einer Stelle der Stufe 1 passt jeder');
  assert.equal(bonus({}), 0, 'nur Helden');
  assert.equal(gatherTierBonus(4, { slinger: 10 }, undefined), 0);
  assert.equal(gatherTierBonus(4, { slinger: 10 }, { slinger: {} }), 0);
});

test('Zuschlag auf dem Server: Die Stelle verliert gleich viel, der Trupp bringt mehr heim, zusammen mit den Helden', () => {
  const w = world('a');
  Object.assign(w.books.get('a')!.troops!.tiers, { slinger: { 1: 50, 8: 50 } });
  w.books.get('a')!.heroes!.krag = { unlocked: true, level: 1, stars: 1, skills: { pvp: [1, 1, 1], pve: [1, 1, 6] } } as never;
  w.cmd('a', start({ targetId: 'stone_se', huntTroops: { slinger: 60 } }));
  w.settle(T0 + 1000 + 60_000);
  const job = w.job('a', 'g1');
  assert.deepEqual([job.amount, w.nodes.stone_se.remaining], [Math.round(340 * 1.145), 0], 'halber Trupp über Stufe 7: +14,5 %');
  // Neue Soldaten während des Sammelns ändern nichts mehr: Der Rest für die Stelle stimmt auf die Einheit
  Object.assign(w.books.get('a')!.troops!.tiers, { slinger: { 1: 5000 } });
  const half = job.arriveAt + (job.gatherEndsAt - job.arriveAt) / 2;
  w.cmd('a', recall(), half);
  assert.deepEqual([w.job('a', 'g1').amount, w.nodes.stone_se.remaining], [Math.round(170 * 1.145), 170]);

  const both = world('a');
  Object.assign(both.books.get('a')!.troops!.tiers, { slinger: { 7: 100 } });
  both.books.get('a')!.heroes!.krag = { unlocked: true, level: 1, stars: 1, skills: { pvp: [1, 1, 1], pve: [1, 1, 6] } } as never;
  both.cmd('a', start({ targetId: 'stone_se', itemIds: ['krag'], huntTroops: { slinger: 60 } }));
  both.settle(T0 + 1000 + 60_000);
  assert.equal(both.job('a', 'g1').amount, Math.round(340 * 1.61), '29 % für die Stufe und 32 % von Krag');
  assert.deepEqual(sanitizeLedger(JSON.parse(JSON.stringify(both.books.get('a'))))!.world!.gathers, both.books.get('a')!.world!.gathers, 'übersteht das Speichern');
});

// ---- Verluste und Bericht nach einem Kampf um die Stelle ----
const NOBODY = { slinger: 0, clubman: 0, dinorider: 0 };
/** a sammelt mit 40 Schleuderern an stone_se, b kommt 20 s später mit 90 an. */
function fought(rand = lowRoll, over: any = {}) {
  const w = world('a', 'b', 'c');
  const fights: any[] = [];
  w.cmd('a', start({ targetId: 'stone_se', huntTroops: { slinger: 40 }, travelSec: 20, ...over.a }));
  w.cmd('b', start({ expeditionId: 'gb', targetId: 'stone_se', huntTroops: { slinger: 90 }, travelSec: 40, ...over.b }));
  w.settle(T0 + 21_000, rand);
  const before = structuredClone({ a: w.job('a', 'g1'), b: w.job('b', 'gb') });
  w.settle(T0 + 41_000, rand, (x) => fights.push(structuredClone({ ...x, attacker: x.attacker, defender: x.defender })));
  return { w, fights, before, at: T0 + 41_000 };
}

test('Kampf um eine Stelle: Der Server rechnet die Verwundeten beider Seiten und bucht sie, der Browser meldet nichts mehr', () => {
  const { w, before, at } = fought();
  const [a, b] = [w.job('a', 'g1'), w.job('b', 'gb')];
  // 90 gegen 40 Schleuderer: 2,25-fache Kraft, also 7 % beim Sieger und 34,5 % beim Verlierer
  assert.deepEqual(a.contest, { role: 'defender', won: false, ownPower: before.a.squadPower, otherPower: before.b.squadPower, otherUid: 'b', at, lost: { ...NOBODY, slinger: 14 } });
  assert.deepEqual(b.contest, { role: 'attacker', won: true, ownPower: before.b.squadPower, otherPower: before.a.squadPower, otherUid: 'a', at, lost: { ...NOBODY, slinger: 6 } });
  assert.deepEqual([a.troops.slinger, b.troops.slinger], [26, 84], 'die Verwundeten gehören nicht mehr zum Trupp');
  assert.deepEqual(w.books.get('a')!.troops!.pending, [{ id: `gather:${at}:g1`, mode: 'infirmary', troops: { ...NOBODY, slinger: 14 } }]);
  assert.deepEqual(w.books.get('b')!.troops!.pending, [{ id: `gather:${at}:gb`, mode: 'infirmary', troops: { ...NOBODY, slinger: 6 } }]);
  // Bis zum Abgleich fehlt niemand doppelt: 26 im Trupp und 14 Verwundete
  assert.equal(awayTroops(w.books.get('a')!).slinger, 40);
  assert.equal(b.amount, Math.min(340 - a.amount, 84 * 8), 'getragen wird nur, was die übrigen tragen');

  // Beim nächsten Abgleich zieht der Server sie ab und meldet sie genau einmal
  const synced: any = reconcileEconomy(w.books.get('a'), blob(), [], 'a', at + 5000, { authoritative: true });
  assert.deepEqual(synced.response.casualties.map((c: any) => [c.id, c.mode, c.troops]), [[`gather:${at}:g1`, 'infirmary', { ...NOBODY, slinger: 14 }]]);
  assert.equal(synced.ledger.troops.tiers.slinger[1], 86);
  assert.equal(awayTroops(synced.ledger).slinger, 26);
  assert.deepEqual(synced.ledger.world.gathers, w.books.get('a')!.world!.gathers, 'Kampf und Trupp überstehen den Abgleich');
});

test('Kampf um eine Stelle: Wer gewonnen hat, tritt im nächsten Kampf mit den übrigen Soldaten an', () => {
  const { w, before } = fought();
  const left = w.job('b', 'gb').squadPower;
  assert.ok(left < before.b.squadPower && left > before.b.squadPower * 0.9, `${left} statt ${before.b.squadPower}`);
  w.cmd('c', start({ expeditionId: 'gc', targetId: 'stone_se', huntTroops: { slinger: 88 }, travelSec: 20 }), T0 + 42_000);
  w.settle(T0 + 62_000, lowRoll);
  assert.equal(w.job('b', 'gb').contest!.ownPower, left);
  assert.equal(w.job('c', 'gc').contest!.won, true, '88 frische schlagen die 84, die nach dem ersten Kampf übrig sind');
});

test('Kampf um eine Stelle: Schon zwei Soldaten einer Art haben einen Verwundeten, ein Trupp nur mit Helden keinen', () => {
  // 2 gegen 2: 17 % und 22 % wären gerundet niemand
  const lostOf = (n: number) => {
    const { w } = fought(lowRoll, { a: { huntTroops: { slinger: n } }, b: { huntTroops: { slinger: n } } });
    return [w.job('a', 'g1').contest!.lost.slinger, w.job('b', 'gb').contest!.lost.slinger];
  };
  assert.deepEqual([lostOf(1), lostOf(2)], [[0, 0], [1, 1]]);
  const heroOnly = fought(lowRoll, { a: { huntTroops: {}, itemIds: ['zara'] } });
  assert.deepEqual(heroOnly.w.job('a', 'g1').contest!.lost, NOBODY);
  assert.equal(heroOnly.w.books.get('a')!.troops!.pending, undefined);
});

test('Bericht: Beide Seiten bekommen dieselben Zahlen aus dem Server-Buch, nichts ist geschätzt', () => {
  const { w, fights, before, at } = fought(lowRoll, { a: { itemIds: ['zara'] } });
  assert.equal(fights.length, 1);
  const who = (uid: string) => ({ name: uid === 'a' ? 'Alpha' : 'Beta', tag: uid === 'a' ? 'AAA' : undefined, tile: uid === 'a' ? { x: 100, y: 200 } : { x: 300, y: 400 } });
  const mails = gatherFightMails(fights[0], who);
  assert.deepEqual(mails.map((m) => m.uid), ['b', 'a']);
  const [atk, def] = mails.map((m) => m.mail);
  const place = 'Magmakern-Basaltklippe';
  assert.deepEqual([atk.id, atk.title, atk.outcome, atk.combatRole, atk.summary, atk.createdAt], [`srv_gather_${at}_gb_attacker`, 'Angreifer Sieg', 'victory', 'attacker', 'Du hast Alpha besiegt!', at]);
  assert.deepEqual([def.id, def.title, def.outcome, def.combatRole, def.summary], [`srv_gather_${at}_gb_defender`, 'Defensive Niederlage', 'defeat', 'defender', `Beta hat deine Schwadron bei ${place} besiegt!`]);
  const [da, dd] = [atk.combatDetail!, def.combatDetail!];
  assert.deepEqual(da.attacker, dd.attacker, 'dieselben Zahlen für beide');
  assert.deepEqual(da.defender, dd.defender);
  const [a, b] = [w.job('a', 'g1'), w.job('b', 'gb')];
  assert.deepEqual(da.attacker, {
    name: 'Beta', allianceTag: null, coordinates: { x: 300, y: 400 }, power: before.b.squadPower, powerLost: before.b.squadPower - b.squadPower,
    squadTotal: 90, fallen: 0, injured: b.contest!.lost.slinger, lightlyInjured: 0, survivors: 90 - b.contest!.lost.slinger,
    heroes: [], troops: { ...NOBODY, slinger: 90, tier: 1 }, statBonuses: [],
  });
  assert.deepEqual([dd.defender.name, dd.defender.allianceTag, dd.defender.squadTotal, dd.defender.injured], ['Alpha', 'AAA', 40, a.contest!.lost.slinger]);
  assert.deepEqual(dd.defender.heroes.map((h) => [h.id, h.level]), [['zara', 1]]);
  const node = w.nodes.stone_se;
  assert.deepEqual(da.coordinates, { x: Math.round(node.xPct * 12), y: Math.round(node.yPct * 12), label: place });
  // Was der Vertriebene schon hatte, bringt er mit; der Sieger sammelt den Rest
  assert.deepEqual(dd.lootResources, { stone: a.amount });
  assert.equal(da.lootResources, undefined);
  assert.match(atk.body, new RegExp(`Sammelstelle „${place}“ erobert \\(Trupp sammelt ${b.amount} Stein\\)`));
  for (const m of [atk, def]) assert.deepEqual(sanitizeMail(m), m, 'das Postfach nimmt ihn an');
});

test('Bericht: abgewehrter Angriff, und alles lässt sich übersetzen', () => {
  const { fights } = fought(lowRoll, { b: { huntTroops: { slinger: 10 } } });
  const mails = gatherFightMails(fights[0], (uid) => ({ name: uid, tile: { x: 1, y: 2 } })).map((m) => m.mail);
  assert.deepEqual(mails.map((m) => [m.title, m.outcome, m.combatDetail!.lootResources]), [['Angreifer Niederlage', 'defeat', undefined], ['Defensive Sieg', 'victory', undefined]]);
  assert.equal(mails[1].summary, 'Du hast den Angriff von b abgewehrt!');
  for (const m of [...mails, ...gatherFightMails(fought().fights[0], (uid) => ({ name: uid, tile: { x: 1, y: 2 } })).map((x) => x.mail)]) {
    const en = localizeMail(m, 'en');
    for (const text of [en.title, en.sender, en.summary, ...en.body.split('\n'), en.combatDetail!.ruleSummary, ...en.combatDetail!.roundLogs, en.combatDetail!.coordinates.label!]) {
      assert.doesNotMatch(text, /[äöüß„]|Sammelstelle|Angreifer|Verteidiger|Stein\b|Basaltklippe|Kampf|Gefecht/, text);
    }
  }
});

test('Anbindung: Jeder Kampf um eine Stelle landet als Bericht in beiden Postfächern, und die Karte zeigt die neue Kraft des Besetzers', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(server, /worldStore\.settleNodeWorld\(nowMs, Math\.random, \(fight\) => \{\s+for \(const \{ uid, mail \} of gatherFightMails\(fight, fightParty\)\) mailboxes\.deliver\(uid, mail\);/);
  assert.match(server, /if \(prev && prev\.marchId === h\.marchId && prev\.squadPower === job\.squadPower\) return;/);
});

test('Wildschwein: mehr Ertrag; beim Rückruf bleiben die Geschliffenen Steine anteilig', () => {
  const w = world('a', 'b');
  for (const uid of ['a', 'b']) {
    const l = w.books.get(uid)!;
    l.buildings.stable = { level: 1, workers: 0 } as never;
    l.companions = sanitizeCompanions({ active: 'boar', pets: { boar: { unlocked: true, level: 30, stars: 5 } } });
  }
  assert.equal(w.cmd('a', start()).ok, true);
  const arrive = w.job('a', 'g1').arriveAt;
  w.settle(arrive, () => 0.5);
  const job = w.job('a', 'g1');
  assert.ok((job.yieldMult ?? 1) >= 1.15);
  const stones = job.items.companionStone;
  assert.ok(stones >= 1);
  assert.equal(w.cmd('a', recall(), job.gatherEndsAt - 1).ok, true);
  assert.equal(w.job('a', 'g1').items.companionStone, Math.floor(stones * 0.999) || undefined);
});

test('Zufallsfunde: Teleport und Beschleuniger kommen mit dem Sammeltrupp nach Hause', () => {
  const w = world('u');
  assert.equal(w.cmd('u', start({ huntTroops: { slinger: 100 } })).ok, true);
  w.settle(w.job('u', 'g1').arriveAt, () => 0);
  const job = w.job('u', 'g1');
  assert.deepEqual([job.items.teleportItem, job.items.speedup_build_24h], [1, 1]);
  assert.deepEqual([w.books.get('u')!.playDrops!.speedups, w.books.get('u')!.playDrops!.teleports], [1, 1]);
  w.cmd('u', { type: 'gather_collect', expeditionId: 'g1' }, job.returnAt);
  assert.equal(w.books.get('u')!.inventory!.teleportItem, 1);
});
