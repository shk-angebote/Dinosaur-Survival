import test from 'node:test';
import assert from 'node:assert/strict';
import { closeOpenPosts } from '../src/server/allianceEconomy.ts';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';

const post = (postId: string, over: Record<string, unknown> = {}) => ({
  postId, allianceId: 'a1', creatorUid: 'u1', creatorTribeName: 'A', creatorRank: 5,
  requestResource: 'stone', requestAmount: 500, offerResource: 'wood', offerAmount: 400,
  status: 'open', createdAt: 1, escrowed: true, ...over,
}) as any;

function store(tradePosts: any[]) {
  // eigener Ordner, damit der Test nie in data/ schreibt
  const s = new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'trade-'))));
  return s.normalizeAlliance({
    allianceId: 'a1', name: 'Bund', tag: 'BND', leaderUid: 'u1', leaderTribeName: 'A', createdAt: 1,
    members: [{ uid: 'u1', tribeName: 'A', rank: 5, joinedAt: 1, power: 1, contributionXp: 0 }],
    skills: {}, tradePosts,
  } as any);
}

test('Keine erfundenen Händler: neue Allianz hat ein leeres Handelsforum', () => {
  assert.deepEqual(store([]).tradePosts, []);
});

test('Alte Beispiel-Angebote und offene Anfragen ohne Hinterlegung verschwinden', () => {
  const a = store([
    post('tpost_seed_1_a1'),
    post('alt_offen', { escrowed: undefined }),
    post('alt_fertig', { escrowed: undefined, status: 'completed' }),
    post('neu_offen'),
  ]);
  assert.deepEqual(a.tradePosts!.map((p: any) => p.postId).sort(), ['alt_fertig', 'neu_offen']);
  assert.equal(a.tradePosts!.find((p: any) => p.postId === 'neu_offen')!.escrowed, true);
});

test('Austritt: offene Anfragen schließen und die hinterlegte Ware zurückgeben', () => {
  const r = closeOpenPosts(
    [post('p1'), post('p2', { offerResource: 'meat', offerAmount: 100 }), post('p3', { status: 'completed' }), post('p4', { creatorUid: 'u2' })],
    'u1',
    99
  );
  assert.deepEqual(r.refund, { wood: 400, meat: 100 });
  assert.deepEqual(r.posts.map((p: any) => p.status), ['cancelled', 'cancelled', 'completed', 'open']);
  assert.equal(r.posts[0].completedAt, 99);
});
