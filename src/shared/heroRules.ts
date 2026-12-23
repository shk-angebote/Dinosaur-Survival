/**
 * Helden-Regeln (M5 Teil 3b): Stufen, Sterne, Splitter, Fähigkeiten. Einzige Quelle für Browser und Server.
 * Reine Funktionen ohne Zufall. Anzeigetexte (Namen, Farben) bleiben im Browser.
 */

export type HeroRarity = 'rare' | 'epic' | 'legendary';

export const HERO_ROSTER: Record<string, HeroRarity> = {
  rexar: 'legendary',
  aurelia: 'legendary',
  valkor: 'epic',
  zara: 'epic',
  brak: 'epic',
  krag: 'rare',
  mira: 'rare',
  torv: 'rare',
  sera: 'rare',
  kaya: 'legendary',
};

export const HERO_NAMES: Record<string, string> = {
  rexar: 'Rexar der Glutreiter', aurelia: 'Aurelia die Glutschamanin', valkor: 'Valkor Mammutbrecher', zara: 'Zara Raptorjägerin', brak: 'Brak Holzspalter', krag: 'Krag Felsenhauer', mira: 'Mira Fährtenleserin', torv: 'Torv Stammhüter', sera: 'Sera Fellgerberin', kaya: 'Kaya die Säbelzahnreiterin',
};

/** Kampfrolle je Held (bestimmt, welche Ausrüstung passt). */
export const HERO_ROLE: Record<string, 'melee' | 'tank' | 'ranged'> = {
  rexar: 'tank', aurelia: 'ranged', valkor: 'tank', zara: 'ranged', brak: 'melee', krag: 'melee', mira: 'ranged', torv: 'melee', sera: 'tank', kaya: 'melee',
};

/** Nur im Shop erhältlich: nicht ziehbar, und nur mit eigenen Splittern aufzuwerten (docs/kaya.md). */
export const PAID_ONLY_HEROES: ReadonlySet<string> = new Set(['kaya']);
export const isPaidOnlyHero = (heroId: string): boolean => PAID_ONLY_HEROES.has(heroId);

export const MAX_HERO_LEVEL = 50;
export const HERO_STAR_PARTS = 5;
export const MAX_HERO_STARS = 5;
export const MAX_SKILL_LEVEL = 6;
export const SKILL_COUNT = 3;
export const UNLOCK_SHARDS = 10;
export const SUMMON_DUPLICATE_SHARDS = 10;

/** Splitter-Kosten je Sterne-Stufe und Teil (5 Teile pro Stern). */
export const HERO_STAR_PART_COSTS: Record<number, readonly number[]> = {
  0: [5, 5, 5, 5, 10],
  1: [10, 10, 10, 10, 20],
  2: [25, 25, 25, 25, 50],
  3: [50, 50, 50, 50, 100],
  4: [100, 100, 100, 100, 200],
};

export interface HeroStateDTO {
  unlocked: boolean;
  level: number;
  stars: number;
  starTier: number;
  shards: number;
  skills: { pvp: number[]; pve: number[] };
  /** Angelegte Ausrüstung (Gegenstands-Kennungen je Platz). Fehlt bei Ständen vor Teil 3c-2. */
  equipped?: Record<'waffe' | 'ruestung' | 'helm' | 'amulett', string | null>;
}

export const createInitialHeroState = (): HeroStateDTO => ({
  unlocked: false,
  level: 1,
  stars: 1,
  starTier: 0,
  shards: 0,
  skills: { pvp: [1, 1, 1], pve: [1, 1, 1] },
});

export const heroLevelCost = (level: number): number => Math.round(60 * Math.pow(1.22, level - 1));

export function heroStarTier(h: Pick<HeroStateDTO, 'stars' | 'starTier'>): number {
  if ((h.stars || 1) >= MAX_HERO_STARS) return 0;
  return Math.max(0, Math.min(HERO_STAR_PARTS - 1, Math.floor(Number(h.starTier || 0))));
}

export function heroStarPartCost(stars: number, starTier = 0): number {
  const table = HERO_STAR_PART_COSTS[stars];
  if (!table) return 999;
  const idx = Math.max(0, Math.min(HERO_STAR_PARTS - 1, Math.floor(Number(starTier || 0))));
  return table[idx] || 999;
}

/** Helden mit Forschungstempo-Bonus (Grundwert in Prozent). Gleich wie `bonusType: 'fire_research'` in HEROES_LIST (gameRuntime.js). */
export const HERO_RESEARCH_BASE_PCT: Readonly<Record<string, number>> = { aurelia: 14 };

