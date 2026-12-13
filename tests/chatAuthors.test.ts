import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatAvatars, chatVipLevels } from '../src/server/chatAuthors.ts';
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

test('VIP-Stufe je Verfasser aus den Punkten des Servers; Ausgeblendete und Systemmeldungen fehlen', () => {
  const points: Record<string, number> = { a: 0, b: 3500, geheim: 5000 };
  const msgs = [{ uid: 'a' }, { uid: 'b' }, { uid: 'geheim' }, { uid: 'ohne' }, { uid: 'sys', isSystem: true }];
  const result = chatVipLevels(msgs, (uid) => points[uid], (uid) => uid === 'geheim');
  assert.deepEqual(result, { a: 1, b: 3 });
});
