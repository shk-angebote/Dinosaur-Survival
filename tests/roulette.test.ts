/** Roulette ab VIP 10: Einsatz, Tagesgrenze, Gewinne, Fragmente und Einlösen auf dem Server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { runRouletteCommand } from '../src/server/economyRoulette.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { buildShopHTML, wheelAngleFor } from '../src/game/shopView.js';
import { GIFT_ITEMS } from '../src/shared/giftItems.ts';
import { ROULETTE, ROULETTE_FIELDS, ROULETTE_RESERVE, RULER_GOODS, emptyRoulette, rouletteSpinsLeft, spinRoulette } from '../src/shared/rouletteRules.ts';
import { getVipRule } from '../src/shared/vipRules.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 23, 0, 0);
const DAY = 86_400_000;
const blob = (vipPoints: number) => ({
  resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
  pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings: { bonfire: { level: 10, workers: 0 } },
  economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 10, inventory: { bones: 1 }, vipPoints, troopTiers: { slinger: {}, clubman: {}, dinorider: {} },
});
const ledger = (spare = 10_000, over: Partial<EconomyLedgerDTO> = {}): EconomyLedgerDTO => {
  const r: any = reconcileEconomy(undefined, blob(ROULETTE_RESERVE + spare), [], 'u', T0, { authoritative: true });
  assert.ok(r.ok);
  return { ...r.ledger, ...over };
};
/** Zufall, der genau dieses Feld trifft. */
const hit = (field: number) => () => (field + 0.5) / ROULETTE_FIELDS.length;
const spin = (l: EconomyLedgerDTO, bet: unknown, field: number, count: unknown = 1, now = T0) =>
  runRouletteCommand(l, { type: 'roulette_spin', targetId: bet, count } as any, now, hit(field)) as any;

test('Das Rad: 7 rote, 7 schwarze, 1 grünes Feld, alle gleich wahrscheinlich', () => {
  const n = (c: string) => ROULETTE_FIELDS.filter((x) => x === c).length;
  assert.deepEqual([n('red'), n('black'), n('green')], [7, 7, 1]);
  const seen = new Array(15).fill(0);
  for (let i = 0; i < 15_000; i++) seen[spinRoulette('red', 0, () => i / 15_000).field]++;
  assert.deepEqual(seen, new Array(15).fill(1000));
  assert.equal(spinRoulette('red', 0, () => 0.999999999999).field, 14);
});

test('Gewinn nur bei richtiger Farbe, Fragment auf Grün bei jedem Tipp', () => {
  for (const [bet, field, points, fragments] of [['red', 1, 10, 0], ['black', 2, 10, 0], ['red', 2, 0, 0], ['green', 1, 0, 0], ['green', 0, 70, 1], ['red', 0, 0, 1], ['black', 0, 0, 1]] as const) {
    const l = ledger();
    const r = spin(l, bet, field);
    assert.deepEqual(r.rouletteSpins, [{ field, points, fragments }]);
    assert.equal(l.roulette!.points, points);
    assert.equal(l.roulette!.fragments, fragments);
    assert.equal(l.vip!.points, ROULETTE_RESERVE + 10_000 - ROULETTE.stake);
  }
});

test('VIP 10 bleibt immer erhalten', () => {
  const l = ledger(120);
  assert.equal(spin(l, 'red', 2, 3).code, 'vip_points');
  assert.equal(spin(l, 'red', 2, 2).ok, true);
  assert.equal(spin(l, 'red', 2).code, 'vip_points');
  assert.equal(getVipRule(l.vip!.points).level, 10);
  const low = ledger(-1);
  assert.equal(spin(low, 'red', 1).code, 'vip_level');
  assert.equal(low.roulette, undefined);
});

test('50 Drehungen am Tag, auch in Zehnerpaketen, danach erst am nächsten Tag', () => {
  const l = ledger();
  for (let i = 0; i < 4; i++) assert.equal(spin(l, 'red', 1, 10).ok, true);
  assert.equal(spin(l, 'red', 1, 5).ok, true);
  assert.equal(spin(l, 'red', 1, 6).code, 'daily_limit');
  assert.equal(spin(l, 'red', 1, 5).ok, true);
  assert.equal(rouletteSpinsLeft(l.roulette, T0), 0);
  assert.equal(spin(l, 'red', 1).code, 'daily_limit');
  assert.equal(l.roulette!.points, 500);
  assert.equal(spin(l, 'red', 1, 1, T0 + DAY).ok, true);
  assert.equal(l.roulette!.spins, 1);
  assert.equal(l.roulette!.points, 510);
});

test('Ungültiger Tipp oder ungültige Anzahl kostet nichts', () => {
  const l = ledger();
  for (const bet of ['blue', '', undefined, 'constructor', 0]) assert.equal(spin(l, bet, 1).ok, false);
  for (const n of [0, -1, 1.5, 11, NaN, 'x']) assert.equal(spin(l, 'red', 1, n).code, 'invalid_count');
  assert.equal(l.vip!.points, ROULETTE_RESERVE + 10_000);
});

test('Mehr als 200 Fragmente gibt es nicht, dann Herrscherpunkte', () => {
  const l = ledger(10_000, { roulette: { ...emptyRoulette(), fragments: 199 } });
  const r = spin(l, 'red', 0, 3);
  assert.deepEqual(r.rouletteSpins.map((s: any) => [s.points, s.fragments]), [[0, 1], [50, 0], [50, 0]]);
  assert.equal(l.roulette!.fragments, 200);
  assert.equal(l.roulette!.points, 100);
});