/** Forschungstempo-Bonus aller freigeschalteten Helden als Anteil (0.14 = 14 %). Gleiche Rechnung wie getHeroEffectiveBonusPct im Browser. */
export function heroResearchBonus(heroes: Readonly<Record<string, HeroStateDTO>> | undefined): number {
  if (!heroes) return 0;
  let sum = 0;
  for (const [id, basePct] of Object.entries(HERO_RESEARCH_BASE_PCT)) {
    const h = heroes[id];
    if (!h || !h.unlocked) continue;
    const full = Math.max(1, Math.min(MAX_HERO_STARS, Math.floor(Number(h.stars || 1))));
    const effStars = full >= MAX_HERO_STARS ? MAX_HERO_STARS : full + heroStarTier(h) / HERO_STAR_PARTS;
    const level = Math.max(1, Math.floor(Number(h.level || 1)));
    sum += Math.round(basePct * (1 + (effStars - 1) * 0.25 + (level - 1) * 0.03)) / 100;
  }
  return sum;
}

/** Splitter, die der nächste Schritt kostet (0 = Maximum erreicht). */
export function heroRequiredShards(h: HeroStateDTO): number {
  if (!h.unlocked) return UNLOCK_SHARDS;
  if ((h.stars || 1) >= MAX_HERO_STARS) return 0;
  return heroStarPartCost(h.stars || 1, heroStarTier(h));
}

/** Fähigkeits-Limit nach vollständigen Sternen (0★ → Lv. 1 … 5★ → Lv. 6). */
export function heroMaxSkillLevel(h: HeroStateDTO): number {
  if (!h.unlocked) return 1;
  const full = Math.max(0, Math.min(MAX_HERO_STARS, Math.floor(Number(h.stars ?? 0))));
  return Math.min(MAX_SKILL_LEVEL, full + 1);
}

export const skillUpgradeCost = (currentLevel: number): number => currentLevel * 2;

export const generalShardItem = (rarity: HeroRarity): string => `hero_shard_${rarity}`;

export interface AscendPlan {
  ok: boolean;
  deductHero: number;
  deductGen: number;
  required: number;
}

/**
 * Wie viele eigene und allgemeine Splitter ein Aufstieg kostet.
 * `requestedGeneral` = vom Spieler gewählte Menge allgemeiner Splitter (undefined = automatisch).
 */
export function planAscend(h: HeroStateDTO, available: number, requestedGeneral: number | undefined): AscendPlan {
  const required = heroRequiredShards(h);
  const heroShards = Math.max(0, Math.floor(h.shards || 0));
  const avail = h.unlocked ? Math.max(0, Math.floor(available)) : 0;
  const manual = h.unlocked && requestedGeneral !== undefined;
  const selected = !h.unlocked || avail <= 0 || required <= 0
    ? 0
    : manual
      ? Math.max(0, Math.min(avail, required, Math.floor(Number(requestedGeneral) || 0)))
      : Math.min(avail, Math.max(0, required - heroShards));
  const usable = h.unlocked ? Math.min(avail, selected, required) : 0;
  if (heroShards + usable < required) return { ok: false, deductHero: 0, deductGen: 0, required };

  let deductHero: number;
  let deductGen: number;
  if (!h.unlocked) {
    deductHero = required;
    deductGen = 0;
  } else if (manual) {
    deductGen = usable;
    deductHero = Math.max(0, required - deductGen);
    if (deductHero > heroShards) {
      deductHero = heroShards;
      deductGen = Math.min(avail, required - deductHero);
    }
  } else {
    deductHero = Math.min(heroShards, required);
    deductGen = Math.max(0, required - deductHero);
  }
  return { ok: true, deductHero, deductGen, required };
}

/** Wendet einen Aufstieg auf den Heldenzustand an (Splitter sind schon abgezogen). */
export function applyAscend(h: HeroStateDTO): 'unlocked' | 'star_part' | 'star' {
  if (!h.unlocked) {
    h.unlocked = true;
    h.stars = 1;
    h.starTier = 0;
    return 'unlocked';
  }
  const tier = heroStarTier(h);
  if (tier < HERO_STAR_PARTS - 1) {
    h.starTier = tier + 1;
    return 'star_part';
  }
  h.starTier = 0;
  h.stars += 1;
  return 'star';
}
