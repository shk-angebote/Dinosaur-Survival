import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkOffer, isTradeUnlocked, openTradesFor, searchPlayers, TRADE_MIN_BONFIRE, timeLeft, marketListFor } from '../src/game/tradeView.ts';
import { buildingActions } from '../src/game/buildingActions.ts';

const s = (uid: string, tribeName: string, tileX: number, tileY: number) => ({ uid, tribeName, bonfireLevel: 6, power: 1000, tileX, tileY });

test('Handel ist ab Signalfeuer 6 offen (Allianz-Freischaltung)', () => {
  assert.equal(TRADE_MIN_BONFIRE, 6);
  assert.equal(isTradeUnlocked(5), false);
  assert.equal(isTradeUnlocked(6), true);
});

test('Der Marktplatz zeigt den Knopf Handel nur, wenn er freigeschaltet und gebaut ist', () => {
  const views = (b: Parameters<typeof buildingActions>[0]) => buildingActions(b).map((a) => a.view);
  assert.deepEqual(views({ id: 'marketplace', level: 1 }), ['details', 'upgrade', 'market']);
  assert.deepEqual(views({ id: 'marketplace', level: 1, canTrade: true }), ['details', 'upgrade', 'market', 'trade']);
  assert.deepEqual(views({ id: 'marketplace', level: 0, canTrade: true }), ['details', 'upgrade']);
  assert.deepEqual(views({ id: 'warehouse', level: 1, canTrade: true }), ['details', 'upgrade', 'vault']);
});

test('Spieler suchen: nach Namen, ohne mich selbst, nächste zuerst, höchstens 8', () => {
  const all = [s('me', 'Ich', 0, 0), s('a', 'Glutwölfe', 30, 40), s('b', 'Aschewölfe', 3, 4), s('c', 'Eisbären', 1, 1),
    ...Array.from({ length: 12 }, (_, i) => s(`x${i}`, `Stamm ${i}`, 100 + i, 0))];
  const wolves = searchPlayers(all, 'WÖLFE', 'me', { x: 0, y: 0 });
  assert.deepEqual(wolves.map((h) => h.uid), ['b', 'a']);
  assert.equal(wolves[0].distance, 5);
  assert.equal(searchPlayers(all, '', 'me', { x: 0, y: 0 }).length, 8);
  assert.equal(searchPlayers(all, 'ich', 'me', { x: 0, y: 0 }).some((h) => h.uid === 'me'), false);
  assert.deepEqual(searchPlayers(all, 'gibtsnicht', 'me', { x: 0, y: 0 }), []);
});

test('Angebot prüfen: gleiche Grenzen wie der Server', () => {
  assert.deepEqual(checkOffer('forum', 'wood', '1000', 'stone', 500, 2000), { ok: true, give: 1000, want: 500 });
  assert.equal(checkOffer('forum', 'wood', 1000, 'wood', 500, 2000).ok, false, 'gleiche Ware');
  assert.equal(checkOffer('forum', 'wood', 9, 'stone', 500, 2000).ok, false, 'Forum: mindestens 10');
  assert.equal(checkOffer('forum', 'wood', 25_001, 'stone', 500, 99_999).ok, false, 'Forum: höchstens 25.000');
  assert.equal(checkOffer('direct', 'wood', 1, 'stone', 1, 5).ok, true, 'direkt ab 1');
  assert.equal(checkOffer('direct', 'wood', 5001, 'stone', 1, 99_999).ok, false, 'direkt höchstens 5.000');
  assert.equal(checkOffer('direct', 'wood', 100, 'stone', 100, 99).ok, false, 'zu wenig im Lager');
  assert.equal(checkOffer('direct', 'wood', 'abc', 'stone', 100, 99).ok, false);
});

test('Offene Tauschangebote: nur meine, wartende zuerst', () => {
  const t = (tradeId: string, fromUid: string, toUid: string, fromConfirmed: boolean, toConfirmed: boolean, status = 'pending') => ({
    tradeId, fromUid, toUid, fromTribeName: 'A', toTribeName: 'B', offerResource: 'wood', offerAmount: 1,
    requestResource: 'stone', requestAmount: 1, fromConfirmed, toConfirmed, status, createdAt: 0, updatedAt: 0,
  }) as any;
  const list = openTradesFor([t('1', 'me', 'x', true, false), t('2', 'y', 'me', true, false), t('3', 'a', 'b', false, false), t('4', 'me', 'x', false, false, 'completed')], 'me');
  assert.deepEqual(list.map((x) => [x.tradeId, x.waitingForMe]), [['2', true], ['1', false]]);
});

test('Handelsposten: checkOffer prüft zusätzlich das Verhältnis', () => {
  assert.equal(checkOffer('market', 'wood', 1000, 'stone', 1000, 5000).ok, true);
  assert.equal(checkOffer('market', 'wood', 1000, 'stone', 2000, 5000).ok, true);
  assert.equal(checkOffer('market', 'wood', 1000, 'stone', 2500, 5000).ok, false);
  assert.equal(checkOffer('market', 'wood', 1000, 'stone', 400, 5000).ok, false);
  assert.equal(checkOffer('market', 'wood', 20000, 'stone', 20000, 5000).ok, false, 'zu wenig im Lager');
  assert.equal(checkOffer('market', 'wood', 20000, 'stone', 20000, 30000).ok, true, 'bis 25.000 erlaubt (wie Forum)');
});

test('Handelsposten: Restzeit und Liste', () => {
  const now = 1_000_000;
  assert.deepEqual(timeLeft(now + 2 * 86_400_000 + 5, now), { n: 2, unit: 'd' });
  assert.deepEqual(timeLeft(now + 5 * 3_600_000, now), { n: 5, unit: 'h' });
  assert.deepEqual(timeLeft(now + 90_000, now), { n: 2, unit: 'm' });
  assert.deepEqual(timeLeft(now - 5, now), { n: 1, unit: 'm' });
  const posts = [
    { status: 'open', creatorUid: 'a', createdAt: 1 },
    { status: 'open', creatorUid: 'me', createdAt: 2 },
    { status: 'completed', creatorUid: 'b', createdAt: 3 },
    { status: 'open', creatorUid: 'b', createdAt: 4 },
  ];
  const l = marketListFor(posts, 'me');
  assert.deepEqual(l.others.map((p) => p.createdAt), [4, 1]);
  assert.deepEqual(l.mine.map((p) => p.createdAt), [2]);
});
