import test from 'node:test';
import assert from 'node:assert/strict';
import { startPvpAttack, tickPvp, pvpOverview, pvpReservation, type PvpContext } from '../src/server/pvpAttacks.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { COMPANION_IDS, sanitizeCompanions } from '../src/shared/companionRules.ts';
import type { MailEntry } from '../src/shared/mailboxStore.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const HOUR = 3_600_000;
const res = (n: number) => ({ meat: n, wood: n, stone: n, fur: n });
const blob = (resources: ReturnType<typeof res>, slinger: number, bonfire = 8) => ({
  resources, ember: 50, morale: 90,
  pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: bonfire, workers: 0 }, warehouse: { level: 1, workers: 0 } },
  economyInputs: structuredClone(NEUTRAL_INPUTS), inventory: {}, sapphires: 0,
  troopTiers: { slinger: { 1: slinger }, clubman: {}, dinorider: {} },
});
function ledger(slinger: number, bonfire = 8, resources = res(10_000)): any {
  const r: any = reconcileEconomy(undefined, blob(resources, slinger, bonfire), [], 'x', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

function world(over: { atk?: number; def?: number; defBonfire?: number; alliance?: boolean } = {}) {
  const ledgers = new Map<string, any>([['a', ledger(over.atk ?? 300)], ['b', ledger(over.def ?? 100, over.defBonfire ?? 8)]]);
  const settlements = new Map<string, any>([
    ['a', { tileX: 10, tileY: 10, tribeName: 'Angreifer' }],
    ['b', { tileX: 20, tileY: 20, tribeName: 'Opfer' }],
  ]);
  const mails: [string, MailEntry][] = [];
  const ctx: PvpContext = {
    attacks: new Map(),
    ledger: (uid) => ledgers.get(uid),
    putLedger: (uid, l) => void ledgers.set(uid, l),
    settlement: (uid) => settlements.get(uid),
    sameAlliance: () => over.alliance === true,
    reserved: (uid) => pvpReservation(ctx.attacks.values(), uid),
    travelSec: () => 60,
    mail: (uid, mail) => void mails.push([uid, mail]),
    rand: () => 0.5,
  };
  return { ctx, ledgers, settlements, mails };
}
const attack = (ctx: PvpContext, slinger = 300) =>
  startPvpAttack(ctx, { attackerUid: 'a', targetUid: 'b', heroIds: [], troops: { slinger, clubman: 0, dinorider: 0 } }, T0);
const code = (r: ReturnType<typeof startPvpAttack>) => (r.ok ? 'ok' : r.code);

test('Start: Truppen sind gebunden, das eigene Schild erlischt', () => {
  const { ctx, ledgers } = world();
  ledgers.get('a').shieldUntil = T0 + HOUR;
  assert.equal(code(attack(ctx)), 'shield_warning', 'mit aktivem Ring erst nach Bestätigung');
  assert.equal(ledgers.get('a').shieldUntil, T0 + HOUR);
  const r = startPvpAttack(ctx, { attackerUid: 'a', targetUid: 'b', heroIds: [], troops: { slinger: 300, clubman: 0, dinorider: 0 }, acceptShieldLoss: true }, T0);
  assert.ok(r.ok);
  assert.equal(r.attack.arrivesAt, T0 + 60_000);
  assert.equal(ledgers.get('a').shieldUntil, 0);
  assert.equal(ledgers.get('a').shieldLockUntil, T0 + 30 * 60_000);
  assert.equal(pvpReservation(ctx.attacks.values(), 'a').troops.slinger, 300);
  assert.equal(pvpReservation(ctx.attacks.values(), 'b').troops.slinger, 0);
  assert.equal(code(attack(ctx, 1)), 'invalid_troops', 'dieselben Soldaten gehen nicht zweimal los');
});

test('Sicht: der Angreifer sieht seinen Trupp, das Ziel nur Name und Ankunft', () => {
  const { ctx } = world();
  attack(ctx);
  const mine = pvpOverview(ctx.attacks.values(), 'a');
  assert.equal(mine.own[0].troops.slinger, 300);
  assert.equal(mine.incoming.length, 0);
  assert.deepEqual(Object.keys(pvpOverview(ctx.attacks.values(), 'b').incoming[0]).sort(), ['arrivesAt', 'attackId', 'attackerName']);
  assert.equal(pvpOverview(ctx.attacks.values(), 'c').own.length, 0);
  assert.equal(tickPvp(ctx, T0 + 60_000).arrived.length, 1);
  assert.equal(pvpOverview(ctx.attacks.values(), 'b').incoming.length, 0, 'nach dem Kampf keine Warnung mehr');
  assert.equal(pvpOverview(ctx.attacks.values(), 'a').own.length, 1);
});

test('Start abgelehnt: ohne Soldaten, zu viele, geschützt, verbündet, unbekannt', () => {
  assert.equal(code(attack(world().ctx, 0)), 'no_squad');
  assert.equal(code(attack(world().ctx, 301)), 'invalid_troops');
  assert.equal(code(attack(world({ atk: 1100 }).ctx, 1001)), 'march_size');
  assert.equal(code(attack(world({ defBonfire: 5 }).ctx)), 'target_protected');
  assert.equal(code(attack(world({ alliance: true }).ctx)), 'same_alliance');
  const w = world();
  w.ledgers.get('b').shieldUntil = T0 + HOUR;
  assert.equal(code(attack(w.ctx)), 'target_shielded');
  assert.equal(w.ledgers.get('a').shieldUntil ?? 0, 0);
  w.settlements.delete('b');
  assert.equal(code(attack(w.ctx)), 'target_unknown');
});

test('Sieg: Ankunft bucht beim Verteidiger, Heimkehr beim Angreifer', () => {
  const { ctx, ledgers, mails } = world();
  attack(ctx);
  assert.deepEqual(tickPvp(ctx, T0 + 30_000).shielded, []);
  assert.equal(mails.length, 0);

  const arrived = tickPvp(ctx, T0 + 60_000);
  const def = ledgers.get('b');
  assert.deepEqual(arrived.shielded, ['b']);
  assert.equal(def.shieldUntil, T0 + 60_000 + 10 * 60_000, 'nach einer Niederlage 10 Minuten Schutz');
  assert.ok(def.pendingDebits.meat > 0);
  assert.equal(def.troops.pending[0].mode, 'infirmary');
  assert.ok(def.troops.pending[0].troops.slinger > 0);
  assert.equal(ledgers.get('a').pendingCredits, undefined, 'Beute erst bei der Heimkehr');
  assert.deepEqual(mails.map(([uid, m]) => [uid, m.combatRole, m.outcome]), [['a', 'attacker', 'victory'], ['b', 'defender', 'defeat']]);
  assert.equal(pvpReservation(ctx.attacks.values(), 'a').troops.slinger, 300);

  tickPvp(ctx, T0 + 120_000);
  assert.equal(ctx.attacks.size, 0);
  const atk = ledgers.get('a');
  assert.deepEqual(atk.pendingCredits, def.pendingDebits);
  assert.equal(atk.troops.pending[0].mode, 'capacity');
  assert.ok(atk.troops.pending[0].fallen.slinger > 0, 'ein Teil der Verluste fällt');
  assert.ok(atk.troops.pending[0].fallen.slinger <= atk.troops.pending[0].troops.slinger);
  assert.equal(def.troops.pending[0].fallen, undefined, 'Verteidiger verlieren nie Tote');
  tickPvp(ctx, T0 + 180_000);
  assert.equal(mails.length, 2);
});

test('Niederlage: keine Beute, kein Schild für den Verteidiger', () => {
  const { ctx, ledgers, mails } = world({ atk: 50, def: 300 });
  attack(ctx, 50);
  assert.deepEqual(tickPvp(ctx, T0 + 60_000).shielded, []);
  assert.equal(ledgers.get('b').pendingDebits, undefined);
  assert.equal(mails[0][1].outcome, 'defeat');
  assert.match(mails[0][1].body, /\d+ Soldaten sind gefallen, \d+ verletzt/);
  tickPvp(ctx, T0 + 120_000);
  assert.equal(ledgers.get('a').pendingCredits, undefined);
  assert.ok(ledgers.get('a').troops.pending[0].troops.slinger > 0);
});

test('Schild oder Umzug während des Anmarschs: Umkehr ohne Kampf', () => {
  for (const change of [
    (w: ReturnType<typeof world>) => (w.ledgers.get('b').shieldUntil = T0 + HOUR),
    (w: ReturnType<typeof world>) => (w.settlements.get('b').tileX = 90),
  ]) {
    const w = world();
    attack(w.ctx);
    change(w);
    tickPvp(w.ctx, T0 + 60_000);
    assert.equal(w.ledgers.get('b').pendingDebits, undefined);
    assert.equal(w.ledgers.get('b').troops.pending, undefined);
    assert.deepEqual(w.mails.map(([uid]) => uid), ['a']);
    tickPvp(w.ctx, T0 + 120_000);
    assert.equal(w.ctx.attacks.size, 0);
    assert.equal(w.ledgers.get('a').troops.pending, undefined);
  }
});

test('War der Server aus, werden Ankunft und Heimkehr in einem Schritt nachgeholt', () => {
  const { ctx, ledgers } = world();
  attack(ctx);
  tickPvp(ctx, T0 + 10 * HOUR);
  assert.equal(ctx.attacks.size, 0);
  assert.ok(ledgers.get('a').pendingCredits.meat > 0);
});

test('Zweiter Sieg nimmt nur vom Rest: offene Abzüge zählen mit', () => {
  const w = world();
  w.ledgers.get('b').pendingDebits = res(1_000_000);
  attack(w.ctx);
  tickPvp(w.ctx, T0 + 60_000);
  assert.deepEqual(w.ledgers.get('b').pendingDebits, res(1_000_000));
});

test('Abzug kommt genau einmal an, auch wenn der Spieler gleichzeitig etwas ausgibt', () => {
  const l = ledger(10);
  l.pendingDebits = { meat: 2000 };
  assert.deepEqual(sanitizeLedger(JSON.parse(JSON.stringify(l)))?.pendingDebits, { meat: 2000 });
  // Der Browser hat inzwischen 3000 Nahrung ausgegeben und weiß noch nichts vom Abzug
  const r: any = reconcileEconomy(l, blob({ ...res(10_000), meat: 7000 }, 10), [], 'x', T0, { authoritative: true });
  assert.equal(r.ledger.resources.meat, 5000);
  assert.equal(r.response.corrections.meat, -2000);
  assert.equal(r.ledger.pendingDebits, undefined);
});

test('Ein Ring schützt ein Lager im Vulkan-Bereich nicht', () => {
  const { ctx, ledgers, settlements } = world();
  ledgers.get('b').shieldUntil = T0 + HOUR;
  assert.equal(code(attack(ctx)), 'target_shielded');
  settlements.set('b', { tileX: 597, tileY: 597, tribeName: 'Opfer' });
  assert.equal(code(attack(ctx)), 'ok');
});

test('Ein unterwegs neu aktivierter Ring erlischt, wenn der Trupp zuschlägt', () => {
  const { ctx, ledgers } = world();
  assert.ok(attack(ctx).ok);
  ledgers.get('a').shieldUntil = T0 + HOUR;
  const tick = tickPvp(ctx, T0 + 60_000);
  assert.equal(ledgers.get('a').shieldUntil, 0);
  assert.equal(ledgers.get('a').shieldLockUntil, T0 + 60_000 + 30 * 60_000);
  assert.ok(tick.shielded.includes('a'), 'die Karte wird für den Angreifer aktualisiert');
});

test('Begleiter: Derselbe zieht mit mehreren Angriffen mit; ein Angriff verbraucht keine Fähigkeit des Verteidigers', () => {
  const { ctx, ledgers, mails } = world({ atk: 300, def: 300 });
  const pets = Object.fromEntries(COMPANION_IDS.map((id) => [id, { unlocked: true, level: 30, stars: 5 }]));
  for (const [uid, active] of [['a', 'wolf'], ['b', 'bear']]) ledgers.get(uid).companions = sanitizeCompanions({ pets, active });
  ledgers.get('a').companions.pets.wolf.gear = { collar: { tier: 2, level: 3 } };
  const go = (slinger: number, at = T0) => startPvpAttack(ctx, { attackerUid: 'a', targetUid: 'b', heroIds: [], troops: { slinger, clubman: 0, dinorider: 0 } }, at);
  assert.equal(code(go(1)), 'ok');
  assert.equal(code(go(200, T0 + 1)), 'ok');
  assert.deepEqual([...ctx.attacks.values()].map((a: any) => a.force.companion?.id), ['wolf', 'wolf']);
  // Unterwegs umgerüstet: Im Bericht steht, was mitgezogen ist
  ledgers.get('a').companions.pets.wolf.gear = {};
  mails.length = 0;
  tickPvp(ctx, T0 + 200_000);
  assert.equal(ledgers.get('b').companions.pets.bear.skillReadyAt, 0);
  assert.equal(mails.length, 4);
  for (const [, mail] of mails) {
    assert.deepEqual(mail.companions!.map((c) => [c.side, c.name, c.id, c.level, c.stars, c.gear]), [['attacker', 'Angreifer', 'wolf', 30, 5, { collar: { tier: 2, level: 3 } }], ['defender', 'Opfer', 'bear', 30, 5, {}]]);
    assert.equal('uid' in mail.companions![0], false);
  }
});
