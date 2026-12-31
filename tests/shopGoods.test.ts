/** Saphir-Laden und VIP-Laden: Preise, Wochengrenzen und VIP-Stufen auf dem Server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { GIFT_ITEMS } from '../src/shared/giftItems.ts';
import { SAPPHIRE_GOODS, VIP_GOODS, vipDiscount, vipGoodLeft, vipShopEndsAt } from '../src/shared/shopGoods.ts';
import { rollTrader, traderUnit } from '../src/shared/traderRules.ts';
import { VIP_LEVEL_RULES } from '../src/shared/vipRules.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

// Sonntag, 23 Uhr: eine Stunde vor dem Wochenwechsel
const T0 = Date.UTC(2027, 0, 10, 23, 0, 0);
const points = (level: number) => VIP_LEVEL_RULES[level - 1].reqPoints;
const ledger = (vipPoints = 0, sapphires = 10_000): EconomyLedgerDTO => {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings: { bonfire: { level: 10, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires, inventory: { bones: 1 }, vipPoints, troopTiers: { slinger: {}, clubman: {}, dinorider: {} },
  }, [], 'u', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
};
const buy = (l: EconomyLedgerDTO, type: string, targetId: string, count?: unknown, now = T0) => executeEconomyCommand(l, 'u', { type, targetId, count } as any, {} as any, now) as any;

test('Alle Waren gibt es, Gold nur im VIP-Laden, Rabatte sind echt', () => {
  for (const g of [...SAPPHIRE_GOODS, ...VIP_GOODS]) {
    if (g.item) assert.ok(GIFT_ITEMS.some((x) => x.id === g.item), g.item);
    assert.ok(Number.isInteger(g.price) && g.price > 0);
  }
  for (const id of ['goldenBones', 'hero_shard_legendary']) {
    assert.ok(!SAPPHIRE_GOODS.some((g) => g.item === id));
    assert.equal(vipDiscount(VIP_GOODS.find((g) => g.id === id)!), 0);
  }
  assert.equal(new Set(VIP_GOODS.map((g) => g.id)).size, VIP_GOODS.length);
  for (const g of VIP_GOODS) if (SAPPHIRE_GOODS.some((s) => s.item === g.item)) assert.ok(vipDiscount(g) >= 40 && vipDiscount(g) <= 60, g.id);
});

test('Der Wanderhändler ist ohne Rabatt genauso teuer wie der Saphir-Laden', () => {
  for (let i = 0; i < 500; i++) {
    for (const o of rollTrader(undefined, { bonfire: 10, hasStable: true, refreshes: 0 }, T0, Math.random).offers) {
      const g = SAPPHIRE_GOODS.find((s) => s.item === o.item);
      if (g && o.pay === 'sapphires' && !o.off) assert.equal(o.price / o.n, g.price / g.n, o.item);
    }
  }
});

test('Saphir-Laden: Der Server nimmt seinen Preis und schreibt gut', () => {
  const r = buy(ledger(), 'sapphire_shop_buy', 'heroXp', 3);
  assert.equal(r.response.ok, true);
  assert.deepEqual(r.response.shopBought, { item: 'heroXp', n: 3000 });
  assert.equal(r.response.sapphiresSpent, 180);
  assert.equal(r.ledger.sapphires, 9820);
  assert.equal(r.ledger.inventory.heroXp, 3000);
  assert.equal(buy(ledger(0, 59), 'sapphire_shop_buy', 'bones').response.code, 'sapphires');
  for (const id of ['goldenBones', 'meat']) assert.equal(buy(ledger(), 'sapphire_shop_buy', id).response.code, 'invalid_offer', id);
  for (const id of ['constructor', '__proto__', '']) assert.equal(buy(ledger(), 'sapphire_shop_buy', id).response.ok, false, id);
});

test('Anzahl: nur ganze Zahlen von 1 bis 10', () => {
  for (const type of ['sapphire_shop_buy', 'vip_shop_buy']) {
    for (const n of [0, -5, 1.5, 11, NaN, 'viel']) assert.equal(buy(ledger(), type, 'heroXp', n).response.code, 'invalid_count', String(n));
  }
});

test('VIP-Laden: Wochengrenze gilt über mehrere Käufe und beginnt am Montag neu', () => {
  let l = ledger();
  l = buy(l, 'vip_shop_buy', 'pvePaint', 7).ledger;
  assert.equal(vipGoodLeft(VIP_GOODS.find((g) => g.id === 'pvePaint')!, l.vipShop, T0), 3);
  const over = buy(l, 'vip_shop_buy', 'pvePaint', 4);
  assert.equal(over.response.code, 'sold_out');
  assert.equal(over.ledger.sapphires, 10_000 - 140);
  l = buy(l, 'vip_shop_buy', 'pvePaint', 3).ledger;
  assert.equal(buy(l, 'vip_shop_buy', 'pvePaint').response.code, 'sold_out');
  assert.equal(buy(l, 'vip_shop_buy', 'heroXp').response.ok, true);
  const monday = vipShopEndsAt(T0);
  assert.equal(monday, T0 + 3_600_000);
  const next = buy(l, 'vip_shop_buy', 'pvePaint', 10, monday);
  assert.equal(next.response.ok, true);
  assert.deepEqual(next.ledger.vipShop.bought, { pvePaint: 10 });
});

test('VIP-Laden: gesperrt bis zur verlangten Stufe', () => {
  for (const g of VIP_GOODS.filter((x) => x.minVip > 1)) {
    const low = buy(ledger(points(g.minVip) - 1), 'vip_shop_buy', g.id);
    assert.equal(low.response.code, 'vip_level', g.id);
    assert.equal(low.ledger.sapphires, 10_000);
    assert.equal(buy(ledger(points(g.minVip)), 'vip_shop_buy', g.id).response.ok, true, g.id);
  }
});

test('VIP-Laden: Rohstoffe wachsen mit dem Signalfeuer, der Stand bleibt beim Laden', () => {
  const r = buy(ledger(), 'vip_shop_buy', 'wood', 2);
  assert.deepEqual(r.response.shopBought, { res: 'wood', n: traderUnit(10) * 2 });
  assert.equal(Math.round(r.ledger.resources.wood), 1000 + traderUnit(10) * 2);
  assert.deepEqual(sanitizeLedger(JSON.parse(JSON.stringify(r.ledger)))!.vipShop, r.ledger.vipShop);
  const bad = sanitizeLedger({ ...JSON.parse(JSON.stringify(r.ledger)), vipShop: { week: 3, bought: { wood: 999, unsinn: 4, bones: -2 } } })!;
  assert.deepEqual(bad.vipShop, { week: 3, bought: { wood: 5 } });
});
