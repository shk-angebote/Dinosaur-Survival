/**
 * Was die 60 Helden-Fähigkeiten bewirken (docs/heldenfaehigkeiten.md). Einzige Quelle für Server, Vorschau und Texte.
 * Eine Fähigkeit wirkt in jedem Trupp, in dem ihr Held mitzieht. Daneben stärkt jede Stufe über 1 den ganzen Trupp
 * wie bisher (combatPower.ts, rallyHeroes.ts). „Rudelführerin“ rechnet heroAura.ts.
 */
import { MAX_SKILL_LEVEL, type HeroStateDTO } from './heroRules.ts';
import type { TroopType } from './troopRules.ts';

export type SkillBranch = 'pvp' | 'pve';
export type SkillResource = 'meat' | 'wood' | 'stone' | 'fur';
/** Dinos nach Körperbau. */
export type Prey = 'swift' | 'armored' | 'giant';
/** Wohin der Trupp marschiert. „home“ kürzt nur den Rückweg von Jagd und Sammelstelle. */
export type MarchWay = 'hunt' | 'gather' | 'home';

export const PREY_OF: Readonly<Record<string, Prey>> = {
  compsognathus: 'swift', velociraptor: 'swift', dilophosaurus: 'swift',
  stegosaurus: 'armored', triceratops: 'armored', ankylosaurus: 'armored',
  spinosaurus: 'giant', tyrannosaurus: 'giant',
};
export const ALL_RESOURCES: readonly SkillResource[] = ['meat', 'wood', 'stone', 'fur'];

/** Wert in Prozent: `base` plus `perLevel` je Stufe. */
export type SkillEffect = { base: number; perLevel: number } & (
  | { kind: 'aura' }
  /** Die eigene Kraft des Helden zählt zu so viel Prozent, gegen Dinos nur bei dieser Beute. */
  | { kind: 'strike'; prey?: readonly Prey[] }
  | { kind: 'troops'; troop: TroopType }
  | { kind: 'losses' }
  | { kind: 'attack' }
  | { kind: 'defense' }
  | { kind: 'loot' | 'gather' | 'gatherSpeed'; res: readonly SkillResource[] }
  | { kind: 'march'; way: MarchWay | 'all' }
);
type Trio = readonly [SkillEffect, SkillEffect, SkillEffect];

const PREDATORS: readonly Prey[] = ['swift', 'giant'];
const EVERY_DINO: readonly Prey[] = ['swift', 'armored', 'giant'];

