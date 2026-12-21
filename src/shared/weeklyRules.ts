/**
 * Wochenziele: Der Server zählt Tätigkeiten mit (Jagd, Sammeln, Bau, Ausbilden, Expedition, Rallye).
 * Eine Woche läuft von Montag 00:00 bis Sonntag 24:00 Weltzeit (UTC). Danach beginnen die Zähler bei null.
 * Alle Zahlen stehen hier und lassen sich an einer Stelle anpassen.
 */

export interface WeeklyGoalRule {
  id: 'hunts' | 'gathers' | 'builds' | 'troops' | 'expeditions' | 'rallies';
  /** Deutscher Anzeigetext (wird im Browser übersetzt). */
  text: string;
  target: number;
}

export const WEEKLY_GOALS: WeeklyGoalRule[] = [
  { id: 'hunts', text: 'Dino-Jagden gewinnen', target: 20 },
  { id: 'gathers', text: 'Sammelaufträge abschließen', target: 15 },
  { id: 'builds', text: 'Gebäude-Verbesserungen starten', target: 5 },
  { id: 'troops', text: 'Soldaten ausbilden', target: 200 },
  { id: 'expeditions', text: 'Expeditionen abschließen', target: 5 },
  { id: 'rallies', text: 'Rallyes starten oder ihnen beitreten', target: 3 },
];

const WEEKLY_IDS = new Set<string>(WEEKLY_GOALS.map((g) => g.id));
const WEEK_MS = 7 * 86_400_000;
/** Der 5.1.1970 war ein Montag: ab da zählen die Wochen. */
const FIRST_MONDAY_MS = 4 * 86_400_000;
const MAX_COUNT = 1_000_000;

export interface WeeklyState {
  week: number;
  counts: Record<string, number>;
}

export interface WeeklyGoalView {
  id: string;
  text: string;
  target: number;
  progress: number;
  done: boolean;
}

export interface WeeklyView {
  week: number;
  endsAt: number;
  goals: WeeklyGoalView[];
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
  const counts = prev && prev.week === week ? { ...prev.counts } : {};
  const n = Math.floor(Number(amount));
  if (WEEKLY_IDS.has(goalId) && Number.isFinite(n) && n > 0) {
    counts[goalId] = Math.min(MAX_COUNT, (counts[goalId] || 0) + n);
  }
  return { week, counts };
}

export function weeklyView(state: WeeklyState | undefined, nowMs: number): WeeklyView {
  const week = weekIndex(nowMs);
  const counts = state && state.week === week ? state.counts : {};
  const goals = WEEKLY_GOALS.map((g) => {
    const raw = Math.max(0, Math.floor(Number(counts[g.id]) || 0));
    const progress = Math.min(g.target, raw);
    return { id: g.id, text: g.text, target: g.target, progress, done: progress >= g.target };
  });
  return { week, endsAt: weekEndsAt(week), goals, points: goals.filter((g) => g.done).length };
}
