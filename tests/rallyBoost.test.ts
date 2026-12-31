/** Rallye-Tempo (gemeinsamer Marsch) und die Roulette-Geschenke der Spielleitung. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RallyBoostButtons } from '../src/components/RallyBoostButtons.tsx';
import { buildShopHTML } from '../src/game/shopView.js';
import { parseRallyDoc } from '../src/services/rallyService.ts';
import { boostJointMarch } from '../src/server/marchBoost.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { GIFT_ITEMS, PANEL_GIFTS } from '../src/shared/giftItems.ts';
import { WORLD_RALLY_TARGETS, rallyArrivesAt } from '../src/shared/rallyEngine.ts';
import { RALLY_BOOSTS, participantReturnAt } from '../src/shared/rallyJoin.ts';
import { ROULETTE_GIFTS, RULER_GOODS, addRouletteGift, emptyRoulette, rulerGoodLeft, rulerShopEndsAt } from '../src/shared/rouletteRules.ts';
import { chooseSkin, ownsObsidianVolcano } from '../src/shared/skinRules.ts';
import { weekIndex } from '../src/shared/weeklyRules.ts';
import { assertTranslated } from './fixtures/caveFight.ts';

const T0 = Date.UTC(2027, 0, 10, 12);
const member = (playerId: string, travelMs = 0) => ({ playerId, name: playerId, troops: { slinger: 1, rider: 0, clubber: 0 }, totalTroops: 1, power: 1, joinedAt: T0, claimed: false, travelMs });
/** Sammelt bis T0+60 s, marschiert 100 s. */
const rally = (over: object = {}) => ({
  rallyId: 'r1', leaderId: 'chef', status: 'gathering', createdAt: T0, gatherEndsAt: T0 + 60_000, marchDurationMs: 100_000, returnDurationMs: 100_000,
  target: WORLD_RALLY_TARGETS[0], participants: [member('chef'), member('ben', 40_000)], battleResult: null, ...over,
}) as any;
const back = () => rally({ status: 'resolved', battleResult: { victory: true, returnEndsAt: T0 + 260_000, participantOutcomes: {} } });
const boost = (r: any, uid: string, at: number, pct = 0.5) => boostJointMarch(r, uid, T0 + at, pct) as any;

test('Hinweg: Der Rest halbiert sich, die Ankunft aller rückt vor, der Heimweg bleibt', () => {
  const r = boost(rally(), 'chef', 80_000).rally;
  assert.equal(rallyArrivesAt(r), T0 + 120_000);
  assert.deepEqual([r.gatherEndsAt, r.returnDurationMs], [T0 + 60_000, 100_000], 'wer pünktlich war, bleibt pünktlich');
  assert.deepEqual(r.boosted, { out: true });
  assert.deepEqual(parseRallyDoc('r1', r).boosted, { out: true }, 'der Browser erfährt es');
  assert.equal(rallyArrivesAt(boost(rally(), 'chef', 60_000, 0.25).rally), T0 + 135_000);
});

test('Heimweg: Mitstreiter sind entsprechend früher zu Hause', () => {
  const r = boost(back(), 'chef', 200_000).rally;
  assert.equal(r.battleResult.returnEndsAt, T0 + 230_000);
  assert.equal(participantReturnAt(r, r.participants[1]), T0 + 270_000);
});

test('Nur der Starter, nur unterwegs, je Weg einmal', () => {
  const code = (r: any, uid: string, at: number) => boost(r, uid, at).code;
  assert.equal(code(rally(), 'ben', 80_000), 'not_leader');
  assert.equal(code(rally(), 'chef', 59_999), 'no_march');
  assert.equal(code(rally(), 'chef', 160_000), 'no_march', 'angekommen');
  assert.equal(code(back(), 'chef', 260_000), 'no_march', 'zu Hause');
  assert.equal(code(boost(rally(), 'chef', 80_000).rally, 'chef', 90_000), 'already_boosted');
  assert.equal(code({ ...back(), boosted: { out: true } }, 'chef', 200_000), undefined, 'der Heimweg zählt für sich');
});

const ledger = (inventory: Record<string, number>, over: object = {}) => {
  const r: any = reconcileEconomy(undefined, blob(inventory), [], 'u', T0, { authoritative: true });
  assert.ok(r.ok);
  return { ...r.ledger, ...over };
};
const blob = (inventory: Record<string, number>) => ({
  resources: { meat: 0, wood: 0, stone: 0, fur: 0 }, ember: 80, morale: 100, pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: 4, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 0, inventory, vipPoints: 0,
});

test('Befehl: verbraucht genau ein Item, bei Ablehnung keins', () => {
  const asked: unknown[] = [];
  const run = (l: any, itemId: string, no: unknown = null) =>
    executeEconomyCommand(l, 'u', { type: 'rally_boost', itemId, expeditionId: 'r1' } as any, { boostRally: (id: string, pct: number) => { asked.push([id, pct]); return no as any; } } as any, T0) as any;
  const l = ledger({ rally_boost_50: 1, march_boost_50: 1 });
  assert.equal(run(l, 'march_boost_50').response.code, 'invalid_item');
  assert.equal(run(l, 'constructor').response.ok, false);
  assert.equal(run(l, 'rally_boost_25').response.code, 'no_item');
  assert.deepEqual(asked, []);
  const no = run(l, 'rally_boost_50', { code: 'not_leader', error: 'x' });
  assert.deepEqual([no.response.code, no.ledger.inventory.rally_boost_50], ['not_leader', 1]);
  const ok = run(l, 'rally_boost_50');
  assert.deepEqual([ok.response.ok, ok.ledger.inventory.rally_boost_50, asked.at(-1)], [true, 0, ['r1', 0.5]]);
});

