/**
 * Charaktere pro Welt (18.12.2026): Ein Konto darf in jeder Welt zwei voneinander unabhängige Charaktere haben.
 * Jeder Charakter hat eigene Siedlung, eigenes Wirtschaftsbuch, eigene Allianz und eigenen Namen.
 *
 * Technik: Der Server arbeitet überall mit einer Spieler-Kennung (`uid`). Charakter 1 behält die Konto-Kennung
 * (bestehende Spielstände bleiben unverändert), Charakter 2 bekommt `<Konto>_c2`. Gast-Kennungen enden immer auf
 * 12 Hex-Zeichen und Firebase-Kennungen enthalten keinen Unterstrich, deshalb kann das Suffix nicht aus Versehen entstehen.
 */
export const MAX_CHARACTERS_PER_WORLD = 2;
export type CharacterSlot = 1 | 2;

const SECOND_SUFFIX = '_c2';

/** Platz aus einem Kopfwert lesen: leer = 1, "1" oder "2" gültig, alles andere null (ungültig). */
export function parseCharacterSlot(raw: unknown): CharacterSlot | null {
  if (raw === undefined || raw === '') return 1;
  if (raw === 1 || raw === '1') return 1;
  if (raw === 2 || raw === '2') return 2;
  return null;
}

export function characterUid(accountUid: string, slot: CharacterSlot): string {
  return slot === 1 ? accountUid : `${accountUid}${SECOND_SUFFIX}`;
}

export function isSecondCharacterUid(uid: string): boolean {
  return uid.length > SECOND_SUFFIX.length && uid.endsWith(SECOND_SUFFIX);
}

/** Konto-Kennung zu einer Charakter-Kennung. */
export function accountUidOf(uid: string): string {
  return isSecondCharacterUid(uid) ? uid.slice(0, -SECOND_SUFFIX.length) : uid;
}

/** Gehören zwei Charaktere demselben Konto? Zwischen ihnen wandert keine Ware (Tausch, Handelsforum, Handelsposten). */
export function isSameAccount(a: string, b: string): boolean {
  return a !== '' && accountUidOf(a) === accountUidOf(b);
}

/** Meldung, wenn jemand mit seinem eigenen anderen Charakter handeln will. */
export const OWN_CHARACTER_TRADE = 'Zwischen deinen eigenen Charakteren kannst du nicht handeln.';
