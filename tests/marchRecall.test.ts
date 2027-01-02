import test from 'node:test';
import assert from 'node:assert/strict';
import { recallAttack, startPvpAttack, startPvpScout, tickPvp, pvpOverview, pvpReservation, type PvpContext } from '../src/server/pvpAttacks.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { RECALL_HORN, RECALL_SAPPHIRES } from '../src/shared/marchRecall.ts';
import { advancePvpMarch, pvpMarch } from '../src/shared/pvpMarches.ts';
import { SAPPHIRE_GOODS } from '../src/shared/shopGoods.ts';
import { TRADER_ITEMS } from '../src/shared/traderRules.ts';
import { GIFT_ITEMS } from '../src/shared/giftItems.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const ledger = (over = {}): any => {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 9000, wood: 9000, stone: 9000, fur: 9000 }, ember: 50, morale: 90,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 8, workers: 0 }, warehouse: { level: 1, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), inventory: {}, sapphires: 0,
    troopTiers: { slinger: { 1: 300 }, clubman: {}, dinorider: {} }, ...over,
  } as any, [], 'x', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
};
function world() {
  const books = new Map<string, any>([['a', ledger()], ['b', ledger()]]);
  const mails: string[] = [];
  const ctx: PvpContext = {
    attacks: new Map(), ledger: (u) => books.get(u), putLedger: (u, l) => void books.set(u, l),
    settlement: (u) => ({ a: { tileX: 10, tileY: 10, tribeName: 'A' }, b: { tileX: 50, tileY: 10, tribeName: 'B' } } as any)[u],
    sameAlliance: () => false, reserved: (u) => pvpReservation(ctx.attacks.values(), u), travelSec: () => 100,
    mail: (u) => void mails.push(u), rand: () => 0.5,
  };
  const start = (o = {}) => {
    const r = startPvpAttack(ctx, { attackerUid: 'a', targetUid: 'b', heroIds: [], troops: { slinger: 100 }, ...o } as any, T0);
    assert.ok(r.ok);
    return r.attack.attackId;
  };
  return { ctx, books, mails, start };
}
const home = { xPct: 10, yPct: 20 };
const target = { xPct: 50, yPct: 40 };

test('Umkehr: von der Stelle, an der der Trupp steht, in derselben Zeit nach Hause, ohne Kampf', () => {
  const { ctx, mails, start } = world();
  const id = start();
  const a = recallAttack(ctx.attacks, 'a', id, home, target, T0 + 25_000)!;
  assert.deepEqual([a.status, a.arrivesAt, a.returnsAt], ['returning', T0 + 25_000, T0 + 50_000]);
  assert.deepEqual(a.turned, { xPct: 20, yPct: 25 });
  assert.deepEqual(pvpOverview(ctx.attacks.values(), 'b').incoming, [], 'der Verteidiger wird nicht mehr gewarnt');
  const own = pvpOverview(ctx.attacks.values(), 'a').own[0];
  const march = pvpMarch(own, T0 + 30_000);
  assert.deepEqual([march.phase, march.returnFromX, march.returnFromY, march.phaseEndsAt], ['marching_back', 20, 25, T0 + 50_000]);
  assert.equal(advancePvpMarch(march, T0 + 50_000), false);
  tickPvp(ctx, T0 + 49_000);
  assert.equal(pvpReservation(ctx.attacks.values(), 'a').troops.slinger, 100, 'bis zur Heimkehr gebunden');
  tickPvp(ctx, T0 + 100_000);
  assert.equal(ctx.attacks.size, 0);
  assert.deepEqual(mails, []);
});

test('Nicht möglich: fremder Trupp, nach der Ankunft, zweimal, Spähtrupp', () => {
  const { ctx, start } = world();
  const id = start();
  assert.equal(recallAttack(ctx.attacks, 'b', id, home, target, T0 + 1000), null);
  assert.equal(recallAttack(ctx.attacks, 'a', id, home, target, T0 + 100_000), null);
  assert.ok(recallAttack(ctx.attacks, 'a', id, home, target, T0 + 1000));
  assert.equal(recallAttack(ctx.attacks, 'a', id, home, target, T0 + 2000), null);
  const s = startPvpScout(ctx, { attackerUid: 'a', targetUid: 'b' }, T0);
  assert.ok(s.ok);
  assert.equal(recallAttack(ctx.attacks, 'a', s.attack.attackId, home, target, T0 + 1000), null);
});

test('Ein Trupp zur Dino-Höhle ist nach dem Rückruf auf dem Heimweg', () => {
  const { ctx, start } = world();
  const id = start();
  ctx.attacks.get(id)!.cave = { caveId: 'c1', startsAt: T0 };
  recallAttack(ctx.attacks, 'a', id, home, target, T0 + 10_000);
  assert.equal(pvpOverview(ctx.attacks.values(), 'a').own[0].cave?.back, true);
});

test('Bezahlt wird mit Horn oder Saphiren, und nur wenn der Trupp wirklich umkehrt', () => {
  const run = (l: any, payment: string | undefined, ok = true) => {
    let asked = 0;
    const r: any = executeEconomyCommand(l, 'a', { type: 'attack_recall', expeditionId: 'pvp_1', payment } as any, { recallAttack: () => { asked++; return ok; } } as any, T0);
    return { code: r.response.ok ? 'ok' : r.response.code, horn: r.ledger.inventory[RECALL_HORN] ?? 0, sapphires: r.ledger.sapphires, spent: r.response.sapphiresSpent, asked };
  };
  const both = ledger({ inventory: { [RECALL_HORN]: 2 }, sapphires: 500 });
  assert.deepEqual(run(both, 'item'), { code: 'ok', horn: 1, sapphires: 500, spent: undefined, asked: 1 });
  assert.deepEqual(run(both, 'item', false), { code: 'no_march', horn: 2, sapphires: 500, spent: undefined, asked: 1 });
  assert.equal(run(both, 'sapphires').code, 'has_item', 'mit Horn kostet es nie Saphire');
  const poor = ledger({ sapphires: RECALL_SAPPHIRES });
  assert.deepEqual(run(poor, 'item'), { code: 'no_item', horn: 0, sapphires: RECALL_SAPPHIRES, spent: undefined, asked: 0 });
  assert.deepEqual(run(poor, 'sapphires'), { code: 'ok', horn: 0, sapphires: 0, spent: RECALL_SAPPHIRES, asked: 1 });
  assert.deepEqual(run(ledger({ sapphires: RECALL_SAPPHIRES - 1 }), 'sapphires').code, 'sapphires');
  assert.equal(run(both, undefined).code, 'invalid_payment');
});

test('Das Horn gibt es im Laden, beim Händler und als Geschenk', () => {
  assert.equal(SAPPHIRE_GOODS.find((g) => g.item === RECALL_HORN)?.price, RECALL_SAPPHIRES);
  assert.ok(TRADER_ITEMS.includes(RECALL_HORN));
  assert.ok(GIFT_ITEMS.some((g) => g.id === RECALL_HORN));
});
