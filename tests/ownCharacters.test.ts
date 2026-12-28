import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OWN_CHARACTER_TRADE, characterUid, isSameAccount } from '../src/shared/characterRules.ts';
import { createMarketPost, peekAccept } from '../src/server/marketPosts.ts';
import { searchPlayers } from '../src/game/tradeView.ts';
import { createMarketTrade } from '../src/game/marketTrade.js';
import { tm } from '../src/shared/mailI18n.ts';
import type { MarketPostDTO } from '../src/shared/apiTypes.ts';

/**
 * Ein Konto hat je Welt zwei unabhängige Charaktere. Zwischen ihnen wandert keine Ware: kein Tausch,
 * kein Handelsforum, kein Handelsposten (28.12.2026).
 */
const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const ME = 'guest_abc_0123456789ab';
const TWIN = characterUid(ME, 2);
const OTHER = 'guest_xyz_ba9876543210';
const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');

/** Der Quelltext einer Schnittstelle, vom Pfad bis zur nächsten. */
function route(path: string): string {
  const start = server.indexOf(`app.post('${path}'`);
  assert.ok(start > 0, path);
  const end = server.indexOf('\n  app.', start + 10);
  return server.slice(start, end);
}

test('Zwei Charaktere desselben Kontos werden erkannt, in beide Richtungen', () => {
  assert.equal(isSameAccount(ME, TWIN), true);
  assert.equal(isSameAccount(TWIN, ME), true);
  assert.equal(isSameAccount(ME, ME), true);
  assert.equal(isSameAccount(ME, OTHER), false);
  assert.equal(isSameAccount(TWIN, characterUid(OTHER, 2)), false);
  assert.equal(isSameAccount('', ''), false, 'ohne Kennung nie dasselbe Konto');
});

test('Handelsposten: das Angebot des eigenen anderen Charakters lässt sich nicht annehmen', () => {
  const posts: MarketPostDTO[] = [];
  const made: any = createMarketPost(
    posts, { uid: TWIN, tribeName: 'Zwilling' }, { offerResource: 'wood', offerAmount: 1000, requestResource: 'stone', requestAmount: 1000 }, T0, 'p1'
  );
  assert.equal(made.ok, true);
  const mine: any = peekAccept(posts, 'p1', ME, T0 + 1000);
  assert.deepEqual([mine.ok, mine.status, mine.code, mine.error], [false, 409, 'own_character', OWN_CHARACTER_TRADE]);
  assert.equal((peekAccept(posts, 'p1', TWIN, T0 + 1000) as any).code, 'own_post', 'das eigene Angebot behält seine eigene Meldung');
  assert.equal(peekAccept(posts, 'p1', OTHER, T0 + 1000).ok, true, 'fremde Spieler dürfen');
});

