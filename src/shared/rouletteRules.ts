/**
 * Roulette ab VIP 10: VIP-Punkte einsetzen, Herrscherpunkte gewinnen, auf Grün gibt es ein Obsidian-Fragment.
 * Gedreht, geprüft und gebucht wird nur auf dem Server (src/server/economyRoulette.ts, Schalter ROULETTE=off).
 * HIER ANPASSEN: Einsatz, Gewinne, Tagesgrenze und die Waren für Herrscherpunkte.
 */
import { VIP_LEVEL_RULES } from './vipRules.ts';
import { weekEndsAt, weekIndex } from './weeklyRules.ts';

export type RouletteColor = 'red' | 'black' | 'green';

export const ROULETTE = {
  minVip: 10,
  /** VIP-Punkte je Drehung. */
  stake: 50,
  /** Drehungen je Tag (Weltzeit) und je Befehl. */
  dailySpins: 50,
  maxCount: 10,
  /** Herrscherpunkte bei richtiger Farbe. */
  win: { red: 10, black: 10, green: 70 } as Record<RouletteColor, number>,
  /** So viele Fragmente braucht der Obsidianvulkan. Danach bringt Grün stattdessen `extraPoints`. */
  fragments: 200,
  extraPoints: 50,
  /** Preis des Marschskins in Herrscherpunkten. */
  marchSkin: 10_000,
} as const;

/** Unter diesen Stand fällt niemand: So bleibt VIP 10 beim Spielen erhalten. */
export const ROULETTE_RESERVE = VIP_LEVEL_RULES.find((l) => l.level === ROULETTE.minVip)!.reqPoints;

/** 15 Felder: 0 ist grün, dann abwechselnd rot und schwarz. */
export const ROULETTE_FIELDS: readonly RouletteColor[] = Array.from({ length: 15 }, (_, i) => (i === 0 ? 'green' : i % 2 ? 'red' : 'black'));
export const isRouletteColor = (v: unknown): v is RouletteColor => v === 'red' || v === 'black' || v === 'green';

export interface RouletteState {
  /** Tag (Weltzeit) und Drehungen an diesem Tag. */
  day: number;
  spins: number;
  /** Herrscherpunkte. */
  points: number;
  fragments: number;
  /** Eingelöste Waren in der Woche `week` (weekIndex). */
  week: number;
  bought: Record<string, number>;
  /** Marschskin des Herrschers gekauft. */
  ownsMarch?: true;
  /** Gerade angelegt (siehe skinRules.ts). */
  wearsVolcano?: true;
  wearsMarch?: true;
}
/** Was der Browser bekommt: `off` = vom Betreiber abgeschaltet. */
export type RouletteView = RouletteState & { off?: boolean };

export interface RulerGood { item: string; n: number; price: number; limit: number }
/** Waren für Herrscherpunkte, je Woche begrenzt. */
export const RULER_GOODS: readonly RulerGood[] = [
  { item: 'goldenBones', n: 1, price: 250, limit: 2 },
  { item: 'hero_shard_legendary', n: 1, price: 200, limit: 5 },
  { item: 'speedup_general_24h', n: 1, price: 400, limit: 2 },
  { item: 'gearChest', n: 1, price: 80, limit: 5 },
  { item: 'hero_shard_epic', n: 1, price: 80, limit: 10 },
  { item: 'teleportItem', n: 1, price: 120, limit: 2 },
  { item: 'rally_boost_25', n: 1, price: 150, limit: 5 },
  { item: 'rally_boost_50', n: 1, price: 300, limit: 3 },
];
/** Dann gelten alle Wochengrenzen neu (Montag 0 Uhr Weltzeit). */
export const rulerShopEndsAt = (nowMs: number): number => weekEndsAt(weekIndex(nowMs));

