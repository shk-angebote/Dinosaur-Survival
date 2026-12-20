/**
 * Merkt sich die zuletzt gespielte Welt, damit das Spiel beim Start wieder dort öffnet
 * (sonst landet man mit der Hauptadresse immer in Welt 1).
 *
 * - Gemerkt wird der Pfad der Welt: '' = Welt 1, '/w/2' = Welt 2. Gespeichert unter einem geräteweiten Schlüssel (nicht je Charakter).
 * - Beim Start auf der Hauptadresse (Welt 1) wird einmal in die gemerkte Welt weitergeleitet.
 * - Notausgang: Die Adresse mit `?welt=1` bleibt in Welt 1 und merkt sich Welt 1 (falls eine Welt nicht erreichbar ist).
 */
export const LAST_WORLD_KEY = 'ashvale.lastWorld';
const REDIRECTED_KEY = 'ashvale.lastWorldRedirected';

/** Pfad der Welt, in der die Seite gerade läuft ('' = Welt 1). */
export function worldPathFromLocation(pathname: string): string {
  const m = /^\/w\/([a-z0-9_-]{1,24})(\/|$)/.exec(pathname);
  return m ? `/w/${m[1]}` : '';
}

/** Vereinheitlicht einen Pfad aus der Welt-Liste ('/' → ''); null, wenn er nicht sicher ist. */
export function normalizeWorldPath(p: unknown): string | null {
  if (typeof p !== 'string') return null;
  if (p === '' || p === '/') return '';
  const m = /^\/w\/([a-z0-9_-]{1,24})\/?$/.exec(p);
  return m ? `/w/${m[1]}` : null;
}

export function startRedirectTarget(o: { pathname: string; search: string; stored: string | null; alreadyRedirected: boolean }): string | null {
  if (o.alreadyRedirected || /(^|[?&])welt=1(&|$)/.test(o.search)) return null;
  if (worldPathFromLocation(o.pathname) !== '') return null; // nur von der Hauptadresse aus
  const target = normalizeWorldPath(o.stored);
  return target ? `${target}/` : null;
}

export function rememberWorld(path: string | null): void {
  if (path === null) return;
  try {
    window.localStorage.setItem(LAST_WORLD_KEY, path);
  } catch {
    /* Speicher gesperrt: dann wird eben nichts gemerkt */
  }
}

/** Beim Start aufrufen. Gibt true zurück, wenn weitergeleitet wird (dann nichts weiter starten). */
export function redirectToLastWorld(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const loc = window.location;
    if (/(^|[?&])welt=1(&|$)/.test(loc.search)) rememberWorld('');
    const target = startRedirectTarget({
      pathname: loc.pathname,
      search: loc.search,
      stored: window.localStorage.getItem(LAST_WORLD_KEY),
      alreadyRedirected: window.sessionStorage.getItem(REDIRECTED_KEY) === '1',
    });
    if (target) {
      window.sessionStorage.setItem(REDIRECTED_KEY, '1');
      loc.replace(`${loc.origin}${target}${loc.hash}`);
      return true;
    }
    rememberWorld(worldPathFromLocation(loc.pathname));
  } catch {
    /* Ohne Speicher einfach normal starten */
  }
  return false;
}