test('Knöpfe: nur für den Starter unterwegs und nur für vorhandene Items', () => {
  const boosts = [{ id: 'rally_boost_25', pct: 25, have: 0 }, { id: 'rally_boost_50', pct: 50, have: 2 }];
  const html = (r: any, playerId = 'chef', at = 80_000) => renderToStaticMarkup(createElement(RallyBoostButtons, { rally: r, playerId, nowMs: T0 + at, boosts }));
  assert.match(html(rally()), /rally_boost_50.*50 % \(2\)/);
  assert.doesNotMatch(html(rally()), /rally_boost_25/);
  assert.equal(html(rally(), 'ben'), '');
  assert.equal(html(rally(), 'chef', 10_000), '');
  assert.equal(html(rally({ boosted: { out: true } })), '');
});

test('Roulette-Laden: Rallye-Tempo, Uhr bis Montag und danach wieder volle Mengen', () => {
  for (const id of Object.keys(RALLY_BOOSTS)) assert.ok(RULER_GOODS.some((g) => g.item === id), id);
  const end = rulerShopEndsAt(T0);
  assert.equal(new Date(end).toISOString(), '2027-01-11T00:00:00.000Z');
  const good = RULER_GOODS.find((g) => g.item === 'rally_boost_50')!;
  const s = { ...emptyRoulette(), week: weekIndex(T0), bought: { rally_boost_50: good.limit } };
  assert.deepEqual([rulerGoodLeft(good, s, end - 1), rulerGoodLeft(good, s, end)], [0, good.limit]);
  const html = buildShopHTML({
    tab: 'roulette', now: T0, busy: false, sapphires: 0, resources: {}, vipLevel: 10, vipPoints: 300_000, roulette: s, bet: 'red', wheelAngle: 0, lastSpins: [], bonfire: 10,
    resourceLabels: {}, itemName: (id: string) => id, itemAccent: () => '', itemIcon: () => '', fmtNum: String, fmtInt: String,
  } as any);
  assert.match(html, /Neue Waren in<\/span><strong class="mono" id="shopRulerClock">[^<]*12:00:00</);
});

test('Auswahl der Verwaltung: Rucksack und Roulette, Kennungen eindeutig', () => {
  const ids = PANEL_GIFTS.map((g) => g.id);
  assert.equal(new Set(ids).size, GIFT_ITEMS.length + ROULETTE_GIFTS.length);
  for (const g of [...ROULETTE_GIFTS.map((x) => x.name), 'Rallye-Tempo 25 %', 'Rallye-Tempo 50 %']) assertTranslated(g);
  for (const text of ['Rallye beschleunigt!', 'Das ist kein Rallye-Tempo.', 'Kein Rallye-Tempo im Rucksack.', 'Rallye-Tempo kann nur der Starter der Rallye einsetzen.', 'Diese Rallye ist gerade nicht unterwegs.', 'Auf diesem Weg ist schon ein Rallye-Tempo eingesetzt.']) assertTranslated(text);
});

const items = [{ id: 'rulerPoints', label: 'Herrscherpunkte', quantity: 500 }, { id: 'obsidianFragment', label: 'Obsidian-Fragmente', quantity: 150 }, { id: 'rulerMarchSkin', label: 'Marschskin des Herrschers', quantity: 1 }, { id: 'rally_boost_25', label: 'Rallye-Tempo 25 %', quantity: 2 }];
function booked(l: any) {
  assert.deepEqual([l.roulette.points, l.roulette.fragments, l.roulette.ownsMarch, l.roulette.wearsMarch], [507, 200, true, undefined]);
  assert.equal(l.inventory.rally_boost_25, 2);
  for (const g of ROULETTE_GIFTS) assert.equal(l.inventory[g.id], undefined, `${g.id} gehört nicht in den Rucksack`);
  assert.deepEqual(sanitizeLedger(l)!.roulette, l.roulette, 'übersteht das Laden');
  assert.ok(ownsObsidianVolcano(l.roulette) && chooseSkin(l.roulette, 'ruler_march'));
}
const start = { roulette: { ...emptyRoulette(), points: 7, fragments: 60 } };

test('Geschenk der Spielleitung: beim Abgleich genau einmal gebucht, Antwort nennt den neuen Stand', () => {
  const gift = { code: 'SPIELLEITUNG-ABCDEF123456', title: 'T', summary: 'S', body: 'B', sender: 'Spielleitung', rewards: { resources: {}, sapphires: 0, items }, grantedAt: T0 };
  const prev = ledger({ bones: 1 }, { ...start, pendingGifts: [gift] });
  const first: any = reconcileEconomy(prev, blob({ bones: 1 }), [], 'u', T0 + 3000, { authoritative: true });
  booked(first.ledger);
  assert.equal(first.response.roulette.points, 507);
  assert.equal(first.response.giftsDelivered.length, 1);
  const again: any = reconcileEconomy(first.ledger, blob({ bones: 1, rally_boost_25: 2 }), [], 'u', T0 + 6000, { authoritative: true });
  booked(again.ledger);
  assert.equal(prev.roulette.points, 7, 'das alte Buch bleibt unberührt');
});

test('Geschenkcode: bucht dasselbe', () => {
  const r = executeEconomyCommand(ledger({ bones: 1 }, start), 'u', { type: 'gift_redeem', code: 'NEUJAHR27' } as any, { lookupGiftCode: () => ({ code: 'NEUJAHR27', title: 'T', summary: 'S', body: 'B', sender: 'L', items }) } as any, T0) as any;
  assert.equal(r.response.ok, true);
  booked(r.ledger);
  assert.equal(r.response.roulette.points, 507);
  assert.equal(addRouletteGift(undefined, 'rulerPoints', 5).points, 5, 'auch ohne Roulette-Stand');
});