test('Direkter Tausch: Der Server lehnt ab, beim Anbieten und beim Bestätigen alter Angebote', () => {
  const propose = route('/api/v1/world/trade/propose');
  assert.match(propose, /if \(isSameAccount\(toUid, identity\.uid\)\) \{\s*res\.status\(409\)\.json\(\{ ok: false, code: 'own_character', error: OWN_CHARACTER_TRADE \}\)/);
  assert.ok(propose.indexOf('isSameAccount(') < propose.indexOf('upsertTrade('), 'geprüft wird vor dem Anlegen');
  const respond = route('/api/v1/world/trade/respond');
  assert.match(respond, /isSameAccount\(existing\.fromUid, existing\.toUid\)/);
  assert.ok(respond.indexOf('isSameAccount(') < respond.indexOf('settleTradeLedgers('), 'geprüft wird vor dem Umbuchen');
});

test('Handelsforum der Allianz: Der Server prüft vor dem Abbuchen', () => {
  const accept = route('/api/v1/alliances/trade-forum/accept');
  assert.match(accept, /if \(isSameAccount\(target\.creatorUid, actor\.uid\)\) \{\s*res\.status\(409\)\.json\(\{ ok: false, code: 'own_character', error: OWN_CHARACTER_TRADE \}\)/);
  assert.ok(accept.indexOf('isSameAccount(') < accept.indexOf('chargePlayer('));
});

test('Spieler suchen: der eigene andere Charakter steht nicht in der Liste', () => {
  const s = (uid: string, tribeName: string) => ({ uid, tribeName, bonfireLevel: 6, power: 1000, tileX: 1, tileY: 1 });
  const all = [s(ME, 'Ich'), s(TWIN, 'Zwilling'), s(OTHER, 'Fremder')];
  assert.deepEqual(searchPlayers(all, '', ME, { x: 0, y: 0 }).map((h) => h.uid), [OTHER]);
  assert.deepEqual(searchPlayers(all, '', TWIN, { x: 0, y: 0 }).map((h) => h.uid), [OTHER]);
});

/** Handelsfenster im Marktplatz mit nachgebauter Verbindung. */
function tradeWindow(over: Record<string, unknown> = {}) {
  const post = (postId: string, creatorUid: string, creatorTribeName: string) => ({
    postId, creatorUid, creatorTribeName, offerResource: 'wood', offerAmount: 1000, requestResource: 'stone', requestAmount: 500,
    status: 'open', createdAt: T0, expiresAt: T0 + 86_400_000, creatorRank: 3, allianceId: 'a1',
  });
  const posts = [post('vom-zwilling', TWIN, 'Zwilling'), post('von-fremd', OTHER, 'Fremder'), post('von-mir', ME, 'Ich')];
  (globalThis as any).window = {
    DinoMultiplayer: {
      getSession: () => ({ uid: ME }),
      getWorldData: () => ({ myAlliance: { tradePosts: posts }, settlements: [], trades: [] }),
      fetchMarketPosts: async () => ({ ok: true, posts }),
      ...over,
    },
  };
  const view = createMarketTrade({
    getState: () => ({ resources: { meat: 9999, wood: 9999, stone: 9999, fur: 9999 } }),
    getBonfireLevel: () => 6,
    labels: { meat: 'Fleisch', wood: 'Holz', stone: 'Stein', fur: 'Fell' },
    fmtNum: (n: number) => String(n), esc: (t: string) => String(t), tm: (t: string) => t,
    showToast: () => {}, now: () => T0, rerender: () => {},
  });
  const click = (attr: 'tradeTab' | 'tradeDo', value: string, id = '') => {
    const el = { dataset: { [attr]: value, id } };
    return view.onClick({ closest: (sel: string) => (sel === (attr === 'tradeTab' ? '[data-trade-tab]' : '[data-trade-do]') ? el : null) } as any);
  };
  return { view, click };
}
const settle = () => new Promise((r) => setTimeout(r, 5));
/** Die Zeile eines Angebots aus dem HTML, vom Namen bis zum nächsten Namen. */
const row = (html: string, tribe: string) => html.slice(html.indexOf(`<strong>${tribe}</strong>`)).split('<strong>').slice(0, 2).join('');

test('Handelsforum und Handelsposten: beim anderen eigenen Charakter steht ein Hinweis statt des Knopfs', async () => {
  const { view, click } = tradeWindow();
  const forum = view.html();
  assert.match(row(forum, 'Zwilling'), /Dein anderer Charakter/);
  assert.doesNotMatch(row(forum, 'Zwilling'), /data-trade-do="forum-accept"/);
  assert.match(row(forum, 'Fremder'), /data-trade-do="forum-accept"/);
  assert.match(row(forum, 'Ich'), /data-trade-do="forum-cancel"/);
  click('tradeTab', 'market');
  await settle();
  const market = view.html();
  assert.match(row(market, 'Zwilling'), /Dein anderer Charakter/);
  assert.doesNotMatch(row(market, 'Zwilling'), /data-trade-do="market-accept"/);
  assert.match(row(market, 'Fremder'), /data-trade-do="market-accept"/);
});

test('Lehnt der Server einen Handel ab, steht der Grund im Fenster', async () => {
  const { view, click } = tradeWindow({ acceptAllianceTradePost: async () => ({ ok: false, error: 'Handelsanfrage nicht gefunden.' }) });
  assert.doesNotMatch(view.html(), /mt-note/);
  click('tradeDo', 'forum-accept', 'von-fremd');
  await settle();
  assert.match(view.html(), /class="mt-note is-err"[^>]*>Handelsanfrage nicht gefunden\./);
  click('tradeTab', 'players');
  assert.doesNotMatch(view.html(), /mt-note/, 'beim Wechsel des Reiters verschwindet die Meldung');
});

test('Die neuen Sätze gibt es in allen Sprachen', () => {
  for (const text of [OWN_CHARACTER_TRADE, 'Dein anderer Charakter']) {
    for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) assert.notEqual(tm(text, lang), text, `${lang}: ${text}`);
  }
});
