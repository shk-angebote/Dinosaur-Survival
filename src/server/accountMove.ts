/**
 * Ein Gast meldet sich mit Google an: Was passiert mit seinem Dorf, wenn das Google-Konto vielleicht schon eines hat?
 * Verloren gehen darf nur ein Dorf, das gerade erst angefangen wurde. Zwei richtige Dörfer bleiben getrennt.
 */

/** none = kein Dorf, started = gerade erst angefangen, played = ein richtiges Dorf. */
export type AccountSize = 'none' | 'started' | 'played';

/**
 * transfer = das Gast-Dorf zieht ins Google-Konto um, replace = ebenso, das angefangene Google-Dorf fällt dafür weg,
 * remove = das angefangene Gast-Dorf fällt weg, keep = beide bleiben, das Gast-Dorf gibt es nach dem Abmelden wieder.
 */
export type AccountMove = 'transfer' | 'replace' | 'remove' | 'keep';

/** Bis unter dieser Signalfeuer-Stufe gilt ein Dorf ohne Allianz, Einkäufe und zweiten Charakter als gerade erst angefangen. */
export const PLAYED_FROM_BONFIRE = 3;

export function decideAccountMove(guest: AccountSize, google: AccountSize): AccountMove {
  if (google === 'none') return 'transfer';
  if (guest !== 'played') return 'remove';
  return google === 'played' ? 'keep' : 'replace';
}
