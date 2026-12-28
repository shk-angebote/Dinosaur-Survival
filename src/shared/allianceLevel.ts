/**
 * Allianz-Level (Etappe 1: nur Regeln, noch nirgends angeschlossen).
 *
 * Die Allianz sammelt gemeinsam Allianz-Erfahrung (EP) durch Spenden, Forschung, Bauwerke und Siege.
 * Aus den EP ergibt sich das Level (1 bis 10). Höhere Level geben bewusst KLEINE Boni, damit die
 * Allianz-Forschung ihren Wert behält. Alle Zahlen stehen hier an einer Stelle und sind leicht änderbar.
 * Reine Funktionen: Eingaben bleiben unverändert. Server und Browser benutzen dieselben Regeln.
 */
import {
  ALLIANCE_WAREHOUSE_BASE_CAPACITY,
  computeAllianceTerritoryStats,
  type AllianceTerritoryStats,
} from './allianceConfig.ts';

export const ALLIANCE_MAX_LEVEL = 10;

/** Gesamt-EP, ab denen das jeweilige Level erreicht ist (Index 0 = Level 1). */
export const ALLIANCE_LEVEL_EP: readonly number[] = [0, 2_000, 6_000, 14_000, 28_000, 50_000, 80_000, 120_000, 175_000, 250_000];

/** Obergrenze der Gesamt-EP (Schutz vor Überläufen). */
export const ALLIANCE_EP_CAP = 10_000_000;

/** Woher EP kommen und wie viele je Einheit. `unitEp` mal Anzahl, höchstens `maxPerEvent` je Ereignis. */
export type AllianceEpSource = 'donation' | 'research' | 'structure' | 'boss' | 'volcano' | 'dodo';

export const ALLIANCE_EP_SOURCES: Record<AllianceEpSource, { unitEp: number; maxPerEvent: number }> = {
  /** Je Spende so viele EP wie Beitrags-XP (halbe Ressourcenmenge); eine Spende hat höchstens 50.000 Ressourcen. */
  donation: { unitEp: 1, maxPerEvent: 25_000 },
  /** Je erforschter Zielstufe einer Allianz-Forschung. */
  research: { unitEp: 200, maxPerEvent: 5_000 },
  /** Je fertig gebautem Allianz-Bauwerk (Hauptquartier, Totem). */
  structure: { unitEp: 1_500, maxPerEvent: 3_000 },
  /** Je gewonnener Boss-Rallye. */
  boss: { unitEp: 300, maxPerEvent: 1_000 },
  /** Je gewonnener Vulkan-Verteidigung oder -Eroberung. */
  volcano: { unitEp: 1_000, maxPerEvent: 3_000 },
  /** Je Dodo-Jagd, bei der die Allianz die Mindest-Schadenssumme erreicht. */
  dodo: { unitEp: 500, maxPerEvent: 500 },
};

const toCount = (n: unknown): number => {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v > 0 ? v : 0;
};

/** EP für ein Ereignis. Ungültige oder negative Mengen ergeben 0. */
export function epForEvent(source: AllianceEpSource, count: unknown): number {
  const def = ALLIANCE_EP_SOURCES[source];
  if (!def) return 0;
  return Math.min(def.maxPerEvent, toCount(count) * def.unitEp);
}

/** Neue Gesamt-EP nach einer Gutschrift. Nie unter 0 und nie über die Obergrenze. */
export function addAllianceEp(currentEp: unknown, gain: unknown): number {
  const cur = Math.min(ALLIANCE_EP_CAP, toCount(currentEp));
  return Math.min(ALLIANCE_EP_CAP, cur + toCount(gain));
}

export function allianceLevelForEp(ep: unknown): number {
  const total = toCount(ep);
  let level = 1;
  for (let i = 1; i < ALLIANCE_LEVEL_EP.length; i++) if (total >= ALLIANCE_LEVEL_EP[i]) level = i + 1;
  return level;
}

export interface AllianceLevelProgress {
  level: number;
  /** EP, die seit Beginn des aktuellen Levels gesammelt wurden. */
  epIntoLevel: number;
  /** EP, die das aktuelle Level insgesamt dauert (0 beim Höchstlevel). */
  epForLevel: number;
  /** Anteil 0..1 bis zum nächsten Level (1 beim Höchstlevel). */
  ratio: number;
  maxed: boolean;
}

