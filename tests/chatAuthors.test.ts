import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatAvatars } from '../src/server/chatAuthors.ts';
import type { AvatarDTO } from '../src/shared/apiTypes.ts';

const pictures: Record<string, AvatarDTO> = {
  a: { type: 'hero', heroId: 'rexar' },
  b: { type: 'hero', heroId: 'mira' },
  fremd: { type: 'hero', heroId: 'krag' },
};

test('liefert je Verfasser ein Bild, nur für Verfasser der Nachrichten', () => {
  const result = chatAvatars([{ uid: 'a' }, { uid: 'a' }, { uid: 'b' }, { uid: 'ohne' }], (uid) => pictures[uid]);
  assert.deepEqual(result, { a: pictures.a, b: pictures.b });
});

test('Systemmeldungen bekommen kein Profilbild', () => {
  assert.deepEqual(chatAvatars([{ uid: 'a', isSystem: true }], (uid) => pictures[uid]), {});
});
