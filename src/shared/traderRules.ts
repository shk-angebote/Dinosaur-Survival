/**
 * Wanderhändler im Laden: sechs zufällige Waren, jede nur einmal kaufbar.
 * Gewürfelt, geprüft und gebucht wird nur auf dem Server (src/server/economyTrader.ts).
 * HIER ANPASSEN: Waren, Preise, Rabatte und die Kosten einer Aktualisierung.
 */
import { RECALL_HORN, RECALL_SAPPHIRES } from './marchRecall.ts';
import { calcBuildingCost } from './buildingRules.ts';
import { getNextMarketResetTimestamp, MARKET_RESET_MS } from './huntRules.ts';

export const TRADER = {
  /** Zwei Rohstoffpakete und vier andere Waren. */
  resourceOffers: 2,
  itemOffers: 4,
  /** Gratis-Aktualisierungen je Tag (Weltzeit). */
  freeRefreshes: 4,
  /** Danach in Saphiren: erste, zweite, … jede weitere kostet den letzten Wert. */
  refreshCost: [20, 40, 60, 80, 100],
  /** Bei Rohstoffen zahlt man so viel mehr, wie man bekommt. */
  resourceRatio: 2,
  discountChance: 0.35,
  discounts: [5, 10, 15, 20],
  /** Unter diesem Preis gibt es keinen Siedlungs-Teleport gegen Holz. */
  teleportMinWood: 6000,
} as const;

const RES = ['meat', 'wood', 'stone', 'fur'] as const;
export type TraderResource = (typeof RES)[number];
export type TraderPay = TraderResource | 'sapphires';

export interface TraderOffer {
  /** Rohstoff oder Gegenstand, `n` Stück davon. */
  res?: TraderResource;
  item?: string;
  n: number;
  pay: TraderPay;
  price: number;
  /** Rabatt in Prozent. */
  off?: number;
  sold?: boolean;
}

export interface TraderState {
  /** Kennung dieser Auslage: Ein Kauf gilt nur für die Waren, die der Spieler sieht. */
  roll: number;
  /** Ab dann bringt der Händler neue Waren. */
  until: number;
  /** Tag (Weltzeit) und Zahl der Aktualisierungen an diesem Tag. */
  day: number;
  refreshes: number;
  offers: TraderOffer[];
}

interface Good { item: string; n: number; weight: number; sapphires: number; pay?: (unit: number) => { pay: TraderResource; price: number }; needsStable?: boolean }

const GOODS: readonly Good[] = [
  { item: 'speedup5m', n: 1, weight: 10, sapphires: 10 },
  { item: 'speedup_build_1h', n: 1, weight: 4, sapphires: 120 },
  { item: 'speedup_research_1h', n: 1, weight: 4, sapphires: 120 },
  { item: 'speedup_train_1h', n: 1, weight: 4, sapphires: 120 },
  { item: 'speedup_heal_1h', n: 1, weight: 3, sapphires: 120 },
  { item: 'speedup_general_1h', n: 1, weight: 3, sapphires: 120 },
  { item: 'march_boost_25', n: 1, weight: 8, sapphires: 40 },
  { item: 'march_boost_50', n: 1, weight: 5, sapphires: 80 },
  { item: RECALL_HORN, n: 1, weight: 5, sapphires: RECALL_SAPPHIRES, pay: (u) => ({ pay: 'fur', price: u * 4 }) },
  { item: 'bones', n: 1, weight: 8, sapphires: 60 },
  { item: 'pvePaint', n: 2, weight: 8, sapphires: 40, pay: (u) => ({ pay: 'meat', price: u * 3 }) },
  { item: 'pvpPaint', n: 2, weight: 8, sapphires: 40, pay: (u) => ({ pay: 'fur', price: u * 2 }) },
  { item: 'companionFood', n: 50, weight: 8, sapphires: 30, pay: (u) => ({ pay: 'meat', price: u * 2 }), needsStable: true },
  { item: 'teleportItem', n: 1, weight: 2, sapphires: 400, pay: (u) => ({ pay: 'wood', price: Math.max(TRADER.teleportMinWood, u * 15) }) },
];
export const TRADER_ITEMS: readonly string[] = GOODS.map((g) => g.item);

/** Größe eines Rohstoffpakets: ein Fünftel vom Holz des nächsten Signalfeuer-Ausbaus, rund und mindestens 100. */
export function traderUnit(bonfireLevel: number): number {
  const raw = (Number(calcBuildingCost('bonfire', Math.max(2, Math.min(25, Math.floor(bonfireLevel) + 1))).wood) || 0) / 5;
  const step = raw >= 10_000 ? 1000 : raw >= 1000 ? 100 : 50;
  return Math.max(100, Math.round(raw / step) * step);
}

