/**
 * Stall und Begleiter: alle Regeln und Zahlen (docs/superpowers/specs/2026-12-29-stall-begleiter-design.md).
 * Reine Funktionen, einzige Quelle für Server und Browser. HIER ANPASSEN.
 * Alle Wirkungen sind Prozentwerte: 8 heißt 8 %.
 */

export const STABLE_ID = 'stable';
export const STABLE_MAX_LEVEL = 5;
/** Signalfeuer-Stufe, die der Stall für Stufe 1 bis 5 braucht. */
export { STABLE_BONFIRE } from './buildingRules.ts';

/** Gegenstände im Rucksack. */
export const COMPANION_ITEMS = {
  ticket: 'companionTicket',
  food: 'companionFood',
  kit: 'companionKit',
  fragment: 'companionFragment',
  leather: 'companionLeather',
  stone: 'companionStone',
  essence: 'companionEssence',
} as const;
/** Deutscher Name; die anderen Sprachen stehen in uiTextStable.ts. */
export const COMPANION_ITEM_NAMES: Readonly<Record<CompanionItem, string>> = {
  companionTicket: 'Rekrutierungsschein',
  companionFood: 'Begleiterfutter',
  companionKit: 'Trainingsmaterial',
  companionFragment: 'Begleiterfragment',
  companionLeather: 'Leder',
  companionStone: 'Geschliffener Stein',
  companionEssence: 'Begleiteressenz',
};
export type CompanionItem = (typeof COMPANION_ITEMS)[keyof typeof COMPANION_ITEMS];
export const isCompanionItem = (id: string): id is CompanionItem => (Object.values(COMPANION_ITEMS) as string[]).includes(id);

export type CompanionStat = 'attack' | 'lethality' | 'defense' | 'health' | 'capacity' | 'march' | 'gather' | 'loot';
export const COMPANION_STATS: readonly CompanionStat[] = ['attack', 'lethality', 'defense', 'health', 'capacity', 'march', 'gather', 'loot'];
export type CompanionBonus = Partial<Record<CompanionStat, number>>;
/** Mehr bringt ein Begleiter nie. Dauerhaft bleibt so viel Platz frei, dass seine Spezialfähigkeit immer voll dazukommt. */
export const COMPANION_CAP: Readonly<Record<CompanionStat, number>> = {
  attack: 25, lethality: 30, defense: 25, health: 12, capacity: 12, march: 30, gather: 30, loot: 25,
};

export type CompanionRarity = 1 | 2 | 3 | 4;
export type CompanionId = 'boar' | 'wolf' | 'raptor' | 'bear' | 'mammoth' | 'sabertooth';

interface CompanionRule {
  rarity: CompanionRarity;
  /** Grundwerte bei voller Entwicklung (Stufe 30, 5 Sterne). */
  base: CompanionBonus;
  /** Drei passive Fähigkeiten: Wert auf Rang 1, auf Rang 2 doppelt. */
  passives: readonly [CompanionStat, number][];
  /** Besondere Stärke, wirkt dauerhaft. Wert bei 0 Sternen; je Stern kommt ein Zehntel davon dazu. */
  trait: CompanionBonus;
  /** Spezialfähigkeit: kommt nach dem Einsetzen eine Stunde lang dazu, fester Wert. */
  skill: CompanionBonus;
}

export const COMPANIONS: Readonly<Record<CompanionId, CompanionRule>> = {
  boar: { rarity: 1, base: { gather: 12, health: 3 }, passives: [['gather', 1.5], ['capacity', 1], ['gather', 1.5]], trait: { gather: 5 }, skill: { gather: 3 } },
  wolf: { rarity: 2, base: { attack: 9, lethality: 3 }, passives: [['attack', 1], ['march', 1.5], ['attack', 1.5]], trait: { attack: 5 }, skill: { attack: 2 } },
  raptor: { rarity: 2, base: { march: 12, loot: 8 }, passives: [['march', 1.5], ['loot', 1.5], ['attack', 1]], trait: { march: 6, loot: 4 }, skill: { march: 3 } },
  bear: { rarity: 3, base: { defense: 11, health: 8 }, passives: [['defense', 1], ['health', 1], ['defense', 1.5]], trait: { defense: 5, health: 4 }, skill: { defense: 2 } },
  mammoth: { rarity: 3, base: { capacity: 7, defense: 6 }, passives: [['capacity', 0.5], ['health', 1], ['capacity', 1]], trait: { capacity: 3, defense: 4 }, skill: { capacity: 2 } },
  sabertooth: { rarity: 4, base: { lethality: 14, attack: 8 }, passives: [['lethality', 1], ['attack', 1], ['lethality', 1.5]], trait: { lethality: 6, attack: 3 }, skill: { lethality: 2 } },
};
export const COMPANION_IDS = Object.keys(COMPANIONS) as CompanionId[];
export const isCompanionId = (id: unknown): id is CompanionId => typeof id === 'string' && Object.hasOwn(COMPANIONS, id);

