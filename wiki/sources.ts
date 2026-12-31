/** Woher es jeden Gegenstand gibt. Alles wird aus den Regeln abgelesen, die auch der Server benutzt. */
import { CAVE_SPOTS } from '../src/shared/caveSpots.ts';
import { COMPANION_ITEMS, dailyRation, dodoSupply, gatherSupply, huntSupply, RALLY_SUPPLY, STABLE_MAX_LEVEL, WEEKLY_SUPPLY, worldBossSupply, FIRE_CHUNK_SUPPLY } from '../src/shared/companionRules.ts';
import { chamberLoot } from '../src/shared/dinoCaves.ts';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { DODO_REWARD } from '../src/shared/dodoEvent.ts';
import { EXPEDITION_RULES, rollExpeditionOutcome } from '../src/shared/expeditionRules.ts';
import { EXPLORATION_MAX_STAGE, getExplorationStage } from '../src/shared/explorationConfig.ts';
import { FIRE_RAIN } from '../src/shared/fireRain.ts';
import { rollSummon } from '../src/shared/heroCaveRules.ts';
import { getExpeditionDisplayMeta } from '../src/shared/i18nBuildingsAndUnits.ts';
import { getDinoSpeciesDisplayMeta } from '../src/shared/i18nWorldAndCombat.ts';
import { OFFER_PACKAGES } from '../src/shared/offersCatalog.ts';
import { ROULETTE, RULER_GOODS } from '../src/shared/rouletteRules.ts';
import { SAPPHIRE_GOODS, VIP_GOODS } from '../src/shared/shopGoods.ts';
import { TRADER_ITEMS } from '../src/shared/traderRules.ts';
import { expeditionDrop, gatherDrop, huntDrop, NAME_TOKEN_GIFT, PLAY_DROPS, SPEEDUP_TARGETS, TELEPORT_ITEM, type DropChance } from '../src/shared/playDrops.ts';
import { RESEARCH_COMPLETION_REWARD } from '../src/shared/researchRules.ts';
import { SHIELD_ITEMS } from '../src/shared/shieldRules.ts';
import { DAILY_LOGIN_REWARD_RULES } from '../src/shared/vipRules.ts';
import { ASH_EXPEDITION_DAILY_CAP, ASH_ITEM, expeditionAshHint } from '../src/shared/volcanicAsh.ts';
import { WEEKLY_TIERS, weeklyReward } from '../src/shared/weeklyRules.ts';
import { WORLD_BOSS, worldBossItems } from '../src/shared/worldBossRules.ts';
import { getBuildCompletionRewards } from '../src/server/economyCommands.ts';
import { VOLCANO_LOOT } from '../src/server/economyVolcano.ts';
import { num, span, T, tr } from './i18n.ts';

export type SourceArea = 'Jagd' | 'Sammeln' | 'Expedition' | 'Erkundung' | 'Dorf' | 'Belohnungen' | 'Events' | 'Allianz' | 'Saphire' | 'Shop';
export interface Source { area: SourceArea; text: string; /** Seite im Wiki: „dino:…“, „building:…“ oder „page:…“. */ link?: string }

const range = (min: number, max: number): string => (min === max ? num(min) : span(num(min), num(max)));
const pct = (share: number): string => `${num(share * 100)} %`;
const HOURLY = { meat: 0, wood: 0, stone: 0, fur: 0 };

