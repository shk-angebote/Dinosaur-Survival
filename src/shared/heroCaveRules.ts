/**
 * Heldenhöhle (M5 Teil 3a): einzige Quelle für Cooldown, Ziehungswahrscheinlichkeiten und Beute.
 * Browser und Server benutzen dieselben Zahlen. Zufall kommt als Funktion herein (Tests deterministisch).
 */
import type { ResourceKey } from './apiTypes.ts';

export const FREE_BONE_COOLDOWN_MS = 600_000;
/** So viele Gratis-Knochen gibt es am Tag (Weltzeit). */
export const FREE_BONES_PER_DAY = 5;
export const MAX_SUMMON_COUNT = 10;

export type BannerType = 'normal' | 'golden';

export const SUMMON_HERO_POOLS: Record<'rare' | 'epic' | 'legendary', readonly string[]> = {
  rare: ['krag', 'mira', 'torv', 'sera'],
  epic: ['valkor', 'zara', 'brak'],
  legendary: ['rexar', 'aurelia'],
};

const CRATES = ['crateMeat', 'crateWood', 'crateStone', 'crateFur'] as const;
const RES_KEYS: readonly ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];

export function calcFreeBoneCooldownMs(caveLevel: number): number {
  const lvl = Math.max(1, Math.floor(caveLevel) || 1);
  return Math.max(240_000, FREE_BONE_COOLDOWN_MS - (lvl - 1) * 35_000);
}

export interface HeroCaveState {
  /** Ab dann ist der nächste Gratis-Knochen bereit. */
  freeAt: number;
  /** Tag (Weltzeit), zu dem `found` gehört. */
  day?: number;
  found?: number;
}

const DAY_MS = 86_400_000;

export const freeBonesToday = (cave: HeroCaveState | undefined, nowMs: number): number =>
  cave?.day === Math.floor(nowMs / DAY_MS) ? cave.found ?? 0 : 0;

/** Stand nach dem Einsammeln. Nach dem letzten Knochen des Tages geht es frühestens am nächsten Tag weiter. */
export function takeFreeBone(cave: HeroCaveState | undefined, caveLevel: number, nowMs: number): HeroCaveState {
  const day = Math.floor(nowMs / DAY_MS);
  const found = freeBonesToday(cave, nowMs) + 1;
  const next = nowMs + calcFreeBoneCooldownMs(caveLevel);
  return { freeAt: found >= FREE_BONES_PER_DAY ? Math.max(next, (day + 1) * DAY_MS) : next, day, found };
}

export type SummonResult =
  | { kind: 'hero'; heroId: string; rarity: 'rare' | 'epic' | 'legendary' }
  | { kind: 'item'; itemId: string; quantity: number }
  | { kind: 'resource'; resource: ResourceKey; amount: number };

const pick = <T,>(arr: readonly T[], rnd: () => number): T => arr[Math.min(arr.length - 1, Math.floor(rnd() * arr.length))];

/** Eine Ziehung. Reihenfolge der Würfe ist wie im früheren Browser-Code. */
export function rollSummon(banner: BannerType, caveLevel: number, rnd: () => number): SummonResult {
  const lvl = Math.max(1, Math.floor(caveLevel) || 1);
  const resScale = 1 + (lvl - 1) * 0.15;
  const golden = banner === 'golden';
  const roll = rnd();
  let heroRarity: 'rare' | 'epic' | 'legendary' | null = null;
  if (golden) {
    if (roll < 0.25) heroRarity = 'legendary';
    else if (roll < 0.65) heroRarity = 'epic';
  } else if (roll < 0.12) heroRarity = 'epic';
  else if (roll < 0.45) heroRarity = 'rare';
  if (heroRarity) return { kind: 'hero', heroId: pick(SUMMON_HERO_POOLS[heroRarity], rnd), rarity: heroRarity };

  const r = rnd();
  if (r < 0.2) return { kind: 'item', itemId: 'gearChest', quantity: golden ? 2 : 1 };
  if (r < 0.4) {
    const isPvp = rnd() < 0.55;
    return { kind: 'item', itemId: isPvp ? 'pvpPaint' : 'pvePaint', quantity: golden ? 6 : 3 };
  }
  if (golden && r < 0.55) return { kind: 'item', itemId: 'speedup15m', quantity: 1 };
  if (r < 0.62) return { kind: 'item', itemId: 'heroXp', quantity: Math.round((golden ? 220 : 100) * resScale) };
  if (r < 0.8) return { kind: 'item', itemId: pick(CRATES, rnd), quantity: golden ? 2 : 1 };
  const resource = pick(RES_KEYS, rnd);
  const base = golden ? 145 : 65;
  return { kind: 'resource', resource, amount: Math.round((base + rnd() * (golden ? 80 : 40)) * resScale) };
}
