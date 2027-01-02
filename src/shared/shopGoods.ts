/**
 * Saphir-Laden (feste Preise, keine Kaufgrenze) und VIP-Laden (je Woche begrenzt, manches erst ab einer VIP-Stufe).
 * Geprüft und gebucht wird nur auf dem Server (src/server/economyShop.ts).
 * HIER ANPASSEN: Waren, Preise, Grenzen und VIP-Stufen.
 */
import { RECALL_HORN, RECALL_SAPPHIRES } from './marchRecall.ts';
import type { TraderResource } from './traderRules.ts';
import { weekEndsAt, weekIndex } from './weeklyRules.ts';

export interface SapphireGood { item: string; n: number; price: number }
export interface VipGood {
  id: string;
  minVip: number;
  item?: string;
  /** Rohstoffpaket: Die Menge wächst mit dem Signalfeuer (traderUnit). */
  res?: TraderResource;
  n?: number;
  price: number;
  /** So oft je Woche. */
  limit: number;
}
/** Käufe im VIP-Laden in der Woche `week` (weekIndex). */
export interface VipShopState { week: number; bought: Record<string, number> }

/** Höchstens so viele Käufe in einem Befehl. */
export const SHOP_MAX_COUNT = 10;

export const SAPPHIRE_GOODS: readonly SapphireGood[] = [
  { item: 'speedup5m', n: 1, price: 10 },
  { item: 'speedup_general_1h', n: 1, price: 120 },
  { item: 'speedup_build_1h', n: 1, price: 120 },
  { item: 'speedup_research_1h', n: 1, price: 120 },
  { item: 'speedup_train_1h', n: 1, price: 120 },
  { item: 'speedup_heal_1h', n: 1, price: 120 },
  { item: 'speedup_general_8h', n: 1, price: 800 },
  { item: 'heroXp', n: 1000, price: 60 },
  { item: 'pvePaint', n: 2, price: 40 },
  { item: 'pvpPaint', n: 2, price: 40 },
  { item: 'bones', n: 1, price: 60 },
  { item: 'hero_shard_rare', n: 1, price: 100 },
  { item: 'hero_shard_epic', n: 1, price: 250 },
  { item: 'gearChest', n: 1, price: 200 },
  { item: 'march_boost_25', n: 1, price: 40 },
  { item: 'march_boost_50', n: 1, price: 80 },
  { item: RECALL_HORN, n: 1, price: RECALL_SAPPHIRES },
  { item: 'teleportItem', n: 1, price: 400 },
];

const vip = (minVip: number, item: string, n: number, price: number, limit: number): VipGood => ({ id: item, minVip, item, n, price, limit });
const pack = (res: TraderResource): VipGood => ({ id: res, minVip: 1, res, price: 20, limit: 5 });

/** Goldene Knochen und goldene Splitter gibt es für Saphire nur hier, damit man sie nicht zu schnell sammelt. */
export const VIP_GOODS: readonly VipGood[] = [
  pack('meat'), pack('wood'), pack('stone'), pack('fur'),
  vip(1, 'speedup5m', 1, 5, 20),
  vip(1, 'heroXp', 1000, 30, 10),
  vip(1, 'pvePaint', 2, 20, 10),
  vip(1, 'pvpPaint', 2, 20, 10),
  vip(3, 'speedup_general_1h', 1, 60, 10),
  vip(3, 'bones', 1, 35, 10),
  vip(3, 'hero_shard_rare', 1, 50, 10),
  vip(5, 'teleportItem', 1, 200, 2),
  vip(5, 'hero_shard_epic', 1, 125, 5),
  vip(7, 'speedup_general_8h', 1, 480, 3),
  vip(7, 'gearChest', 1, 120, 5),
  vip(9, 'goldenBones', 1, 300, 2),
  vip(9, 'hero_shard_legendary', 1, 400, 5),
];

/** Rabatt gegenüber dem Saphir-Laden. 0, wenn es die Ware dort nicht gibt: Dann fehlt ein echter Vergleichspreis. */
export function vipDiscount(good: VipGood): number {
  const base = SAPPHIRE_GOODS.find((g) => g.item === good.item);
  return base && good.n ? Math.round((1 - good.price / good.n / (base.price / base.n)) * 100) : 0;
}

export function vipGoodLeft(good: VipGood, s: VipShopState | undefined, nowMs: number): number {
  return Math.max(0, good.limit - (s?.week === weekIndex(nowMs) ? s.bought[good.id] || 0 : 0));
}

export const vipShopEndsAt = (nowMs: number): number => weekEndsAt(weekIndex(nowMs));

export function sanitizeVipShop(raw: unknown): VipShopState | undefined {
  const r = raw && typeof raw === 'object' ? (raw as { week?: unknown; bought?: unknown }) : null;
  const week = Math.floor(Number(r?.week));
  if (!r || !Number.isFinite(week) || week < 0 || !r.bought || typeof r.bought !== 'object') return undefined;
  const bought: Record<string, number> = {};
  for (const g of VIP_GOODS) {
    const n = Math.floor(Number((r.bought as Record<string, unknown>)[g.id]));
    if (n > 0) bought[g.id] = Math.min(n, g.limit);
  }
  return { week, bought };
}