export function itemSources(): Map<string, Source[]> {
  const out = new Map<string, Source[]>();
  const add = (id: string, area: SourceArea, text: string, link?: string): void => {
    const list = out.get(id) ?? out.set(id, []).get(id)!;
    if (!list.some((s) => s.text === text)) list.push({ area, text, ...(link ? { link } : {}) });
  };
  const addAll = (items: Partial<Record<string, number>>, area: SourceArea, text: (n: number) => string, link?: string): void => {
    for (const [id, n] of Object.entries(items)) if (n) add(id, area, text(n), link);
  };

  // Jagd
  for (const s of DINO_SPECIES) {
    for (const l of s.lootTable) if (l.itemKey) add(l.itemKey, 'Jagd', T`${getDinoSpeciesDisplayMeta(s.id).name}: ${num(l.chancePct)} % Chance auf ${range(l.min, l.max)}`, `dino:${s.id}`);
  }
  add('amethystSmall', 'Jagd', T`Jede gewonnene Dinojagd, 1 bis 6 je nach Stufe des Dinos`);
  add('amethystLarge', 'Jagd', T`Gewonnene Dinojagd: 1 sicher ab Dino-Stufe 6, darunter 45 % Chance`);
  for (const id of Object.keys(huntSupply(1))) add(id, 'Jagd', T`Jede gewonnene Dinojagd, wenn du einen Stall hast`);

  // Sammeln
  add('goldenBones', 'Jagd', T`Jagd, Sammelstellen und Expeditionen geben zusammen höchstens ${PLAY_DROPS.perDay.goldenBones} am Tag`);
  add('bones', 'Sammeln', T`Sammelstellen: 45 % Chance auf 1`);
  add('goldenBones', 'Sammeln', T`Sammelstellen ab Stufe 5: 18 % Chance auf 1`);
  for (const id of Object.keys(gatherSupply(1, 1))) add(id, 'Sammeln', T`Sammelstellen, wenn du einen Stall hast. Je höher die Stelle, desto mehr`);

  // Expeditionen
  for (const def of Object.values(EXPEDITION_RULES)) {
    const label = getExpeditionDisplayMeta(def.id).name;
    const { [ASH_ITEM]: _ash, ...sure } = rollExpeditionOutcome(def, false, () => 0).items;
    addAll(sure, 'Expedition', (n) => `${label}: ${num(n)}`);
    const ash = expeditionAshHint(def.id);
    if (ash) add(ASH_ITEM, 'Expedition', ash.chancePct >= 100 ? T`${label}: ${num(ash.amount)} (höchstens ${ASH_EXPEDITION_DAILY_CAP} am Tag)` : T`${label}: ${ash.chancePct} % Chance auf ${num(ash.amount)} (höchstens ${ASH_EXPEDITION_DAILY_CAP} am Tag)`);
    add('heroXp', 'Expedition', `${label}: ${num(80 * Math.max(1, def.reqScoutLevel))}`);
  }

  // Zufallsfunde
  const lucky = (area: SourceArea, label: string, c: DropChance): void => {
    for (const t of SPEEDUP_TARGETS) for (const span of ['1h', '8h', '24h']) add(`speedup_${t}_${span}`, area, T`${label}: ${pct(c.speedup)} Chance auf einen Beschleuniger, die Sorte ist zufällig (höchstens ${PLAY_DROPS.perDay.speedups} am Tag)`);
    add(TELEPORT_ITEM, area, T`${label}: ${pct(c.teleport)} Chance (höchstens ${PLAY_DROPS.perDay.teleports} am Tag)`);
  };
  lucky('Jagd', T`Gewonnene Dinojagd`, huntDrop());
  lucky('Sammeln', T`Sammelstelle Stufe 5, ganz geleert`, gatherDrop(5, 1));
  for (const id of Object.keys(EXPEDITION_RULES)) lucky('Expedition', getExpeditionDisplayMeta(id).name, expeditionDrop(id));

  // Erkundung: Stufen mit diesem Gegenstand beim ersten Sieg
  const stages = new Map<string, number[]>();
  for (let n = 1; n <= EXPLORATION_MAX_STAGE; n++) for (const id of Object.keys(getExplorationStage(n).rewards.items)) (stages.get(id) ?? stages.set(id, []).get(id)!).push(n);
  for (const [id, list] of stages) {
    const text = list.length === EXPLORATION_MAX_STAGE ? T`Erster Sieg auf jeder Stufe` : list.length <= 6 ? T`Erster Sieg auf Stufe ${list.join(', ')}` : T`Erster Sieg auf ${list.length} der ${EXPLORATION_MAX_STAGE} Stufen, zuerst auf Stufe ${list[0]}`;
    add(id, 'Erkundung', text);
  }
  for (const id of ['bones', 'heroXp', ASH_ITEM]) add(id, 'Erkundung', T`Sammelt sich von selbst an, sobald du die erste Stufe geschafft hast`);

  // Dorf
  const summon = { normal: new Set<string>(), golden: new Set<string>() };
  for (const banner of ['normal', 'golden'] as const) {
    // Alle Fälle durchgehen statt würfeln
    for (let a = 0; a < 40; a++) for (let b = 0; b < 40; b++) for (let c = 0; c < 4; c++) {
      const rolls = [0.99, a / 40, (b + 0.5) / 40, c / 4];
      const r = rollSummon(banner, 1, () => rolls.shift() ?? 0);
      if (r.kind === 'item') summon[banner].add(r.itemId);
    }
  }
  for (const id of new Set([...summon.normal, ...summon.golden])) {
    add(id, 'Dorf', summon.normal.has(id) ? T`Beschwörungen in der Heldenhöhle` : T`Goldene Beschwörungen in der Heldenhöhle`, 'building:hero_cave');
  }
  add('bones', 'Dorf', T`Gratis-Knochen in der Heldenhöhle, alle paar Minuten`, 'building:hero_cave');
  addAll(getBuildCompletionRewards('lumber').items, 'Dorf', (n) => T`Jeder fertige Ausbau: ${num(n)}`);
  addAll(getBuildCompletionRewards('bonfire').items, 'Dorf', (n) => T`Jede neue Stufe des Signalfeuers: ${num(n)}`);
  addAll(RESEARCH_COMPLETION_REWARD.items, 'Dorf', (n) => T`Jede fertige Forschung: ${num(n)}`);
  for (const id of Object.keys(dailyRation(STABLE_MAX_LEVEL))) add(id, 'Dorf', T`Tägliche Ration des Stallmeisters`, 'building:stable');
  add('nameToken', 'Dorf', T`Einmalig als Geschenk, sobald dein Signalfeuer Stufe ${NAME_TOKEN_GIFT.bonfire} erreicht`, 'building:bonfire');

  // Belohnungen
  WEEKLY_TIERS.forEach((tier, i) => {
    const label = T`Wochenziele, Belohnung ${i + 1} (${tier.points} Ziele)`;
    const weeks = SPEEDUP_TARGETS.map((_, w) => weeklyReward(i, HOURLY, w)!.items);
    for (const id of new Set(weeks.flatMap((w) => Object.keys(w)))) {
      const n = Math.max(...weeks.map((w) => w[id] ?? 0));
      add(id, 'Belohnungen', weeks.every((w) => w[id]) ? `${label}: ${num(n)}` : T`${label}: ${num(n)}, jede Woche eine andere Sorte`, 'page:events/wochenziele');
    }
    addAll(WEEKLY_SUPPLY[i] ?? {}, 'Belohnungen', (n) => T`${label}: ${num(n)}, wenn du einen Stall hast`, 'page:events/wochenziele');
  });
  for (const d of DAILY_LOGIN_REWARD_RULES) for (const p of d.packages) add(p.itemId, 'Belohnungen', T`Tägliche Login-Belohnung, Tag ${d.day}: ${num(p.count)}`);

  // Events
  addAll(FIRE_RAIN.items, 'Events', (n) => T`Glutregen: ${num(n)} je Brocken`, 'page:events/glutregen');
  addAll(FIRE_RAIN.chances, 'Events', (c) => T`Glutregen: ${pct(c)} Chance je Brocken`, 'page:events/glutregen');
  addAll(FIRE_CHUNK_SUPPLY, 'Events', (n) => T`Glutregen: ${num(n)} je Brocken, wenn du einen Stall hast`, 'page:events/glutregen');
  for (const cave of CAVE_SPOTS) {
    const rooms = new Map<string, number[]>();
    for (let n = 1; n <= 10; n++) for (const id of Object.keys(chamberLoot(cave.id, n))) (rooms.get(id) ?? rooms.set(id, []).get(id)!).push(n);
    for (const [id, list] of rooms) add(id, 'Events', `${tr(cave.name)}: ${list.length === 1 ? T`Kammer` : T`Kammern`} ${list.join(', ')}`, 'page:events/dino-hoehlen');
  }
  const top = WORLD_BOSS.personal.maxTier;
  for (const id of ['hero_shard_rare', 'hero_shard_epic', 'hero_shard_legendary']) {
    const from = Array.from({ length: top }, (_, i) => i + 1).find((tier) => worldBossItems({ tier, place: 0, goldenBones: 0, speedups: 0 }, 0)[id]);
    if (from) add(id, 'Events', T`Weltboss: ab Schadensstufe ${from}`, 'page:events/weltboss');
  }
  add('goldenBones', 'Events', T`Weltboss: je nach Schaden und Platz`, 'page:events/weltboss');
  add('speedup_general_1h', 'Events', T`Weltboss: für gute Plätze`, 'page:events/weltboss');
  for (const t of SPEEDUP_TARGETS) add(`speedup_${t}_24h`, 'Events', T`Weltboss: Platz 1 bis ${WORLD_BOSS.longSpeedupUpTo}, jede Woche eine andere Sorte`, 'page:events/weltboss');
  for (const id of Object.keys(worldBossSupply(1, true))) add(id, 'Events', T`Weltboss: für jeden Teilnehmer mit Stall`, 'page:events/weltboss');
  addAll(VOLCANO_LOOT.items, 'Events', (n) => T`Gewonnener Angriff auf den Vulkan: ${num(n)}`, 'page:events/vulkan');

  // Allianz
  add('goldenBones', 'Allianz', T`Dodo-Jagd: 1 je ${DODO_REWARD.goldenBones.tiersPerBone} Schadensstufen, höchstens ${DODO_REWARD.goldenBones.maxPerEvent}`, 'page:events/dodo-jagd');
  add('dodoEssence', 'Allianz', T`Dodo-Jagd: ${num(DODO_REWARD.runestones.perEffectiveTier)} je Schadensstufe, höchstens ${DODO_REWARD.runestones.maxPerEvent}`, 'page:events/dodo-jagd');
  add('heroXp', 'Allianz', T`Dodo-Jagd: ${DODO_REWARD.perTier.heroXp} je Schadensstufe`, 'page:events/dodo-jagd');
  for (const id of Object.keys(dodoSupply(1))) add(id, 'Allianz', T`Dodo-Jagd, wenn du einen Stall hast`, 'page:events/dodo-jagd');
  addAll(RALLY_SUPPLY, 'Allianz', (n) => T`Gewonnene Rallye gegen einen Boss-Dino: ${num(n)}, wenn du einen Stall hast`, 'page:events/boss-dinos');

  for (const [id, s] of Object.entries(SHIELD_ITEMS)) add(id, 'Saphire', T`Für ${num(s.sapphires)} Saphire`);
  for (const id of TRADER_ITEMS) add(id, 'Saphire', T`Wanderhändler im Laden, wechselnde Waren`);
  for (const g of SAPPHIRE_GOODS) add(g.item, 'Saphire', T`Saphir-Laden: ${num(g.n)} für ${num(g.price)} Saphire`);
  for (const g of VIP_GOODS) if (g.item) add(g.item, 'Saphire', T`VIP-Laden ab VIP ${g.minVip}: ${num(g.n!)} für ${num(g.price)} Saphire, ${g.limit}× je Woche`);
  for (const g of RULER_GOODS) add(g.item, 'Belohnungen', T`Roulette ab VIP ${ROULETTE.minVip}: ${num(g.n)} für ${num(g.price)} Herrscherpunkte, ${g.limit}× je Woche`);
  for (const pkg of OFFER_PACKAGES) for (const it of pkg.items ?? []) add(it.id, 'Shop', T`Angebote: „${pkg.title}“`);
  return out;
}

export const STABLE_ITEMS: readonly string[] = Object.values(COMPANION_ITEMS);
