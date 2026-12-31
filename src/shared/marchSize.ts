/**
 * Marschgröße und Rallye-Größe (Forschung Etappe 2): einzige Quelle für Browser und Server.
 * Marsch = Grundwert + was jeder mitgeschickte Held führt (höchstens 3) + Taverne, plus Forschung in Prozent.
 * Ziel (Auftraggeber, 31.12.2026): Alles auf Maximum ergibt rund 256.000 je Marsch (mit Begleiter) und 1.800.000 je Rallye.
 * HIER ANPASSEN: Grundwerte, Werte je Held, Taverne.
 */
import { HERO_ROSTER, type HeroRarity } from './heroRules.ts';
import { MAX_LEVEL } from './buildingRules.ts';
import { researchBonus } from './researchTree.ts';

export const MARCH_BASE = 1000;
export const RALLY_BASE = 50_000;
/** Taverne: `perLevel` × Stufe + `cubic` × Stufe³. Hohe Stufen bringen also viel mehr, so wie auch die Armeen wachsen. */
export const TAVERN = { march: { perLevel: 200, cubic: 5.2 }, rally: { perLevel: 5000, cubic: 56 } } as const;
const MAX_MARCH_HEROES = 3;

/** [Grundmenge, Zuwachs je Heldenstufe] nach Seltenheit; jeder Stern über dem ersten gibt +10 %. */
const HERO_MARCH: Record<HeroRarity, [number, number]> = { rare: [600, 60], epic: [1000, 100], legendary: [1600, 160] };

type MarchHero = { unlocked?: boolean; level?: number; stars?: number };
type MarchHeroes = Record<string, MarchHero | undefined>;
type HasTech = (id: string) => boolean;
type Buildings = Record<string, { level?: number } | undefined>;

export const tavernLevel = (buildings: Buildings | null | undefined): number =>
  Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(buildings?.tavern?.level) || 0)));

/** Zusätzliche Soldaten durch die Taverne, für den eigenen Marsch oder die eigene Rallye. */
export const tavernBonus = (kind: keyof typeof TAVERN, level: number): number =>
  Math.round(TAVERN[kind].perLevel * level + TAVERN[kind].cubic * level ** 3);

export function heroMarchCapacity(heroId: string, h: MarchHero | undefined): number {
  const rarity = HERO_ROSTER[heroId];
  if (!rarity || !h?.unlocked) return 0;
  const [base, perLevel] = HERO_MARCH[rarity];
  const level = Math.max(1, Math.floor(Number(h.level) || 1));
  const stars = Math.max(1, Math.min(5, Math.floor(Number(h.stars) || 1)));
  return Math.round((base + perLevel * (level - 1)) * (1 + (stars - 1) * 0.1));
}

/** Wie viele Soldaten ein Trupp mit diesen Helden mitnehmen kann. */
export function marchCapacity(heroIds: readonly string[], heroes: MarchHeroes, hasTech: HasTech, tavern: number): number {
  const squad = [...new Set(heroIds)].slice(0, MAX_MARCH_HEROES);
  const sum = squad.reduce((a, id) => a + heroMarchCapacity(id, heroes[id]), MARCH_BASE + tavernBonus('march', tavern));
  return Math.round(sum * (1 + researchBonus(hasTech).march));
}

/** Der größte Trupp, den man losschicken kann: mit den drei Helden, die am meisten Soldaten führen. */
export function maxMarchCapacity(heroes: MarchHeroes, hasTech: HasTech, tavern: number): number {
  const led = (id: string) => heroMarchCapacity(id, heroes[id]);
  return marchCapacity(Object.keys(HERO_ROSTER).sort((a, b) => led(b) - led(a)), heroes, hasTech, tavern);
}

/** Gesamtgröße einer selbst gestarteten Rallye. */
export function rallyCapacity(hasTech: HasTech, tavern: number): number {
  return RALLY_BASE + tavernBonus('rally', tavern) + researchBonus(hasTech).rally;
}

type CapacityLedger = { buildings?: Buildings; heroes?: MarchHeroes; inputs?: { completedTechs?: readonly string[] } } | null | undefined;
const techOf = (ledger: CapacityLedger): HasTech => (id) => Boolean(ledger?.inputs?.completedTechs?.includes(id));

/** Dasselbe aus dem Server-Buch eines Spielers. */
export const ledgerMarchCapacity = (ledger: CapacityLedger, heroIds: readonly string[]): number =>
  marchCapacity(heroIds, ledger?.heroes ?? {}, techOf(ledger), tavernLevel(ledger?.buildings));
export const ledgerRallyCapacity = (ledger: CapacityLedger): number => rallyCapacity(techOf(ledger), tavernLevel(ledger?.buildings));

/** Meldung, wenn ein Trupp zu groß ist (Server und Browser). */
export const marchSizeError = (limit: number): string => `Zu viele Soldaten für diesen Trupp (höchstens ${limit}).`;

/** Wie weit der Schieberegler einer Truppenart geht: die eigene Auswahl plus die freien Plätze im Trupp. */
export function troopSliderMax(available: number, chosen: number, total: number, limit: number): number {
  return Math.max(0, Math.min(available, chosen + Math.max(0, limit - total)));
}

export type MarchTroops = { slinger: number; clubman: number; dinorider: number };

/** Kürzt eine Auswahl auf die Marschgröße; die stärksten Truppen werden zuerst mitgenommen. */
export function fitTroops(troops: MarchTroops, limit: number): MarchTroops {
  const out: MarchTroops = { slinger: 0, clubman: 0, dinorider: 0 };
  let free = Math.max(0, limit);
  for (const t of ['dinorider', 'clubman', 'slinger'] as const) {
    out[t] = Math.min(free, Math.max(0, Math.floor(troops[t] || 0)));
    free -= out[t];
  }
  return out;
}