test('Einlösen: Preis, Wochengrenze und Stand', () => {
  for (const g of RULER_GOODS) assert.ok(GIFT_ITEMS.some((x) => x.id === g.item), g.item);
  const buy = (l: EconomyLedgerDTO, item: string, count = 1, now = T0) => executeEconomyCommand(l, 'u', { type: 'ruler_shop_buy', targetId: item, count } as any, {} as any, now) as any;
  let l = ledger(0, { roulette: { ...emptyRoulette(), points: 900 } });
  assert.equal(buy(l, 'goldenBones', 3).response.code, 'sold_out');
  const r = buy(l, 'goldenBones', 2);
  assert.deepEqual(r.response.shopBought, { item: 'goldenBones', n: 2 });
  assert.equal(r.response.roulette.points, 400);
  l = r.ledger;
  assert.equal(l.inventory!.goldenBones, 2);
  assert.equal(buy(l, 'goldenBones').response.code, 'sold_out');
  assert.equal(buy(l, 'hero_shard_legendary', 3).response.code, 'ruler_points');
  assert.equal(buy(l, 'bones').response.code, 'invalid_offer');
  assert.equal(buy(l, 'goldenBones', 1, T0 + 3_600_000).response.ok, true);
});

test('Schalter ROULETTE=off: kein Drehen, Einlösen geht weiter, der Browser weiß es', () => {
  process.env.ROULETTE = 'off';
  try {
    const l = ledger(10_000, { roulette: { ...emptyRoulette(), points: 80 } });
    assert.equal(spin(l, 'red', 1).code, 'roulette_off');
    const r = executeEconomyCommand(l, 'u', { type: 'ruler_shop_buy', targetId: 'gearChest' } as any, {} as any, T0) as any;
    assert.equal(r.response.ok, true);
    assert.equal(r.response.roulette.off, true);
  } finally {
    delete process.env.ROULETTE;
  }
});

test('Der Abgleich holt die eingesetzten VIP-Punkte nicht zurück, das Buch überlebt das Laden', () => {
  const l = ledger();
  spin(l, 'red', 1, 10);
  const r: any = reconcileEconomy(structuredClone(l), blob(ROULETTE_RESERVE + 10_000), [], 'u', T0 + 5000, { authoritative: true, claimsClosed: true });
  assert.equal(r.ledger.vip.points, ROULETTE_RESERVE + 9500);
  assert.equal(r.response?.roulette?.points ?? r.ledger.roulette.points, 100);
  assert.deepEqual(sanitizeLedger(JSON.parse(JSON.stringify(l)))!.roulette, l.roulette);
});

test('Fenster: Reiter erst ab VIP 10, Zeiger trifft das gewürfelte Feld', () => {
  const html = (over: object) => (buildShopHTML as any)({
    tab: 'roulette', now: T0, busy: false, notice: null, sapphires: 0, resources: {}, resourceLabels: {}, itemName: String, itemAccent: () => '#fff', itemIcon: () => '',
    fmtNum: String, fmtInt: String, vipLevel: 10, vipPoints: ROULETTE_RESERVE + 120, bonfire: 10, roulette: emptyRoulette(), bet: 'red', wheelAngle: 0, lastSpins: [], ...over,
  });
  assert.doesNotMatch(html({ vipLevel: 9 }), /data-shop-tab="roulette"|data-roulette-spin/);
  assert.doesNotMatch(html({ roulette: { ...emptyRoulette(), off: true } }), /data-shop-tab="roulette"/);
  const rest = html({ roulette: { ...emptyRoulette(), points: 90, off: true } });
  assert.match(rest, /data-shop-tab="roulette"/);
  assert.doesNotMatch(rest, /data-roulette-spin/);
  const h = html({});
  assert.doesNotMatch(h, /undefined|NaN/);
  // Jede Drehung einzeln: Fragment nur beim grünen Kreis, der Hinweis erst ab zwei Drehungen
  const rows = html({ lastSpins: [{ field: 0, points: 0, fragments: 1 }, { field: 1, points: 10, fragments: 0 }, { field: 2, points: 0, fragments: 0 }] });
  assert.match(rows, /Deine 3 Drehungen\. Das Rad zeigt nur die letzte\./);
  assert.match(rows, /<span class="is-green"><svg[\s\S]*?<\/span><span class="is-red">\+10<\/span><span class="is-black"><\/span>/);
  assert.doesNotMatch(html({ lastSpins: [{ field: 2, points: 0, fragments: 0 }] }), /roulette-hint/);
  assert.match(h, /data-roulette-spin="2" >/);
  assert.match(html({ vipPoints: ROULETTE_RESERVE + 60 }), /data-roulette-spin="2" disabled/);
  for (let field = 0, from = 0; field < 15; field++) {
    const to = wheelAngleFor(field, from);
    assert.ok(to - from >= 1440 && to - from < 1800);
    assert.ok(Math.abs(((to + field * 24) % 360 + 360) % 360) < 1e-6);
    from = to;
  }
});

test('Fragmente nur auf Grün, auch bei vielen Drehungen', () => {
  for (let field = 0; field < ROULETTE_FIELDS.length; field++) {
    for (const bet of ['red', 'black', 'green'] as const) {
      const spin = spinRoulette(bet, 0, () => (field + 0.5) / ROULETTE_FIELDS.length);
      assert.equal(spin.field, field);
      assert.equal(spin.fragments, ROULETTE_FIELDS[field] === 'green' ? 1 : 0);
    }
  }
});
