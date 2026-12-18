/**
 * Vulkanasche: Rohstoff der Schamanenforschung (liegt als Gegenstand im Rucksack).
 * Gibt es nur durch Expeditionen und das Auto-Idle der Erkundung. Einzige Quelle für Browser und Server.
 * HIER ANPASSEN: alle Mengen.
 */
export const ASH_ITEM = 'volcanicAsh';

/** Kosten je Forschungsstufe 1 bis 5 und für eine große Forschung. */
export const ASH_LEVEL_COSTS = [0, 5, 15, 40, 80];
export const ASH_GREAT_COST = 300;

/** Je Expedition: sichere Menge oder Chance auf 1. */
const EXPEDITION_ASH: Record<string, { amount: number; chance: number }> = {
  raptor_nest: { amount: 1, chance: 0.15 },
  mammoth_grave: { amount: 1, chance: 0.5 },
  obsidian_crater: { amount: 2, chance: 1 },
};
export const ASH_EXPEDITION_DAILY_CAP = 15;

/** Auto-Idle je Stunde: Sockel plus Zuwachs je besiegter Stufe (Stufe 120: rund 1; darüber bleibt es dabei, damit die Asche knapp bleibt). */
const IDLE_ASH_BASE = 0.3;
const IDLE_ASH_PER_STAGE = 0.006;

export const idleAshPerHour = (highestCleared: number): number =>
  highestCleared > 0 ? Math.round((IDLE_ASH_BASE + Math.min(120, highestCleared) * IDLE_ASH_PER_STAGE) * 1000) / 1000 : 0;

export function expeditionAsh(expeditionId: string, rnd: () => number): number {
  const rule = EXPEDITION_ASH[expeditionId];
  return rule && rnd() < rule.chance ? rule.amount : 0;
}

/** Erwartete Menge für die Anzeige: "2", "50 % Chance auf 1" oder nichts. */
export function expeditionAshHint(expeditionId: string): { amount: number; chancePct: number } | null {
  const rule = EXPEDITION_ASH[expeditionId];
  return rule ? { amount: rule.amount, chancePct: Math.round(rule.chance * 100) } : null;
}

export interface AshDaily { day: number; count: number }

/** Tageslimit für Asche aus Expeditionen (Tag nach Serverzeit, UTC). */
export function grantExpeditionAsh(daily: AshDaily | undefined, amount: number, nowMs: number): { granted: number; daily: AshDaily } {
  const day = Math.floor(nowMs / 86_400_000);
  const count = daily?.day === day ? Math.max(0, daily.count) : 0;
  const granted = Math.max(0, Math.min(Math.floor(amount) || 0, ASH_EXPEDITION_DAILY_CAP - count));
  return { granted, daily: { day, count: count + granted } };
}
