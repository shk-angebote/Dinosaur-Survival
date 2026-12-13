import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sanitizeAvatar, AVATAR_MAX_CHARS } from '../src/shared/avatarRules.ts';
import { buildRankings, rankingAvatars } from '../src/server/rankings.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';

const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

test('Heldenbild und kleines eigenes Bild werden angenommen', () => {
  assert.deepEqual(sanitizeAvatar({ type: 'hero', heroId: 'rexar', extra: 1 }), { type: 'hero', heroId: 'rexar' });
  assert.deepEqual(sanitizeAvatar({ type: 'upload', src: jpg }), { type: 'upload', src: jpg });
});

test('fremde Adressen, SVG, zu grosse Bilder und unbekannte Helden werden abgelehnt', () => {
  const bad = [
    null,
    { type: 'upload', src: 'https://example.com/a.jpg' },
    { type: 'upload', src: 'data:image/svg+xml;base64,PHN2Zz4=' },
    { type: 'upload', src: 'data:image/jpeg;base64,abc" onerror="x' },
    { type: 'upload', src: 'data:image/jpeg;base64,' + 'A'.repeat(AVATAR_MAX_CHARS) },
    { type: 'hero', heroId: 'niemand' },
    { type: 'hero', heroId: 'toString' },
  ];
  for (const b of bad) assert.equal(sanitizeAvatar(b), null, JSON.stringify(b)?.slice(0, 80));
});

test('Profilbild bleibt nach Neustart erhalten und verschwindet beim Zuruecksetzen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'avatar-'));
  const first = new PersistentWorldStore(new FileWorldPersistence(dir));
  first.setAvatar('u1', { type: 'upload', src: jpg });
  first.setAvatar('u2', { type: 'hero', heroId: 'mira' });
  first.setAvatar('u2', null);
  first.flushSync();
  const second = new PersistentWorldStore(new FileWorldPersistence(dir));
  assert.deepEqual(second.getAvatar('u1'), { type: 'upload', src: jpg });
  assert.equal(second.getAvatar('u2'), undefined);
  second.resetPlayerWorldState('u1');
  assert.equal(second.getAvatar('u1'), undefined);
});

test('Rangliste liefert Bilder nur fuer angezeigte Spieler', () => {
  const ledger = (level: number) => ({ buildings: { bonfire: { level, workers: 0 } } }) as never;
  const players = Array.from({ length: 52 }, (_, i) => ({
    uid: `p${String(i).padStart(2, '0')}`,
    name: `S${String(i).padStart(2, '0')}`,
    ledger: ledger(60 - i),
    avatar: { type: 'hero' as const, heroId: 'mira' },
  }));
  const lists = buildRankings({ players, alliances: [], viewerUid: 'p51' });
  const ids = Object.keys(rankingAvatars(lists, players));
  assert.equal(ids.includes('p00'), true);
  assert.equal(ids.includes('p51'), true);
  assert.equal(ids.includes('p50'), false);
});
