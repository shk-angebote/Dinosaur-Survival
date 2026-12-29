/**
 * Verbindung zum Spielserver, wie das Spiel sie sieht.
 * foreign = der Spielstand auf dem Gerät gehört zu einer anderen Anmeldung, elsewhere = das Dorf läuft an einer anderen Stelle.
 * banned = die Spielleitung hat das Konto gesperrt, reset = sie hat das Dorf zurückgesetzt.
 * In all diesen Fällen wird nichts gespeichert und nichts gemeldet, bis der Spieler sich entscheidet.
 */
export type ServerLink = 'connecting' | 'ok' | 'lost' | 'foreign' | 'elsewhere' | 'banned' | 'reset';

/** So lange darf der Server schweigen, bevor das Spiel sperrt (kurze Funklöcher auf dem Handy). */
export const LINK_LOST_AFTER_MS = 30_000;

/** Verloren erst nach mindestens zwei Fehlschlägen UND der Wartezeit seit dem ersten. */
export function isLinkLost(failures: number, firstFailureAtMs: number, nowMs: number): boolean {
  return failures >= 2 && nowMs - firstFailureAtMs >= LINK_LOST_AFTER_MS;
}
