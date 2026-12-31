/** Alle Gegenstände müssen durch Spielen erreichbar sein, Beschleuniger und Teleport auch durch Jagen, Sammeln und Expeditionen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayDrop, dropHint, expeditionDrop, gatherDrop, goldenBoneHint, huntDrop, NAME_TOKEN_GIFT, PLAY_DROPS, sanitizeDropTally, SPEEDUP_TARGETS, TELEPORT_ITEM } from '../src/shared/playDrops.ts';
import { GIFT_ITEMS } from '../src/shared/giftItems.ts';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { EXPEDITION_RULES, rollExpeditionOutcome } from '../src/shared/expeditionRules.ts';
import { EXPLORATION_MAX_STAGE, getExplorationStage } from '../src/shared/explorationConfig.ts';
import { RULER_GOODS } from '../src/shared/rouletteRules.ts';
import { FIRE_RAIN } from '../src/shared/fireRain.ts';
import { rollSummon } from '../src/shared/heroCaveRules.ts';
import { getInventoryItemDisplay } from '../src/shared/i18n.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { SHIELD_ITEMS } from '../src/shared/shieldRules.ts';
import { dailyRation, dodoSupply, huntSupply, WEEKLY_SUPPLY, worldBossSupply } from '../src/shared/companionRules.ts';
import { WEEKLY_TIERS, weeklyReward } from '../src/shared/weeklyRules.ts';
import { DAILY_LOGIN_REWARD_RULES } from '../src/shared/vipRules.ts';
import { DODO_REWARD } from '../src/shared/dodoEvent.ts';
import { worldBossItems } from '../src/shared/worldBossRules.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';

const T0 = Date.UTC(2027, 0, 10, 12);
const DAY = 86_400_000;
const HOURLY = { meat: 0, wood: 0, stone: 0, fur: 0 };
/** Fester Zufall, damit der Test immer gleich läuft. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const everyDay = (chance = { speedup: 1, teleport: 1 }, days = 4000) => {
  const got: Record<string, number> = {};
  const rand = seeded(7);
  for (let d = 0; d < days; d++) addPlayDrop({}, got, chance, T0 + d * DAY, rand);
  return got;
};

test('Jeder Gegenstand hat eine Quelle im Spiel, ohne den Shop', () => {
  const sources = new Set<string>(Object.keys(everyDay()));
  const add = (o: object) => Object.entries(o).forEach(([id, n]) => { if (n) sources.add(id); });
  DINO_SPECIES.forEach((s) => s.lootTable.forEach((l) => l.itemKey && sources.add(l.itemKey)));
  Object.values(EXPEDITION_RULES).forEach((r) => add(rollExpeditionOutcome(r, false, () => 0).items));
  for (let n = 1; n <= EXPLORATION_MAX_STAGE; n++) add(getExplorationStage(n).rewards.items);
  const rand = seeded(3);
  for (let i = 0; i < 3000; i++) {
    const r = rollSummon(i % 2 ? 'golden' : 'normal', 5, rand);
    if (r.kind === 'item') sources.add(r.itemId);
  }
  for (let w = 0; w < 5; w++) WEEKLY_TIERS.forEach((_, i) => add(weeklyReward(i, HOURLY, w)!.items));
  WEEKLY_SUPPLY.forEach(add);
  [dailyRation(5), huntSupply(10), dodoSupply(5), worldBossSupply(5, true), FIRE_RAIN.items, FIRE_RAIN.chances].forEach(add);
  add(worldBossItems({ tier: 10, place: 1, goldenBones: 1, speedups: 1 }, T0));
  DAILY_LOGIN_REWARD_RULES.forEach((d) => d.packages.forEach((p) => sources.add(p.itemId)));
  if (DODO_REWARD.runestones.perEffectiveTier > 0) sources.add('dodoEssence');
  Object.keys(SHIELD_ITEMS).forEach((id) => sources.add(id)); // für Saphire, die es beim Bauen gibt
  RULER_GOODS.forEach((g) => sources.add(g.item)); // Roulette: VIP-Punkte gibt es jeden Tag
  sources.add('nameToken'); // Signalfeuer 5, eigener Test unten
  assert.deepEqual(GIFT_ITEMS.map((i) => i.id).filter((id) => !sources.has(id)), []);
});

test('Zufallsfunde: alle 15 Beschleuniger und der Teleport, kurze viel häufiger als lange', () => {
  const got = everyDay();
  for (const t of SPEEDUP_TARGETS) for (const s of ['1h', '8h', '24h']) assert.ok(got[`speedup_${t}_${s}`] > 0, `${t} ${s}`);
  assert.equal(got[TELEPORT_ITEM], 4000);
  const count = (s: string) => SPEEDUP_TARGETS.reduce((a, t) => a + got[`speedup_${t}_${s}`], 0);
  assert.ok(count('1h') > 3 * count('8h') && count('8h') > 2 * count('24h'));
});

test('Tageslimit über alle Quellen, am nächsten Tag geht es weiter', () => {
  const book = {};
  const items: Record<string, number> = {};
  const sum = () => Object.entries(items).reduce((a, [id, n]) => a + (id === TELEPORT_ITEM ? 0 : n), 0);
  for (let i = 0; i < 50; i++) addPlayDrop(book, items, { speedup: 1, teleport: 1 }, T0, () => 0.5);
  assert.deepEqual([sum(), items[TELEPORT_ITEM]], [PLAY_DROPS.perDay.speedups, PLAY_DROPS.perDay.teleports]);
  addPlayDrop(book, items, { speedup: 1, teleport: 1 }, T0 + DAY, () => 0.5);
  assert.deepEqual([sum(), items[TELEPORT_ITEM]], [PLAY_DROPS.perDay.speedups + 1, 2]);
});

test('Goldene Knochen: höchstens 8 am Tag aus Jagd, Sammeln und Expeditionen zusammen', () => {
  const NONE = { speedup: 0, teleport: 0 };
  let book: { playDrops?: any } = {};
  const find = (goldenBones: number, at = T0) => {
    const items: Record<string, number> = { goldenBones, bones: 3 };
    addPlayDrop(book, items, NONE, at, () => 0.99);
    assert.equal(items.bones, 3, 'andere Funde bleiben');
    return items.goldenBones;
  };
  assert.deepEqual([2, 2, 2, 1].map((n) => find(n)), [2, 2, 2, 1]);
  book = { playDrops: sanitizeDropTally(JSON.parse(JSON.stringify(book.playDrops))) };
  assert.equal(find(2), 1, 'nur noch der Rest, auch nach einem Neustart');
  assert.equal(find(1), undefined, 'danach keiner mehr');
  assert.equal(find(2, T0 + DAY), 2, 'morgen geht es weiter');
  const old = { playDrops: { day: Math.floor(T0 / DAY), speedups: 1, teleports: 0 } };
  const items: Record<string, number> = { goldenBones: 1 };
  addPlayDrop(old, items, NONE, T0, () => 0.99);
  assert.equal(items.goldenBones, 1, 'alter Zähler ohne Knochen');
});

test('Chancen: längere Expeditionen lohnen mehr, wenig sammeln bringt fast nichts, Unbekanntes nichts', () => {
  const e = ['amber_river', 'raptor_nest', 'mammoth_grave', 'obsidian_crater'].map((id) => expeditionDrop(id).speedup);
  assert.deepEqual([...e].sort((a, b) => a - b), e);
  assert.deepEqual(Object.keys(PLAY_DROPS.expedition).sort(), Object.keys(EXPEDITION_RULES).sort());
  assert.ok(gatherDrop(8, 0.01).speedup < 0.001);
  assert.deepEqual(gatherDrop(5, 0), { speedup: 0, teleport: 0 });
  assert.deepEqual(expeditionDrop('toString'), { speedup: 0, teleport: 0 });
});

const blob = (bonfire: number, inventory: Record<string, number> = {}) => ({
  resources: { meat: 100, wood: 100, stone: 100, fur: 100 }, ember: 80, morale: 100,
  pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: bonfire, workers: 0 }, scout: { level: 4, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 0, inventory,
  troopTiers: { slinger: { 1: 200000 }, clubman: {}, dinorider: {} }, heroes: {}, activeExpeditions: [], stamina: 900, staminaRegenAt: T0, marketClaimAt: 0,
});
const sync = (prev: any, b: any, at: number): any => reconcileEconomy(prev, b, [], 'u', at, { authoritative: true });

test('Namens-Token: einmalig ab Signalfeuer 5, auch für ältere Dörfer, und nie doppelt', () => {
  const small = sync(undefined, blob(4), T0);
  assert.equal(small.ledger.inventory?.nameToken ?? 0, 0);
  const big = sync(sync(undefined, blob(9), T0).ledger, blob(9), T0 + 1000);
  let book = sanitizeLedger(JSON.parse(JSON.stringify(big.ledger)))!;
  assert.equal(book.inventory!.nameToken, 1);
  assert.ok(book.giftCodes!.includes(NAME_TOKEN_GIFT.code));
  const used = sync(book, blob(9, {}), T0 + 2000);
  assert.equal(used.ledger.inventory.nameToken ?? 0, 0, 'verbraucht');
  book = sanitizeLedger(JSON.parse(JSON.stringify(used.ledger)))!;
  assert.equal(sync(book, blob(9), T0 + 3000).ledger.inventory.nameToken ?? 0, 0);
});

test('Expedition und Jagd: Funde kommen im Rucksack an, das Tageslimit übersteht Speichern und Abgleich', () => {
  const real = Math.random;
  Math.random = () => 0;
  try {
    const l = sync(undefined, blob(4), T0).ledger;
    const cmd = (book: any, c: object, at: number) => executeEconomyCommand(book, 'u', c as never, {}, at) as any;
    const a = cmd(l, { type: 'expedition_start', targetId: 'obsidian_crater' }, T0 + 1000);
    assert.equal(a.response.ok, true, JSON.stringify(a.response.error));
    const id = a.ledger.expeditions.active[0].id;
    const b = cmd(a.ledger, { type: 'expedition_collect', expeditionId: id }, T0 + 3 * 3_600_000);
    assert.equal(b.response.expeditionCollected.items[TELEPORT_ITEM], 1);
    assert.equal(b.ledger.inventory.speedup_build_24h, 1);
    const saved = sanitizeLedger(JSON.parse(JSON.stringify(b.ledger)))!;
    const after = sync(saved, { ...blob(4, b.ledger.inventory), resources: b.ledger.resources }, T0 + 3 * 3_600_000 + 1000).ledger;
    assert.deepEqual([after.playDrops.speedups, after.playDrops.teleports], [1, 1]);
  } finally {
    Math.random = real;
  }
});

test('Goldene Knochen: Das Limit gilt auch beim Abholen einer Expedition', () => {
  const run = (goldenBones: number) => {
    const cmd = (book: any, c: object, at: number) => executeEconomyCommand(book, 'u', c as never, {}, at) as any;
    const a = cmd(sync(undefined, blob(4), T0).ledger, { type: 'expedition_start', targetId: 'mammoth_grave' }, T0 + 1000);
    assert.equal(a.response.ok, true, JSON.stringify(a.response.error));
    a.ledger.playDrops = { day: Math.floor(T0 / DAY), speedups: 3, teleports: 1, goldenBones };
    return cmd(a.ledger, { type: 'expedition_collect', expeditionId: a.ledger.expeditions.active[0].id }, T0 + 3 * 3_600_000).ledger.inventory.goldenBones ?? 0;
  };
  assert.deepEqual([run(7), run(8)], [1, 0]);
});

test('Anzeige: Hinweis mit den echten Chancen, übersetzt; jeder Gegenstand hat einen Namen', () => {
  assert.equal(dropHint(huntDrop()), 'Zufallsfund: 8 % Beschleuniger · 0,6 % Siedlungs-Teleport');
  for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) assert.notEqual(tm(dropHint(huntDrop()), lang), dropHint(huntDrop()), lang);
  assert.equal(goldenBoneHint(), 'Goldene Knochen: höchstens 8 am Tag aus Jagd, Sammeln und Expeditionen');
  for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) assert.notEqual(tm(goldenBoneHint(), lang), goldenBoneHint(), lang);
  for (const i of GIFT_ITEMS) assert.ok(getInventoryItemDisplay({ id: i.id }).name, i.id);
});

test('Weltboss: Splitter nach Schadensstufe, langer Beschleuniger nur für Platz 1 bis 3', () => {
  const get = (tier: number, place: number) => worldBossItems({ tier, place, goldenBones: 0, speedups: 0 }, T0);
  assert.deepEqual(get(1, 0), { hero_shard_rare: 1 });
  assert.deepEqual(get(10, 4), { hero_shard_rare: 10, hero_shard_epic: 3, hero_shard_legendary: 2 });
  assert.ok(Object.keys(get(10, 3)).some((id) => id.endsWith('_24h')));
  assert.deepEqual(get(0, 0), {});
});
