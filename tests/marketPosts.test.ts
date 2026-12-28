import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cancelMarketPost, completeMarketPost, createMarketPost, expireMarketPosts, loadMarketPosts, peekAccept, pruneMarketPosts,
} from '../src/server/marketPosts.ts';
import { renameUid } from '../src/server/renameUid.ts';
import { MARKET_POST_RULES as R, TRADE_MIN_BONFIRE, isFairRatio } from '../src/shared/marketRules.ts';
import type { MarketPostDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const A = { uid: 'a', tribeName: 'Alpha' };
const B = { uid: 'b', tribeName: 'Beta' };
const offer = (o: Record<string, unknown> = {}) => ({ offerResource: 'wood', offerAmount: 1000, requestResource: 'stone', requestAmount: 1000, ...o });
let n = 0;
const make = (posts: MarketPostDTO[], who = A, o: Record<string, unknown> = {}, now = T0) => createMarketPost(posts, who, offer(o), now, `p${++n}`);

test('Handelsposten: gleiche Freischaltung wie die Allianzen (Signalfeuer 6)', () => {
  assert.equal(TRADE_MIN_BONFIRE, 6);
});

test('Angebot einstellen: gültige Angaben, Laufzeit 3 Tage, neuestes vorne', () => {
  const posts: MarketPostDTO[] = [];
  const first: any = make(posts);
  assert.equal(first.ok, true);
  assert.equal(first.post.expiresAt, T0 + 3 * 86_400_000);
  assert.equal(first.post.status, 'open');
  const second: any = make(posts, B);
  assert.deepEqual(posts.map((p) => p.postId), [second.post.postId, first.post.postId]);
});

test('Angebot einstellen: falsche Angaben werden abgelehnt', () => {
  const posts: MarketPostDTO[] = [];
  const bad = (o: Record<string, unknown>, code: string) => assert.equal((make(posts, A, o) as any).code, code, JSON.stringify(o));
  bad({ offerResource: 'gold' }, 'invalid_resource');
  bad({ requestResource: 'wood' }, 'same_resource');
  bad({ offerAmount: 9 }, 'invalid_amount');
  bad({ offerAmount: 25_001, requestAmount: 25_000 }, 'invalid_amount');
  bad({ requestAmount: 'abc' }, 'invalid_amount');
  bad({ offerAmount: -50 }, 'invalid_amount');
  bad({ offerAmount: 1000, requestAmount: 400 }, 'unfair_ratio');
  bad({ offerAmount: 1000, requestAmount: 2100 }, 'unfair_ratio');
  assert.equal(posts.length, 0, 'nichts angelegt');
  assert.equal((make(posts, A, { requestAmount: 500 }) as any).ok, true, '1:2 ist erlaubt');
  assert.equal((make(posts, A, { requestAmount: 2000 }) as any).ok, true, '2:1 ist erlaubt');
});

test('Verhältnis: Grenzen 1:2 und 2:1', () => {
  assert.equal(isFairRatio(1000, 500), true);
  assert.equal(isFairRatio(1000, 2000), true);
  assert.equal(isFairRatio(1000, 499), false);
  assert.equal(isFairRatio(1000, 2001), false);
  assert.equal(isFairRatio(0, 10), false);
});

test('Grenzen: 3 offene Angebote je Spieler, 100 insgesamt', () => {
  const posts: MarketPostDTO[] = [];
  for (let i = 0; i < R.maxOpenPerPlayer; i++) assert.equal((make(posts) as any).ok, true);
  assert.equal((make(posts) as any).code, 'too_many_own');
  assert.equal((make(posts, B) as any).ok, true, 'ein anderer darf noch');
  const full: MarketPostDTO[] = [];
  for (let i = 0; i < R.maxOpenTotal; i++) make(full, { uid: `u${i}`, tribeName: 'x' });
  assert.equal((make(full, B) as any).code, 'market_full');
});

test('Annehmen: eigener Zuschlag geht nicht, sonst tauscht jeder mit dem anderen', () => {
  const posts: MarketPostDTO[] = [];
  const { post } = make(posts, A) as any;
  assert.equal((peekAccept(posts, post.postId, 'a', T0) as any).code, 'own_post');
  assert.equal((peekAccept(posts, 'gibtsnicht', 'b', T0) as any).code, 'not_found');
  const peek: any = peekAccept(posts, post.postId, 'b', T0 + 1000);
  assert.equal(peek.ok, true);
  assert.deepEqual(peek.charge, { stone: 1000 }, 'der Annehmende zahlt, was verlangt wird');
  assert.deepEqual(peek.creditAcceptor, { wood: 1000 }, 'und bekommt, was angeboten wird');
  assert.deepEqual(peek.creditCreator, { stone: 1000 });
  assert.equal(post.status, 'open', 'erst nach der Abbuchung abgeschlossen');
  completeMarketPost(post, B, T0 + 1000);
  assert.equal(post.status, 'completed');
  assert.equal(post.acceptedByUid, 'b');
  assert.equal((peekAccept(posts, post.postId, 'c', T0 + 2000) as any).code, 'closed', 'nur einmal annehmbar');
});

test('Zurückziehen: nur der Ersteller, nur offen, Ware kommt zurück', () => {
  const posts: MarketPostDTO[] = [];
  const { post } = make(posts, A) as any;
  assert.equal((cancelMarketPost(posts, post.postId, 'b', T0) as any).code, 'not_owner');
  const done: any = cancelMarketPost(posts, post.postId, 'a', T0 + 5);
  assert.equal(done.ok, true);
  assert.deepEqual(done.refund, { wood: 1000 });
  assert.equal((cancelMarketPost(posts, post.postId, 'a', T0 + 6) as any).code, 'closed');
  assert.equal((peekAccept(posts, post.postId, 'b', T0 + 7) as any).code, 'closed');
});

test('Verfallen: nach 3 Tagen, Ware geht zurück, abgelaufene sind nicht mehr annehmbar', () => {
  const posts: MarketPostDTO[] = [];
  const { post } = make(posts, A) as any;
  make(posts, B, {}, T0 + 86_400_000);
  assert.deepEqual(expireMarketPosts(posts, T0 + R.lifetimeMs - 1), []);
  assert.equal((peekAccept(posts, post.postId, 'c', T0 + R.lifetimeMs) as any).code, 'closed', 'schon abgelaufen, auch bevor aufgeräumt wird');
  const refunds = expireMarketPosts(posts, T0 + R.lifetimeMs);
  assert.deepEqual(refunds, [{ uid: 'a', refund: { wood: 1000 } }]);
  assert.equal(post.status, 'expired');
  assert.deepEqual(expireMarketPosts(posts, T0 + R.lifetimeMs), [], 'nur einmal erstattet');
});

test('Aufräumen: offene bleiben, alte abgeschlossene verschwinden', () => {
  const posts: MarketPostDTO[] = [];
  const o: any = make(posts, A);
  const c: any = make(posts, B);
  cancelMarketPost(posts, c.post.postId, 'b', T0);
  const kept = pruneMarketPosts(posts, T0 + 2 * 86_400_000);
  assert.deepEqual(kept.map((p) => p.postId), [o.post.postId]);
});

test('Speichern/Laden: kaputte Einträge fallen weg, Gast-Konto zieht um', () => {
  const posts: MarketPostDTO[] = [];
  make(posts, A);
  const back = loadMarketPosts(JSON.parse(JSON.stringify(posts)));
  assert.deepEqual(back, posts);
  assert.deepEqual(loadMarketPosts([null, 5, { postId: 'x' }, { ...posts[0], offerResource: 'gold' }, { ...posts[0], status: 'kaputt' }]), []);
  assert.deepEqual(loadMarketPosts('nix'), []);
  renameUid(back, 'a', 'verified');
  assert.equal(back[0].creatorUid, 'verified');
});

test('Texte in der Oberfläche nennen die echten Regeln (drei Tage, drei Angebote, doppelt)', () => {
  assert.equal(R.lifetimeMs, 3 * 86_400_000);
  assert.equal(R.maxOpenPerPlayer, 3);
  assert.equal(R.maxRatio, 2);
  assert.equal(R.minRatio, 0.5);
});
