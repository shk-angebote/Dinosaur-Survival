/**
 * Hält das Neuzeichnen kurz an, solange ein Finger oder die Maustaste gedrückt ist.
 * Das Spiel zeichnet Kartenschilder und Fenster jede Sekunde neu. Passierte das zwischen „Finger drauf“ und „Finger weg“,
 * gab es den angetippten Knopf nicht mehr, und der Browser ließ den Klick aus: Der Tipp ging verloren.
 */

/** So lange nimmt das Zeichnen höchstens Rücksicht, falls ein Finger liegen bleibt. */
const PRESS_MS = 1200;
/** Auf dem Handy kommt der Klick etwas später als „Finger weg“. */
const CLICK_MS = 80;

/** Ab dieser Bewegung (Pixel) ist es Ziehen statt Tippen. Finger wackeln mehr als eine Maus. */
export const isDrag = (dx: number, dy: number, pointerType: string): boolean => Math.hypot(dx, dy) > (pointerType === 'mouse' ? 6 : 10);

export interface TapGuard {
  /** true: Es wird gerade getippt. `again` läuft dann nach dem Klick, je Schlüssel nur einmal. */
  hold(key: string, again: () => void): boolean;
  /** Der Tipp ist schon ausgewertet (z. B. auf ein 3D-Modell): ab jetzt wieder sofort zeichnen. */
  done(): void;
}

export function createTapGuard(
  page: EventTarget,
  now: () => number = () => performance.now(),
  later: (run: () => void, ms: number) => void = (run, ms) => setTimeout(run, ms)
): TapGuard {
  const waiting = new Map<string, () => void>();
  let state: 'free' | 'pressed' | 'released' = 'free';
  let since = 0;
  const busy = () => state !== 'free' && now() - since < (state === 'pressed' ? PRESS_MS : CLICK_MS);
  const set = (next: typeof state) => {
    state = next;
    since = now();
  };
  const catchUp = () => {
    if (state === 'pressed' && busy()) return; // inzwischen schon wieder gedrückt, das nächste Loslassen holt es nach
    state = 'free';
    const runs = [...waiting.values()];
    waiting.clear();
    runs.forEach((run) => run());
  };
  const release = () => {
    if (state !== 'pressed') return;
    set('released');
    later(catchUp, CLICK_MS);
  };
  page.addEventListener('pointerdown', () => set('pressed'), true);
  page.addEventListener('pointerup', release, true);
  page.addEventListener('pointercancel', release, true);
  page.addEventListener('click', () => set('free'), true);
  return {
    hold(key, again) {
      if (busy()) {
        waiting.set(key, again);
        return true;
      }
      waiting.delete(key);
      return false;
    },
    done: () => set('free'),
  };
}
