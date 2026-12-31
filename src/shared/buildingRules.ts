/**
 * Gebäude-Regeln (Single Source of Truth für Browser UND Server).
 *
 * Enthält nur Regeln: Grundkosten, Bauzeit-Faktoren, Produktion pro Arbeiter, Arbeiter- und Bewohner-Grenzen.
 * Darstellung (Namen, Beschreibungen, Positionen im Dorf) bleibt im Browser in villageBuildings.js.
 * Die Werte wurden 1:1 aus villageBuildings.js übernommen (M1, Teil 2). Tests in tests/buildingRules.test.ts
 * und tests/gameRules.test.ts sichern, dass sich dadurch nichts geändert hat.
 */

export const MAX_LEVEL = 25;
export const FREE_FINISH_SEC = 30;

/** Der Stall hat nur 5 Stufen. Jede braucht eine eigene Signalfeuer-Stufe und kostet so viel wie ein normales Gebäude dieser Stufe. */
export const STABLE_BONFIRE: readonly number[] = [15, 17, 19, 21, 23];
export const maxLevelOf = (buildingId: string): number => (buildingId === 'stable' ? STABLE_BONFIRE.length : MAX_LEVEL);
/** Vergleichsstufe für Kosten und Bauzeit. */
const costLevel = (buildingId: string, level: number): number =>
  buildingId === 'stable' ? STABLE_BONFIRE[Math.max(0, Math.min(STABLE_BONFIRE.length, level) - 1)] : level;

/** Zweiter Bauslot auf Zeit: Preis und Dauer. Server, Browser und Fenster lesen beides hier. */
export const SECOND_BUILD_QUEUE_SAPPHIRE_COST = 1500;
export const SECOND_BUILD_QUEUE_DURATION_MS = 72 * 60 * 60 * 1000;

// Klassisches 4X-Tempo: erst Sekunden -> Minuten -> Stunden -> Tage (Stufe 1..25)
export const BASE_BUILD_SECONDS: readonly number[] = [
  0,
  14,       // St. 1
  32,       // St. 2
  120,      // St. 3 (2m)
  360,      // St. 4 (6m)
  900,      // St. 5 (15m)
  1800,     // St. 6 (30m)
  3600,     // St. 7 (1 Std.)
  6300,     // St. 8 (1 Std. 45m)
  10800,    // St. 9 (3 Std.)
  16200,    // St. 10 (4 Std. 30m)
  23400,    // St. 11 (6 Std. 30m)
  32400,    // St. 12 (9 Std.)
  43200,    // St. 13 (12 Std.)
  57600,    // St. 14 (16 Std.)
  72000,    // St. 15 (20 Std.)
  86400,    // St. 16 (1 Tag)
  108000,   // St. 17 (1 T. 6 Std.)
  129600,   // St. 18 (1 T. 12 Std.)
  158400,   // St. 19 (1 T. 20 Std.)
  194400,   // St. 20 (2 T. 6 Std.)
  237600,   // St. 21 (2 T. 18 Std.)
  288000,   // St. 22 (3 T. 8 Std.)
  345600,   // St. 23 (4 Tage)
  432000,   // St. 24 (5 Tage)
  518400,   // St. 25 (6 Tage)
];

export interface BuildingRule {
  hasWorkers: boolean;
  timeMult: number;
  baseCost: { meat?: number; wood?: number; stone?: number; fur?: number };
  maxWorkers?: (lvl: number) => number;
  prodPerWorkerPerMin?: (lvl: number) => number;
  meatPerWorkerPerMin?: (lvl: number) => number;
  furPerWorkerPerMin?: (lvl: number) => number;
  popCap?: (lvl: number) => number;
  troopType?: string;
  isMain?: boolean;
  isHeroCave?: boolean;
  unlockReq?: { buildingId: string; minLevel: number }[];
}