/** HIER ANPASSEN: Wirkung und Zahlen je Held, in der Reihenfolge der Anzeige. */
export const HERO_SKILLS: Readonly<Record<string, Record<SkillBranch, Trio>>> = {
  rexar: {
    pvp: [
      { kind: 'losses', base: 20, perLevel: 5 },
      { kind: 'troops', troop: 'dinorider', base: 10, perLevel: 4 },
      { kind: 'defense', base: 8, perLevel: 3 },
    ],
    pve: [
      { kind: 'losses', base: 10, perLevel: 4 },
      { kind: 'gather', res: ['wood', 'stone'], base: 8, perLevel: 4 },
      { kind: 'gather', res: ALL_RESOURCES, base: 10, perLevel: 5 },
    ],
  },
  aurelia: {
    pvp: [
      { kind: 'strike', base: 180, perLevel: 35 },
      { kind: 'troops', troop: 'slinger', base: 8, perLevel: 3 },
      { kind: 'losses', base: 7, perLevel: 3 },
    ],
    pve: [
      { kind: 'strike', prey: ['armored'], base: 170, perLevel: 35 },
      { kind: 'march', way: 'hunt', base: 5, perLevel: 2 },
      { kind: 'loot', res: ALL_RESOURCES, base: 8, perLevel: 4 },
    ],
  },
  kaya: {
    pvp: [
      { kind: 'aura', base: 2, perLevel: 3 },
      { kind: 'strike', base: 150, perLevel: 30 },
      { kind: 'attack', base: 6, perLevel: 3 },
    ],
    pve: [
      { kind: 'strike', prey: PREDATORS, base: 110, perLevel: 4 },
      { kind: 'loot', res: ['meat', 'fur'], base: 8, perLevel: 4 },
      { kind: 'march', way: 'hunt', base: 4, perLevel: 2 },
    ],
  },
  valkor: {
    pvp: [
      { kind: 'troops', troop: 'clubman', base: 15, perLevel: 4 },
      { kind: 'defense', base: 8, perLevel: 3 },
      { kind: 'losses', base: 6, perLevel: 3 },
    ],
    pve: [
      { kind: 'losses', base: 12, perLevel: 4 },
      { kind: 'strike', prey: ['armored'], base: 110, perLevel: 4 },
      { kind: 'gather', res: ['stone'], base: 10, perLevel: 4 },
    ],
  },
  zara: {
    pvp: [
      { kind: 'strike', base: 160, perLevel: 30 },
      { kind: 'troops', troop: 'slinger', base: 6, perLevel: 3 },
      { kind: 'losses', base: 6, perLevel: 2 },
    ],
    pve: [
      { kind: 'strike', prey: ['swift'], base: 150, perLevel: 28 },
      { kind: 'loot', res: ['meat'], base: 10, perLevel: 4 },
      { kind: 'march', way: 'home', base: 6, perLevel: 3 },
    ],
  },
  brak: {
    pvp: [
      { kind: 'strike', base: 190, perLevel: 32 },
      { kind: 'attack', base: 8, perLevel: 4 },
      { kind: 'defense', base: 8, perLevel: 3 },
    ],
    pve: [
      { kind: 'strike', prey: ['giant'], base: 112, perLevel: 5 },
      { kind: 'gather', res: ['meat', 'wood'], base: 10, perLevel: 4 },
      { kind: 'march', way: 'all', base: 6, perLevel: 3 },
    ],
  },
  krag: {
    pvp: [
      { kind: 'strike', base: 155, perLevel: 26 },
      { kind: 'troops', troop: 'clubman', base: 5, perLevel: 2 },
      { kind: 'losses', base: 5, perLevel: 2 },
    ],
    pve: [
      { kind: 'strike', prey: ['armored'], base: 145, perLevel: 24 },
      { kind: 'gatherSpeed', res: ['stone'], base: 8, perLevel: 4 },
      { kind: 'gather', res: ['stone'], base: 8, perLevel: 4 },
    ],
  },
  mira: {
    pvp: [
      { kind: 'strike', base: 135, perLevel: 22 },
      { kind: 'troops', troop: 'slinger', base: 5, perLevel: 2 },
      { kind: 'losses', base: 5, perLevel: 2 },
    ],
    pve: [
      { kind: 'strike', prey: ['swift'], base: 140, perLevel: 24 },
      { kind: 'march', way: 'gather', base: 6, perLevel: 3 },
      { kind: 'gatherSpeed', res: ALL_RESOURCES, base: 8, perLevel: 4 },
    ],
  },
  torv: {
    pvp: [
      { kind: 'strike', base: 145, perLevel: 24 },
      { kind: 'troops', troop: 'clubman', base: 5, perLevel: 2 },
      { kind: 'losses', base: 4, perLevel: 2 },
    ],
    pve: [
      { kind: 'strike', prey: EVERY_DINO, base: 110, perLevel: 4 },
      { kind: 'gatherSpeed', res: ['wood'], base: 10, perLevel: 4 },
      { kind: 'gather', res: ['wood'], base: 8, perLevel: 4 },
    ],
  },
  sera: {
    pvp: [
      { kind: 'strike', base: 135, perLevel: 22 },
      { kind: 'defense', base: 6, perLevel: 3 },
      { kind: 'losses', base: 5, perLevel: 2 },
    ],
    pve: [
      { kind: 'losses', base: 8, perLevel: 3 },
      { kind: 'gather', res: ALL_RESOURCES, base: 10, perLevel: 4 },
      { kind: 'loot', res: ['meat', 'fur'], base: 8, perLevel: 4 },
    ],
  },
};

const PREFIX_OF: Readonly<Record<string, string>> = {
  rexar: 'rx', aurelia: 'au', kaya: 'ky', valkor: 'vk', zara: 'zr', brak: 'bk', krag: 'kg', mira: 'mr', torv: 'tv', sera: 'sr',
};
const HERO_OF_PREFIX = Object.fromEntries(Object.entries(PREFIX_OF).map(([hero, prefix]) => [prefix, hero]));

/** Kennungen der drei Fähigkeiten eines Helden, z. B. „rx_pvp1“. */
export const skillIds = (heroId: string, branch: SkillBranch): string[] => [1, 2, 3].map((nr) => `${PREFIX_OF[heroId]}_${branch}${nr}`);

