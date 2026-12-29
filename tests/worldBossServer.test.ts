import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorldBoss, startWorldBossAttack, tickWorldBoss, worldBossReservation, worldBossSwitch, worldBossView, fullStrength, type WorldBossContext } from '../src/server/worldBoss.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { sanitizeCompanions } from '../src/shared/companionRules.ts';
import type { PendingGiftDTO } from '../src/shared/apiTypes.ts';

const SAT = Date.UTC(2027, 0, 2, 12);
const MIN = 60_000;
const END = SAT + 32 * 3_600_000;

function ledger(slinger: number, bonfire = 8): any {
  const res = { meat: 10_000, wood: 10_000, stone: 10_000, fur: 10_000 };
  const r: any = reconcileEconomy(undefined, {
    resources: res, ember: 50, morale: 90, pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: bonfire, workers: 0 }, infirmary: { level: 3, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS), inventory: {}, sapphires: 0,
    troopTiers: { slinger: { 1: slinger }, clubman: {}, dinorider: {} },
  } as never, [], 'x', SAT, { authoritative: true });
  return r.ledger;
}

function world(over: Record<string, any> = { a: ledger(300), b: ledger(100) }) {
  const ledgers = new Map<string, any>(Object.entries(over));
  const gifts: [string, PendingGiftDTO][] = [];
  const news: string[] = [];
  const ctx: WorldBossContext = {
    store: { attacks: {} },
    ledger: (u) => ledgers.get(u),
    putLedger: (u, l) => void ledgers.set(u, l),
    reserved: (u) => worldBossReservation(ctx.store, u),
    allianceId: () => undefined,
    actives: () => [...ledgers.keys()],
    bedsPct: () => 0,
    hourly: () => ({ meat: 6000, wood: 6000, stone: 0, fur: 0 }),
    gift: (u, g) => void gifts.push([u, g]),
    announce: (t) => void news.push(t),
    name: (u) => u.toUpperCase(),
    window: worldBossSwitch(undefined, true, SAT).window,
    marchMs: 5 * MIN,
    rand: () => 0.5,
  };
  return { ctx, ledgers, gifts, news };
}
const attack = (ctx: WorldBossContext, uid = 'a', slinger = 300, at = SAT) =>
  startWorldBossAttack(ctx, { uid, heroIds: [], troops: { slinger, clubman: 0, dinorider: 0 } }, at);
const code = (r: ReturnType<typeof attack>) => (r.ok ? 'ok' : r.code);

test('Fensterbeginn: Lebenspunkte aus den Stärken der Spieler ab Signalfeuer 6, eine Meldung', () => {
  const { ctx, news } = world({ a: ledger(300), b: ledger(100), klein: ledger(5000, 5) });
  tickWorldBoss(ctx, SAT - 1);
  assert.equal(ctx.store.state, undefined);
  tickWorldBoss(ctx, SAT);
  tickWorldBoss(ctx, SAT + 3000);
  assert.equal(ctx.store.state!.actives, 2);
  assert.ok(ctx.store.state!.hp >= 1000);
  assert.equal(news.length, 1);
  assert.ok(fullStrength(ledger(300)) > fullStrength(ledger(100)));
});

test('Angriff: Truppen gebunden, Ankunft macht Schaden und Verwundete, Heimkehr gibt frei', () => {
  const { ctx, ledgers } = world();
  const r = attack(ctx);
  assert.equal(code(r), 'ok');
  assert.equal(worldBossReservation(ctx.store, 'a').troops.slinger, 300);
  assert.equal(code(attack(ctx, 'a', 1)), 'invalid_troops');
  const tick = tickWorldBoss(ctx, SAT + 5 * MIN);
  assert.equal(tick.arrived.length, 1);
  assert.ok(ctx.store.state!.total > 0);
  assert.equal(ctx.store.state!.fighters.a.attacks, 1);
  const pending = ledgers.get('a').troops.pending;
  assert.equal(pending.length, 1);
  assert.equal(pending[0].mode, 'infirmary');
  assert.ok(pending[0].troops.slinger > 0 && pending[0].troops.slinger <= 15);
  assert.equal(worldBossReservation(ctx.store, 'a').troops.slinger, 300 - pending[0].troops.slinger, 'Verwundete zählen nur einmal');
  assert.equal(worldBossView(ctx, 'a', SAT + 5 * MIN).attacksLeft, 2);
  tickWorldBoss(ctx, SAT + 10 * MIN);
  assert.equal(Object.keys(ctx.store.attacks).length, 0);
});

