/**
 * Voraussetzungen für den Ausbau von Gebäuden (M3a). Reine Funktion, gleiche Regeln wie im Browser
 * (`evaluateVillageBuildingRequirements` in src/game/villageBuildings.js), aber ohne Texte und ohne Browser.
 * Der Server prüft damit mit seinen eigenen Gebäudestufen. Ein Test vergleicht beide Versionen.
 */
import { STABLE_BONFIRE, maxLevelOf } from './buildingRules';

/** Ab welcher Signalfeuer-Stufe ein Gebäude gebaut werden darf (Quelle: villageBuildings.js, der Test vergleicht beide). */
export const BUILDING_UNLOCK_BONFIRE_LEVEL: Readonly<Record<string, number>> = Object.freeze({
  bonfire: 0,
  lumber: 1,
  quarry: 1,
  hunter: 1,
  hut: 1,
  warehouse: 1,
  infirmary: 2,
  graveyard: 2,
  workshop: 2,
  marketplace: 2,
  hero_cave: 3,
  barricade: 3,
  dinorider: 4,
  scout: 4,
  slinger: 5,
  clubman: 5,
  tavern: 5,
  stable: STABLE_BONFIRE[0],
});

/** Rotierendes zweites Pflichtgebäude für das Große Signalfeuer (Stufe X -> X+1). */
export const BONFIRE_ROTATION = ['hunter', 'lumber', 'quarry', 'workshop'] as const;

export function getBonfireSecondReq(currentBonfireLevel: number): { buildingId: string; minLevel: number } {
  const safeLvl = Math.max(1, Math.floor(Number(currentBonfireLevel) || 1));
  const idx = (safeLvl - 1) % BONFIRE_ROTATION.length;
  return { buildingId: BONFIRE_ROTATION[idx], minLevel: safeLvl };
}

export interface BuildingRequirementCheck {
  buildingId: string;
  neededLevel: number;
  currentLevel: number;
  met: boolean;
}

export interface BuildingRequirementResult {
  isMax: boolean;
  targetLevel: number;
  checks: BuildingRequirementCheck[];
  allMet: boolean;
}

/** `levels` bildet die Gebäude-ID auf die aktuelle Stufe ab (fehlende Gebäude zählen als Stufe 0). */
export function evaluateBuildingRequirements(
  levels: Record<string, number>,
  buildingId: string
): BuildingRequirementResult {
  const lvl = (id: string) => Math.max(0, Math.floor(Number(levels[id]) || 0));
  const curLevel = lvl(buildingId);
  const targetLevel = curLevel + 1;

  if (curLevel >= maxLevelOf(buildingId)) {
    return { isMax: true, targetLevel: maxLevelOf(buildingId), checks: [], allMet: false };
  }

  const checks: BuildingRequirementCheck[] = [];
  const add = (id: string, needed: number) =>
    checks.push({ buildingId: id, neededLevel: needed, currentLevel: lvl(id), met: lvl(id) >= needed });

  if (buildingId === 'bonfire') {
    if (curLevel > 0) {
      add('hut', curLevel);
      const rot = getBonfireSecondReq(curLevel);
      add(rot.buildingId, rot.minLevel);
    }
  } else {
    // Alle normalen Gebäude hängen nur von der Signalfeuer-Stufe ab.
    const reqBonfire = BUILDING_UNLOCK_BONFIRE_LEVEL[buildingId] || 0;
    const neededBonfireLvl = buildingId === 'stable' ? STABLE_BONFIRE[curLevel] : Math.max(targetLevel, reqBonfire);
    add('bonfire', neededBonfireLvl);
  }

  return { isMax: false, targetLevel, checks, allMet: checks.every((c) => c.met) };
}
