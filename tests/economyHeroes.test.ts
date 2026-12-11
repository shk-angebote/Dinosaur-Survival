import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { sanitizeHeroes } from '../src/server/economyHeroes.ts';
import { heroLevelCost, planAscend, createInitialHeroState, heroMaxSkillLevel } from '../src/shared/heroRules.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_hero1';

function blob(inv: Record<string, number> = {}, heroes: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 }, hero_cave: { level: 3, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, vipPoints: 0, heroCaveFreeAt: 0,
    inventory: { bones: 12, goldenBones: 6, heroXp: 5000, pvpPaint: 50, pvePaint: 50, hero_shard_epic: 40, ...inv },
    heroes,
    ...({} as object),
  };
}
function first(inv: Record<string, number> = {}, heroes: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(inv, heroes), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;

test('Übernahme: Helden werden bereinigt (Obergrenzen, Unbekannte fallen weg)', () => {
  const h = sanitizeHeroes({ zara: { unlocked: true, level: 999, stars: 9, shards: -5, skills: { pvp: [9, 9, 9] } }, fake: { unlocked: true } });
  assert.equal(h.fake, undefined);
  assert.equal(h.zara.level, 50);
  assert.equal(h.zara.stars, 5);
  assert.equal(h.zara.shards, 0);
  assert.deepEqual(h.zara.skills.pvp, [6, 6, 6]);
  assert.equal(h.rexar.unlocked, false);
});

test('Stufe: kostet Helden-XP, nur freigeschaltet', () => {
  const l = first({}, { zara: { unlocked: true, level: 1 } });
  const xp = l.inventory!.heroXp;
  const r = cmd(l, { type: 'hero_level_up', heroId: 'zara' });
  assert.ok(r.response.ok);
  assert.equal(r.ledger.heroes.zara.level, 2);
  assert.equal(r.ledger.inventory.heroXp, xp - heroLevelCost(1));
  const locked = cmd(l, { type: 'hero_level_up', heroId: 'brak' });
  assert.equal(locked.response.code, 'locked');
  assert.equal(cmd(first({ heroXp: 3 }, { zara: { unlocked: true } }), { type: 'hero_level_up', heroId: 'zara' }).response.code, 'no_item');
  assert.equal(cmd(first({}, { zara: { unlocked: true, level: 50 } }), { type: 'hero_level_up', heroId: 'zara' }).response.code, 'max_level');
  assert.equal(cmd(l, { type: 'hero_level_up', heroId: 'nix' }).response.code, 'unknown_hero');
});

test('Aufstieg: Freischalten kostet 10 eigene Splitter, Sterne-Teile und voller Stern', () => {
  let l = first({}, { brak: { shards: 9 } });
  assert.equal(cmd(l, { type: 'hero_ascend', heroId: 'brak' }).response.code, 'no_shards');
  l = first({}, { brak: { shards: 15 } });
  let r = cmd(l, { type: 'hero_ascend', heroId: 'brak' });
  assert.ok(r.response.ok);
  assert.equal(r.ledger.heroes.brak.unlocked, true);
  assert.equal(r.ledger.heroes.brak.shards, 5);
  assert.equal(r.response.heroResult.kind, 'unlocked');
  // Stern 1: Teile kosten 10 (letzter 20)
  l = first({ hero_shard_epic: 0 }, { brak: { unlocked: true, stars: 1, starTier: 3, shards: 100 } });
  r = cmd(l, { type: 'hero_ascend', heroId: 'brak' });
  assert.equal(r.ledger.heroes.brak.starTier, 4);
  assert.equal(r.ledger.heroes.brak.shards, 90);
  r = cmd(r.ledger, { type: 'hero_ascend', heroId: 'brak' });
  assert.equal(r.ledger.heroes.brak.stars, 2);
  assert.equal(r.ledger.heroes.brak.starTier, 0);
  assert.equal(r.ledger.heroes.brak.shards, 70);
  assert.equal(r.response.heroResult.kind, 'star');
});

test('Aufstieg: allgemeine Splitter ergänzen fehlende eigene', () => {
  const l = first({ hero_shard_epic: 40 }, { zara: { unlocked: true, stars: 1, starTier: 0, shards: 4 } });
  const r = cmd(l, { type: 'hero_ascend', heroId: 'zara' });
  assert.ok(r.response.ok);
  assert.equal(r.ledger.heroes.zara.shards, 0);
  assert.equal(r.ledger.inventory.hero_shard_epic, 34);
  assert.equal(r.ledger.heroes.zara.starTier, 1);
});

test('Aufstieg: Maximum 5 Sterne wird abgelehnt', () => {
  const l = first({}, { zara: { unlocked: true, stars: 5, shards: 999 } });
  assert.equal(cmd(l, { type: 'hero_ascend', heroId: 'zara' }).response.code, 'max_stars');
});

test('Umwandlung: allgemeine Splitter werden eigene Splitter', () => {
  const l = first({ hero_shard_epic: 40 }, { zara: { unlocked: true, shards: 2 } });
  const r = cmd(l, { type: 'hero_convert_shards', heroId: 'zara', generalShards: 6 });
  assert.equal(r.ledger.heroes.zara.shards, 8);
  assert.equal(r.ledger.inventory.hero_shard_epic, 34);
  assert.equal(cmd(first({ hero_shard_epic: 0 }, { zara: { unlocked: true } }), { type: 'hero_convert_shards', heroId: 'zara' }).response.code, 'no_item');
  assert.equal(cmd(first({}, { zara: { unlocked: false } }), { type: 'hero_convert_shards', heroId: 'zara' }).response.code, 'locked');
});

test('Fähigkeit: Sternlimit, Malerei-Kosten, Obergrenze', () => {
  const l = first({}, { zara: { unlocked: true, stars: 1 } });
  let r = cmd(l, { type: 'hero_skill_up', heroId: 'zara', branch: 'pvp', idx: 0 });
  assert.ok(r.response.ok);
  assert.equal(r.ledger.heroes.zara.skills.pvp[0], 2);
  assert.equal(r.ledger.inventory.pvpPaint, 48);
  assert.equal(cmd(r.ledger, { type: 'hero_skill_up', heroId: 'zara', branch: 'pvp', idx: 0 }).response.code, 'star_limit');
  assert.equal(cmd(l, { type: 'hero_skill_up', heroId: 'zara', branch: 'pve', idx: 7 }).response.code, 'invalid_skill');
  assert.equal(cmd(first({ pvePaint: 1 }, { zara: { unlocked: true, stars: 1 } }), { type: 'hero_skill_up', heroId: 'zara', branch: 'pve', idx: 1 }).response.code, 'no_item');
  assert.equal(heroMaxSkillLevel({ ...createInitialHeroState(), unlocked: true, stars: 5 }), 6);
});

test('Ziehung: Heldentreffer schaltet frei oder gibt 10 Splitter (im Buch)', () => {
  let l = first({ bones: 40 }, { valkor: { unlocked: false } });
  let newCount = 0, dup = 0;
  for (let i = 0; i < 4; i++) {
    const r = cmd(l, { type: 'cave_summon', banner: 'normal', count: 10 });
    l = r.ledger;
    for (const s of r.response.summonResults) if (s.kind === 'hero') (s.isNew ? newCount++ : dup++);
  }
  const unlocked = Object.values(l.heroes!).filter((h) => h.unlocked).length;
  const shardSum = Object.values(l.heroes!).reduce((a, h) => a + h.shards, 0);
  assert.equal(unlocked, newCount);
  assert.equal(shardSum, dup * 10);
  assert.ok(newCount + dup > 0);
});

test('Abgleich: gefälschter Heldenstand wird nach der Übernahme ignoriert', () => {
  const l = first({}, { zara: { unlocked: false } });
  const r: any = reconcileEconomy(l, blob({}, { zara: { unlocked: true, level: 50, stars: 5, shards: 999 } }), [], UID, T0 + 5000, { authoritative: true });
  assert.ok(r.ok);
  assert.equal(r.ledger.heroes.zara.unlocked, false);
  assert.equal(r.response.heroes.zara.level, 1);
});

test('planAscend: Rechenfälle', () => {
  const h = { ...createInitialHeroState(), unlocked: true, stars: 1, starTier: 0, shards: 4 };
  assert.deepEqual(planAscend(h, 40, undefined), { ok: true, deductHero: 4, deductGen: 6, required: 10 });
  assert.deepEqual(planAscend(h, 40, 8), { ok: true, deductHero: 2, deductGen: 8, required: 10 });
  assert.equal(planAscend(h, 3, undefined).ok, false);
});
