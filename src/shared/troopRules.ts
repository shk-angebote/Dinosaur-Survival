/**
 * Truppen-Regeln (M4b): einzige Quelle für Ausbildungs- und Aufwertungs-Kosten, -Dauer und Mengen.
 * Browser (gameRuntime.js) und Server (economyCommands.ts) benutzen dieselben Funktionen.
 * Anzeigetexte (Namen, Farben) bleiben im Browser.
 */

import { researchBonus } from './researchTree.ts';

export type TroopType = 'slinger' | 'clubman' | 'dinorider';
export const TROOP_TYPES: readonly TroopType[] = ['slinger', 'clubman', 'dinorider'];

export interface TroopRule {
  batchSize: number;
  batchPerLevel: number;
  batchQuad: number;
  powerPerUnit: number;
  secPerUnit: number;
  durationSec: number;
  cost: Partial<Record<'meat' | 'wood' | 'stone' | 'fur', number>>;
}

export const TROOP_RULES: Record<TroopType, TroopRule> = {
  slinger: { batchSize: 60, batchPerLevel: 35, batchQuad: 6.2, powerPerUnit: 14, secPerUnit: 4.5, durationSec: 270, cost: { meat: 48, wood: 38, stone: 32 } },
  clubman: { batchSize: 60, batchPerLevel: 35, batchQuad: 6.2, powerPerUnit: 16, secPerUnit: 5.0, durationSec: 300, cost: { meat: 52, wood: 44, fur: 18 } },
  dinorider: { batchSize: 40, batchPerLevel: 24, batchQuad: 4.2, powerPerUnit: 42, secPerUnit: 7.5, durationSec: 300, cost: { meat: 84, wood: 56, stone: 40, fur: 34 } },
};

/** Stufen 1 bis 8: Kraft- und Kostenfaktor. */
export const TROOP_TIER_RULES: Record<number, { powerMult: number; costMult: number }> = {
  1: { powerMult: 1.0, costMult: 1.0 },
  2: { powerMult: 1.35, costMult: 1.18 },
  3: { powerMult: 1.75, costMult: 1.38 },
  4: { powerMult: 2.25, costMult: 1.62 },
  5: { powerMult: 2.85, costMult: 1.9 },
  6: { powerMult: 3.6, costMult: 2.22 },
  7: { powerMult: 4.5, costMult: 2.6 },
  8: { powerMult: 5.6, costMult: 3.05 },
};

export function isTroopType(x: unknown): x is TroopType {
  return typeof x === 'string' && (TROOP_TYPES as readonly string[]).includes(x);
}

/** Boni aus dem Siedlungsbaum (Ausbildung). */
const forResearch = (completed: readonly string[]) => researchBonus((id) => completed.includes(id));

/** Kasernenstufe, ab der die Truppenstufe 1 bis 8 freigeschaltet ist (gleichmäßig auf 25 Stufen verteilt). */
export const TROOP_TIER_LEVELS = [1, 4, 8, 11, 15, 18, 22, 25] as const;

export function getMaxUnlockedTroopTier(bLvl: number): number {
  const lvl = Math.max(0, Math.floor(Number(bLvl || 0)));
  return Math.max(1, TROOP_TIER_LEVELS.filter((need) => lvl >= need).length);
}

function baseBatchSize(troopType: TroopType, bLvl: number): number {
  const def = TROOP_RULES[troopType];
  if (!def) return 0;
  const level = Math.max(1, Math.floor(Number(bLvl || 1)));
  return Math.round(def.batchSize + (level - 1) * def.batchPerLevel + Math.pow(level - 1, 2) * def.batchQuad);
}

export function getTroopBatchSize(troopType: TroopType, bLvl: number, completed: readonly string[] = []): number {
  return Math.round(baseBatchSize(troopType, bLvl) * (1 + forResearch(completed).batch));
}