// ---------------------------------------------------------------- Rekrutieren

/** Chance in Prozent je Seltenheit (Grün, Blau, Violett, Orange). Steht so im Rekrutier-Fenster. */
export const RECRUIT_ODDS: Readonly<Record<CompanionRarity, number>> = { 1: 50, 2: 33, 3: 14, 4: 3 };
/** Spätestens dieser Versuch seit dem letzten legendären ist legendär. */
export const RECRUIT_PITY = 50;
/** Fragmente, wenn man den Begleiter schon hat. */
export const DUPLICATE_FRAGMENTS: Readonly<Record<CompanionRarity, number>> = { 1: 8, 2: 10, 3: 15, 4: 30 };
/** Stattdessen allgemeine Fragmente, wenn er schon alle Sterne hat. */
export const SURPLUS_FRAGMENTS: Readonly<Record<CompanionRarity, number>> = { 1: 4, 2: 5, 3: 8, 4: 15 };
/** Tausch beim Stallmeister: überzählige allgemeine Fragmente gegen Trainingsmaterial. */
export const FRAGMENT_EXCHANGE = { fragments: 10, kits: 2 } as const;
/** Fragmente, mit denen man einen Begleiter ohne Glück freischaltet. */
export const UNLOCK_FRAGMENTS: Readonly<Record<CompanionRarity, number>> = { 1: 30, 2: 45, 3: 70, 4: 120 };

