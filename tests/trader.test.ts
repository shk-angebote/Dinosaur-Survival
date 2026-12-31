/** Wanderhändler: Auslage, Aktualisierungen und Kauf auf dem Server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { runTraderCommand } from '../src/server/economyTrader.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { GIFT_ITEMS } from '../src/shared/giftItems.ts';
import { TRADER, TRADER_ITEMS, rollTrader, traderFreeLeft, traderRefreshCost, traderUnit } from '../src/shared/traderRules.ts';
import { buildShopHTML, shopClock } from '../src/game/shopView.js';
import { SAPPHIRE_GOODS } from '../src/shared/shopGoods.ts';
import { weekIndex } from '../src/shared/weeklyRules.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 13, 0, 0);
const DAY = 86_400_000;
const blob = (over: Record<string, unknown> = {}) => ({
  resources: { meat: 50_000, wood: 50_000, stone: 50_000, fur: 50_000 }, ember: 80, morale: 100,
  pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings: { bonfire: { level: 10, workers: 0 } },
  economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 1000, inventory: { bones: 1 }, vipPoints: 0,
  troopTiers: { slinger: {}, clubman: {}, dinorider: {} }, ...over,
});
const ledger = (over = {}): EconomyLedgerDTO => {
  const r: any = reconcileEconomy(undefined, blob(over), [], 'u', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
};
const run = (l: EconomyLedgerDTO, cmd: object, now = T0) => executeEconomyCommand(l, 'u', cmd as any, {} as any, now) as any;
const open = (l: EconomyLedgerDTO, now = T0) => run(l, { type: 'trader_open' }, now).ledger as EconomyLedgerDTO;

test('Sechs verschiedene Waren, kein Goldener Knochen, Futter nur mit Stall', () => {
  assert.ok(!TRADER_ITEMS.includes('goldenBones'));
  for (const id of TRADER_ITEMS) assert.ok(GIFT_ITEMS.some((g) => g.id === id), `${id} gibt es nicht`);
  for (let i = 0; i < 3000; i++) {
    const s = rollTrader(undefined, { bonfire: 1 + (i % 25), hasStable: false, refreshes: 0 }, T0, Math.random);
    assert.equal(s.offers.length, 6);
    assert.equal(new Set(s.offers.map((o) => o.item ?? o.res)).size, 6);
    for (const o of s.offers) {
      assert.ok(Number.isInteger(o.price) && o.price >= 1 && o.n >= 1);
      assert.notEqual(o.item, 'companionFood');
      if (!o.res) continue;
      assert.notEqual(o.pay, o.res);
      assert.ok(o.price > o.n, 'Tauschen bringt nie mehr, als es kostet');
    }
  }
});

test('Pakete wachsen mit dem Signalfeuer', () => {
  const units = Array.from({ length: 25 }, (_, i) => traderUnit(i + 1));
  assert.equal(units[0], 100);
  units.forEach((u, i) => assert.ok(i === 0 || u >= units[i - 1]));
});

test('Neu öffnen ändert nichts, erst das nächste Fenster bringt neue Waren', () => {
  const l = open(ledger());
  assert.deepEqual(open(l, T0 + 60_000).trader, l.trader);
  assert.equal(l.trader!.until, Date.UTC(2027, 0, 11, 0));
  assert.equal(open(l, l.trader!.until).trader!.roll, l.trader!.roll + 1);
});

test('Vier Aktualisierungen am Tag gratis, danach 20, 40, 60, 80, 100, 100 Saphire', () => {
  let l = open(ledger());
  const paid: number[] = [];
  for (let i = 0; i < 10; i++) {
    assert.equal(traderFreeLeft(l.trader, T0), Math.max(0, 4 - i));
    const cost = traderRefreshCost(l.trader, T0);
    const r = run(l, { type: 'trader_refresh', points: cost });
    assert.equal(r.response.ok, true);
    assert.equal(r.ledger.sapphires, l.sapphires! - cost);
    assert.equal(r.ledger.trader.roll, l.trader!.roll + 1);
    paid.push(cost);
    l = r.ledger;
  }
  assert.deepEqual(paid, [0, 0, 0, 0, 20, 40, 60, 80, 100, 100]);
  // Neues Fenster am selben Tag setzt den Zähler nicht zurück, der neue Tag schon
  assert.equal(traderFreeLeft(l.trader, T0 + 3_600_000), 0);
  assert.equal(traderFreeLeft(l.trader, T0 + DAY), 4);
});

test('Aktualisieren kostet nie mehr, als auf dem Knopf stand, und nie mehr, als da ist', () => {
  let l = open(ledger({ sapphires: 10 }));
  for (let i = 0; i < 4; i++) l = run(l, { type: 'trader_refresh' }).ledger;
  assert.equal(run(l, { type: 'trader_refresh', points: 0 }).response.code, 'price_changed');
  const poor = run(l, { type: 'trader_refresh', points: 20 });
  assert.equal(poor.response.code, 'sapphires');
  assert.equal(poor.ledger.sapphires, 10);
  assert.equal(poor.ledger.trader.roll, l.trader!.roll);
});

test('Kauf: bezahlt, gutgeschrieben, nur einmal', () => {
  for (let k = 0; k < 40; k++) {
    let l = open(ledger());
    const roll = String(l.trader!.roll);
    l.trader!.offers.forEach((o, idx) => {
      const before = l;
      const r = run(l, { type: 'trader_buy', idx, targetId: roll });
      assert.equal(r.response.ok, true, JSON.stringify([o, r.response.code]));
      l = r.ledger;
      if (o.pay === 'sapphires') assert.equal(l.sapphires, before.sapphires! - o.price);
      else assert.equal(l.resources[o.pay], before.resources[o.pay] - o.price);
      if (o.res) assert.equal(l.resources[o.res], before.resources[o.res] + o.n);
      else assert.equal(l.inventory![o.item!], (before.inventory![o.item!] ?? 0) + o.n);
      assert.equal(run(l, { type: 'trader_buy', idx, targetId: roll }).response.code, 'sold_out');
    });
  }
});

test('Kein Kauf ohne Mittel, mit alter Auslage oder falscher Nummer', () => {
  const l = ledger({ sapphires: 0, resources: { meat: 0, wood: 0, stone: 0, fur: 0 } });
  const shown = open(l);
  const roll = String(shown.trader!.roll);
  shown.trader!.offers.forEach((o, idx) => {
    const r = run(shown, { type: 'trader_buy', idx, targetId: roll });
    assert.equal(r.response.code, o.pay === 'sapphires' ? 'sapphires' : 'cost');
    assert.deepEqual(r.ledger.inventory, shown.inventory);
  });
  const rich = open(ledger());
  const r2 = String(rich.trader!.roll);
  assert.equal(run(rich, { type: 'trader_buy', idx: 0, targetId: '99' }).response.code, 'stale');
  assert.equal(run(rich, { type: 'trader_buy', idx: 0, targetId: r2 }, rich.trader!.until).response.code, 'stale');
  for (const idx of [-1, 6, 0.5, undefined]) assert.equal(run(rich, { type: 'trader_buy', idx, targetId: r2 }).response.code, 'invalid_offer');
  assert.equal(run(ledger(), { type: 'trader_buy', idx: 0, targetId: '1' }).response.code, 'stale');
  const bare = ledger();
  delete bare.inventory;
  assert.equal((runTraderCommand(bare, { type: 'trader_open' } as any, T0, Math.random) as any).code, 'not_synced');
});

test('Auslage und gekaufte Waren überstehen Abgleich und Speichern', () => {
  let l = open(ledger());
  l = run(l, { type: 'trader_buy', idx: 4, targetId: String(l.trader!.roll) }).ledger;
  const synced: any = reconcileEconomy(l, blob({ resources: l.resources, trader: { roll: 1, offers: [] } }), [], 'u', T0 + 5000, { authoritative: true });
  assert.deepEqual(synced.ledger.trader, l.trader);
  assert.deepEqual(synced.response.trader, l.trader);
  assert.deepEqual(sanitizeLedger(JSON.parse(JSON.stringify(synced.ledger)))!.trader, l.trader);
  assert.equal(sanitizeLedger({ ...JSON.parse(JSON.stringify(l)), trader: { offers: [{ item: 'goldenBones', n: 9, pay: 'wood', price: 1 }] } })!.trader, undefined);
  assert.equal(TRADER.itemOffers + TRADER.resourceOffers, 6);
});

test('Fenster: Preise, Gratis-Zähler und bezahlte Aktualisierung stehen auf dem Knopf', () => {
  const l = open(ledger());
  const html = (over: object) => (buildShopHTML as any)({
    tab: 'trader', now: T0, busy: false, notice: null, trader: l.trader, sapphires: 1000, resources: l.resources, inventory: {}, purchases: {},
    resourceLabels: { meat: 'Fleisch', wood: 'Holz', stone: 'Stein', fur: 'Fell' }, itemName: String, itemAccent: () => '#fff', itemIcon: () => '', fmtNum: String, fmtInt: String, ...over,
  });
  const free = html({});
  assert.equal(free.match(/data-trader-buy=/g)!.length, 6);
  assert.match(free, /11:00:00/);
  assert.match(free, /data-trader-refresh="0"/);
  assert.match(free, /Heute noch 4× gratis/);
  for (const pay of ['meat', 'wood', 'stone', 'fur', 'sapphires']) {
    const offers = [{ ...(pay === 'sapphires' ? { item: 'bones' } : { res: pay }), n: 1, pay, price: 1 }];
    assert.doesNotMatch(html({ trader: { ...l.trader, offers } }), /undefined/, `Bild für ${pay}`);
  }
  const paid = html({ trader: { ...l.trader, refreshes: 5 } });
  assert.match(paid, /data-trader-refresh="40"/);
  assert.match(paid, /Morgen wieder gratis/);
  // Abgelaufene Auslage: nichts Altes zum Kaufen
  assert.doesNotMatch(html({ now: l.trader!.until }), /data-trader-buy=/);
  assert.equal(html({ sapphires: 0, resources: {} }).match(/is-short/g)!.length, 6);
  assert.equal(html({ tab: 'sapphires' }).match(/data-shop-(ring|vip)=/g)!.length, 10);
  assert.equal(html({ tab: 'sapphires' }).match(/data-shop-good=/g)!.length, SAPPHIRE_GOODS.length);
  for (const tab of ['trader', 'vip', 'sapphires']) assert.doesNotMatch(html({ tab, vipLevel: 1, bonfire: 10 }), /undefined|NaN|data-shop-offers/, tab);
});

test('Fenster VIP-Laden: übrig, ausverkauft, gesperrt und Rohstoffmenge', () => {
  const html = (over: object) => (buildShopHTML as any)({
    tab: 'vip', now: T0, busy: false, notice: null, sapphires: 1000, resources: {}, resourceLabels: { meat: 'Fleisch', wood: 'Holz', stone: 'Stein', fur: 'Fell' },
    itemName: String, itemAccent: () => '#fff', itemIcon: () => '', fmtNum: String, fmtInt: String, vipLevel: 3, bonfire: 10, ...over,
  });
  const at = (h: string, id: string) => h.split('<button').find((x) => x.includes(`data-shop-vipgood="${id}"`))!;
  const h = html({ vipShop: { week: weekIndex(T0), bought: { bones: 10, heroXp: 4 } } });
  assert.match(at(h, 'bones'), /disabled[\s\S]*Ausverkauft/);
  assert.match(at(h, 'heroXp'), /-50%[\s\S]*Übrig: 6/);
  assert.match(at(h, 'goldenBones'), /disabled[\s\S]*Ab VIP 9/);
  assert.match(at(h, 'wood'), new RegExp(`<b class="mono">${traderUnit(10)}</b>`));
  // Neue Woche: alles wieder da
  assert.match(at(html({ vipShop: { week: weekIndex(T0) - 1, bought: { bones: 10 } } }), 'bones'), /Übrig: 10/);
  assert.equal(shopClock(3 * DAY + 9 * 3_600_000 + 22 * 60_000 + 25_000), '3d 09:22:25');
});
