/** Anzeigename ändern: Regeln für Browser und Server. Ob ein Name erlaubt ist und was er kostet, entscheidet der Server. */
export const RENAME_SAPPHIRES = 500;
export const NAME_MIN = 2;
export const NAME_MAX = 28;
/** `free`: nur, solange das Dorf noch den zugeteilten Namen trägt. */
export type RenamePayment = 'token' | 'sapphires' | 'free';

/** Steuerzeichen raus, mehrfache Leerzeichen zusammenfassen, kürzen. Leer heißt: kein brauchbarer Name. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const clean = raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  return clean.length >= NAME_MIN ? clean : '';
}

/** Vom Spiel zugeteilter Name, den noch niemand selbst gewählt hat. */
export const isAssignedName = (name: unknown): boolean => typeof name === 'string' && /^(Glutstamm( \d{3})?|Urzeit-Stamm)$/.test(name);

export type RenameCheck = { ok: true; name: string } | { ok: false; code: string; error: string };

export function checkRename(raw: unknown, current: string | undefined, payment: unknown): RenameCheck {
  const name = cleanName(raw);
  if (!name) return { ok: false, code: 'invalid_name', error: `Der Anzeigename muss mindestens ${NAME_MIN} Zeichen lang sein.` };
  if (current === undefined) return { ok: false, code: 'no_settlement', error: 'Dein Dorf ist noch nicht auf der Karte.' };
  if (name === current) return { ok: false, code: 'same_name', error: 'Bitte gib einen neuen Anzeigenamen ein.' };
  if (payment === 'free' && !isAssignedName(current)) return { ok: false, code: 'not_free', error: 'Weitere Änderungen gehen im Profil: 1 Namens-Token oder 500 Saphire.' };
  return { ok: true, name };
}