export function getTroopMaxBatchSize(troopType: TroopType, bLvl: number, completed: readonly string[] = []): number {
  const base = baseBatchSize(troopType, bLvl);
  if (base <= 0) return 1;
  return Math.round(Math.max(240, base * 4) * (1 + forResearch(completed).batch));
}

export function getTroopTrainingCost(troopType: TroopType, count: number, bLvl: number, completed: readonly string[] = []): Record<string, number> {
  const def = TROOP_RULES[troopType];
  if (!def) return {};
  const refBatch = Math.max(1, Number(def.batchSize || 60));
  const qty = Math.max(1, Math.floor(Number(count || refBatch)));
  const tierCostMult = TROOP_TIER_RULES[getMaxUnlockedTroopTier(bLvl)]?.costMult || 1;
  const ratio = (qty / refBatch) * tierCostMult * (1 - forResearch(completed).trainCost);
  const out: Record<string, number> = {};
  for (const [res, amt] of Object.entries(def.cost)) out[res] = Math.max(1, Math.round((amt as number) * ratio));
  return out;
}

/** `allianceTrainPct`: Allianz-Bonus auf das Ausbildungstempo in Prozent (höchstens 25). */
/** Höchster Zeitbonus: Allianz 25 % plus Umkreis des Obsidianvulkans 5 %. */
export const MAX_TIME_BONUS_PCT = 30;

export function getTroopTrainingDurationSec(troopType: TroopType, count: number, bLvl: number, completed: readonly string[] = [], allianceTrainPct = 0): number {
  const def = TROOP_RULES[troopType];
  if (!def) return 30;
  const level = Math.max(1, Math.floor(Number(bLvl || 1)));
  const base = Math.max(1, getTroopBatchSize(troopType, level, completed));
  const qty = Math.max(1, Math.floor(Number(count || base)));
  const maxTier = getMaxUnlockedTroopTier(level);
  const tierTimeMult = 1 + (maxTier - 1) * 0.24;
  const levelSpeedDiv = 1 + (level - 1) * 0.04;
  return Math.max(10, Math.round((qty * def.secPerUnit * tierTimeMult) / levelSpeedDiv / (1 + forResearch(completed).trainSpeed + Math.max(0, Math.min(MAX_TIME_BONUS_PCT, Number(allianceTrainPct) || 0)) / 100)));
}

export function getTroopUpgradeBatchLimit(troopType: TroopType, bLvl: number, completed: readonly string[] = []): number {
  const maxTrainBatch = Math.max(60, getTroopMaxBatchSize(troopType, bLvl, completed));
  return Math.max(120, Math.round(maxTrainBatch * 2));
}

export function getTroopUpgradeCost(troopType: TroopType, fromTier: number, toTier: number, count: number, completed: readonly string[] = []): Record<string, number> {
  const def = TROOP_RULES[troopType];
  if (!def) return {};
  const refBatch = Math.max(1, Number(def.batchSize || 60));
  const qty = Math.max(1, Math.floor(Number(count || 1)));
  const fromMult = TROOP_TIER_RULES[fromTier]?.costMult || 1;
  const toMult = TROOP_TIER_RULES[toTier]?.costMult || 1.18;
  const diffMult = Math.max(0.28, toMult - fromMult * 0.78);
  const ratio = (qty / refBatch) * diffMult * (1 - forResearch(completed).trainCost);
  const out: Record<string, number> = {};
  for (const [res, amt] of Object.entries(def.cost)) out[res] = Math.max(1, Math.round((amt as number) * ratio));
  return out;
}

export function getTroopUpgradeDurationSec(troopType: TroopType, fromTier: number, toTier: number, count: number, bLvl: number, completed: readonly string[] = [], allianceTrainPct = 0): number {
  const trainDur = getTroopTrainingDurationSec(troopType, count, bLvl, completed, allianceTrainPct);
  const tierJump = Math.max(1, toTier - fromTier);
  const factor = Math.min(0.95, 0.55 + (tierJump - 1) * 0.08);
  return Math.max(8, Math.round(trainDur * factor));
}
