/**
 * Einheitliche Spieluhr.
 *
 * Alle Zeitberechnungen im Spiel (Bauzeiten, Produktion, Offline-Fortschritt, Märsche, Countdowns)
 * sollen `gameNow()` statt `Date.now()` verwenden. `gameNow()` ist die Uhrzeit des Spielservers.
 * Dadurch bringt es nichts mehr, die Uhr des Geräts umzustellen.
 *
 * Wichtig (erste Stufe, Aufgabe 7):
 * - Das gilt, solange der Server beim Start erreichbar ist. Ist er es nicht, rechnet das Spiel mit der
 *   Geräteuhr weiter (Offset 0), damit es nicht blockiert.
 * - Das ist noch keine vollständige Manipulationssicherheit. Wer den lokalen Spielstand direkt im Browser
 *   bearbeitet, kann weiterhin schummeln. Das wird erst mit der serverseitigen Wirtschaft (Aufgabe 9) behoben.
 */

import { resolveApiUrl } from '../services/gameApiClient';

/** Kleine Abweichungen (Netzwerk-Schwankungen) werden ignoriert, damit die Uhr nicht "wackelt". */
const IGNORE_JITTER_MS = 1500;

let offsetMs = 0;
let synced = false;

/** Aktuelle Spielzeit in Millisekunden (Serverzeit, sonst Geräteuhr). */
export function gameNow(): number {
  return Date.now() + offsetMs;
}

export function isGameClockSynced(): boolean {
  return synced;
}

export function getGameClockOffsetMs(): number {
  return offsetMs;
}

/**
 * Berechnet den Unterschied zwischen Server- und Geräteuhr.
 * Die Serverzeit gilt für den Mittelpunkt der Anfrage (gleicht die Übertragungsdauer aus).
 */
export function computeOffsetMs(
  serverTimeMs: number,
  requestStartMs: number,
  requestEndMs: number
): number {
  return Math.round(serverTimeMs - (requestStartMs + requestEndMs) / 2);
}

export function applyClockOffset(newOffsetMs: number): void {
  if (!Number.isFinite(newOffsetMs)) return;
  if (!synced || Math.abs(newOffsetMs - offsetMs) >= IGNORE_JITTER_MS) {
    offsetMs = newOffsetMs;
  }
  synced = true;
}

/** Nur für Tests. */
export function resetGameClockForTests(): void {
  offsetMs = 0;
  synced = false;
}

/** Holt die Serverzeit. Gibt true zurück, wenn die Uhr abgeglichen wurde. Wirft nie einen Fehler. */
export async function syncGameClock(timeoutMs = 1500): Promise<boolean> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const start = Date.now();
    const res = await fetch(resolveApiUrl('/api/v1/time'), {
      cache: 'no-store',
      signal: controller.signal,
    });
    const end = Date.now();
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !contentType.includes('application/json')) return false;
    const data = (await res.json()) as { ok?: boolean; serverTimeMs?: unknown };
    const serverTimeMs = Number(data?.serverTimeMs);
    if (!data?.ok || !Number.isFinite(serverTimeMs) || serverTimeMs <= 0) return false;
    applyClockOffset(computeOffsetMs(serverTimeMs, start, end));
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Gleicht die Uhr regelmäßig und beim Zurückkehren in den Tab neu ab. Gibt eine Stopp-Funktion zurück. */
export function startGameClockResync(intervalMs = 5 * 60 * 1000): () => void {
  if (typeof window === 'undefined') return () => {};
  const run = () => {
    void syncGameClock(4000);
  };
  const id = window.setInterval(run, intervalMs);
  const onVisible = () => {
    if (document.visibilityState === 'visible') run();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    window.clearInterval(id);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
