/**
 * Heilung und Wiederbelebung (M4c): einzige Quelle für Kosten, Dauer, Kräutermedizin und Totem-Regeln.
 * Browser (gameRuntime.js) und Server (economyCommands.ts) benutzen dieselben Funktionen.
 */
import { MAX_LEVEL } from './buildingRules.ts';
import { researchBonus } from './researchTree.ts';

/** Betten-Kapazität des Krankenzeltes. `allianceBedsPct`: Allianz-Bonus in Prozent (höchstens 50). */
export function calcInfirmaryCapacity(level: number, completed: readonly string[] = [], allianceBedsPct = 0): number {
  const lvl = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(level) || 0)));
  if (lvl <= 0) return 0;
  const base = Math.round(300 + (lvl - 1) * 220 + Math.pow(lvl, 1.75) * 55 + 1.4 * lvl ** 3);
  return Math.round(base * (1 + researchBonus((id) => completed.includes(id)).beds + Math.max(0, Math.min(50, Number(allianceBedsPct) || 0)) / 100));
}

export const HEAL_COST_PER_UNIT = { meat: 2, wood: 1 } as const;

/** Heiltempo als Faktor (1.5 = anderthalbmal so schnell). `allianceHealPct`: Allianz-Bonus in Prozent (höchstens 25). */
export const healSpeedMult = (infirmaryLevel: number, workers: number, completed: readonly string[] = [], allianceHealPct = 0): number =>
  Math.max(1, infirmaryLevel) ** 0.8 * (1 + Math.max(0, infirmaryLevel - 1) * 0.1 + Math.max(0, workers || 0) * 0.15 + researchBonus((id) => completed.includes(id)).healSpeed + Math.max(0, Math.min(25, Number(allianceHealPct) || 0)) / 100);

/** `allianceBedsPct`: Allianz-Bonus auf die Betten in Prozent. */
export function calcHealing(total: number, infirmaryLevel: number, workers: number, completed: readonly string[] = [], allianceHealPct = 0, allianceBedsPct = 0) {
  const t = Math.max(0, Math.floor(total));
  const speedMult = healSpeedMult(infirmaryLevel, workers, completed, allianceHealPct);
  const cost = { meat: Math.max(0, t * HEAL_COST_PER_UNIT.meat), wood: Math.max(0, t * HEAL_COST_PER_UNIT.wood) };
  const cap = calcInfirmaryCapacity(infirmaryLevel, completed, allianceBedsPct);
  const utilization = cap > 0 ? Math.min(2.5, t / cap) : 1.0;
  const baseSec = t * 35;
  const durationSec = t <= 0 ? 0 : Math.max(65, Math.round((baseSec * (1 + utilization * 1.25)) / speedMult));
  return { cost, durationSec };
}

export type HerbalId = 'meat' | 'fur' | 'bones';

/** Kräutermedizin: kürzt die Gesamtdauer um 25 %, bezahlt mit Fleisch, Fell oder Knochen. */
export function calcHerbal(totalCount: number, baseDurationMs: number) {
  const total = Math.max(1, Number(totalCount || 1));
  const baseMs = Math.max(1000, Number(baseDurationMs || 1000));
  return {
    cutMs: Math.max(1000, Math.round(baseMs * 0.25)),
    cost: {
      meat: Math.max(25, Math.round(total * 6)),
      fur: Math.max(12, Math.round(total * 3)),
      bones: Math.max(1, Math.ceil(total / 15)),
    } as Record<HerbalId, number>,
  };
}

/** Wie viele Gefallene ein Schamanen-Totem je Friedhofsstufe wiederbelebt. */
export function graveyardRevivePerTotem(level: number, reviveBonus = 0): number {
  if (reviveBonus > 0) return Math.floor(graveyardRevivePerTotem(level) * (1 + reviveBonus));
  const l = Math.floor(Number(level) || 0);
  return l <= 0 ? 0 : 5 + l * 3;
}
