/**
 * Wirtschafts-Simulation der Siedlung (Browser UND Server).
 *
 * Enthält die Produktionsrechnung und die Schritte, die ihre Ergebnisse auf den Spielzustand anwenden
 * (online pro Tick, offline für die verstrichene Zeit). Die Regeln wurden 1:1 aus dem Browser übernommen
 * (M1, Teil 3). Alles, was von außen kommt (Forschung, Helden, VIP, Vulkan), wird als Parameter übergeben,
 * damit später der Server diese Werte liefern kann.
 *
 * Abgesichert durch tests/gameRules.test.ts (Goldwerte vor dem Umzug) und tests/economySim.test.ts
 * (Vergleich mit einer Kopie der alten Browser-Rechnung).
 */

import { researchBonus } from './researchTree.ts';
import { BUILDING_RULES } from './buildingRules.ts';

export interface EconomyRates {
  targetMorale: number;
  meatProd: number;
  meatCons: number;
  meatNet: number;
  woodProd: number;
  woodBurn: number;
  woodNet: number;
  stoneNet: number;
  furNet: number;
  emberDeltaPerMin: number;
  autoFeedActive: boolean;
}

export interface EconomyRateInputs {
  state: any;
  buildingsConfig: Record<string, any>;
  hasTech: (id: string) => boolean;
  isOverheatMode: () => boolean;
  getHeroBonuses: () => { meat: number; fur: number; wood: number; stone: number; fireSave: number };
  getActiveVolcanoAllianceBuffs: () => { active: boolean; resourceProdPct: number };
  getVipBonuses: () => { resProdPct?: number };
  isOwnTribeVolcanoRuler: () => boolean;
  /** Allianz-Boni (allianceEconomy.ts, dort begrenzt). Fehlt der Eingang, gibt es keinen Bonus. */
  getAllianceBonuses?: () => { woodStonePct?: number; meatFurPct?: number; firewoodPct?: number };
}

/** Maximale Bewohnerzahl (Hütten-Ausbau). */
export function calcPopMax(state: any): number {
  return BUILDING_RULES.hut.popCap!(state.buildings.hut.level);
}

