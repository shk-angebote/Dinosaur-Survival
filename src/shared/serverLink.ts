/**
 * Verbindung zum Spielserver, wie das Spiel sie sieht.
 * foreign = der Spielstand auf dem Gerät gehört zu einer anderen Anmeldung, elsewhere = das Dorf läuft an einer anderen Stelle.
 * In beiden Fällen wird nichts gespeichert und nichts gemeldet, bis der Spieler sich entscheidet.
 */
export type ServerLink = 'connecting' | 'ok' | 'lost' | 'foreign' | 'elsewhere';