export function rollCompanion(pity: number, rand: () => number): CompanionId {
  let rarity: CompanionRarity = 4;
  if (pity + 1 < RECRUIT_PITY) {
    let r = rand() * 100;
    for (const k of [1, 2, 3, 4] as const) {
      if (r < RECRUIT_ODDS[k]) {
        rarity = k;
        break;
      }
      r -= RECRUIT_ODDS[k];
    }
  }
  const pool = COMPANION_IDS.filter((id) => COMPANIONS[id].rarity === rarity);
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

// ---------------------------------------------------------------- Stufen und Sterne

export const COMPANION_MAX_LEVEL = 30;
export const COMPANION_MAX_STARS = 5;
/** Höchste Begleiter-Stufe je Stall-Stufe. */
const LEVEL_CAP: readonly number[] = [0, 5, 10, 15, 20, 30];
export const companionLevelCap = (stable: number): number => LEVEL_CAP[Math.max(0, Math.min(STABLE_MAX_LEVEL, Math.floor(stable)))];

/** Höhere Entwicklung: Stern 4 und 5 gibt es erst mit dem voll ausgebauten Stall. */
export const companionStarCap = (stable: number): number => (stable >= STABLE_MAX_LEVEL ? COMPANION_MAX_STARS : 3);

/** Kosten von `level` auf die nächste Stufe. */
export const companionLevelCost = (level: number): { food: number; kit: number } => ({
  food: Math.round(20 * Math.pow(1.12, level - 1)),
  kit: Math.floor(level / 5),
});
/** Wie bei den Helden besteht jeder Stern aus fünf Teilen. Ein neuer Begleiter hat noch keinen Stern. */
export const COMPANION_STAR_PARTS = 5;
/** Fragmente je Teil: Zeile = Sterne, die man schon hat. Zusammen 704 je Begleiter: Bei normal aktivem Spiel sind alle Sterne nach etwa viereinhalb Monaten fertig, die Ausrüstung nach gut zehn. */
export const STAR_PART_FRAGMENTS: readonly (readonly number[])[] = [
  [4, 4, 4, 4, 8],
  [10, 10, 10, 10, 20],
  [20, 20, 20, 20, 40],
  [35, 35, 35, 35, 60],
  [50, 50, 50, 50, 100],
];
type StarState = { stars: number; /** Fertige Teile des nächsten Sterns, 0 bis 4. */ starTier?: number };
/** Sterne mit angefangenem Stern: 2 Sterne und 3 Teile sind 2,6. */
export const companionStars = (p: StarState): number => p.stars + (p.starTier ?? 0) / COMPANION_STAR_PARTS;
/** Fragmente für das nächste Teil; undefined, wenn alle Sterne da sind. */
export const nextStarPartCost = (p: StarState): number | undefined => STAR_PART_FRAGMENTS[p.stars]?.[p.starTier ?? 0];
/** Der Stand nach dem nächsten Teil. */
export const withStarPart = (p: StarState): { stars: number; starTier: number } => {
  const next = (p.starTier ?? 0) + 1;
  return next < COMPANION_STAR_PARTS ? { stars: p.stars, starTier: next } : { stars: p.stars + 1, starTier: 0 };
};

export const PASSIVE_UNLOCK: readonly number[] = [5, 10, 20];
export const PASSIVE_IMPROVE: readonly number[] = [15, 25, 30];
export const passiveRank = (index: number, level: number): 0 | 1 | 2 => (level >= PASSIVE_IMPROVE[index] ? 2 : level >= PASSIVE_UNLOCK[index] ? 1 : 0);

// ---------------------------------------------------------------- Ausrüstung

export type CompanionSlot = 'collar' | 'chest' | 'legs' | 'head' | 'arms' | 'relic';
export const COMPANION_SLOTS: readonly CompanionSlot[] = ['collar', 'chest', 'legs', 'head', 'arms', 'relic'];
export const isCompanionSlot = (v: unknown): v is CompanionSlot => (COMPANION_SLOTS as readonly unknown[]).includes(v);
/** Farbe: 1 Grün, 2 Blau, 3 Violett, 4 Orange, 5 Rot. */
export type GearTier = 1 | 2 | 3 | 4 | 5;
export interface CompanionGear { tier: GearTier; level: number; /** Zusatzwert ab Violett. */ extra?: CompanionStat }

/** Hauptwert und Bonuswert (Stufe 10 und 20) je Platz. Das Relikt stärkt, was der Begleiter am besten kann. */
const SLOT_STATS: Readonly<Record<Exclude<CompanionSlot, 'relic'>, readonly [CompanionStat, CompanionStat]>> = {
  collar: ['attack', 'lethality'],
  chest: ['defense', 'health'],
  legs: ['march', 'gather'],
  head: ['health', 'defense'],
  arms: ['lethality', 'attack'],
};
const TIER_VALUE: Readonly<Record<GearTier, number>> = { 1: 0.4, 2: 0.6, 3: 0.9, 4: 1.2, 5: 1.6 };
const EXTRA_VALUE: Readonly<Record<GearTier, number>> = { 1: 0, 2: 0, 3: 0.6, 4: 1, 5: 1.5 };
export const GEAR_LEVEL_CAP: Readonly<Record<GearTier, number>> = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20 };
export const GEAR_BONUS_LEVELS: readonly number[] = [10, 20];
const GEAR_BONUS_VALUE = 0.8;
export const EXTRA_FROM_TIER = 3;

/** Höchste Farbe je Stall-Stufe. Verbessern geht ab Stufe 4. */
const TIER_CAP: readonly number[] = [0, 0, 0, 2, 4, 5];
export const gearTierCap = (stable: number): number => TIER_CAP[Math.max(0, Math.min(STABLE_MAX_LEVEL, Math.floor(stable)))];
export const GEAR_IMPROVE_STABLE = 4;

type Materials = { leather: number; stone: number; essence: number };
/** Herstellen (Grün) oder zur nächsten Farbe aufwerten. */
export const GEAR_TIER_COST: Readonly<Record<GearTier, Materials>> = {
  1: { leather: 10, stone: 10, essence: 0 },
  2: { leather: 25, stone: 25, essence: 0 },
  3: { leather: 50, stone: 50, essence: 5 },
  4: { leather: 100, stone: 100, essence: 15 },
  5: { leather: 200, stone: 200, essence: 40 },
};
export const gearLevelCost = (level: number): Materials => ({ leather: 4 + 2 * level, stone: 4 + 2 * level, essence: level >= 9 ? 2 : 0 });
export const GEAR_REROLL_COST: Materials = { leather: 0, stone: 0, essence: 3 };