export function allianceLevelProgress(ep: unknown): AllianceLevelProgress {
  const total = toCount(ep);
  const level = allianceLevelForEp(total);
  if (level >= ALLIANCE_MAX_LEVEL) return { level, epIntoLevel: total - ALLIANCE_LEVEL_EP[level - 1], epForLevel: 0, ratio: 1, maxed: true };
  const start = ALLIANCE_LEVEL_EP[level - 1];
  const span = ALLIANCE_LEVEL_EP[level] - start;
  return { level, epIntoLevel: total - start, epForLevel: span, ratio: (total - start) / span, maxed: false };
}

export interface AllianceLevelBonuses {
  /** Zusätzliche Mitglieder-Plätze. */
  memberSlots: number;
  /** Zusätzliche Lagerkapazität in Prozent der Basiskapazität. */
  warehouseCapacityPct: number;
  /** Zusätzliche Totems (zu den erforschten). */
  extraTotems: number;
  /** Stärkere Besatzungen in den Allianz-Bauwerken in Prozent. */
  defensePct: number;
  /** Kleine Boni für alle Mitglieder in Prozent (Holz/Stein, Fleisch/Fell, Truppenausbildung, Heilung). */
  memberBonusPct: number;
}

/** Boni eines Levels; Level 1 gibt nichts. */
export function allianceLevelBonuses(level: unknown): AllianceLevelBonuses {
  const lvl = Math.min(ALLIANCE_MAX_LEVEL, Math.max(1, toCount(level) || 1));
  const steps = lvl - 1;
  return {
    memberSlots: steps * 2, // Level 10: +18
    warehouseCapacityPct: steps * 5, // Level 10: +45 %
    extraTotems: Math.floor(steps / 3), // Level 4: +1, Level 7: +2, Level 10: +3
    defensePct: steps, // Level 10: +9 %
    memberBonusPct: steps, // Level 10: +9 %
  };
}

/** Legt die Level-Boni auf die aus der Forschung berechneten Allianz-Werte. Die Eingabe bleibt unverändert. */
export function applyAllianceLevel(stats: AllianceTerritoryStats, level: unknown, warehouseBaseCapacity: number): AllianceTerritoryStats {
  const b = allianceLevelBonuses(level);
  return {
    ...stats,
    memberLimit: stats.memberLimit + b.memberSlots,
    warehouseCapacity: stats.warehouseCapacity + Math.floor((warehouseBaseCapacity * b.warehouseCapacityPct) / 100),
    maxTotems: stats.totemUnlocked ? stats.maxTotems + b.extraTotems : stats.maxTotems,
    defenseBonusPct: stats.defenseBonusPct + b.defensePct,
    woodStoneBonusPct: stats.woodStoneBonusPct + b.memberBonusPct,
    meatFurBonusPct: stats.meatFurBonusPct + b.memberBonusPct,
    trainingBonusPct: stats.trainingBonusPct + b.memberBonusPct,
    healingBonusPct: stats.healingBonusPct + b.memberBonusPct,
  };
}

/**
 * Die endgültigen Allianz-Werte: Forschung plus Level-Boni. Einzige Stelle, die Server und Browser
 * für Mitglieder-Limit, Lager-Obergrenze und Totem-Limit benutzen.
 */
export function computeAllianceStatsWithLevel(
  skills: Parameters<typeof computeAllianceTerritoryStats>[0],
  ep: unknown
): AllianceTerritoryStats {
  return applyAllianceLevel(computeAllianceTerritoryStats(skills), allianceLevelForEp(ep), ALLIANCE_WAREHOUSE_BASE_CAPACITY);
}

/**
 * Start-EP für schon bestehende Allianzen, damit sie nicht bei Null anfangen.
 * Aus den bisherigen Spenden (Ressourcen), den erforschten Stufen und den Mitgliedern.
 * Höchstens knapp unter Level 6, damit hohe Level erst durch echte Aktivität entstehen.
 */
export function startEpForExistingAlliance(input: { totalDonated: unknown; totalSkillLevels: unknown; memberCount: unknown }): number {
  const fromDonations = Math.floor(toCount(input.totalDonated) * 0.9); // ein Paket (z. B. 40 Fleisch) gibt etwa 30 bis 45 XP
  const fromResearch = toCount(input.totalSkillLevels) * 200;
  const fromMembers = toCount(input.memberCount) * 50;
  return Math.min(ALLIANCE_LEVEL_EP[5] - 1, fromDonations + fromResearch + fromMembers);
}
