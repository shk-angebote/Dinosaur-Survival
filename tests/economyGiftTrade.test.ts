import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger, CLAIM_LIMITS_PER_HOUR } from '../src/server/economyAuthority.ts';
import { settleTradeLedgers } from '../src/server/economyTrade.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_gabe1';

function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 }, hut: { level: 2, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10,
    inventory: { bones: 1 },
    vipPoints: 0,
    ...over,
  };
}
function first(over: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, ctx: any = { allowAdminGiftCodes: true }, now = T0 + 1000) =>
  executeEconomyCommand(l, UID, c, ctx, now) as any;

test('Geschenkcode: Belohnung geht ins Server-Konto, jeder Code nur einmal, Eingabe wird normalisiert', () => {
  const l = first();
  const r = cmd(l, { type: 'gift_redeem', code: '  basalt2026 ' });
  assert.equal(r.response.ok, true);
  assert.equal(r.response.gift.code, 'BASALT2026');
  assert.equal(r.ledger.sapphires, 510);
  assert.ok(r.ledger.resources.stone >= l.resources.stone + 500);
  assert.deepEqual(r.ledger.giftCodes, ['BASALT2026']);
  assert.equal(cmd(r.ledger, { type: 'gift_redeem', code: 'BASALT2026' }).response.code, 'already_redeemed');
});

test('Geschenkcode: unbekannt und leer werden abgelehnt', () => {
  const l = first();
  assert.equal(cmd(l, { type: 'gift_redeem', code: 'GIBTSNICHT' }).response.code, 'invalid_code');
  assert.equal(cmd(l, { type: 'gift_redeem', code: '   ' }).response.code, 'empty_code');
  assert.equal(cmd(l, { type: 'gift_redeem' }).response.code, 'empty_code');
});

test('Admin-Testcode nur wenn der Server ihn erlaubt (Produktion: aus)', () => {
  const l = first();
  assert.equal(cmd(l, { type: 'gift_redeem', code: 'ADMINTEST2026' }, { allowAdminGiftCodes: false }).response.code, 'invalid_code');
  assert.equal(cmd(l, { type: 'gift_redeem', code: 'ADMINTEST2026' }, {}).response.code, 'invalid_code');
  const ok = cmd(l, { type: 'gift_redeem', code: 'ADMINTEST2026' });
  assert.equal(ok.response.ok, true);
  assert.equal(ok.ledger.inventory.hero_shard_rare, 1000);
  assert.equal(ok.ledger.inventory.bones, 1001);
});

test('Gefälschte Postfach-Briefe und Geschenkcode-Claims bringen fast nichts mehr', () => {
  assert.equal(CLAIM_LIMITS_PER_HOUR.gift_code, 0);
  const l = first();
  const b = blob({ sapphires: 10 + 5000, inventory: { bones: 1, hero_shard_rare: 1000 } });
  const claims = [
    { id: 'x1', reason: 'mailbox', amounts: {}, sapphires: 5000 },
    { id: 'x2', reason: 'gift_code', amounts: {}, items: { hero_shard_rare: 1000 } },
  ];
  const r: any = reconcileEconomy(l, b, claims, UID, T0 + 10_000, { authoritative: true });
  assert.equal(r.ledger.sapphires, 10);
  assert.equal(r.ledger.inventory.hero_shard_rare ?? 0, 0);
  assert.equal(r.response.claimResults[0].status, 'rejected');
  assert.equal(r.response.claimResults[1].status, 'rejected');
});

test('Gutgeschriebener Geschenkcode bleibt nach dem nächsten Abgleich erhalten und Codes überleben Speichern', () => {
  const l = first();
  const g = cmd(l, { type: 'gift_redeem', code: 'BASALT2026' });
  const r: any = reconcileEconomy(g.ledger, blob({ sapphires: 510, inventory: { bones: 1 }, resources: g.ledger.resources }), [], UID, T0 + 10_000, { authoritative: true });
  assert.equal(r.ledger.sapphires, 510);
  assert.deepEqual(r.ledger.giftCodes, ['BASALT2026']);
  const back = sanitizeLedger(JSON.parse(JSON.stringify(r.ledger)));
  assert.deepEqual(back!.giftCodes, ['BASALT2026']);
});