export function gearStats(id: CompanionId, slot: CompanionSlot): readonly [CompanionStat, CompanionStat] {
  if (slot !== 'relic') return SLOT_STATS[slot];
  const [first, second] = Object.entries(COMPANIONS[id].base).sort((a, b) => b[1] - a[1]).map(([s]) => s as CompanionStat);
  return [first, second];
}

export function gearBonus(id: CompanionId, slot: CompanionSlot, g: CompanionGear): CompanionBonus {
  const [main, second] = gearStats(id, slot);
  const out: CompanionBonus = { [main]: TIER_VALUE[g.tier] * (1 + g.level * 0.05) };
  const bonus = GEAR_BONUS_LEVELS.filter((l) => g.level >= l).length * GEAR_BONUS_VALUE;
  if (bonus) out[second] = (out[second] ?? 0) + bonus;
  if (g.extra && g.tier >= EXTRA_FROM_TIER) out[g.extra] = (out[g.extra] ?? 0) + EXTRA_VALUE[g.tier];
  return out;
}

/** Neuer Zusatzwert für einen Platz: keiner, den dieser Begleiter schon trägt. So lässt sich kein Wert sechsfach stapeln. */
export function rollExtra(gear: CompanionStateDTO['gear'], rand: () => number): CompanionStat {
  const worn = new Set(Object.values(gear).map((g) => g.extra));
  const pool = COMPANION_STATS.filter((s) => !worn.has(s));
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

// ---------------------------------------------------------------- Aussehen

/** Felle verändern nur das Aussehen. Sie werden mit Sternen freigeschaltet. */
export const COMPANION_SKINS = { natural: { stars: 0 }, ash: { stars: 3 }, ember: { stars: 5 } } as const;
export type CompanionSkin = keyof typeof COMPANION_SKINS;
export const isCompanionSkin = (v: unknown): v is CompanionSkin => typeof v === 'string' && Object.hasOwn(COMPANION_SKINS, v);

/** Noch ohne eigenes Modell: Die Oberfläche nennt ihr Aussehen "vorläufig". Kommt ein Modell, hier streichen (companionModels.ts). */
export const PLACEHOLDER_COMPANIONS: readonly CompanionId[] = ['wolf', 'bear', 'mammoth', 'boar'];

// ---------------------------------------------------------------- Stand im Server-Buch

export interface CompanionStateDTO {
  unlocked: boolean;
  level: number;
  stars: number;
  /** Fertige Teile des nächsten Sterns, 0 bis 4. */
  starTier: number;
  fragments: number;
  gear: Partial<Record<CompanionSlot, CompanionGear>>;
  /** Spezialfähigkeit wieder bereit ab (Serverzeit). */
  skillReadyAt: number;
  skin: CompanionSkin;
}
export interface CompanionsDTO {
  pets: Record<CompanionId, CompanionStateDTO>;
  /** Versuche seit dem letzten legendären Begleiter. */
  pity: number;
  /** Der gewählte Begleiter: Er wirkt auf alle Märsche und auf die Verteidigung. */
  active?: CompanionId;
  /** Tag (Weltzeit), an dem die Tagesration zuletzt geholt wurde. */
  rationDay: number;
  /** Boss-Rallyes mit Beute für den Stall: Tag (Weltzeit) und Anzahl. */
  rallyDay?: number;
  rallyWins?: number;
  /** Beute aus Boss-Rallyes, die beim Stallmeister auf Abholung wartet. */
  parcel?: Supply;
}
/** Begleiter eines laufenden Trupps. Der Bonus steht seit dem Losschicken fest. */
export interface CompanionMarchDTO { id: CompanionId; skill: boolean; bonus: CompanionBonus; /** Für den Kampfbericht. */ look?: CompanionLook }
/** Wie der Begleiter beim Losschicken aussah. Wirkung hat das keine mehr, die steht schon in `bonus`. */
export interface CompanionLook {
  level: number;
  stars: number;
  skin: CompanionSkin;
  gear: Partial<Record<CompanionSlot, { tier: GearTier; level: number }>>;
}

const int = (v: unknown, min: number, max: number, fallback = min): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

export function sanitizeCompanions(raw: unknown): CompanionsDTO {
  const r = obj(raw);
  const pets = {} as Record<CompanionId, CompanionStateDTO>;
  for (const id of COMPANION_IDS) {
    const p = obj(obj(r.pets)[id]);
    const unlocked = p.unlocked === true;
    const stars = unlocked ? int(p.stars, 0, COMPANION_MAX_STARS) : 0;
    const gear: CompanionStateDTO['gear'] = {};
    for (const slot of COMPANION_SLOTS) {
      const g = obj(obj(p.gear)[slot]);
      if (!unlocked || !(Number(g.tier) >= 1)) continue;
      const tier = int(g.tier, 1, 5) as GearTier;
      const extra = COMPANION_STATS.find((s) => s === g.extra);
      gear[slot] = { tier, level: int(g.level, 0, GEAR_LEVEL_CAP[tier]), ...(extra && tier >= EXTRA_FROM_TIER && !Object.values(gear).some((o) => o.extra === extra) ? { extra } : {}) };
    }
    pets[id] = {
      unlocked,
      level: unlocked ? int(p.level, 1, COMPANION_MAX_LEVEL) : 1,
      stars,
      starTier: unlocked && stars < COMPANION_MAX_STARS ? int(p.starTier, 0, COMPANION_STAR_PARTS - 1) : 0,
      fragments: int(p.fragments, 0, 1_000_000),
      gear,
      skillReadyAt: int(p.skillReadyAt, 0, Number.MAX_SAFE_INTEGER),
      skin: isCompanionSkin(p.skin) && COMPANION_SKINS[p.skin].stars <= stars ? p.skin : 'natural',
    };
  }
  const active = isCompanionId(r.active) && pets[r.active].unlocked ? r.active : undefined;
  const parcel: Supply = {};
  for (const item of Object.values(COMPANION_ITEMS)) {
    const n = int(obj(r.parcel)[item], 0, 1_000_000);
    if (n > 0) parcel[item] = n;
  }
  return { ...(Object.keys(parcel).length ? { parcel } : {}), pets, pity: int(r.pity, 0, RECRUIT_PITY - 1), rationDay: int(r.rationDay, 0, 1_000_000), ...(int(r.rallyDay, 0, 1_000_000) > 0 ? { rallyDay: int(r.rallyDay, 0, 1_000_000), rallyWins: int(r.rallyWins, 0, RALLY_SUPPLY_DAILY) } : {}), ...(active ? { active } : {}) };
}

/** Begleiter eines Trupps aus einem gespeicherten Stand; kaputte Einträge fallen weg. */
export function cleanCompanionLook(raw: unknown): CompanionLook {
  const r = obj(raw);
  const gear: CompanionLook['gear'] = {};
  for (const slot of COMPANION_SLOTS) {
    const g = obj(obj(r.gear)[slot]);
    if (!(Number(g.tier) >= 1)) continue;
    const tier = int(g.tier, 1, 5) as GearTier;
    gear[slot] = { tier, level: int(g.level, 0, GEAR_LEVEL_CAP[tier]) };
  }
  return { level: int(r.level, 1, COMPANION_MAX_LEVEL), stars: int(r.stars, 0, COMPANION_MAX_STARS), skin: isCompanionSkin(r.skin) ? r.skin : 'natural', gear };
}

export function cleanCompanionMarch(raw: unknown): CompanionMarchDTO | undefined {
  const r = obj(raw);
  if (!isCompanionId(r.id)) return undefined;
  return { id: r.id, skill: r.skill === true, bonus: capBonus(obj(r.bonus) as CompanionBonus), ...(r.look ? { look: cleanCompanionLook(r.look) } : {}) };
}

// ---------------------------------------------------------------- Wirkung

const round1 = (n: number) => Math.round(n * 10) / 10;

/** `reserve` bleibt unter der Obergrenze frei. */
function capBonus(sum: CompanionBonus, reserve: CompanionBonus = {}): CompanionBonus {
  const out: CompanionBonus = {};
  for (const s of COMPANION_STATS) {
    const v = round1(Math.max(0, Math.min(COMPANION_CAP[s] - (reserve[s] ?? 0), Number(sum[s]) || 0)));
    if (v > 0) out[s] = v;
  }
  return out;
}

/** Anteil der Grundwerte (0 bis 1) bei dieser Stufe und diesen Sternen. */
export const growth = (level: number, stars: number): number =>
  0.2 + (0.5 * (level - 1)) / (COMPANION_MAX_LEVEL - 1) + (0.3 * stars) / COMPANION_MAX_STARS;

export const traitBonus = (id: CompanionId, stars: number): CompanionBonus =>
  Object.fromEntries(Object.entries(COMPANIONS[id].trait).map(([s, v]) => [s, round1(v * (1 + stars * 0.1))]));

/** Wirkung eines Begleiters, mit oder ohne Spezialfähigkeit, schon gedeckelt. */
export function companionBonus(id: CompanionId, p: CompanionStateDTO, skill = false): CompanionBonus {
  const sum: CompanionBonus = {};
  const add = (b: CompanionBonus, f = 1) => {
    for (const [s, v] of Object.entries(b)) sum[s as CompanionStat] = (sum[s as CompanionStat] ?? 0) + v * f;
  };
  add(COMPANIONS[id].base, growth(p.level, companionStars(p)));
  add(traitBonus(id, companionStars(p)));
  COMPANIONS[id].passives.forEach(([stat, v], i) => add({ [stat]: v }, passiveRank(i, p.level)));
  for (const slot of COMPANION_SLOTS) {
    const g = p.gear[slot];
    if (g) add(gearBonus(id, slot, g));
  }
  const lasting = capBonus(sum, COMPANIONS[id].skill);
  if (!skill) return lasting;
  for (const [s, v] of Object.entries(COMPANIONS[id].skill)) lasting[s as CompanionStat] = (lasting[s as CompanionStat] ?? 0) + v;
  return capBonus(lasting);
}

/**
 * Anteil der Begleiter an der Gesamt-KK und in den Ranglisten. Alle sechs voll ausgebaut: rund 60 Mio.
 * Nur für die Anzeige: Im Kampf wirkt weiter allein der gewählte Begleiter mit seinen Prozentwerten.
 * Stufe hoch drei und Sterne im Quadrat, mal Seltenheit; Ausrüstung nach Farbe hoch drei, voll verbessert doppelt.
 */
export const COMPANION_POWER = { level: 100, star: 72_000, gear: 2200, rarity: { 1: 1, 2: 1.25, 3: 1.6, 4: 2.2 } as Readonly<Record<CompanionRarity, number>> } as const;

export function companionPower(id: CompanionId, p: Pick<CompanionStateDTO, 'unlocked' | 'level' | 'stars' | 'gear'> & StarState | null | undefined): number {
  if (!p?.unlocked) return 0;
  const own = (COMPANION_POWER.level * p.level ** 3 + COMPANION_POWER.star * companionStars(p) ** 2) * COMPANION_POWER.rarity[COMPANIONS[id].rarity];
  const gear = Object.values(p.gear ?? {}).reduce((sum, g) => sum + COMPANION_POWER.gear * g.tier ** 3 * (1 + g.level / GEAR_LEVEL_CAP[5]), 0);
  return Math.round(own + gear);
}

export const companionsPower = (c: Pick<CompanionsDTO, 'pets'> | null | undefined): number =>
  COMPANION_IDS.reduce((sum, id) => sum + companionPower(id, c?.pets?.[id]), 0);

/** Einmal eingesetzt wirkt die Spezialfähigkeit eine Stunde; nach 8 Stunden (ab dem Einsetzen) ist sie wieder bereit. */
export const SKILL_ACTIVE_MS = 60 * 60 * 1000;
export const SKILL_COOLDOWN_MS = 8 * 60 * 60 * 1000;
/** Bis wann die Spezialfähigkeit wirkt; liegt in der Vergangenheit, wenn sie ruht oder bereit ist. */
export const skillActiveUntil = (p: Pick<CompanionStateDTO, 'skillReadyAt'>): number => p.skillReadyAt - SKILL_COOLDOWN_MS + SKILL_ACTIVE_MS;

/** Der gewählte Begleiter mit seiner Wirkung in diesem Augenblick. Server und Browser rechnen beide hiermit. */
export function activeCompanion(c: CompanionsDTO | undefined, nowMs: number): CompanionMarchDTO | undefined {
  if (!c?.active) return undefined;
  const pet = c.pets[c.active];
  const skill = skillActiveUntil(pet) > nowMs;
  return { id: c.active, skill, bonus: companionBonus(c.active, pet, skill), look: cleanCompanionLook(pet) };
}

/** So viel der Letalität zählt als Angriff, wo sie keine Verluste verursacht: gegen Dinos und bei Vulkan, Dinonest und Dino-Höhle. */
const DINO_LETHALITY = 0.3;
/** Zuschlag auf die Kampfkraft des Trupps in Prozent. Gegen Dinos und um Vulkan, Nest und Höhle zählt ein Teil der Letalität mit. */
export const companionAttackPct = (b: CompanionBonus | undefined, versus: 'players' | 'dinos' | 'fortress'): number =>
  (b?.attack ?? 0) + (versus !== 'players' ? (b?.lethality ?? 0) * DINO_LETHALITY : 0);
/** Anteil der eigenen Verluste, der übrig bleibt. Zusammen verhindern Verteidigung und Gesundheit höchstens 34 %, so zählt auch beim voll ausgebauten Bären die Spezialfähigkeit noch. */
export const companionLossFactor = (b: CompanionBonus | undefined): number =>
  Math.max(0.66, (1 - (b?.defense ?? 0) / 100) * (1 - (b?.health ?? 0) / 100));
/** Faktor auf die Verluste des Gegners. */
export const companionLethality = (b: CompanionBonus | undefined): number => 1 + (b?.lethality ?? 0) / 100;
export const withCompanionCapacity = (limit: number, b: CompanionBonus | undefined): number => Math.round(limit * (1 + (b?.capacity ?? 0) / 100));
export const withCompanionSpeed = (sec: number, b: CompanionBonus | undefined): number => Math.max(1, Math.round(sec / (1 + (b?.march ?? 0) / 100)));

// ---------------------------------------------------------------- Nachschub (nur mit Stall)

export const utcDay = (nowMs: number): number => Math.floor(nowMs / 86_400_000);
export type Supply = Partial<Record<CompanionItem, number>>;

/** Tägliche Ration des Stallmeisters. */
export const dailyRation = (stable: number): Supply => ({
  companionTicket: 1,
  companionFood: 40 + 20 * stable,
  ...(stable >= 2 ? { companionKit: stable >= 5 ? 3 : stable >= 4 ? 2 : 1 } : {}),
  ...(stable >= 3 ? { companionLeather: 10 * (stable - 1), companionStone: 10 * (stable - 1) } : {}),
});
/** Zusätzlich zu den Belohnungen der Wochenziele, je Stufe. */
export const WEEKLY_SUPPLY: readonly Supply[] = [
  { companionTicket: 1, companionFood: 150 },
  { companionTicket: 2, companionKit: 5, companionEssence: 5 },
  { companionTicket: 3, companionKit: 5, companionFragment: 15, companionEssence: 10 },
];
/** Gewonnene Jagd: kostet Ausdauer, ist also von selbst begrenzt. */
export const huntSupply = (dinoLevel: number): Supply => ({ companionFood: 4 + Math.floor(dinoLevel / 5), companionLeather: 1 + Math.floor(dinoLevel / 5) });
/** Geleerte Sammelstelle; wer nur einen Teil holt, bekommt anteilig weniger. */
export const gatherSupply = (nodeLevel: number, share: number): Supply => {
  const stones = Math.floor((1 + nodeLevel) * Math.max(0, Math.min(1, share)));
  return stones > 0 ? { companionStone: stones } : {};
};
export const FIRE_CHUNK_SUPPLY: Supply = { companionEssence: 1 };
/** Beute- und Sammelbonus eines Begleiters gelten auch für den Stall. Reste werden ausgewürfelt, sonst gingen sie bei kleinen Mengen verloren. */
export const boostSupply = (s: Supply, pct: number | undefined, rand: () => number): Supply =>
  pct ? Object.fromEntries(Object.entries(s).map(([id, n]) => [id, Math.floor(n * (1 + pct / 100) + rand())])) : s;
/** Boss-Rallye gewonnen (Allianz). Ausdauer kostet sie nicht, deshalb nur mit echtem Trupp und wenige Male am Tag (Weltzeit). */
export const RALLY_SUPPLY_DAILY = 5;
export const RALLY_SUPPLY_MIN_TROOPS = 100;
export const RALLY_SUPPLY: Supply = { companionLeather: 10, companionStone: 10, companionEssence: 2 };
/** Dodo-Jagd: je zwei Schadensstufen ein Fragment. */
export const dodoSupply = (tier: number): Supply => (tier > 0 ? { companionFragment: Math.min(10, Math.ceil(tier / 2)), companionTicket: 1 } : {});
/** Weltboss: Stufe der Belohnung (1 = Teilnahme). */
export const worldBossSupply = (tier: number, defeated: boolean): Supply =>
  tier > 0 ? { companionTicket: defeated ? 2 : 1, companionFragment: 3 * tier, companionEssence: 4 * tier } : {};
