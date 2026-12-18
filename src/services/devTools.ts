/**
 * Entwickler-Werkzeuge (z. B. das Fenster „Welt & Cloud-Speicher“) sind für normale Spieler nicht sichtbar.
 * Sichtbar nur: im Entwicklungsmodus (`npm run dev`) oder wenn man die Seite einmal mit `?dev=1` öffnet
 * (merkt sich der Browser, `?dev=0` schaltet es wieder aus). Das ist nur eine Ansichtssache, der Server prüft jede Aktion selbst.
 */
const KEY = 'ashvale.devTools';

export function devToolsEnabled(): boolean {
  try {
    if (typeof window !== 'undefined') {
      const flag = new URLSearchParams(window.location.search).get('dev');
      if (flag === '1') window.localStorage.setItem(KEY, '1');
      if (flag === '0') window.localStorage.removeItem(KEY);
      if (window.localStorage.getItem(KEY) === '1') return true;
    }
  } catch {
    /* Speicher gesperrt: dann bleibt es aus */
  }
  return typeof import.meta !== 'undefined' && Boolean(import.meta.env?.DEV);
}
