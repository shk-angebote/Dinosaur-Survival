/**
 * Zeitplan der Vulkanschlacht (Entscheidung des Auftraggebers, 13.12.2026):
 * erstmals am ersten Samstag 12:00 Uhr Weltzeit (UTC), an dem der Server 8 Wochen alt ist,
 * danach alle 4 Wochen. HIER ANPASSEN.
 */
export const VOLCANO_FIRST_BATTLE_AFTER_DAYS = 56;
export const VOLCANO_BATTLE_WEEKDAY = 6; // Samstag (UTC)
export const VOLCANO_BATTLE_HOUR_UTC = 12;
export const VOLCANO_CYCLE_INTERVAL_MS = 28 * 24 * 60 * 60 * 1000;
export const VOLCANO_BATTLE_DURATION_MS = 6 * 60 * 60 * 1000;

const DAY_MS = 86_400_000;

export function firstVolcanoBattleAt(serverStartedAt: number): number {
  const earliest = serverStartedAt + VOLCANO_FIRST_BATTLE_AFTER_DAYS * DAY_MS;
  const d = new Date(earliest);
  let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), VOLCANO_BATTLE_HOUR_UTC);
  while (t < earliest || new Date(t).getUTCDay() !== VOLCANO_BATTLE_WEEKDAY) t += DAY_MS;
  return t;
}

export interface VolcanoWindow {
  /** 0 = vor der ersten Schlacht. */
  cycleNumber: number;
  phase: 'battle' | 'peace';
  cycleStartedAt: number;
  battleEndsAt: number;
  nextBattleStartAt: number;
}

export function volcanoWindow(serverStartedAt: number, nowMs: number): VolcanoWindow {
  const first = firstVolcanoBattleAt(serverStartedAt);
  if (nowMs < first) return { cycleNumber: 0, phase: 'peace', cycleStartedAt: serverStartedAt, battleEndsAt: serverStartedAt, nextBattleStartAt: first };
  const index = Math.floor((nowMs - first) / VOLCANO_CYCLE_INTERVAL_MS);
  const start = first + index * VOLCANO_CYCLE_INTERVAL_MS;
  const end = start + VOLCANO_BATTLE_DURATION_MS;
  return { cycleNumber: index + 1, phase: nowMs < end ? 'battle' : 'peace', cycleStartedAt: start, battleEndsAt: end, nextBattleStartAt: start + VOLCANO_CYCLE_INTERVAL_MS };
}

/** Nur zum Testen (VOLCANO_BATTLE_MINUTES): eine kurze Schlacht ab Serverstart, danach Frieden. */
export function testVolcanoWindow(testStartedAt: number, minutes: number, nowMs: number): VolcanoWindow {
  const end = testStartedAt + minutes * 60_000;
  return { cycleNumber: 1, phase: nowMs < end ? 'battle' : 'peace', cycleStartedAt: testStartedAt, battleEndsAt: end, nextBattleStartAt: testStartedAt + VOLCANO_CYCLE_INTERVAL_MS };
}
