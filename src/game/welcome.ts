/** Die Willkommenskarten für einen neuen Stamm: einmal je Gerät. Die anderen Fenster beim Start warten darauf (openStartWindows). */
const SEEN_KEY = 'ashvale_welcome_seen_v1';

/** Zählt auch dann, wenn der Browser nichts speichern darf. */
let finished = false;

const wasSeen = (): boolean => {
  try {
    return finished || localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return finished;
  }
};

/** Neuer Stamm ohne Signalfeuer, der die Karten noch nicht gelesen hat. */
export const isWelcomeDue = (bonfireLevel: number): boolean => bonfireLevel === 0 && !wasSeen();

export function finishWelcome(): void {
  finished = true;
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* ohne Speicher gilt es bis zum Neuladen */
  }
}