/** Wirkung zu einer Kennung wie „rx_pvp1“ (Texte und Heldenfenster). */
export function skillById(id: string): { effect: SkillEffect; branch: SkillBranch } | null {
  const [, prefix, branch, nr] = /^([a-z]{2})_(pvp|pve)([1-3])$/.exec(id) ?? [];
  const hero = HERO_SKILLS[HERO_OF_PREFIX[prefix]];
  return hero ? { effect: hero[branch as SkillBranch][Number(nr) - 1], branch: branch as SkillBranch } : null;
}

export const skillValue = (effect: SkillEffect, level: number): number =>
  effect.base + effect.perLevel * Math.max(1, Math.min(MAX_SKILL_LEVEL, Math.floor(Number(level) || 1)));

type Heroes = Readonly<Record<string, HeroStateDTO | undefined>> | undefined;

/** Prozentwerte aller passenden Fähigkeiten der freigeschalteten Helden im Trupp. */
function valuesOf(heroIds: readonly string[], heroes: Heroes, branch: SkillBranch, fits: (e: SkillEffect) => boolean): number[] {
  return heroIds.flatMap((id) => {
    const h = heroes?.[id];
    if (!h?.unlocked) return [];
    return (HERO_SKILLS[id]?.[branch] ?? []).flatMap((e, i) => (fits(e) ? [skillValue(e, h.skills?.[branch]?.[i] ?? 1)] : []));
  });
}
const sumOf = (...args: Parameters<typeof valuesOf>): number => valuesOf(...args).reduce((a, v) => a + v, 0);

/** Faktor auf die eigene Kraft des Helden: im PvP immer, sonst nur gegen seine Beute. */
export function strikeFactor(heroId: string, heroes: Heroes, branch: SkillBranch, speciesId?: string): number {
  const [pct] = valuesOf([heroId], heroes, branch, (e) => e.kind === 'strike' && (branch === 'pvp' || Boolean(e.prey?.includes(PREY_OF[speciesId ?? '']))));
  return (pct ?? 100) / 100;
}

/** Faktor auf die Kraft einer Soldatenart im PvP. */
export const troopSkillFactor = (heroIds: readonly string[], heroes: Heroes, troop: TroopType): number =>
  1 + sumOf(heroIds, heroes, 'pvp', (e) => e.kind === 'troops' && e.troop === troop) / 100;

/** Mehr als so viel Prozent der Verluste verhindern Helden nicht. */
export const MAX_SKILL_LOSS_CUT = 60;

/** Anteil der Verluste, der nach den Fähigkeiten übrig bleibt. Mehrere Helden wirken nacheinander. */
export function skillLossFactor(heroIds: readonly string[], heroes: Heroes, branch: SkillBranch): number {
  const left = valuesOf(heroIds, heroes, branch, (e) => e.kind === 'losses').reduce((a, v) => a * (1 - v / 100), 1);
  return Math.max(1 - MAX_SKILL_LOSS_CUT / 100, left);
}

/** Zusätzliche Kampfkraft in Prozent beim Kampf um Siedlungen und Allianz-Bauwerke. */
export const skillSidePct = (heroIds: readonly string[], heroes: Heroes, side: 'attack' | 'defense'): number =>
  sumOf(heroIds, heroes, 'pvp', (e) => e.kind === side);

/** Zusatz auf Jagdbeute, Sammelertrag oder Sammeltempo eines Rohstoffs (0.12 = +12 %). */
export const skillResourceBonus = (heroIds: readonly string[], heroes: Heroes, kind: 'loot' | 'gather' | 'gatherSpeed', resource: string): number =>
  sumOf(heroIds, heroes, 'pve', (e) => e.kind === kind && 'res' in e && e.res.includes(resource as SkillResource)) / 100;

/** Um diesen Anteil kürzer ist der Marsch (0.12 = 12 %). */
export const skillMarchCut = (heroIds: readonly string[], heroes: Heroes, way: MarchWay): number =>
  Math.min(0.5, sumOf(heroIds, heroes, 'pve', (e) => e.kind === 'march' && (e.way === way || (e.way === 'all' && way !== 'home'))) / 100);

/** Rückweg in Sekunden, wenn der Hinweg `travelSec` dauert. */
export const homeTravelSec = (travelSec: number, heroIds: readonly string[], heroes: Heroes): number =>
  Math.round(travelSec * (1 - skillMarchCut(heroIds, heroes, 'home')));
