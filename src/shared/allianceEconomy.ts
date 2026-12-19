/**
 * Allianz-Boni für die Siedlungswirtschaft (Etappe 5).
 *
 * Die Allianz-Forschung (Steinbrüche, Jagd, Kaserne, Krankenstation) und das Allianz-Level geben
 * Prozent-Boni. Sie wirken auf Produktion (Holz/Stein, Fleisch/Fell), Ausbildungstempo und Heiltempo.
 * Jeder dieser vier Werte ist hart auf 25 % begrenzt, damit die Wirtschaft im Gleichgewicht bleibt.
 * Der Server bestimmt die Werte aus der Allianz des Spielers, der Browser rechnet mit denselben Funktionen.
 */
import { computeAllianceStatsWithLevel } from './allianceLevel.ts';

export const ALLIANCE_ECONOMY_BONUS_CAP_PCT = 25;

export interface AllianceEconomyBonus {
  woodStonePct: number;
  meatFurPct: number;
  trainingPct: number;
  healingPct: number;
}

export const NO_ALLIANCE_BONUS: AllianceEconomyBonus = { woodStonePct: 0, meatFurPct: 0, trainingPct: 0, healingPct: 0 };

function clampPct(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(ALLIANCE_ECONOMY_BONUS_CAP_PCT, Math.round(n * 100) / 100);
}

/** Macht aus beliebigen (z. B. vom Browser gemeldeten) Werten einen gültigen, begrenzten Bonus. */
export function sanitizeAllianceBonus(raw: unknown): AllianceEconomyBonus {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    woodStonePct: clampPct(o.woodStonePct),
    meatFurPct: clampPct(o.meatFurPct),
    trainingPct: clampPct(o.trainingPct),
    healingPct: clampPct(o.healingPct),
  };
}

/** Der Bonus einer Allianz (Forschung plus Level). Ohne Allianz gibt es keinen Bonus. */
export function allianceEconomyBonusFor(
  alliance: { skills?: Record<string, { level: number; xp: number }>; ep?: unknown } | null | undefined
): AllianceEconomyBonus {
  if (!alliance) return { ...NO_ALLIANCE_BONUS };
  const s = computeAllianceStatsWithLevel(alliance.skills, alliance.ep);
  return sanitizeAllianceBonus({
    woodStonePct: s.woodStoneBonusPct,
    meatFurPct: s.meatFurBonusPct,
    trainingPct: s.trainingBonusPct,
    healingPct: s.healingBonusPct,
  });
}