export const BUILDING_RULES: Record<string, BuildingRule> = {
  bonfire: {
    isMain: true,
    hasWorkers: true,
    timeMult: 1.35,
    baseCost: { wood: 50, stone: 24, fur: 14 },
    maxWorkers: (lvl: number) => (lvl <= 0 ? 0 : Math.min(6, Math.ceil(lvl * 0.6) + 1)),
  },
  lumber: {
    hasWorkers: true,
    timeMult: 1.0,
    baseCost: { wood: 32, stone: 14 },
    maxWorkers: (lvl: number) => (lvl <= 0 ? 0 : lvl + 1),
    prodPerWorkerPerMin: (lvl: number) => 9 + (lvl - 1) * 4.5,
  },
  quarry: {
    hasWorkers: true,
    timeMult: 1.05,
    baseCost: { wood: 34, stone: 12 },
    maxWorkers: (lvl: number) => (lvl <= 0 ? 0 : lvl + 1),
    prodPerWorkerPerMin: (lvl: number) => 6.5 + (lvl - 1) * 3.4,
  },
  hunter: {
    hasWorkers: true,
    timeMult: 1.0,
    baseCost: { wood: 35, stone: 15, fur: 10 },
    maxWorkers: (lvl: number) => (lvl <= 0 ? 0 : lvl + 1),
    meatPerWorkerPerMin: (lvl: number) => 8.5 + (lvl - 1) * 4.2,
    furPerWorkerPerMin: (lvl: number) => 3.2 + (lvl - 1) * 1.7,
  },
  hut: {
    hasWorkers: false,
    timeMult: 0.95,
    baseCost: { wood: 38, fur: 20 },
    popCap: (lvl: number) => 5 + lvl * 3,
  },
  slinger: {
    troopType: 'slinger',
    hasWorkers: false,
    timeMult: 1.0,
    baseCost: { wood: 36, stone: 22, fur: 10 },
  },
  clubman: {
    troopType: 'clubman',
    hasWorkers: false,
    timeMult: 1.0,
    baseCost: { wood: 38, stone: 18, fur: 12 },
  },
  dinorider: {
    troopType: 'dinorider',
    hasWorkers: false,
    timeMult: 1.2,
    baseCost: { meat: 40, wood: 46, stone: 30, fur: 22 },
  },
  hero_cave: {
    isHeroCave: true,
    hasWorkers: false,
    timeMult: 1.05,
    baseCost: { wood: 42, stone: 32, fur: 16 },
  },
  workshop: {
    hasWorkers: true,
    timeMult: 1.15,
    baseCost: { wood: 48, stone: 28, fur: 22 },
    maxWorkers: (lvl: number) => (lvl <= 0 ? 0 : Math.min(5, Math.ceil(lvl * 0.5) + 1)),
    unlockReq: [{ buildingId: 'bonfire', minLevel: 2 }],
  },
  scout: {
    hasWorkers: true,
    timeMult: 1.1,
    baseCost: { wood: 44, stone: 24, fur: 20 },
    maxWorkers: (lvl: number) => (lvl <= 0 ? 0 : Math.min(4, Math.ceil(lvl * 0.5) + 1)),
  },
  infirmary: {
    hasWorkers: true,
    timeMult: 1.0,
    baseCost: { meat: 20, wood: 36, stone: 18, fur: 24 },
    maxWorkers: (lvl: number) => (lvl <= 0 ? 0 : Math.min(5, Math.ceil(lvl * 0.5) + 1)),
  },
  graveyard: {
    hasWorkers: false,
    timeMult: 1.05,
    baseCost: { meat: 15, wood: 30, stone: 38, fur: 14 },
  },
  marketplace: {
    hasWorkers: false,
    timeMult: 1.05,
    baseCost: { meat: 24, wood: 42, stone: 24, fur: 18 },
  },
  warehouse: {
    hasWorkers: false,
    timeMult: 1.05,
    baseCost: { meat: 18, wood: 45, stone: 34, fur: 12 },
  },
  barricade: {
    hasWorkers: false,
    timeMult: 1.05,
    baseCost: { meat: 16, wood: 40, stone: 36, fur: 14 },
    unlockReq: [{ buildingId: 'bonfire', minLevel: 3 }],
  },
  stable: {
    hasWorkers: false,
    timeMult: 0.5,
    baseCost: { meat: 30, wood: 48, stone: 30, fur: 24 },
  },
  tavern: {
    hasWorkers: false,
    timeMult: 1.0,
    baseCost: { meat: 36, wood: 44, stone: 26, fur: 16 },
  },
};

/** Baukosten für den Ausbau auf die Zielstufe. Das erste Signalfeuer ist kostenlos. */
export function calcBuildingCost(buildingId: string, level: number): Record<string, number> {
  const targetLevel = costLevel(buildingId, level);
  if (buildingId === 'bonfire' && targetLevel === 1) {
    return {};
  }
  const def = BUILDING_RULES[buildingId];
  const cost: Record<string, number> = {};
  const scale =
    targetLevel <= 10
      ? Math.pow(1.62, targetLevel - 1)
      : Math.pow(1.62, 9) * Math.pow(1.26, targetLevel - 10);
  for (const [res, base] of Object.entries(def.baseCost)) {
    cost[res] = Math.round((base as number) * scale);
  }
  // Höhere Stufen ab Stufe 3 benötigen bei vielen Gebäuden zusätzlich Stein/Fell
  if (targetLevel >= 3 && buildingId === 'hut') {
    const s =
      targetLevel <= 10
        ? Math.pow(1.56, targetLevel - 2)
        : Math.pow(1.56, 8) * Math.pow(1.24, targetLevel - 10);
    cost.stone = Math.round(18 * s);
  }
  if (targetLevel >= 4 && buildingId === 'lumber') {
    const s =
      targetLevel <= 10
        ? Math.pow(1.5, targetLevel - 3)
        : Math.pow(1.5, 7) * Math.pow(1.22, targetLevel - 10);
    cost.fur = Math.round(16 * s);
  }
  if (targetLevel >= 4 && buildingId === 'quarry') {
    const s =
      targetLevel <= 10
        ? Math.pow(1.5, targetLevel - 3)
        : Math.pow(1.5, 7) * Math.pow(1.22, targetLevel - 10);
    cost.fur = Math.round(18 * s);
  }
  return cost;
}

/** Bauzeit in Sekunden. vipBuildSpeedPct ist die Beschleunigung in Prozent (20 = 20 % schneller). */
export function calcBuildingDuration(buildingId: string, targetLevel: number, vipBuildSpeedPct = 0): number {
  const def = BUILDING_RULES[buildingId];
  const base = BASE_BUILD_SECONDS[Math.min(MAX_LEVEL, Math.max(1, costLevel(buildingId, targetLevel)))] || 60;
  const vipBuildMult = 1 + (Number(vipBuildSpeedPct) || 0) / 100;
  return Math.max(5, Math.round((base * (def.timeMult || 1)) / vipBuildMult));
}
