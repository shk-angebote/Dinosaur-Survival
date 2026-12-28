/**
 * Allianz-Boni für jeden Spieler (Etappe 5).
 *
 * Die Allianz-Forschung und das Allianz-Level geben Prozent-Boni auf Produktion (Holz/Stein, Fleisch/Fell),
 * Ausbildungstempo, Heiltempo, Feuerholz, Betten im Krankenzelt und Kampfkraft. Jeder Wert hat eine feste
 * Obergrenze: die vier Wirtschafts-Werte 25 %, damit die Wirtschaft im Gleichgewicht bleibt, die übrigen den Wert
 * der voll ausgebauten Forschung. Der Server bestimmt die Werte aus der Allianz des Spielers und legt sie in sein
 * Buch, der Browser rechnet mit denselben Funktionen.
 *
 * Die Verteidigung der Allianz-Bauwerke (Basalt-Zitadelle) gehört der Allianz, nicht dem Spieler: structureAttacks.ts.
 */
import { computeAllianceStatsWithLevel } from './allianceLevel.ts';

export const ALLIANCE_ECONOMY_BONUS_CAP_PCT = 25;

export interface AllianceEconomyBonus {
  woodStonePct: number;
  meatFurPct: number;
  trainingPct: number;
  healingPct: number;
  /** Weniger Feuerholz-Verbrauch im Dorf. */
  firewoodPct: number;
  /** Mehr Betten im Krankenzelt. */
  bedsPct: number;
  /** Mehr Kampfkraft in jedem Kampf. */
  powerPct: number;
  /** Dazu mehr Kampfkraft an Zitadelle und Dinonestern. */
  volcanoPct: number;
}

const CAPS: Readonly<Record<keyof AllianceEconomyBonus, number>> = {
  woodStonePct: ALLIANCE_ECONOMY_BONUS_CAP_PCT,
  meatFurPct: ALLIANCE_ECONOMY_BONUS_CAP_PCT,
  trainingPct: ALLIANCE_ECONOMY_BONUS_CAP_PCT,
  healingPct: ALLIANCE_ECONOMY_BONUS_CAP_PCT,
  firewoodPct: 30,
  bedsPct: 50,
  powerPct: 20,
  volcanoPct: 30,
};

const build = (valueOf: (key: keyof AllianceEconomyBonus) => number): AllianceEconomyBonus =>
  Object.fromEntries((Object.keys(CAPS) as (keyof AllianceEconomyBonus)[]).map((key) => [key, valueOf(key)])) as unknown as AllianceEconomyBonus;

export const NO_ALLIANCE_BONUS: AllianceEconomyBonus = build(() => 0);

/** Begrenzt einen Bonus auf 0 bis zur Obergrenze seiner Art; alles Ungültige zählt als 0. */
function clampPct(key: keyof AllianceEconomyBonus, v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(CAPS[key], Math.round(n * 100) / 100);
}

/** Macht aus beliebigen (z. B. vom Browser gemeldeten) Werten einen gültigen, begrenzten Bonus. */
export function sanitizeAllianceBonus(raw: unknown): AllianceEconomyBonus {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return build((key) => clampPct(key, o[key]));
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
    firewoodPct: s.firewoodSavePct,
    bedsPct: s.infirmaryBedsBonusPct,
    powerPct: s.troopPowerBonusPct,
    volcanoPct: s.volcanoPowerBonusPct,
  });
}
