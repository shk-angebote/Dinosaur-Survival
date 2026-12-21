/**
 * Schattenrechnung der Wirtschaft (M2a). Reine Rechenlogik ohne Speicher und Netzwerk.
 *
 * Idee: Der Server nimmt den zuletzt gespeicherten Spielstand als Ausgangspunkt, rechnet die Produktion
 * bis zum nächsten Speichern mit denselben gemeinsamen Regeln wie der Browser nach (src/shared) und
 * vergleicht das Ergebnis mit dem, was der Browser meldet:
 *   - weniger als berechnet  -> Ausgabe (Bauen, Ausbilden usw.), unbedenklich
 *   - mehr als berechnet     -> Gutschrift unbekannter Herkunft (Beute, Kiste, Geschenk ... oder Manipulation)
 * Es wird nichts verändert, nur gemessen und protokolliert. Eingaben aus Forschung, Helden, VIP und Vulkan
 * kommen vorläufig vom gemeldeten Spielstand (noch nicht gegen Manipulation geschützt, siehe M3 und M4).
 */

import { BUILDING_RULES } from '../shared/buildingRules.ts';
import {
  applyOfflineEmberAndPopulation,
  applyOfflineResources,
  applyOnlineEconomyTick,
  calcPopMax,
  calculateEconomyRates,
} from '../shared/economySim.ts';
import { getWeatherAt } from '../shared/weather.ts';
import { NO_ALLIANCE_BONUS, type AllianceEconomyBonus } from '../shared/allianceEconomy.ts';

export const SHADOW_ONLINE_STEP_SEC = 1;
/** Liegt zwischen zwei Spielständen mehr Zeit als das, gilt der Zeitraum als "offline". */
export const SHADOW_ONLINE_MAX_GAP_MS = 120_000;
export const SHADOW_OFFLINE_CAP_MS = 7 * 24 * 3600 * 1000;

export type ResourceTotals = { meat: number; wood: number; stone: number; fur: number };
const RESOURCE_KEYS = ['meat', 'wood', 'stone', 'fur'] as const;

export interface ShadowInputs {
  completedTechs: string[];
  fireMode: 'normal' | 'overheat';
  hero: { meat: number; fur: number; wood: number; stone: number; fireSave: number };
  vipResProdPct: number;
  volcano: { active: boolean; resourceProdPct: number };
  isVolcanoRuler: boolean;
  /** Allianz-Boni (Etappe 5). Der Server setzt sie aus der Allianz des Spielers. */
  alliance?: AllianceEconomyBonus;
}

export interface ShadowState {
  resources: ResourceTotals;
  ember: number;
  morale: number;
  pop: { total: number; growthProgress: number; injured: number; injuryHealsAt: number };
  buildings: Record<string, { level: number; workers: number }>;
}

export const NEUTRAL_INPUTS: ShadowInputs = {
  completedTechs: [],
  fireMode: 'normal',
  hero: { meat: 0, fur: 0, wood: 0, stone: 0, fireSave: 0 },
  vipResProdPct: 0,
  volcano: { active: false, resourceProdPct: 0 },
  isVolcanoRuler: false,
  alliance: { ...NO_ALLIANCE_BONUS },
};

function ratesFor(state: any, inputs: ShadowInputs) {
  return calculateEconomyRates({
    state,
    buildingsConfig: BUILDING_RULES,
    hasTech: (id: string) => inputs.completedTechs.includes(id),
    isOverheatMode: () => inputs.fireMode === 'overheat',
    getHeroBonuses: () => inputs.hero,
    getActiveVolcanoAllianceBuffs: () => inputs.volcano,
    getVipBonuses: () => ({ resProdPct: inputs.vipResProdPct }),
    isOwnTribeVolcanoRuler: () => inputs.isVolcanoRuler,
    getAllianceBonuses: () => inputs.alliance ?? NO_ALLIANCE_BONUS,
  });
}

/** Bruttoproduktion pro Stunde (Fleisch, Holz, Stein, Fell) bei ruhigem Wetter, z. B. für Wochen-Belohnungen. */
export function hourlyProduction(state: ShadowState, inputs: ShadowInputs): { meat: number; wood: number; stone: number; fur: number } {
  const working: any = structuredClone(state);
  working.weather = { phase: 'calm', type: 'cold', phaseEndsAt: 0 };
  const rates = ratesFor(working, inputs);
  return { meat: rates.meatProd * 60, wood: rates.woodProd * 60, stone: rates.stoneNet * 60, fur: rates.furNet * 60 };
}

