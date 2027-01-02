/**
 * Wochenziele: Der Server zählt Tätigkeiten mit (Jagd, Sammeln, Bau, Ausbilden, Expedition, Rallye).
 * Eine Woche läuft von Montag 00:00 bis Sonntag 24:00 Weltzeit (UTC). Danach beginnen die Zähler bei null.
 * Alle Zahlen stehen hier und lassen sich an einer Stelle anpassen.
 */

import { speedupInTurn } from './playDrops.ts';

export interface WeeklyGoalRule {
  id: 'hunts' | 'gathers' | 'builds' | 'troops' | 'expeditions' | 'rallies';
  /** Deutscher Anzeigetext (wird im Browser übersetzt). */
  text: string;
  target: number;
}

export const WEEKLY_GOALS: WeeklyGoalRule[] = [
  { id: 'hunts', text: 'Dino-Jagden gewinnen', target: 20 },
  { id: 'gathers', text: 'Sammelaufträge abschließen', target: 15 },
  { id: 'builds', text: 'Gebäude-Verbesserungen starten', target: 3 },
  { id: 'troops', text: 'Soldaten ausbilden', target: 200 },
  { id: 'expeditions', text: 'Expeditionen abschließen', target: 5 },
  { id: 'rallies', text: 'Rallyes starten oder beitreten (nur mit Allianz)', target: 3 },
];

const WEEKLY_IDS = new Set<string>(WEEKLY_GOALS.map((g) => g.id));
const WEEK_MS = 7 * 86_400_000;
/** Der 5.1.1970 war ein Montag: ab da zählen die Wochen. */
const FIRST_MONDAY_MS = 4 * 86_400_000;
const MAX_COUNT = 1_000_000;

export interface WeeklyState {
  week: number;
  counts: Record<string, number>;
  /** Bereits abgeholte Belohnungsstufen dieser Woche (Index in WEEKLY_TIERS). */
  claimed?: number[];
}

export type WeeklyResources = { meat: number; wood: number; stone: number; fur: number };

export interface WeeklyTierRule {
  /** Benötigte Punkte (erledigte Ziele). */
  points: number;
  /** Rohstoffe: so viele Minuten der eigenen Stundenproduktion ... */
  minutes: number;
  /** ... mindestens aber so viel je Rohstoff. */
  minEach: number;
  sapphires: number;
  goldenBones: number;
  items: Record<string, number>;
  /** Dazu ein 8-Stunden-Beschleuniger, dessen Sorte jede Woche wechselt. */
  weeklySpeedup?: boolean;
}

/** Belohnungsstufen (Zahlen nach Prüfung durch den Wirtschafts-Designer, 21.12.2026). */
export const WEEKLY_TIERS: WeeklyTierRule[] = [
  { points: 2, minutes: 30, minEach: 1500, sapphires: 0, goldenBones: 0, items: { vipToken100: 1, march_boost_25: 1 } },
  { points: 4, minutes: 60, minEach: 3000, sapphires: 20, goldenBones: 0, items: { teleportItem: 1, recallHorn: 1 }, weeklySpeedup: true },
  { points: 6, minutes: 120, minEach: 5000, sapphires: 40, goldenBones: 2, items: { vipToken500: 1, march_boost_50: 1 } },
];

/** Obergrenze je Rohstoff, falls die Produktion ungewöhnlich hoch ist. */
const MAX_REWARD_PER_RESOURCE = 200_000;

export interface WeeklyReward {
  resources: WeeklyResources;
  sapphires: number;
  items: Record<string, number>;
}

/** Belohnung einer Stufe, berechnet aus der Stundenproduktion. Ungültige Stufe: null. */
export function weeklyReward(tierIndex: number, hourly: WeeklyResources, week: number): WeeklyReward | null {
  if (!Number.isInteger(tierIndex) || tierIndex < 0 || tierIndex >= WEEKLY_TIERS.length) return null;
  const tier = WEEKLY_TIERS[tierIndex];
  const one = (perHour: number): number => {
    const h = Number.isFinite(perHour) && perHour > 0 ? perHour : 0;
    return Math.min(MAX_REWARD_PER_RESOURCE, Math.max(tier.minEach, Math.round((h * tier.minutes) / 60)));
  };
  return {
    resources: { meat: one(hourly.meat), wood: one(hourly.wood), stone: one(hourly.stone), fur: one(hourly.fur) },
    sapphires: tier.sapphires,
    items: {
      ...(tier.goldenBones > 0 ? { goldenBones: tier.goldenBones } : {}),
      ...tier.items,
      ...(tier.weeklySpeedup ? { [speedupInTurn(week, '8h')]: 1 } : {}),
    },
  };
}

