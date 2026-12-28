import test from 'node:test';
import assert from 'node:assert/strict';
import { pvpOverview, pvpReservation, startPvpScout, tickPvp, type PvpContext } from '../src/server/pvpAttacks.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';

const T0 = 1_800_000_000_000;
const HOUR = 3_600_000;
const hero = { unlocked: true, level: 3, stars: 1, starTier: 0, shards: 0, skills: { pvp: [1, 1, 1], pve: [1, 1, 1] } };
function ledger(slinger: number, over: Record<string, unknown> = {}): any {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 1000, wood: 800, stone: 600, fur: 400 }, ember: 50, morale: 90,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 7, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), inventory: {}, sapphires: 0,
    troopTiers: { slinger: { 2: slinger }, clubman: {}, dinorider: {} },
  }, [], 'x', T0, { authoritative: true });
  assert.ok(r.ok);
  return { ...r.ledger, ...over };
}

function world() {
  const ledgers = new Map<string, any>([['a', ledger(10, { shieldUntil: T0 + HOUR })], ['b', ledger(447, { heroes: { krag: hero } })]]);
  const settlements = new Map<string, any>([['a', { tileX: 1, tileY: 1, tribeName: 'Späher' }], ['b', { tileX: 5, tileY: 5, tribeName: 'Ziel' }]]);
  const mails: [string, any][] = [];
  const ctx: PvpContext = {
    attacks: new Map(),
    ledger: (uid) => ledgers.get(uid),
    putLedger: (uid, l) => void ledgers.set(uid, l),
    settlement: (uid) => settlements.get(uid),
    sameAlliance: () => false,
    reserved: () => ({ heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } }),
    travelSec: () => 100,
    mail: (uid, m) => void mails.push([uid, m]),
    rand: () => 0.5,
  };
  return { ctx, ledgers, settlements, mails };
}

test('Spähen: kostet 20 Fleisch, der Bericht zeigt die echten Werte des Ziels', () => {
  const { ctx, ledgers, mails } = world();
  const unconfirmed = startPvpScout(ctx, { attackerUid: 'a', targetUid: 'b' }, T0);
  assert.equal(unconfirmed.ok === false && unconfirmed.code, 'shield_warning');
  assert.equal(ledgers.get('a').shieldUntil, T0 + HOUR);
  const r = startPvpScout(ctx, { attackerUid: 'a', targetUid: 'b', acceptShieldLoss: true }, T0);
  assert.ok(r.ok);
  assert.equal(ledgers.get('a').pendingDebits.meat, 20);
  assert.equal(ledgers.get('a').shieldUntil, 0, 'wer späht, verliert den Feuerwall');
  assert.equal(pvpReservation(ctx.attacks.values(), 'a').marches, 1);
  const warn = pvpOverview(ctx.attacks.values(), 'b').incoming;
  assert.equal(warn.length, 1, 'das Ziel wird beim Ausspähen gewarnt');
  assert.equal(warn[0].scout, true, 'und zwar als Spähtrupp (gelb)');
  assert.equal(pvpOverview(ctx.attacks.values(), 'a').incoming.length, 0, 'der Späher selbst bekommt keine Warnung');
  assert.equal(pvpOverview(ctx.attacks.values(), 'a').own[0].scout, true);

  tickPvp(ctx, T0 + 30_000);
  assert.equal(mails.length, 0);
  tickPvp(ctx, T0 + 55_000);
  assert.equal(mails.length, 1);
  const [uid, mail] = mails[0];
  assert.equal(uid, 'a');
  assert.equal(mail.category, 'scout');
  const d = mail.scoutDetail;
  assert.equal(d.totalTroops, 447);
  assert.deepEqual(d.troops, { slinger: 447, clubman: 0, dinorider: 0, tier: 2 });
  assert.deepEqual(d.heroes.map((h: any) => [h.id, h.level, h.rarity]), [['krag', 3, 'rare']]);
  assert.equal(d.bonfireLevel, 7);
  assert.equal(d.barricadeLevel, 0);
  assert.ok(d.power > 447);
  assert.ok(d.plunderable.meat > 0 && d.plunderable.meat <= 250);
  assert.deepEqual(d.statBonuses, [], 'keine erfundenen Boni');

  tickPvp(ctx, T0 + 200_000);
  assert.equal(ctx.attacks.size, 0);
  assert.equal(mails.length, 1);
});

test('Spähen: Was die Barrikade schützt, steht nicht als Beute im Bericht', () => {
  const reportOf = (barricade: number) => {
    const { ctx, ledgers, mails } = world();
    ledgers.get('b').buildings.barricade = { level: barricade, workers: 0 };
    ledgers.get('a').shieldUntil = 0;
    assert.ok(startPvpScout(ctx, { attackerUid: 'a', targetUid: 'b' }, T0).ok);
    tickPvp(ctx, T0 + 55_000);
    return mails[0][1].scoutDetail;
  };
  const open = reportOf(0).plunderable.meat;
  assert.ok(Math.abs(reportOf(12).plunderable.meat - open * 0.79) <= 1, 'Stufe 12: 21 % weniger');
});

test('Spähen: Feuerwall, fehlendes Fleisch und unbekannte Ziele werden abgelehnt', () => {
  const code = (change: (w: ReturnType<typeof world>) => void, targetUid = 'b') => {
    const w = world();
    change(w);
    const r = startPvpScout(w.ctx, { attackerUid: 'a', targetUid }, T0);
    return r.ok === false ? r.code : 'ok';
  };
  assert.equal(code((w) => (w.ledgers.get('b').shieldUntil = T0 + HOUR)), 'target_shielded');
  assert.equal(code((w) => (w.ledgers.get('a').resources.meat = 19)), 'no_meat');
  assert.equal(code((w) => (w.ledgers.get('a').pendingDebits = { meat: 990 })), 'no_meat');
  assert.equal(code(() => {}, 'a'), 'own_settlement');
  assert.equal(code(() => {}, 'x'), 'target_unknown');
});

test('Spähen: Schild während des Anmarschs, kein Bericht mit Werten', () => {
  const { ctx, ledgers, mails } = world();
  startPvpScout(ctx, { attackerUid: 'a', targetUid: 'b', acceptShieldLoss: true }, T0);
  ledgers.get('b').shieldUntil = T0 + HOUR;
  tickPvp(ctx, T0 + 55_000);
  assert.equal(mails.length, 1);
  assert.equal(mails[0][1].scoutDetail, undefined);
});