export function calculateEconomyRates({
  state,
  buildingsConfig,
  hasTech,
  isOverheatMode,
  getHeroBonuses,
  getActiveVolcanoAllianceBuffs,
  getVipBonuses,
  isOwnTribeVolcanoRuler,
  getAllianceBonuses,
}: EconomyRateInputs): EconomyRates {
  const ember = state.ember;
  const coldRes = hasTech('tanning') ? 0.5 : 1.0;
  const overheat = isOverheatMode();
  const hasWoodStock = state.resources.wood > 0.05;
  const overheatEffective = overheat && hasWoodStock;
  const heroBonus = getHeroBonuses();

  // Arbeitsmoral hängt von Feuer-Glut & Fleischversorgung ab
  let targetMorale = 100;
  if (ember < 50) {
    const deficit = (50 - ember) / 50; // 0..1
    targetMorale -= Math.round(deficit * 48 * coldRes);
  }
  if (state.resources.meat <= 0.1) {
    targetMorale -= 25;
  }
  if (
    state.weather.phase === 'storm' &&
    state.weather.type === 'cold' &&
    !overheatEffective &&
    ember < 70
  ) {
    targetMorale -= Math.round(14 * coldRes);
  }
  targetMorale = Math.max(30, Math.min(100, targetMorale));
  const volcBuffs = getActiveVolcanoAllianceBuffs();
  const volcanoProdBonus = volcBuffs.active ? volcBuffs.resourceProdPct / 100 : 0;
  const vipProdBonus = (getVipBonuses().resProdPct || 0) / 100;
  const sovereignProdMult =
    (isOwnTribeVolcanoRuler() ? 1.2 : 1.0) + volcanoProdBonus + vipProdBonus;
  const prodMult = (0.5 + (targetMorale / 100) * 0.5) * sovereignProdMult; // 65%..100% + Vulkan-Allianz- & VIP-Buffs

  // Allianz-Boni (Forschung und Level): Holz/Stein, Fleisch/Fell und weniger Feuerholz
  const allianceBonus = getAllianceBonuses ? getAllianceBonuses() : null;
  const woodStoneMult = 1 + Math.max(0, Number(allianceBonus?.woodStonePct) || 0) / 100;
  const meatFurMult = 1 + Math.max(0, Number(allianceBonus?.meatFurPct) || 0) / 100;
  const firewoodMult = 1 - Math.max(0, Number(allianceBonus?.firewoodPct) || 0) / 100;

  // Boni aus dem Wirtschaftsbaum (Stufenforschungen und "Reiche Ernte")
  const research = researchBonus(hasTech);

  // Jagdhütte (Fleisch & Fell)
  const hLvl = state.buildings.hunter.level;
  const hWorkers = state.buildings.hunter.workers;
  const flintMult = hasTech('flint') ? 1.3 : 1.0;
  // Fallenbau: Passive Fleischproduktion auch mit 1 Arbeiter weniger im Slot (+1 effektiver Jäger für Fleisch)
  const effectiveMeatHunters = hLvl > 0 ? hWorkers + (hasTech('traps') ? 1 : 0) : 0;
  const meatProd =
    hLvl > 0
      ? effectiveMeatHunters *
        buildingsConfig.hunter.meatPerWorkerPerMin(hLvl) *
        flintMult *
        (1 + heroBonus.meat) *
        (1 + research.meat) *
        meatFurMult *
        prodMult
      : 0;
  const furProd =
    hLvl > 0
      ? hWorkers *
        buildingsConfig.hunter.furPerWorkerPerMin(hLvl) *
        flintMult *
        (1 + heroBonus.fur) *
        (1 + research.fur) *
        meatFurMult *
        prodMult
      : 0;

  // Fleischverbrauch der Bewohner (-25% mit Räuchern)
  const meatPerPop = 1.6 * (hasTech('smoking') ? 0.75 : 1.0);
  const meatCons = state.pop.total * meatPerPop;

  // Holzfäller-Camp (+25% mit Steinbeilen + Helden-Boni)
  const lLvl = state.buildings.lumber.level;
  const lWorkers = state.buildings.lumber.workers;
  const woodProd =
    lLvl > 0
      ? lWorkers *
        buildingsConfig.lumber.prodPerWorkerPerMin(lLvl) *
        (hasTech('axes') ? 1.25 : 1.0) *
        (1 + heroBonus.wood) *
        (1 + research.wood) *
        woodStoneMult *
        prodMult
      : 0;

  // Signalfeuer automatischer Holzverbrauch (legt stetig automatisch nach, solange Holz da ist)
  const bfLvl = state.buildings.bonfire.level;
  const bfWorkers = state.buildings.bonfire.workers;
  const keeperReduction = Math.max(0.4, 1 - bfWorkers * 0.1 - heroBonus.fireSave);
  let weatherWoodMult = 1.0;
  if (state.weather.phase === 'storm') {
    weatherWoodMult = state.weather.type === 'ash' ? 1.55 : 1.45;
  }
  const heatMult = overheat ? 1.8 : 1.0;
  const woodBurn =
    bfLvl <= 0
      ? 0
      : (3.4 + (bfLvl - 1) * 1.45) * keeperReduction * weatherWoodMult * heatMult * firewoodMult;

  // Steinbruch (+25% mit Schlägel & Keile + Helden-Boni)
  const qLvl = state.buildings.quarry.level;
  const qWorkers = state.buildings.quarry.workers;
  const stoneProd =
    qLvl > 0
      ? qWorkers *
        buildingsConfig.quarry.prodPerWorkerPerMin(qLvl) *
        (hasTech('wedges') ? 1.25 : 1.0) *
        (1 + heroBonus.stone) *
        (1 + research.stone) *
        woodStoneMult *
        prodMult
      : 0;

  // Automatisches Holz-Nachlegen hält & füllt Feuer-Glut solange Holz im Bestand oder laufend produziert wird
  const autoFeedActive = hasWoodStock || woodProd >= woodBurn;
  let emberDeltaPerMin = 0;
  if (autoFeedActive) {
    let baseGain = overheat ? 24 : 8.5;
    baseGain += bfWorkers * 2.5;
    let stormDrain = 0;
    if (state.weather.phase === 'storm') {
      stormDrain = state.weather.type === 'cold' ? 13.0 : 11.5;
      if (hasTech('tanning')) stormDrain *= 0.82;
    }
    emberDeltaPerMin = baseGain - stormDrain;
  } else {
    // Kein Holz mehr im Bestand: Automatisches Nachlegen pausiert -> Glut sinkt
    emberDeltaPerMin = state.weather.phase === 'storm' ? -22 : -12;
  }

  return {
    targetMorale,
    meatProd,
    meatCons,
    meatNet: meatProd - meatCons,
    woodProd,
    woodBurn,
    woodNet: woodProd - woodBurn,
    stoneNet: stoneProd,
    furNet: furProd,
    emberDeltaPerMin,
    autoFeedActive,
  };
}

export interface OnlineEconomyTickResult {
  /** Ein neuer Bewohner ist eingetroffen. */
  newResident: boolean;
  /** Verletzte Späher sind wieder einsatzbereit. */
  injuredHealed: boolean;
}

