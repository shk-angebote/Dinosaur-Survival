import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { extractHeroesReport, sanitizeHeroes } from '../src/server/economyHeroes.ts';
import { HERO_NAMES, HERO_ROLE, HERO_ROSTER, createInitialHeroState, isPaidOnlyHero } from '../src/shared/heroRules.ts';
import { SUMMON_HERO_POOLS, rollSummon } from '../src/shared/heroCaveRules.ts';
import { OFFER_PACKAGES } from '../src/shared/offersCatalog.ts';
import { heroPower } from '../src/shared/combatPower.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_kaya1';

function blob(inv: Record<string, number> = {}, heroes: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 }, hero_cave: { level: 3, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 10, vipPoints: 0, heroCaveFreeAt: 0,
    inventory: { bones: 12, goldenBones: 6, heroXp: 5000, hero_shard_legendary: 40, ...inv }, heroes,
  };
}
function first(inv: Record<string, number> = {}, heroes: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(inv, heroes), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, ctx: any = {}) => executeEconomyCommand(l, UID, c, ctx, T0 + 1000) as any;
/** Bezahlte Heldin direkt ins Buch legen (der Browser kann sie nicht melden, das testet ein eigener Test). */
function withKaya(inv: Record<string, number>, kaya: { unlocked?: boolean; shards?: number }): EconomyLedgerDTO {
  const l = first(inv);
  l.heroes!.kaya = { ...createInitialHeroState(), ...kaya };
  return l;
}
const offer = (id: string) => OFFER_PACKAGES.find((p) => p.id === id)!;

test('Kaya: legendär, Nahkampf, nur bezahlt', () => {
  assert.equal(HERO_ROSTER.kaya, 'legendary');
  assert.equal(HERO_ROLE.kaya, 'melee');
  assert.match(HERO_NAMES.kaya, /Kaya/);
  assert.equal(isPaidOnlyHero('kaya'), true);
  assert.equal(isPaidOnlyHero('rexar'), false);
  assert.equal(sanitizeHeroes({}).kaya.unlocked, false);
});

test('Kaya wird nie gezogen: nicht in den Töpfen, nicht in 3000 Ziehungen', () => {
  for (const pool of Object.values(SUMMON_HERO_POOLS)) assert.ok(!pool.includes('kaya'));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 3000; i++) {
    const r = rollSummon(i % 2 ? 'golden' : 'normal', 5, rnd);
    if (r.kind === 'hero') assert.notEqual(r.heroId, 'kaya');
  }
});

test('Allgemeine Splitter helfen Kaya nicht: Umwandeln abgelehnt, Aufstieg nutzt nur eigene', () => {
  const l = withKaya({ hero_shard_legendary: 40 }, { unlocked: true, shards: 2 });
  assert.equal(cmd(l, { type: 'hero_convert_shards', heroId: 'kaya', generalShards: 5 }).response.code, 'paid_only');
  // 2 eigene reichen für den ersten Sternteil (5) nicht, auch mit 40 goldenen allgemeinen nicht
  const r = cmd(l, { type: 'hero_ascend', heroId: 'kaya', generalShards: 30 });
  assert.equal(r.response.code, 'no_shards');
  assert.equal(l.inventory!.hero_shard_legendary, 40);
  // Gegenprobe: dasselbe bei Rexar (legendär, nicht bezahlt) geht mit allgemeinen Splittern
  const rex = cmd(first({ hero_shard_legendary: 40 }, { rexar: { unlocked: true, shards: 2 } }), { type: 'hero_ascend', heroId: 'rexar' });
  assert.ok(rex.response.ok);
});

test('Kaya wird nur mit 10 eigenen Splittern freigeschaltet, allgemeine bleiben unberührt', () => {
  const l = withKaya({ hero_shard_legendary: 40 }, { shards: 10 });
  const r = cmd(l, { type: 'hero_ascend', heroId: 'kaya' });
  assert.ok(r.response.ok);
  assert.equal(r.ledger.heroes.kaya.unlocked, true);
  assert.equal(r.ledger.heroes.kaya.shards, 0);
  assert.equal(r.ledger.inventory.hero_shard_legendary, 40);
});

test('Der Browser kann Kaya nicht selbst freischalten (Übernahme setzt sie zurück)', () => {
  const rep = extractHeroesReport({ heroes: { kaya: { unlocked: true, level: 30, stars: 5, shards: 999 }, zara: { unlocked: true } } })!;
  assert.equal(rep.kaya.unlocked, false);
  assert.equal(rep.kaya.shards, 0);
  assert.equal(rep.zara.unlocked, true);
});

test('Shop: Kaya-Pakete geben eigene Splitter, das Erwachen nur einmal', () => {
  const awake = offer('special_kaya_awakening');
  assert.ok(awake, 'Paket fehlt');
  assert.equal(awake.heroShards?.kaya, 10);
  assert.equal(awake.purchaseLimit, 1);
  const l = first();
  const r = cmd(l, { type: 'shop_buy', targetId: awake.id }, { allowTestShop: true });
  assert.equal(r.response.ok, true, JSON.stringify(r.response));
  assert.equal(r.ledger.heroes.kaya.shards, 10);
  assert.equal(cmd(r.ledger, { type: 'shop_buy', targetId: awake.id }, { allowTestShop: true }).response.code, 'sold_out');
  for (const id of ['special_kaya_shards_s', 'special_kaya_shards_m', 'special_kaya_shards_l']) {
    const p = offer(id);
    assert.ok(p && p.purchaseLimit === null && (p.heroShards?.kaya ?? 0) > 0, id);
  }
  const more = cmd(r.ledger, { type: 'shop_buy', targetId: 'special_kaya_shards_m' }, { allowTestShop: true });
  assert.equal(more.ledger.heroes.kaya.shards, 10 + offer('special_kaya_shards_m').heroShards!.kaya);
  // ohne Testbetrieb kein Kauf
  assert.equal(cmd(l, { type: 'shop_buy', targetId: awake.id }, {}).response.code, 'shop_unavailable');
});

test('Kaya hat als legendäre Heldin die Grundkraft der legendären', () => {
  const h = sanitizeHeroes({ kaya: { unlocked: true, level: 1, stars: 1 } }).kaya;
  assert.equal(heroPower('kaya', h, undefined), 460);
});