/** Was die Spielleitung aus dem Roulette verschenken kann. Es liegt im Roulette-Stand, nie im Rucksack. */
export const ROULETTE_GIFTS = [
  { id: 'rulerPoints', name: 'Herrscherpunkte', max: 100_000 },
  { id: 'obsidianFragment', name: 'Obsidian-Fragmente', max: ROULETTE.fragments },
  { id: 'rulerMarchSkin', name: 'Marschskin des Herrschers', max: 1 },
] as const;
export const isRouletteGift = (id: string): boolean => ROULETTE_GIFTS.some((g) => g.id === id);

const dayOf = (nowMs: number): number => Math.floor(nowMs / 86_400_000);
export const emptyRoulette = (): RouletteState => ({ day: 0, spins: 0, points: 0, fragments: 0, week: 0, bought: {} });

/** Bucht ein Geschenk. Mehr als 200 Fragmente und einen zweiten Marschskin gibt es nicht. */
export function addRouletteGift(s: RouletteState | undefined, id: string, n: number): RouletteState {
  const next = { ...(s ?? emptyRoulette()) };
  if (id === 'rulerPoints') next.points += n;
  if (id === 'obsidianFragment') next.fragments = Math.min(ROULETTE.fragments, next.fragments + n);
  if (id === 'rulerMarchSkin' && n > 0) next.ownsMarch = true;
  return next;
}

export const rouletteSpinsLeft = (s: RouletteState | undefined, nowMs: number): number =>
  Math.max(0, ROULETTE.dailySpins - (s?.day === dayOf(nowMs) ? s.spins : 0));

/** VIP-Punkte, die eingesetzt werden dürfen. */
export const rouletteStakeable = (vipPoints: number): number => Math.max(0, Math.floor(Number(vipPoints) || 0) - ROULETTE_RESERVE);

export const rulerGoodLeft = (g: RulerGood, s: RouletteState | undefined, nowMs: number): number =>
  Math.max(0, g.limit - (s?.week === weekIndex(nowMs) ? s.bought[g.item] || 0 : 0));

export interface RouletteSpin { field: number; points: number; fragments: number }

/** Eine Drehung. `rand` liefert 0 bis unter 1. */
export function spinRoulette(bet: RouletteColor, haveFragments: number, rand: () => number): RouletteSpin {
  const field = Math.min(ROULETTE_FIELDS.length - 1, Math.floor(rand() * ROULETTE_FIELDS.length));
  const color = ROULETTE_FIELDS[field];
  const fragment = color === 'green' && haveFragments < ROULETTE.fragments;
  return {
    field,
    points: (color === bet ? ROULETTE.win[color] : 0) + (color === 'green' && !fragment ? ROULETTE.extraPoints : 0),
    fragments: fragment ? 1 : 0,
  };
}

/** Neuer Stand nach `count` Drehungen an diesem Tag. */
export function addSpins(s: RouletteState, count: number, nowMs: number): RouletteState {
  const day = dayOf(nowMs);
  return { ...s, day, spins: (s.day === day ? s.spins : 0) + count };
}

export function sanitizeRoulette(raw: unknown): RouletteState | undefined {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r) return undefined;
  const int = (v: unknown) => Math.min(1e9, Math.max(0, Math.floor(Number(v)) || 0));
  const bought: Record<string, number> = {};
  const src = r.bought && typeof r.bought === 'object' ? (r.bought as Record<string, unknown>) : {};
  for (const g of RULER_GOODS) if (int(src[g.item])) bought[g.item] = Math.min(g.limit, int(src[g.item]));
  const flag = (key: 'ownsMarch' | 'wearsVolcano' | 'wearsMarch') => (r[key] === true ? { [key]: true as const } : {});
  return {
    day: int(r.day), spins: int(r.spins), points: int(r.points), fragments: Math.min(ROULETTE.fragments, int(r.fragments)), week: int(r.week), bought,
    ...flag('ownsMarch'), ...flag('wearsVolcano'), ...flag('wearsMarch'),
  };
}