const terms = { offerResource: 'meat', offerAmount: 300, requestResource: 'wood', requestAmount: 200 } as const;
const buyerLedger = () => first({ resources: { meat: 50, wood: 900, stone: 0, fur: 0 } });
const sellerLedger = () => first({ resources: { meat: 800, wood: 20, stone: 0, fur: 0 } });

test('Handel: Server bucht beide Bücher um, Gutschrift wartet als pendingCredits', () => {
  const from = sellerLedger(); // gibt 300 Fleisch
  const to = buyerLedger(); // gibt 200 Holz
  const r = settleTradeLedgers(from, to, { ...terms });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.from.resources.meat, 500);
  assert.equal(r.to.resources.wood, 700);
  assert.deepEqual(r.from.pendingCredits, { wood: 200 });
  assert.deepEqual(r.to.pendingCredits, { meat: 300 });
  assert.equal(from.resources.meat, 800, 'Eingabe unverändert');
});

test('Handel: fehlende Ware auf einer Seite bricht ab, Fantasie-Mengen werden abgelehnt', () => {
  assert.deepEqual(settleTradeLedgers(buyerLedger(), sellerLedger(), { ...terms }), { ok: false, who: 'from' });
  const poorTo = first({ resources: { meat: 0, wood: 5, stone: 0, fur: 0 } });
  assert.deepEqual(settleTradeLedgers(sellerLedger(), poorTo, { ...terms }), { ok: false, who: 'to' });
  assert.deepEqual(settleTradeLedgers(sellerLedger(), buyerLedger(), { ...terms, offerAmount: 9999 }), { ok: false, who: 'invalid' });
  assert.deepEqual(settleTradeLedgers(sellerLedger(), buyerLedger(), { ...terms, requestResource: 'meat' }), { ok: false, who: 'invalid' });
});

test('Handel: Abgleich meldet die Gutschrift einmalig, die Abbuchung kommt als Korrektur', () => {
  const settled = settleTradeLedgers(sellerLedger(), buyerLedger(), { ...terms });
  assert.ok(settled.ok);
  if (!settled.ok) return;
  // Verkäufer-Browser kennt den Handel noch nicht: meldet weiter 800 Fleisch und 20 Holz
  const r: any = reconcileEconomy(settled.from, blob({ resources: { meat: 800, wood: 20, stone: 0, fur: 0 } }), [], UID, T0 + 1000, { authoritative: true });
  assert.ok(Math.abs(r.response.corrections.meat + 300) < 1, 'Abbuchung als Korrektur');
  assert.equal(r.response.tradeCredits.wood, 200, 'Gutschrift als Ereignis');
  assert.ok(Math.abs(r.response.corrections.wood) < 1, 'Gutschrift ist keine Korrektur');
  assert.ok(r.ledger.resources.wood > 200 && r.ledger.resources.wood < 225, String(r.ledger.resources.wood));
  assert.equal(r.ledger.pendingCredits, undefined);
  // Browser hat gebucht und meldet den neuen Stand: keine zweite Gutschrift
  const r2: any = reconcileEconomy(r.ledger, blob({ resources: { ...r.ledger.resources } }), [], UID, T0 + 11_000, { authoritative: true });
  assert.equal(r2.response.tradeCredits, undefined);
  assert.ok(Math.abs(r2.response.corrections.wood) < 3, JSON.stringify(r2.response.corrections));
  // ausstehende Gutschrift übersteht Speichern/Laden
  const back = sanitizeLedger(JSON.parse(JSON.stringify(settled.from)));
  assert.deepEqual(back!.pendingCredits, { wood: 200 });
});
