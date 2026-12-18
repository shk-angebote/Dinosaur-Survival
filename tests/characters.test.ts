import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CHARACTERS_PER_WORLD, accountUidOf, characterUid, isSecondCharacterUid, parseCharacterSlot
} from '../src/shared/characterRules.ts';
import {
  createCharacter, hasCharacter, listCharacters, loadCharacterBook, renameCharacterAccount, resolveCharacterIdentity, serializeCharacterBook
} from '../src/server/characters.ts';
import { createCorsMiddleware } from '../src/server/requestGuards.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const guest = { uid: 'guest_abc_0123456789ab', isGuest: true, email: null, provider: 'guest' as const };

test('Pro Welt sind zwei Charaktere erlaubt', () => {
  assert.equal(MAX_CHARACTERS_PER_WORLD, 2);
});

test('Platz lesen: leer und 1 gelten als Charakter 1, 2 als Charakter 2, alles andere ist ungültig', () => {
  assert.equal(parseCharacterSlot(undefined), 1);
  assert.equal(parseCharacterSlot(''), 1);
  assert.equal(parseCharacterSlot('1'), 1);
  assert.equal(parseCharacterSlot(2), 2);
  assert.equal(parseCharacterSlot('2'), 2);
  for (const bad of ['0', '3', '-1', '1.5', 'abc', '2 ', null, {}, 99]) assert.equal(parseCharacterSlot(bad), null, String(bad));
});

test('Kennung: Charakter 1 behält die Konto-Kennung, Charakter 2 bekommt _c2', () => {
  assert.equal(characterUid('abc', 1), 'abc');
  assert.equal(characterUid('abc', 2), 'abc_c2');
  assert.equal(accountUidOf('abc_c2'), 'abc');
  assert.equal(accountUidOf('abc'), 'abc');
  assert.equal(isSecondCharacterUid('abc_c2'), true);
  assert.equal(isSecondCharacterUid('abc'), false);
  // Gast-Kennungen enden immer auf 12 Hex-Zeichen, nie auf _c2
  assert.equal(isSecondCharacterUid(guest.uid), false);
  assert.equal(accountUidOf(characterUid(guest.uid, 2)), guest.uid);
});

test('Charakter 2 anlegen: einmal ja, ein zweites Mal nein, Charakter 1 gibt es immer', () => {
  const book = loadCharacterBook(undefined);
  assert.equal(hasCharacter(book, 'u1', 1), true);
  assert.equal(hasCharacter(book, 'u1', 2), false);
  const r: any = createCharacter(book, 'u1', 2, T0);
  assert.equal(r.ok, true);
  assert.equal(hasCharacter(book, 'u1', 2), true);
  assert.equal(hasCharacter(book, 'u2', 2), false, 'gilt nur für dieses Konto');
  const again: any = createCharacter(book, 'u1', 2, T0 + 1);
  assert.equal(again.ok, false);
  assert.equal(again.status, 409);
  const first: any = createCharacter(book, 'u1', 1, T0);
  assert.equal(first.ok, false, 'Charakter 1 ist immer da');
  assert.equal(first.status, 409);
});

test('Identität: Platz 1 bleibt unverändert, Platz 2 nur mit angelegtem Charakter', () => {
  const book = loadCharacterBook(undefined);
  assert.deepEqual(resolveCharacterIdentity(guest, 1, book), guest);
  assert.equal(resolveCharacterIdentity(guest, 2, book), null);
  createCharacter(book, guest.uid, 2, T0);
  const second = resolveCharacterIdentity(guest, 2, book);
  assert.equal(second?.uid, `${guest.uid}_c2`);
  assert.equal(second?.isGuest, true);
  assert.equal(resolveCharacterIdentity(null, 2, book), null);
});

test('Liste: zeigt beide Plätze mit Stamm-Angaben, ohne fremde Konten', () => {
  const book = loadCharacterBook(undefined);
  createCharacter(book, 'u1', 2, T0);
  const settlements = new Map<string, { tribeName: string; bonfireLevel: number; power: number }>([
    ['u1', { tribeName: 'Alpha', bonfireLevel: 7, power: 1200 }],
    ['u1_c2', { tribeName: 'Zweitling', bonfireLevel: 2, power: 50 }],
    ['u9', { tribeName: 'Fremd', bonfireLevel: 9, power: 9 }],
  ]);
  const list = listCharacters(book, 'u1', (uid) => settlements.get(uid));
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], { slot: 1, exists: true, tribeName: 'Alpha', bonfireLevel: 7, power: 1200 });
  assert.equal(list[1].slot, 2);
  assert.equal(list[1].exists, true);
  assert.equal(list[1].tribeName, 'Zweitling');
  const fresh = listCharacters(book, 'u5', () => undefined);
  assert.deepEqual(fresh.map((c) => [c.slot, c.exists]), [[1, false], [2, false]]);
});

test('Speichern und Laden: Buch überlebt, kaputte Einträge fliegen raus', () => {
  const book = loadCharacterBook(undefined);
  createCharacter(book, 'u1', 2, T0);
  const loaded = loadCharacterBook(JSON.parse(JSON.stringify(serializeCharacterBook(book))));
  assert.equal(hasCharacter(loaded, 'u1', 2), true);
  const dirty = loadCharacterBook({ u1: [{ slot: 2, createdAt: T0 }, { slot: 7, createdAt: 1 }, 'x', null], '': [{ slot: 2, createdAt: 1 }], u3: 'kaputt' } as any);
  assert.equal(hasCharacter(dirty, 'u1', 2), true);
  assert.equal(hasCharacter(dirty, 'u3', 2), false);
  assert.equal(Object.keys(serializeCharacterBook(dirty)).length, 1);
});

test('Gast wird Google-Konto: der angelegte Charakter 2 zieht mit um', () => {
  const book = loadCharacterBook(undefined);
  createCharacter(book, 'guestA', 2, T0);
  renameCharacterAccount(book, 'guestA', 'googleA');
  assert.equal(hasCharacter(book, 'guestA', 2), false);
  assert.equal(hasCharacter(book, 'googleA', 2), true);
  // schon vorhandener Charakter 2 beim Ziel wird nicht überschrieben
  createCharacter(book, 'guestB', 2, T0 + 5);
  createCharacter(book, 'googleB', 2, T0);
  renameCharacterAccount(book, 'guestB', 'googleB');
  assert.equal(serializeCharacterBook(book).googleB.length, 1);
  assert.equal(serializeCharacterBook(book).googleB[0].createdAt, T0);
});

test('Browser-Zugriff: Der Kopf X-Character-Slot ist für fremde Webseiten (CORS) erlaubt', () => {
  const headers: Record<string, string> = {};
  const res: any = { setHeader: (k: string, v: string) => { headers[k] = v; }, status: () => ({ end: () => undefined }) };
  createCorsMiddleware(new Set(['https://a.example']))({ headers: { origin: 'https://a.example' }, method: 'POST' } as any, res, () => undefined);
  assert.match(headers['Access-Control-Allow-Headers'], /X-Character-Slot/i);
});
