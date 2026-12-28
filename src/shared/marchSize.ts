/**
 * Marschgröße und Rallye-Größe (Forschung Etappe 2): einzige Quelle für Browser und Server.
 * Marsch = Grundwert ohne Helden + was jeder mitgeschickte Held führt (höchstens 3), plus Forschung.
 * HIER ANPASSEN: Grundwert, Werte je Held, Rallye-Startgröße.
 */
import { HERO_ROSTER, type HeroRarity } from './heroRules.ts';
import { researchBonus } from './researchTree.ts';

export const MARCH_BASE = 300;
export const RALLY_BASE = 20_000;
const MAX_MARCH_HEROES = 3;

/** [Grundmenge, Zuwachs je Heldenstufe] nach Seltenheit; jeder Stern über dem ersten gibt +10 %. */
const HERO_MARCH: Record<HeroRarity, [number, number]> = { rare: [300, 6], epic: [500, 10], legendary: [800, 16] };

type MarchHero = { unlocked?: boolean; level?: number; stars?: number };
type MarchHeroes = Record<string, MarchHero | undefined>;
type HasTech = (id: string) => boolean;

export function heroMarchCapacity(heroId: string, h: MarchHero | undefined): number {
  const rarity = HERO_ROSTER[heroId];
  if (!rarity || !h?.unlocked) return 0;
  const [base, perLevel] = HERO_MARCH[rarity];
  const level = Math.max(1, Math.floor(Number(h.level) || 1));
  const stars = Math.max(1, Math.min(5, Math.floor(Number(h.stars) || 1)));
  return Math.round((base + perLevel * (level - 1)) * (1 + (stars - 1) * 0.1));
}

/** Wie viele Soldaten ein Trupp mit diesen Helden mitnehmen kann. */
export function marchCapacity(heroIds: readonly string[], heroes: MarchHeroes, hasTech: HasTech): number {
  const squad = [...new Set(heroIds)].slice(0, MAX_MARCH_HEROES);
  const sum = squad.reduce((a, id) => a + heroMarchCapacity(id, heroes[id]), MARCH_BASE);
  return Math.round(sum * (1 + researchBonus(hasTech).march));
}

/** Der größte Trupp, den man losschicken kann: mit den drei Helden, die am meisten Soldaten führen. */
export function maxMarchCapacity(heroes: MarchHeroes, hasTech: HasTech): number {
  const led = (id: string) => heroMarchCapacity(id, heroes[id]);
  return marchCapacity(Object.keys(HERO_ROSTER).sort((a, b) => led(b) - led(a)), heroes, hasTech);
}

/** Gesamtgröße einer selbst gestarteten Rallye. */
export function rallyCapacity(hasTech: HasTech): number {
  return RALLY_BASE + researchBonus(hasTech).rally;
}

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