export interface WeeklyGoalView {
  id: string;
  text: string;
  target: number;
  progress: number;
  done: boolean;
}

export interface WeeklyTierView {
  index: number;
  points: number;
  unlocked: boolean;
  claimed: boolean;
  reward: WeeklyReward;
}

export interface WeeklyView {
  week: number;
  endsAt: number;
  goals: WeeklyGoalView[];
  tiers: WeeklyTierView[];
  /** Anzahl erledigter Ziele. */
  points: number;
}

export function weekIndex(nowMs: number): number {
  return Math.floor((nowMs - FIRST_MONDAY_MS) / WEEK_MS);
}

/** Ende (Montag 00:00 UTC) der angegebenen Woche. */
export function weekEndsAt(week: number): number {
  return FIRST_MONDAY_MS + (week + 1) * WEEK_MS;
}

/** Zählt eine Tätigkeit hoch. Gehört der alte Stand zu einer früheren Woche, beginnt er neu. */
export function weeklyBump(prev: WeeklyState | undefined, goalId: string, amount: number, nowMs: number): WeeklyState {
  const week = weekIndex(nowMs);
  const same = prev && prev.week === week ? prev : undefined;
  const counts = same ? { ...same.counts } : {};
  const n = Math.floor(Number(amount));
  if (WEEKLY_IDS.has(goalId) && Number.isFinite(n) && n > 0) {
    counts[goalId] = Math.min(MAX_COUNT, (counts[goalId] || 0) + n);
  }
  return same?.claimed?.length ? { week, counts, claimed: [...same.claimed] } : { week, counts };
}

/** Holt eine Belohnungsstufe ab: genug Punkte, noch nicht abgeholt, nur in der laufenden Woche. */
export function weeklyClaim(
  prev: WeeklyState | undefined,
  tierIndex: number,
  nowMs: number
): { ok: true; state: WeeklyState } | { ok: false; code: string } {
  if (!Number.isInteger(tierIndex) || tierIndex < 0 || tierIndex >= WEEKLY_TIERS.length) return { ok: false, code: 'invalid_tier' };
  const view = weeklyView(prev, nowMs);
  if (view.points < WEEKLY_TIERS[tierIndex].points) return { ok: false, code: 'not_enough_points' };
  const base = weeklyBump(prev, '', 0, nowMs);
  if (base.claimed?.includes(tierIndex)) return { ok: false, code: 'already_claimed' };
  return { ok: true, state: { ...base, claimed: [...(base.claimed ?? []), tierIndex].sort((a, b) => a - b) } };
}

const NO_PRODUCTION: WeeklyResources = { meat: 0, wood: 0, stone: 0, fur: 0 };

export function weeklyView(state: WeeklyState | undefined, nowMs: number, hourly: WeeklyResources = NO_PRODUCTION): WeeklyView {
  const week = weekIndex(nowMs);
  const counts = state && state.week === week ? state.counts : {};
  const goals = WEEKLY_GOALS.map((g) => {
    const raw = Math.max(0, Math.floor(Number(counts[g.id]) || 0));
    const progress = Math.min(g.target, raw);
    return { id: g.id, text: g.text, target: g.target, progress, done: progress >= g.target };
  });
  const points = goals.filter((g) => g.done).length;
  const claimed = state && state.week === week ? state.claimed ?? [] : [];
  const tiers = WEEKLY_TIERS.map((t, index) => ({
    index,
    points: t.points,
    unlocked: points >= t.points,
    claimed: claimed.includes(index),
    reward: weeklyReward(index, hourly, week)!,
  }));
  return { week, endsAt: weekEndsAt(week), goals, tiers, points };
}
