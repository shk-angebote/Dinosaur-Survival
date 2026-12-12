/**
 * Boss-Dinos auf der Weltkarte: nur per Allianz-Rallye angreifbar.
 * HIER ANPASSEN: Freischaltung nach Serveralter (Tage), Anzahl je Typ und Wartezeit bis zum Neu-Erscheinen.
 * Werte eines Typs (Stärke, Beute) stehen in rallyEngine.ts (WORLD_RALLY_TARGETS).
 */
import { WORLD_RALLY_TARGETS, type RallyTargetDTO } from './rallyEngine.ts';

export const BOSS_SCHEDULE: Array<{ typeId: string; unlockDay: number; count: number }> = [
  { typeId: 'boss_alpha_raptor', unlockDay: 14, count: 3 },
  { typeId: 'boss_obsidian_stego', unlockDay: 14, count: 3 },
  { typeId: 'boss_magma_ankylo', unlockDay: 28, count: 2 },
  { typeId: 'titan_spino_caldera', unlockDay: 42, count: 2 },
  { typeId: 'titan_ash_rex', unlockDay: 56, count: 1 },
];

export const BOSS_RESPAWN_MS = 30 * 60_000;
const DAY_MS = 86_400_000;

/** Alle Plätze, die bei diesem Serveralter freigeschaltet sind. */
export function bossSlots(ageMs: number, unlockAll = false): Array<{ id: string; typeId: string }> {
  return BOSS_SCHEDULE.filter((s) => unlockAll || ageMs >= s.unlockDay * DAY_MS).flatMap((s) =>
    Array.from({ length: s.count }, (_, i) => ({ id: `${s.typeId}_${i + 1}`, typeId: s.typeId }))
  );
}

export function nextBossUnlockAt(startedAt: number, nowMs: number): number | null {
  const later = BOSS_SCHEDULE.map((s) => startedAt + s.unlockDay * DAY_MS).filter((t) => t > nowMs);
  return later.length > 0 ? Math.min(...later) : null;
}

/** Rally-Ziel zu einem Boss auf der Karte (Werte vom Typ, Ort vom Boss). Server und Browser benutzen dasselbe. */
export function bossTarget(boss: { id: string; typeId: string; xPct: number; yPct: number }): RallyTargetDTO | null {
  const base = WORLD_RALLY_TARGETS.find((t) => t.targetId === boss.typeId);
  if (!base) return null;
  return {
    ...base,
    targetId: boss.id,
    x: Math.round((boss.xPct / 100) * 1200),
    y: Math.round((boss.yPct / 100) * 1200),
    hpCurrent: base.hpMax,
    rewardResources: { ...base.rewardResources },
  };
}
