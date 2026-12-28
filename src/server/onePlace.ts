/**
 * Ein Dorf läuft immer nur an einer Stelle. Jede geöffnete Spielseite hat eine eigene Kennung, und das Buch merkt sich,
 * welche zuletzt übernommen hat. Meldet eine andere (zweiter Tab, altes Handy) ihren alten Stand, würde der Abgleich
 * den Unterschied als Ausgabe buchen, und Belohnungen wären weg.
 */
import type { EconomyLedgerDTO } from '../shared/apiTypes.ts';

export const OTHER_PLACE_CODE = 'other_place';

/** Kennung der Spielseite aus der Anfrage, undefined ohne oder mit ungültiger Kennung (z. B. Bots, alte Seiten). */
export function pageIdOf(raw: unknown): string | undefined {
  return typeof raw === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(raw) ? raw : undefined;
}

/** Wird das Dorf inzwischen an einer anderen Stelle gespielt? Wer gerade übernimmt, ist nie „woanders“. */
export function isPlayedElsewhere(ledger: EconomyLedgerDTO | undefined, page: string | undefined, takeOver: boolean): boolean {
  return Boolean(!takeOver && page && ledger?.page && ledger.page !== page);
}
