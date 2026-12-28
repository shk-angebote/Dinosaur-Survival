import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { OFFER_PACKAGES, SECOND_BUILD_QUEUE_OFFER_ID, isShopOpen } from '../src/shared/offersCatalog.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 10, wood: 10, stone: 10, fur: 10 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings: { bonfire: { level: 5, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 25, inventory: { bones: 1, goldenBones: 4 }, vipPoints: 0,
    troopTiers: { slinger: {}, clubman: {}, dinorider: {} }, ...over,
  };
}
function ledger(): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(), [], 'u', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const buy = (l: EconomyLedgerDTO, offerId: string, ctx: any = { allowTestShop: true }, now = T0) =>
  executeEconomyCommand(l, 'u', { type: 'shop_buy', targetId: offerId } as any, ctx, now) as any;
const offer = (id: string) => OFFER_PACKAGES.find((p) => p.id === id)!;

test('Kauf: Saphire, Rohstoffe und Gegenstände kommen vollständig an', () => {
  const pkg = offer('starter_obsidian_vault');
  const r = buy(ledger(), pkg.id);
  assert.equal(r.response.ok, true, JSON.stringify(r.response));
  assert.equal(r.ledger.sapphires, 25 + pkg.sapphires!);
  assert.equal(r.ledger.resources.meat, 10 + pkg.resources!.meat!);
  for (const it of pkg.items!) assert.equal(r.ledger.inventory[it.id], (it.id === 'goldenBones' ? 4 : 0) + it.quantity, it.id);
  assert.deepEqual(r.ledger.shopPurchases, { [pkg.id]: 1 });
  assert.deepEqual(r.response.shopPurchases, { [pkg.id]: 1 });
});

test('Kaufgrenze zählt auf dem Server und übersteht Abgleich und Speichern', () => {
  const pkg = offer('growth_basalt_builders');
  let l = ledger();
  for (let i = 0; i < pkg.purchaseLimit!; i++) l = buy(l, pkg.id).ledger;
  assert.equal(buy(l, pkg.id).response.code, 'sold_out');
  const synced: any = reconcileEconomy(l, blob(), [], 'u', T0 + 10_000, { authoritative: true });
  assert.deepEqual(synced.ledger.shopPurchases, { [pkg.id]: pkg.purchaseLimit });
  assert.deepEqual(synced.response.shopPurchases, { [pkg.id]: pkg.purchaseLimit });
  assert.deepEqual(sanitizeLedger(JSON.parse(JSON.stringify(synced.ledger)))!.shopPurchases, { [pkg.id]: pkg.purchaseLimit });
  // Ohne Grenze beliebig oft
  const open = OFFER_PACKAGES.find((p) => p.purchaseLimit === null)!;
  for (let i = 0; i < 5; i++) l = buy(l, open.id).ledger;
  assert.equal(l.shopPurchases![open.id], 5);
});

test('Nur im Testbetrieb, nur bekannte Angebote, nichts bei Ablehnung', () => {
  const l = ledger();
  assert.equal(buy(l, 'starter_ember_spark', {}).response.code, 'shop_unavailable');
  assert.equal(buy(l, 'gibtsnicht').response.code, 'invalid_offer');
  assert.equal(buy(l, '__proto__').response.code, 'invalid_id');
  assert.equal(l.sapphires, 25);
  const bare = ledger();
  delete bare.inventory;
  assert.equal(buy(bare, 'starter_ember_spark').response.code, 'not_synced');
});

test('Im Livebetrieb ist der Shop nur offen, solange alles gratis ist', () => {
  // Angaben: gratis, Livebetrieb, Testschalter
  assert.equal(isShopOpen(true, true, false), true, 'heute: alles gratis, auch live');
  assert.equal(isShopOpen(false, true, false), false, 'mit Preisen, aber ohne Bezahlung muss der Live-Shop zu sein');
  assert.equal(isShopOpen(false, true, true), true, 'Testschalter ENABLE_TEST_SHOP');
  assert.equal(isShopOpen(false, false, false), true, 'eigener Testserver');
  // Genau diese Regel benutzt der Server für den Kauf und für die Anzeige im Browser
  const server = fs.readFileSync('server.ts', 'utf8');
  assert.match(server, /const testShopAllowed = \(\) => isShopOpen\(SHOP_FREE, isProd, process\.env\.ENABLE_TEST_SHOP === 'true'\);/);
  assert.match(server, /allowTestShop: testShopAllowed\(\)/);
  assert.match(server, /shopEnabled: testShopAllowed\(\)/);
});

test('Zweite Bauschleife dauerhaft: nur durch den Kauf', () => {
  const l = ledger();
  const free = executeEconomyCommand(l, 'u', { type: 'build_activate_permanent_queue' }, { allowTestShop: true } as any, T0) as any;
  assert.equal(free.response.code, 'shop_only');
  assert.equal(free.ledger.build!.secondQueuePermanent, false);
  const r = buy(l, SECOND_BUILD_QUEUE_OFFER_ID);
  assert.equal(r.ledger.build!.secondQueuePermanent, true);
  assert.equal(executeEconomyCommand(r.ledger, 'u', { type: 'build_activate_permanent_queue' }, {}, T0).response.ok, true);
  r.ledger.shopPurchases = {};
  assert.equal(buy(r.ledger, SECOND_BUILD_QUEUE_OFFER_ID).response.code, 'sold_out');
});
