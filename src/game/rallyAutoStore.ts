/** Autobeitritt im Browser: Stand vom Server für das Einstellfenster (RallyAutoModal.tsx). Beitreten tut nur der Server. */
import { RALLY_AUTO_MAX_SQUADS, sanitizeRallyAuto, type RallyAutoDTO } from '../shared/rallyAuto';
import { stableCommand } from './companionStore';

export const RALLY_AUTO_EVENT = 'ashvale:rallyauto';

interface Source {
  rallyAuto?: unknown;
  /** Marschplätze nach Signalfeuer. */
  slots: number;
}
let source: () => Source | null | undefined = () => null;
export function connectRallyAuto(read: typeof source): void {
  source = read;
}
export const rallyAutoChanged = (): void => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(RALLY_AUTO_EVENT));
};

export function rallyAutoView(): { settings: RallyAutoDTO; slots: number } {
  const s = source();
  const slots = Math.min(RALLY_AUTO_MAX_SQUADS, Math.max(1, s?.slots ?? 1));
  const settings = sanitizeRallyAuto(s?.rallyAuto);
  return { settings: { ...settings, maxSquads: Math.min(slots, settings.maxSquads) }, slots };
}

export const sendRallyAuto = (on: boolean, settings: RallyAutoDTO) => stableCommand({ type: 'rally_auto', rallyAuto: { ...settings, on } });
