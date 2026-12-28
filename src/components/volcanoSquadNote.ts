import type { VolcanoMobilizationSnapshot } from '../game/gameRuntime';

/** Textschlüssel des Hinweises, wenn sich niemand zuteilen lässt. Ohne Soldaten hilft Ausbilden, sonst nur Warten auf die Heimkehr. */
export function emptySquadNoteKey(mob: Pick<VolcanoMobilizationSnapshot, 'totalTroops' | 'availableTotal' | 'assignedTotal'>): string | null {
  if (mob.availableTotal > 0 || mob.assignedTotal > 0) return null;
  const owned = mob.totalTroops.slinger + mob.totalTroops.clubman + mob.totalTroops.dinorider;
  return owned > 0 ? 'ev.mob.allAwayNote' : 'ev.mob.noSoldiersNote';
}