test('Abgelehnt: außerhalb des Fensters, kleines Signalfeuer, mehr als 3 Angriffe, zu spät, abgeschaltet', () => {
  const { ctx } = world({ a: ledger(300), k: ledger(300, 5) });
  assert.equal(code(attack(ctx, 'a', 10, SAT - MIN)), 'closed');
  assert.equal(code(attack(ctx, 'k', 10)), 'bonfire');
  assert.equal(code(attack(ctx, 'a', 10)), 'ok');
  assert.equal(code(attack(ctx, 'a', 10)), 'ok');
  assert.equal(code(attack(ctx, 'a', 10)), 'ok');
  assert.equal(code(attack(ctx, 'a', 10)), 'no_attacks');
  tickWorldBoss(ctx, SAT + 20 * MIN);
  assert.equal(code(attack(ctx, 'a', 10, SAT + 20 * MIN)), 'no_attacks', 'auch nach der Heimkehr');
  const late = world();
  assert.equal(code(attack(late.ctx, 'a', 10, END - MIN)), 'too_late');
  const off = world();
  off.ctx.window = worldBossSwitch('off', false, SAT).window;
  assert.equal(code(attack(off.ctx)), 'closed');
  assert.equal(worldBossView(off.ctx, 'a', SAT).enabled, false);
});

test('Abrechnung: einmal, Belohnung an alle Angreifer, nächstes Wochenende neuer Boss', () => {
  const { ctx, gifts, news } = world();
  attack(ctx, 'a', 300);
  attack(ctx, 'b', 100);
  tickWorldBoss(ctx, END);
  tickWorldBoss(ctx, END + 3000);
  assert.equal(ctx.store.state!.settled, true);
  assert.deepEqual(gifts.map(([u]) => u).sort(), ['a', 'b']);
  const [, gift] = gifts.find(([u]) => u === 'a')!;
  assert.ok(gift.rewards.sapphires > 0);
  assert.ok((gift.rewards.resources.meat ?? 0) > 0);
  assert.match(news[news.length - 1], /1\. A/);
  tickWorldBoss(ctx, SAT + 7 * 24 * 3_600_000);
  assert.equal(ctx.store.state!.startsAt, SAT + 7 * 24 * 3_600_000);
  assert.equal(ctx.store.state!.total, 0);
  assert.equal(gifts.length, 2);
});

test('Testschalter nur außerhalb des Betriebs', () => {
  assert.equal(worldBossSwitch('now:5', true, 1000).test, false);
  const t = worldBossSwitch('now:5', false, 1000);
  assert.deepEqual(t.window(2000), { open: true, startsAt: 1000, endsAt: 1000 + 5 * MIN });
  assert.equal(t.marchMs, 10_000);
  assert.equal(worldBossSwitch('off', true, 0).window(SAT), null);
});

test('Gespeicherter Stand: Gutes bleibt, Kaputtes fällt weg', () => {
  const { ctx } = world();
  attack(ctx);
  assert.deepEqual(loadWorldBoss(JSON.parse(JSON.stringify(ctx.store))), ctx.store);
  assert.deepEqual(loadWorldBoss({ state: { hp: -1 }, attacks: { x: {} } }), { attacks: {} });
  assert.deepEqual(loadWorldBoss(undefined), { attacks: {} });
});

test('Mitten im Fenster abgeschaltet: kein Angriff mehr; ein abgerechneter Boss kommt nicht zweimal', () => {
  const { ctx, news } = world();
  tickWorldBoss(ctx, SAT);
  const real = ctx.window;
  ctx.window = () => null;
  assert.equal(code(attack(ctx)), 'closed');
  ctx.window = real;
  ctx.store.state!.settled = true;
  tickWorldBoss(ctx, SAT + 3000);
  assert.equal(ctx.store.state!.settled, true);
  assert.equal(news.length, 1);
});

test('Läuft schon ein neues Fenster, wird der alte Boss zuerst abgerechnet', () => {
  const { ctx, gifts } = world();
  attack(ctx);
  tickWorldBoss(ctx, SAT + 5 * MIN);
  ctx.window = () => ({ open: true, startsAt: SAT + 10 * MIN, endsAt: END });
  tickWorldBoss(ctx, SAT + 11 * MIN);
  assert.equal(gifts.length, 1);
  assert.equal(ctx.store.state!.startsAt, SAT + 10 * MIN);
});

test('Begleiter: Mammut bringt mehr Soldaten mit, zieht nicht zweimal los, die Fähigkeit ruht', () => {
  const w = world({ a: ledger(5000) });
  w.ledgers.get('a').companions = sanitizeCompanions({ pets: { mammoth: { unlocked: true, level: 30, stars: 5 } } });
  tickWorldBoss(w.ctx, SAT);
  const go = (o: object) => startWorldBossAttack(w.ctx, { uid: 'a', ...o }, SAT + 1000);
  const plain: any = go({});
  const with_: any = go({ companionId: 'mammoth', companionSkill: true });
  assert.ok(with_.ok && with_.attack.troops.slinger > plain.attack.troops.slinger);
  assert.ok(w.ledgers.get('a').companions.pets.mammoth.skillReadyAt > SAT);
  assert.equal(code(go({ companionId: 'mammoth' })), 'companion_away');
});