export const traderDay = (nowMs: number): number => Math.floor(nowMs / 86_400_000);
const refreshesToday = (s: TraderState | undefined, nowMs: number): number => (s && s.day === traderDay(nowMs) ? s.refreshes : 0);
export const traderFreeLeft = (s: TraderState | undefined, nowMs: number): number => Math.max(0, TRADER.freeRefreshes - refreshesToday(s, nowMs));
/** Saphire für die nächste Aktualisierung (0 = gratis). */
export function traderRefreshCost(s: TraderState | undefined, nowMs: number): number {
  const paid = refreshesToday(s, nowMs) - TRADER.freeRefreshes;
  return paid < 0 ? 0 : TRADER.refreshCost[Math.min(paid, TRADER.refreshCost.length - 1)];
}

function takeOne<T>(list: T[], weightOf: (x: T) => number, rand: () => number): T {
  let r = rand() * list.reduce((a, x) => a + weightOf(x), 0);
  let i = 0;
  while (i < list.length - 1 && (r -= weightOf(list[i])) >= 0) i++;
  return list.splice(i, 1)[0];
}

/** Würfelt eine neue Auslage. `refreshes`: Aktualisierungen dieses Tages einschließlich dieser. */
export function rollTrader(prev: TraderState | undefined, input: { bonfire: number; hasStable: boolean; refreshes: number }, nowMs: number, rand: () => number): TraderState {
  const unit = traderUnit(input.bonfire);
  const offers: TraderOffer[] = [];
  const add = (o: TraderOffer) => {
    if (rand() < TRADER.discountChance) {
      const off = TRADER.discounts[Math.min(TRADER.discounts.length - 1, Math.floor(rand() * TRADER.discounts.length))];
      offers.push({ ...o, price: Math.max(1, Math.floor((o.price * (100 - off)) / 100)), off });
    } else offers.push(o);
  };
  const goods = GOODS.filter((g) => input.hasStable || !g.needsStable);
  for (let i = 0; i < TRADER.itemOffers; i++) {
    const g = takeOne(goods, (x) => x.weight, rand);
    const cost = g.pay && rand() < 0.5 ? g.pay(unit) : { pay: 'sapphires' as const, price: g.sapphires };
    add({ item: g.item, n: g.n, ...cost });
  }
  const packs = [...RES];
  for (let i = 0; i < TRADER.resourceOffers; i++) {
    const res = takeOne(packs, () => 1, rand);
    const pay = takeOne(RES.filter((x) => x !== res), () => 1, rand);
    add({ res, n: unit, pay, price: unit * TRADER.resourceRatio });
  }
  return { roll: Math.max(1, (prev?.roll ?? 0) + 1), until: getNextMarketResetTimestamp(nowMs), day: traderDay(nowMs), refreshes: input.refreshes, offers };
}

/** Prüft einen gespeicherten Stand; bei Unsinn beginnt der Händler einfach neu. */
export function sanitizeTrader(raw: unknown): TraderState | undefined {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r || !Array.isArray(r.offers)) return undefined;
  const int = (v: unknown) => Math.max(0, Math.floor(Number(v)) || 0);
  const offers: TraderOffer[] = [];
  for (const x of r.offers.slice(0, TRADER.itemOffers + TRADER.resourceOffers) as Record<string, unknown>[]) {
    const res = RES.find((k) => k === x?.res);
    const item = TRADER_ITEMS.find((k) => k === x?.item);
    const pay = [...RES, 'sapphires' as const].find((k) => k === x?.pay);
    if (!pay || !(res || item) || int(x.n) < 1 || int(x.price) < 1) return undefined;
    offers.push({ ...(res ? { res } : { item }), n: int(x.n), pay, price: int(x.price), ...(int(x.off) ? { off: int(x.off) } : {}), ...(x.sold === true ? { sold: true } : {}) });
  }
  return { roll: Math.max(1, int(r.roll)), until: int(r.until), day: int(r.day), refreshes: int(r.refreshes), offers };
}

/** Gilt diese Auslage noch? Ein Zeitpunkt weiter als ein Fenster in der Zukunft ist ungültig. */
export const isTraderFresh = (s: TraderState | undefined, nowMs: number): s is TraderState => !!s && s.offers.length > 0 && nowMs < s.until && s.until - nowMs <= MARKET_RESET_MS;