/**
 * Wendet die Produktionsraten für einen kurzen Online-Zeitschritt (dtSec Sekunden) an:
 * Moral, Ressourcen, Glut, Bevölkerungswachstum und Heilung verletzter Späher.
 */
export function applyOnlineEconomyTick(
  state: any,
  rates: EconomyRates,
  dtSec: number,
  popMax: number,
  now: number
): OnlineEconomyTickResult {
  const dtMin = dtSec / 60;
  const result: OnlineEconomyTickResult = { newResident: false, injuredHealed: false };

  state.morale = rates.targetMorale;

  state.resources.meat = Math.max(0, state.resources.meat + rates.meatNet * dtMin);
  state.resources.wood = Math.max(0, state.resources.wood + rates.woodNet * dtMin);
  state.resources.stone = Math.max(0, state.resources.stone + rates.stoneNet * dtMin);
  state.resources.fur = Math.max(0, state.resources.fur + rates.furNet * dtMin);

  state.ember = Math.max(0, Math.min(100, state.ember + rates.emberDeltaPerMin * dtMin));

  // Bewohner-Wachstum bei freiem Hüttenplatz, Nahrung & Glut >= 40%
  if (state.pop.total < popMax && state.resources.meat >= 12 && state.ember >= 40) {
    state.pop.growthProgress += dtSec;
    if (state.pop.growthProgress >= 55) {
      state.pop.growthProgress = 0;
      state.pop.total += 1;
      result.newResident = true;
    }
  }

  // Verletzte Späher heilen
  if (state.pop.injured > 0 && now >= state.pop.injuryHealsAt) {
    state.pop.injured = 0;
    state.pop.injuryHealsAt = 0;
    result.injuredHealed = true;
  }

  return result;
}

/** Die Raten, die bei längerer Abwesenheit gebraucht werden. */
export type OfflineRates = Pick<EconomyRates, 'meatNet' | 'woodNet' | 'stoneNet' | 'furNet' | 'emberDeltaPerMin'>;

/** Mittelwert mehrerer Raten, gewichtet nach der Zeit, die jede gilt. */
export function blendRates(parts: { rates: OfflineRates; ms: number }[]): OfflineRates {
  const total = parts.reduce((sum, p) => sum + p.ms, 0);
  const mean = (key: keyof OfflineRates) => parts.reduce((sum, p) => sum + p.rates[key] * p.ms, 0) / total;
  return { meatNet: mean('meatNet'), woodNet: mean('woodNet'), stoneNet: mean('stoneNet'), furNet: mean('furNet'), emberDeltaPerMin: mean('emberDeltaPerMin') };
}

export interface OfflineGained {
  meat: number;
  wood: number;
  stone: number;
  fur: number;
}

/**
 * Offline-Nachlauf, Teil 1: Ressourcen über die verstrichene Zeit (mit gleichbleibenden Raten).
 * Gibt die gerundeten Zugewinne zurück.
 */
export function applyOfflineResources(state: any, rates: OfflineRates, elapsedSec: number): OfflineGained {
  const mins = elapsedSec / 60;
  const before = { ...state.resources };

  state.resources.meat = Math.max(0, state.resources.meat + rates.meatNet * mins);
  state.resources.wood = Math.max(0, state.resources.wood + rates.woodNet * mins);
  state.resources.stone = Math.max(0, state.resources.stone + rates.stoneNet * mins);
  state.resources.fur = Math.max(0, state.resources.fur + rates.furNet * mins);

  const gained: OfflineGained = { meat: 0, wood: 0, stone: 0, fur: 0 };
  for (const k of ['meat', 'wood', 'stone', 'fur'] as const) {
    gained[k] = Math.round(state.resources[k] - before[k]);
  }
  return gained;
}

/**
 * Offline-Nachlauf, Teil 2 (nach den Weltkarten-Lieferungen): Glut und Bevölkerungswachstum.
 * Die Nachtwache schützt die Glut offline bei mindestens 28 %. Gibt die Anzahl neuer Bewohner zurück.
 */
export function applyOfflineEmberAndPopulation(
  state: any,
  rates: OfflineRates,
  elapsedSec: number,
  popMax: number
): number {
  const mins = elapsedSec / 60;
  state.ember = Math.max(28, Math.min(100, state.ember + rates.emberDeltaPerMin * Math.min(mins, 12)));

  let newVillagers = 0;
  if (state.pop.total < popMax && state.resources.meat > 10) {
    const possibleNew = Math.floor(elapsedSec / 95);
    const added = Math.min(popMax - state.pop.total, possibleNew);
    if (added > 0) {
      state.pop.total += added;
      newVillagers = added;
    }
  }
  return newVillagers;
}
