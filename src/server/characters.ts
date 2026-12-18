/**
 * Charakter-Verzeichnis einer Welt (reine Funktionen). Charakter 1 gibt es immer (er ist das heutige Konto),
 * Charakter 2 muss ausdrücklich angelegt werden. Die Siedlungs-Daten selbst liegen wie bisher unter der Charakter-Kennung.
 */
import { MAX_CHARACTERS_PER_WORLD, characterUid, type CharacterSlot } from '../shared/characterRules.ts';

export interface CharacterRecord { slot: CharacterSlot; createdAt: number }
/** Konto-Kennung → angelegte Zusatz-Charaktere (Charakter 1 steht nie darin, er ist immer vorhanden). */
export type CharacterBook = Map<string, CharacterRecord[]>;
export type CharacterFail = { ok: false; status: number; code: string; error: string };

export interface CharacterSummary {
  slot: CharacterSlot;
  exists: boolean;
  tribeName?: string;
  bonfireLevel?: number;
  power?: number;
}

export function loadCharacterBook(raw: unknown): CharacterBook {
  const book: CharacterBook = new Map();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return book;
  for (const [account, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!account || !Array.isArray(list)) continue;
    const records: CharacterRecord[] = [];
    for (const r of list) {
      const o = r as { slot?: unknown; createdAt?: unknown } | null;
      if (!o || typeof o !== 'object') continue;
      if (o.slot !== 2 || typeof o.createdAt !== 'number' || !Number.isFinite(o.createdAt)) continue;
      if (records.some((x) => x.slot === 2)) continue;
      records.push({ slot: 2, createdAt: o.createdAt });
    }
    if (records.length) book.set(account, records);
  }
  return book;
}

export function serializeCharacterBook(book: CharacterBook): Record<string, CharacterRecord[]> {
  const out: Record<string, CharacterRecord[]> = {};
  for (const [account, records] of book) if (records.length) out[account] = records.map((r) => ({ ...r }));
  return out;
}

export function hasCharacter(book: CharacterBook, accountUid: string, slot: CharacterSlot): boolean {
  if (slot === 1) return true;
  return (book.get(accountUid) ?? []).some((r) => r.slot === slot);
}

export function createCharacter(
  book: CharacterBook,
  accountUid: string,
  slot: CharacterSlot,
  nowMs: number
): { ok: true; record: CharacterRecord } | CharacterFail {
  if (slot < 1 || slot > MAX_CHARACTERS_PER_WORLD) {
    return { ok: false, status: 400, code: 'bad_slot', error: 'Ungültiger Charakter-Platz.' };
  }
  if (hasCharacter(book, accountUid, slot)) {
    return { ok: false, status: 409, code: 'exists', error: 'Diesen Charakter gibt es schon.' };
  }
  const record: CharacterRecord = { slot, createdAt: nowMs };
  book.set(accountUid, [...(book.get(accountUid) ?? []), record]);
  return { ok: true, record };
}

/**
 * Aus der geprüften Anmeldung die Identität des gewählten Charakters machen.
 * Platz 1: unverändert. Platz 2: nur, wenn angelegt (sonst null = nicht angemeldet).
 */
export function resolveCharacterIdentity<T extends { uid: string }>(
  identity: T | null,
  slot: CharacterSlot,
  book: CharacterBook
): T | null {
  if (!identity) return null;
  if (slot === 1) return identity;
  if (!hasCharacter(book, identity.uid, slot)) return null;
  return { ...identity, uid: characterUid(identity.uid, slot) };
}

export function listCharacters(
  book: CharacterBook,
  accountUid: string,
  settlementOf: (uid: string) => { tribeName: string; bonfireLevel: number; power: number } | undefined
): CharacterSummary[] {
  const out: CharacterSummary[] = [];
  for (const slot of [1, 2] as const) {
    const s = settlementOf(characterUid(accountUid, slot));
    const exists = slot === 1 ? !!s : hasCharacter(book, accountUid, slot);
    const entry: CharacterSummary = { slot, exists };
    if (s) {
      entry.tribeName = s.tribeName;
      entry.bonfireLevel = s.bonfireLevel;
      entry.power = s.power;
    }
    out.push(entry);
  }
  return out;
}

/** Gast wird Google-Konto: angelegte Zusatz-Charaktere ziehen um (ein vorhandener Eintrag beim Ziel bleibt). */
export function renameCharacterAccount(book: CharacterBook, fromAccount: string, toAccount: string): void {
  const records = book.get(fromAccount);
  if (!records) return;
  book.delete(fromAccount);
  if (!book.has(toAccount)) book.set(toAccount, records);
}
