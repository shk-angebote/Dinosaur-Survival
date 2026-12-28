/**
 * Marschzeit auf der Weltkarte (Jagd, Sammeln, Expedition). Reine Funktionen: Der Server entscheidet damit,
 * der Browser zeigt damit dieselbe Vorschau an.
 */
import { SETTLEMENT_FOOTPRINT_SIZE, WORLD_GRID_COLS, WORLD_GRID_ROWS } from './gameConfig.ts';
import { heroStarTier, HERO_STAR_PARTS, MAX_HERO_STARS, type HeroStateDTO } from './heroRules.ts';

export interface MapPoint { xPct: number; yPct: number }
/** Boni als Anteil (0.1 = 10 % schneller). */
export interface MarchBonuses { hero?: number; volcano?: number; vip?: number; nets?: boolean; research?: number }

const NETS_TIME = 0.8;
const speedOf = (bonus: MarchBonuses): number => 1 + (bonus.hero || 0) + (bonus.volcano || 0) + (bonus.vip || 0) + (bonus.research || 0);

export function calcMarchSec(home: MapPoint, target: MapPoint, bonus: MarchBonuses): number {
  const dist = Math.hypot((target.xPct - home.xPct) * 1.6, target.yPct - home.yPct);
  const sec = Math.max(16, Math.round((14 + dist * 1.15) / speedOf(bonus)));
  return bonus.nets ? Math.max(12, Math.round(sec * NETS_TIME)) : sec;
}

/** Wie viel schneller ein Trupp mit diesen Boni läuft, in Prozent. */
export const marchSpeedPct = (bonus: MarchBonuses): number => Math.round((speedOf(bonus) / (bonus.nets ? NETS_TIME : 1) - 1) * 100);

/** Mira ist der einzige Held mit Marsch-Bonus. */
const MARCH_HERO = { id: 'mira', baseBonusPct: 10 };

export function heroMarchPct(heroes: Record<string, HeroStateDTO> | undefined): number {
  const h = heroes?.[MARCH_HERO.id];
  if (!h?.unlocked) return 0;
  const full = Math.max(1, Math.min(MAX_HERO_STARS, Math.floor(Number(h.stars || 1))));
  const stars = full >= MAX_HERO_STARS ? MAX_HERO_STARS : full + heroStarTier(h) / HERO_STAR_PARTS;
  return Math.round(MARCH_HERO.baseBonusPct * (1 + (stars - 1) * 0.25 + (h.level - 1) * 0.03)) / 100;
}

/** Mitte eines Dorfs in Prozent der Karte. */
export function villagePoint(tile: { tileX: number; tileY: number }): MapPoint {
  const size = SETTLEMENT_FOOTPRINT_SIZE;
  const x = Math.max(0, Math.min(WORLD_GRID_COLS - size, Math.floor(tile.tileX))) + size / 2;
  const y = Math.max(0, Math.min(WORLD_GRID_ROWS - size, Math.floor(tile.tileY))) + size / 2;
  return { xPct: (x / WORLD_GRID_COLS) * 100, yPct: (y / WORLD_GRID_ROWS) * 100 };
}