export interface ShadowProjection {
  state: ShadowState;
  mode: 'online' | 'offline';
  intervalMs: number;
}

/** Rechnet den Zustand von fromMs bis toMs voraus (ohne Ausgaben und Gutschriften). */
export function projectEconomy(
  base: ShadowState,
  inputs: ShadowInputs,
  uid: string,
  fromMs: number,
  toMs: number,
  onlineMaxGapMs: number = SHADOW_ONLINE_MAX_GAP_MS
): ShadowProjection {
  const state: ShadowState = structuredClone(base);
  const rawGap = Math.max(0, toMs - fromMs);
  const gapMs = Math.min(rawGap, SHADOW_OFFLINE_CAP_MS);
  const popMax = calcPopMax(state);

  if (rawGap <= onlineMaxGapMs) {
    const working: any = state;
    let t = fromMs;
    let remainingSec = gapMs / 1000;
    while (remainingSec > 1e-9) {
      const dt = Math.min(SHADOW_ONLINE_STEP_SEC, remainingSec);
      t += dt * 1000;
      const w = getWeatherAt(uid, t);
      working.weather = { phase: w.phase, type: w.type, phaseEndsAt: w.phaseEndsAt };
      const rates = ratesFor(working, inputs);
      applyOnlineEconomyTick(working, rates, dt, popMax, t);
      remainingSec -= dt;
    }
    delete working.weather;
    return { state, mode: 'online', intervalMs: gapMs };
  }

  const working: any = state;
  const w = getWeatherAt(uid, toMs);
  working.weather = { phase: w.phase, type: w.type, phaseEndsAt: w.phaseEndsAt };
  const rates = ratesFor(working, inputs);
  const elapsedSec = gapMs / 1000;
  applyOfflineResources(working, rates, elapsedSec);
  applyOfflineEmberAndPopulation(working, rates, elapsedSec, popMax);
  delete working.weather;
  return { state, mode: 'offline', intervalMs: gapMs };
}

export interface ShadowReport {
  mode: 'online' | 'offline';
  intervalMs: number;
  /** Gemeldet minus berechnet, pro Ressource. */
  deltas: ResourceTotals;
  /** Ressourcen, die weniger sind als berechnet (normale Ausgaben). */
  spends: Partial<ResourceTotals>;
  /** Ressourcen, die mehr sind als berechnet (Gutschrift unbekannter Herkunft). */
  gains: Partial<ResourceTotals>;
  emberDelta: number;
  popDelta: number;
  /** Kurzcodes, z. B. "gain:wood:+1000000". */
  flags: string[];
}

/** Toleranz für Rundungs- und Taktunterschiede zwischen Browser und Server. */
export function tolerance(projected: number): number {
  return 3 + 0.01 * Math.abs(projected);
}

export function compareShadow(
  projection: ShadowProjection,
  reported: Pick<ShadowState, 'resources' | 'ember' | 'pop'>
): ShadowReport {
  const deltas: ResourceTotals = { meat: 0, wood: 0, stone: 0, fur: 0 };
  const spends: Partial<ResourceTotals> = {};
  const gains: Partial<ResourceTotals> = {};
  const flags: string[] = [];

  for (const key of RESOURCE_KEYS) {
    const projected = projection.state.resources[key];
    const delta = reported.resources[key] - projected;
    deltas[key] = delta;
    if (delta > tolerance(projected)) {
      gains[key] = delta;
      flags.push(`gain:${key}:+${Math.round(delta)}`);
    } else if (delta < -tolerance(projected)) {
      spends[key] = -delta;
    }
  }

  const emberDelta = reported.ember - projection.state.ember;
  const popDelta = reported.pop.total - projection.state.pop.total;
  // Hinweis: Online-Rechnung kann Glut und Bevölkerung nur grob treffen, daher großzügige Schwellen.
  if (projection.mode === 'online' && Math.abs(emberDelta) > 8) flags.push(`ember:${Math.round(emberDelta)}`);
  if (Math.abs(popDelta) > 1) flags.push(`pop:${popDelta}`);

  return { mode: projection.mode, intervalMs: projection.intervalMs, deltas, spends, gains, emberDelta, popDelta, flags };
}
