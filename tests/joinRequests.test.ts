/** Beitrittsanfragen und Mindestvoraussetzungen einer Allianz. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JOIN_RULES as R, directoryAction, freshest, sanitizeMinBonfire, sanitizeMinPower, unmetRequirements } from '../src/shared/joinRules.ts';
import {
  dropAllianceRequests, dropPlayerRequests, emptyJoinRequests, joinViewFor, loadJoinRequests, pruneJoinRequests, rejectJoinRequest, sendJoinRequest, withdrawJoinRequest,
} from '../src/server/joinRequests.ts';
import { renameUid } from '../src/server/renameUid.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { joinAcceptedMail, joinRejectedMail } from '../src/server/allianceMails.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { readFileSync } from 'node:fs';

const T0 = Date.UTC(2027, 0, 10, 12);
const DAY = 86_400_000;
const HOUR = 3_600_000;
const closed = (allianceId: string, extra: object = {}) => ({ allianceId, openJoin: false, ...extra });
const VILLAGE = { bonfireLevel: 9, power: 4000 };
const code = (r: { ok: boolean; code?: string }) => (r.ok ? 'ok' : r.code);

test('Regeln wie besprochen: 3 je Spieler, 30 je Allianz, 7 Tage, 24 Stunden Pause nach einer Ablehnung', () => {
  assert.deepEqual(R, { maxPerPlayer: 3, maxPerAlliance: 30, lifetimeMs: 7 * DAY, retryAfterRejectMs: 24 * HOUR });
});

test('Mindestwerte: leer oder Unsinn heißt keine Voraussetzung, sonst ganze Zahlen in erlaubten Grenzen', () => {
  assert.deepEqual([undefined, null, '', 'abc', -5, 0, 1, 9.7, '12', 99, Infinity].map(sanitizeMinBonfire), [0, 0, 0, 0, 0, 0, 0, 9, 12, 25, 0]);
  assert.deepEqual([undefined, '', 'x', -1, 0, 50_000.9, '700', 1e12, Infinity].map(sanitizeMinPower), [0, 0, 0, 0, 0, 50_000, 700, 100_000_000, 0]);
});

test('Was fehlt: jede Voraussetzung einzeln, genau der Mindestwert reicht', () => {
  assert.deepEqual(unmetRequirements({}, VILLAGE), []);
  assert.deepEqual(unmetRequirements({ minBonfire: 9, minPower: 4000 }, VILLAGE), []);
  assert.deepEqual(unmetRequirements({ minBonfire: 10 }, VILLAGE), ['bonfire']);
  assert.deepEqual(unmetRequirements({ minPower: 4001 }, VILLAGE), ['power']);
  assert.deepEqual(unmetRequirements({ minBonfire: 25, minPower: 9e6 }, VILLAGE), ['bonfire', 'power']);
});

test('Anfrage senden: gilt 7 Tage, eine zweite an dieselbe Allianz ändert nichts', () => {
  const s = emptyJoinRequests();
  assert.equal(code(sendJoinRequest(s, closed('A'), 'u1', VILLAGE, T0)), 'ok');
  assert.equal(code(sendJoinRequest(s, closed('A'), 'u1', VILLAGE, T0 + HOUR)), 'ok');
  assert.deepEqual(s.open, [{ allianceId: 'A', uid: 'u1', createdAt: T0 }]);
  assert.deepEqual(joinViewFor(s, 'u1', T0).mine, [{ allianceId: 'A', expiresAt: T0 + 7 * DAY }]);
  assert.deepEqual(joinViewFor(s, 'u1', T0 + 7 * DAY).mine, []);
});

test('Anfrage senden: nicht an offene Allianzen und nicht ohne die Voraussetzungen', () => {
  const s = emptyJoinRequests();
  assert.equal(code(sendJoinRequest(s, { allianceId: 'A', openJoin: true }, 'u1', VILLAGE, T0)), 'open_join');
  assert.equal(code(sendJoinRequest(s, closed('A', { minBonfire: 10 }), 'u1', VILLAGE, T0)), 'requirements');
  assert.equal(s.open.length, 0);
});

test('Höchstens 3 offene Anfragen je Spieler, abgelaufene und zurückgezogene zählen nicht', () => {
  const s = emptyJoinRequests();
  for (const a of ['A', 'B', 'C']) sendJoinRequest(s, closed(a), 'u1', VILLAGE, T0);
  assert.equal(code(sendJoinRequest(s, closed('D'), 'u1', VILLAGE, T0)), 'too_many');
  assert.equal(withdrawJoinRequest(s, 'A', 'u1'), true);
  assert.equal(withdrawJoinRequest(s, 'A', 'u1'), false);
  assert.equal(code(sendJoinRequest(s, closed('D'), 'u1', VILLAGE, T0)), 'ok');
  assert.equal(code(sendJoinRequest(s, closed('E'), 'u1', VILLAGE, T0 + 7 * DAY)), 'ok');
});

test('Höchstens 30 offene Anfragen je Allianz', () => {
  const s = emptyJoinRequests();
  for (let i = 0; i < 30; i++) assert.equal(code(sendJoinRequest(s, closed('A'), `u${i}`, VILLAGE, T0)), 'ok');
  assert.equal(code(sendJoinRequest(s, closed('A'), 'neu', VILLAGE, T0)), 'alliance_full_requests');
  assert.equal(code(sendJoinRequest(s, closed('B'), 'neu', VILLAGE, T0)), 'ok');
});

test('Nach einer Ablehnung: 24 Stunden Pause bei dieser Allianz, andere bleiben frei', () => {
  const s = emptyJoinRequests();
  sendJoinRequest(s, closed('A'), 'u1', VILLAGE, T0);
  assert.equal(rejectJoinRequest(s, 'A', 'u1', T0), true);
  assert.equal(rejectJoinRequest(s, 'A', 'u1', T0), false);
  assert.deepEqual(joinViewFor(s, 'u1', T0), { mine: [], blocked: [{ allianceId: 'A', until: T0 + DAY }] });
  assert.equal(code(sendJoinRequest(s, closed('A'), 'u1', VILLAGE, T0 + DAY - 1)), 'rejected');
  assert.equal(code(sendJoinRequest(s, closed('B'), 'u1', VILLAGE, T0)), 'ok');
  assert.equal(code(sendJoinRequest(s, closed('A'), 'u1', VILLAGE, T0 + DAY)), 'ok');
});

test('Aufräumen: Abgelaufenes, beigetretene Spieler und aufgelöste Allianzen', () => {
  const s = emptyJoinRequests();
  sendJoinRequest(s, closed('A'), 'u1', VILLAGE, T0);
  sendJoinRequest(s, closed('B'), 'u1', VILLAGE, T0);
  sendJoinRequest(s, closed('A'), 'u2', VILLAGE, T0 + DAY);
  rejectJoinRequest(s, 'B', 'u1', T0);
  assert.deepEqual(pruneJoinRequests(s, T0 + DAY), []);
  assert.deepEqual(s.rejected, []);
  assert.deepEqual(pruneJoinRequests(s, T0 + 7 * DAY), [{ allianceId: 'A', uid: 'u1', createdAt: T0 }]);
  sendJoinRequest(s, closed('B'), 'u2', VILLAGE, T0 + DAY);
  assert.deepEqual(dropPlayerRequests(s, 'u2').sort(), ['A', 'B']);
  sendJoinRequest(s, closed('A'), 'u3', VILLAGE, T0 + DAY);
  assert.deepEqual(dropAllianceRequests(s, 'A'), ['u3']);
  assert.deepEqual(s.open, []);
});

test('Laden: Kaputtes und Doppeltes fällt weg, alte Weltdateien ohne Anfragen laden leer', () => {
  assert.deepEqual(loadJoinRequests(undefined), emptyJoinRequests());
  const ok = { allianceId: 'A', uid: 'u1', createdAt: T0 };
  assert.deepEqual(loadJoinRequests({ open: [ok, ok, null, { uid: 'x' }, { ...ok, createdAt: 'x' }], rejected: [{ allianceId: 'A', uid: 'u1', until: T0 }, 5] }), {
    open: [ok], rejected: [{ allianceId: 'A', uid: 'u1', until: T0 }],
  });
});

const ali = (allianceId: string, uid: string, extra: object = {}) => ({
  allianceId, serverId: 's1', name: allianceId, tag: 'AAA', leaderUid: uid, leaderTribeName: uid, skills: {}, createdAt: T0, openJoin: false,
  members: [{ uid, tribeName: uid, rank: 5, bonfireLevel: 9, power: 1, contributionXp: 0, joinedAt: T0 }], ...extra,
}) as never;
const openStore = (data: string | null = null, onSave: (s: string) => void = () => {}) =>
  new PersistentWorldStore({ load: () => (data === null ? null : { raw: data }), save: onSave, snapshotNow: () => {} } as never);

test('Weltbestand: Anfragen und Voraussetzungen überstehen einen Neustart und stehen in der Übersicht', () => {
  let saved = '';
  const now = Date.now();
  const store = openStore(null, (s) => { saved = s; });
  store.upsertAlliance(ali('A', 'chef', { minBonfire: 10, minPower: 50_000 }));
  sendJoinRequest(store.joinRequests, closed('A'), 'u1', VILLAGE, now);
  store.flushSync();
  const again = openStore(saved);
  assert.deepEqual(again.joinRequests.open, [{ allianceId: 'A', uid: 'u1', createdAt: now }]);
  const sum = again.getAllianceSummaries()[0];
  assert.deepEqual([sum.minBonfire, sum.minPower], [10, 50_000]);
  assert.equal(JSON.stringify(sum).includes('u1'), false);
});

test('Alte Allianzen ohne Angaben haben keine Voraussetzungen, unsinnige Werte werden begrenzt', () => {
  const store = openStore();
  store.upsertAlliance(ali('A', 'chef'));
  store.upsertAlliance(ali('B', 'chef2', { minBonfire: 99, minPower: -3 }));
  assert.deepEqual(['A', 'B'].map((id) => store.alliances.get(id)!).map((a) => [a.minBonfire, a.minPower]), [[0, 0], [25, 0]]);
});

test('Gelöschte Spieler und aufgelöste Allianzen nehmen ihre Anfragen mit, beim Google-Umzug zieht die Anfrage um', () => {
  const store = openStore();
  store.upsertAlliance(ali('A', 'chef'));
  store.upsertAlliance(ali('B', 'solo'));
  for (const [a, u] of [['A', 'u1'], ['A', 'u2'], ['B', 'u2']]) sendJoinRequest(store.joinRequests, closed(a), u, VILLAGE, Date.now());
  store.removePlayers(new Set(['u1', 'solo']));
  assert.deepEqual(store.joinRequests.open.map((r) => r.allianceId + r.uid), ['Au2']);
  renameUid(store.joinRequests, 'u2', 'google');
  assert.equal(store.joinRequests.open[0].uid, 'google');
  store.deleteAlliance('A');
  assert.deepEqual(store.joinRequests.open, []);
});

test('Briefe: Zusage und Absage nennen die Allianz, sind übersetzt, und bei der Absage steht kein Name dabei', () => {
  for (const mail of [joinAcceptedMail({ allianceId: 'A', tag: 'PRB', name: 'Probe' }, T0), joinRejectedMail({ allianceId: 'A', tag: 'PRB', name: 'Probe' }, T0)]) {
    assert.ok(mail.id.startsWith('srv_'));
    assert.match(mail.summary, /^\[PRB\] Probe /);
    for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) {
      for (const text of [mail.title, mail.summary, ...mail.body.split('\n\n')]) assert.notEqual(tm(text, lang), text, `${lang}: ${text}`);
      assert.ok(tm(mail.summary, lang).includes('Probe') && tm(mail.summary, lang).includes('PRB'));
    }
  }
});

test('Server: Voraussetzungen, Rang und Stufen kommen vom Server, Anfragen haben ein Anfragelimit', () => {
  const server = readFileSync('server.ts', 'utf8');
  const route = (name: string) => server.split(`app.post('/api/v1/alliances/${name}'`)[1].split('\n  });\n')[0];
  assert.match(server, /app\.use\('\/api\/v1\/alliances\/requests', createRateLimiter/);
  assert.match(route('join'), /unmetRequirements\(normalized, village\)/);
  assert.match(route('settings'), /body\.minBonfire !== undefined \|\|\s+body\.minPower !== undefined/);
  assert.match(route('requests/decide'), /canEditAllianceSettings\(actor\.rank\)/);
  assert.match(route('requests/decide'), /members\.length >= alliance\.memberLimit/);
  assert.match(route('requests/send'), /villageOf\(identity\.uid, body\)/);
  assert.match(route('create'), /dropPlayerRequests\(worldStore\.joinRequests, identity\.uid\)/);
  assert.match(server.split('function addAllianceMember(')[1].split('\n  }\n')[0], /dropPlayerRequests\(worldStore\.joinRequests, uid\)/);
});

test('Knopf in der Allianz-Liste: beitreten, anfragen, warten oder gesperrt', () => {
  const none = { mine: [], blocked: [], incoming: [] };
  const a = (extra: object = {}) => ({ allianceId: 'A', openJoin: false, memberCount: 3, memberLimit: 10, ...extra });
  const mine = (...ids: string[]) => ({ ...none, mine: ids.map((allianceId) => ({ allianceId, expiresAt: T0 + DAY })) });
  const kind = (al: ReturnType<typeof a>, view = none as Parameters<typeof directoryAction>[2]) => directoryAction(al, VILLAGE, view, T0).kind;
  assert.equal(kind(a({ openJoin: true })), 'join');
  assert.equal(kind(a({ openJoin: true, memberCount: 10 })), 'full');
  assert.equal(kind(a()), 'request');
  assert.equal(kind(a({ memberCount: 10 })), 'request');
  assert.equal(kind(a({ minBonfire: 10 })), 'locked');
  assert.equal(kind(a({ openJoin: true, minPower: 9000 })), 'locked');
  assert.equal(kind(a({ minBonfire: 10 }), mine('A')), 'asked');
  assert.equal(kind(a({ openJoin: true }), mine('A')), 'join');
  assert.equal(kind(a(), mine('B', 'C')), 'request');
  assert.equal(kind(a(), mine('B', 'C', 'D')), 'limit');
  assert.equal(kind(a({ openJoin: true }), mine('B', 'C', 'D')), 'join');
  const blocked = { ...none, blocked: [{ allianceId: 'A', until: T0 + HOUR + 1 }] };
  assert.deepEqual(directoryAction(a(), VILLAGE, blocked, T0), { kind: 'rejected', hours: 2 });
  assert.equal(directoryAction(a(), VILLAGE, blocked, T0 + 2 * HOUR).kind, 'request');
});

test('Allianz-Liste: Suchergebnisse zeigen den neuesten bekannten Stand', () => {
  const alt = [{ allianceId: 'A', updatedAt: 1, minPower: 5 }, { allianceId: 'B', updatedAt: 9, minPower: 5 }, { allianceId: 'C', updatedAt: 1, minPower: 5 }];
  const live = [{ allianceId: 'A', updatedAt: 2, minPower: 7 }, { allianceId: 'B', updatedAt: 3, minPower: 7 }, { allianceId: 'D', updatedAt: 3, minPower: 7 }];
  assert.deepEqual(freshest(alt, live).map((a) => a.allianceId + a.minPower), ['A7', 'B5', 'C5']);
});

test('Allianz-Fenster: Die Zahl am Reiter hat einen eigenen Stil', () => {
  assert.match(readFileSync('src/components/AllianceDashboard.tsx', 'utf8'), /ali-tab-badge">\{joinRequests\.incoming\.length\}/);
  assert.match(readFileSync('src/styles/game.css', 'utf8'), /^\.ali-tab-badge \{/m);
});

test('Punkt am Allianz-Knopf: benutzt die Klasse, die im Stil wirklich sichtbar macht', () => {
  assert.match(readFileSync('src/styles/game.css', 'utf8'), /\.tab-dot\.visible \{/);
  assert.match(readFileSync('src/components/AllianceDashboard.tsx', 'utf8'), /news = unreadChat \+ joinRequests\.incoming\.length;[^}]*classList\.toggle\('visible', !isTabActive && news > 0\)/);
});

test('Reiter der Allianz: Zahl und Sprache loesen ein Neuzeichnen aus', () => {
  const src = readFileSync('src/components/AllianceDashboard.tsx', 'utf8');
  const deps = src.slice(src.indexOf('const dashboardTabs:')).match(/\n  \}, \[([^\]]*)\]\);/)![1];
  assert.match(deps, /joinRequests\.incoming\.length/);
  assert.match(deps, /\blang\b/);
});

test('Briefe zur Anfrage liegen im Postfach unter „Allianz“', () => {
  const a = { allianceId: 'A', tag: 'AAA', name: 'Alpha' };
  assert.deepEqual([joinAcceptedMail(a, 1).category, joinRejectedMail(a, 1).category], ['alliance', 'alliance']);
});
