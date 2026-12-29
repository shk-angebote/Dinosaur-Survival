import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AccountStore, addressKey, base32, IDLE_MS, LOCK_AFTER, LOCK_MS, LoginGuard, matchTotp, SESSION_MAX_MS, Sessions, totpCode } from '../panel/auth.ts';
import { createPanel, PanelLog, parsePanelWorlds, type PanelAnswer, type WorldResult } from '../panel/server.ts';
import { GiftCodeRegistry } from '../src/server/giftCodeRegistry.ts';
import { Moderation } from '../src/server/moderation.ts';
import type { PanelPlayerSource } from '../src/server/panelPlayers.ts';
import { createPanelApi, deviceName, panelApiToken, readReports, type PanelWorldSource } from '../src/server/panelApi.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'panel-'));
const listen = async (app: http.RequestListener) => {
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => { server.closeAllConnections(); server.close(); } };
};

test('Handy-Code: Prüfwerte aus RFC 6238', () => {
  const secret = base32(Buffer.from('12345678901234567890'));
  assert.equal(secret, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(totpCode(secret, Math.floor(59 / 30)), '287082');
  assert.equal(totpCode(secret, Math.floor(1111111109 / 30)), '081804');
  assert.equal(totpCode(secret, Math.floor(20000000000 / 30)), '353130');
});

test('Handy-Code: ein Fenster davor und danach, jeder nur einmal', () => {
  const s = base32(Buffer.alloc(20, 7));
  const c = Math.floor(T0 / 30_000);
  assert.equal(matchTotp(s, totpCode(s, c - 1), T0), c - 1);
  assert.equal(matchTotp(s, totpCode(s, c + 1), T0), c + 1);
  assert.equal(matchTotp(s, totpCode(s, c - 2), T0), null);
  assert.equal(matchTotp(s, totpCode(s, c), T0, c), null);
  assert.equal(matchTotp(s, 'abcdef', T0), null);
});

test('Konten: nichts im Klartext, kaputte Datei bricht den Start ab', async () => {
  const dir = tmp();
  const s = base32(Buffer.alloc(20, 9));
  const c = Math.floor(T0 / 30_000);
  const store = new AccountStore(dir);
  assert.equal(await store.createOwner('Chef', 'nur-ein-testwort', s, 0, T0), true);
  assert.equal(await store.createOwner('Zwei', 'nur-ein-testwort', s, 0, T0), false);
  assert.ok(!fs.readFileSync(path.join(dir, 'konten.json'), 'utf8').includes('nur-ein-testwort'));
  const again = new AccountStore(dir);
  assert.equal(await again.verify('Chef', 'falsch', totpCode(s, c), T0), null);
  assert.equal(await again.verify('chef', 'nur-ein-testwort', totpCode(s, c), T0), 'Chef');
  assert.equal(await new AccountStore(dir).verify('Chef', 'nur-ein-testwort', totpCode(s, c), T0), null, 'auch nach einem Neustart nur einmal');
  fs.writeFileSync(path.join(dir, 'konten.json'), '[]');
  assert.throws(() => new AccountStore(dir));
});

test('Bremse: fünf Fehler sperren nur diese Adresse, IPv6 zählt als Heimnetz', () => {
  const g = new LoginGuard();
  for (let i = 0; i < LOCK_AFTER; i++) assert.equal(g.attempt('a', T0), 0);
  assert.ok(g.attempt('a', T0) > 0);
  assert.equal(g.attempt('b', T0), 0);
  assert.equal(g.attempt('a', T0 + LOCK_MS + 1), 0);
  const many = new LoginGuard();
  let open = 0;
  for (let i = 0; i < 50; i++) if (many.attempt(`x${i}`, T0) === 0) open++;
  assert.equal(open, 20);
  assert.equal(addressKey('2001:db8:1:2:aaaa::1'), addressKey('2001:db8:1:2:bbbb::2'));
  assert.notEqual(addressKey('2001:db8:1:2::1'), addressKey('2001:db8:1:3::1'));
  assert.equal(addressKey('::ffff:10.0.0.1'), '10.0.0.1');
});

test('Anmeldung läuft ab; die automatische Aktualisierung verlängert sie nicht', () => {
  const s = new Sessions();
  const t = s.create('Chef', T0);
  assert.equal(s.get(t, T0 + IDLE_MS - 1, false), 'Chef');
  assert.equal(s.get(t, T0 + IDLE_MS, false), null);
  const u = s.create('Chef', T0);
  let at = T0;
  while (at < T0 + SESSION_MAX_MS - IDLE_MS) assert.equal(s.get(u, (at += IDLE_MS - 1), true), 'Chef');
  assert.equal(s.get(u, T0 + SESSION_MAX_MS, true), null);
});

test('Webseite: einrichten, anmelden, abmelden und Schutz', async () => {
  const dir = tmp();
  let nowMs = T0;
  let asked = 0;
  const worlds = async (): Promise<WorldResult[]> => (asked++, [{ ok: false, name: 'Caldera 1' }]);
  const sent: any[] = [];
  const ask = async (_w: number, route: string, body?: unknown): Promise<PanelAnswer> => {
    if (body !== undefined) sent.push({ route, body });
    if (route === 'overview') return { ok: true, overview: { world: { name: 'Caldera Eins' } } };
    return route === 'players?q=u1' ? { ok: true, players: [{ uid: 'u1', name: 'Falken', playerId: 'GB-1111-2222' }] } : route.startsWith('players?') ? { ok: true, players: [] } : { ok: true };
  };
  const { app, setupCode } = createPanel({ dir, secure: true, trustProxyHops: 1, worlds, worldNames: ['Caldera 1'], ask, now: () => nowMs });
  const { base, close } = await listen(app);
  const call = async (p: string, body?: unknown, over: Record<string, string> = {}) => {
    const r = await fetch(`${base}/api/${p}`, body === undefined ? { headers: over } : { method: 'POST', headers: { 'content-type': 'application/json', origin: base, ...over }, body: JSON.stringify(body) });
    return { status: r.status, json: (await r.json()) as any, cookie: r.headers.get('set-cookie') ?? '' };
  };
  try {
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy')!, /default-src 'none'.*frame-ancestors 'none'/);
    for (const p of ['overview', 'log', 'players?world=0', 'items', 'worlds']) assert.equal((await call(p)).status, 401);
    assert.equal(asked, 0);
    assert.equal((await fetch(`${base}/..%2fauth.ts`)).status >= 400, true);

    assert.equal((await call('setup/start', { setupCode: 'falsch' })).status, 403);
    const { secret } = (await call('setup/start', { setupCode })).json;
    const code = () => totpCode(secret, Math.floor(nowMs / 30_000));
    const good = { setupCode, name: 'Chef', password: 'nur-ein-testwort' };
    assert.equal((await call('setup', { ...good, code: code() }, { origin: 'https://boese.example' })).status, 403);
    assert.equal((await call('setup', { ...good, password: 'kurz', code: code() })).status, 400);
    assert.equal((await call('setup', { ...good, setupCode: 'falsch', code: code() })).status, 403);
    const made = await call('setup', { ...good, code: code() });
    assert.equal(made.status, 200);
    assert.match(made.cookie, /^__Host-.*Path=\/; HttpOnly; SameSite=Strict; Max-Age=\d+; Secure$/);
    assert.equal((await call('setup/start', { setupCode })).status, 409);

    const cookie = made.cookie.split(';')[0];
    assert.deepEqual((await call('overview', undefined, { cookie })).json.worlds, [{ ok: false, name: 'Caldera 1' }]);
    const act = { world: 0, uid: 'u1', action: 'ban', minutes: 1440, reason: 'Beleidigung' };
    assert.equal((await call('players/action', act)).status, 401, 'nur mit Anmeldung');
    assert.equal((await call('gift', act)).status, 401);
    assert.equal((await call('players/action', { ...act, world: 5 }, { cookie })).status, 400);
    assert.equal((await call('players/action', { ...act, uid: 'fremd' }, { cookie })).status, 400);
    assert.equal(sent.length, 0);
    assert.equal((await call('players/action', act, { cookie })).status, 200);
    assert.equal((await call('gift', { world: 0, uid: 'u1', id: 'ABCDEF123456', resources: { wood: 5 }, items: { heroXp: 3 } }, { cookie })).status, 200);
    assert.deepEqual(sent.map((s) => s.route), ['players/action', 'gift']);
    const [gift, ban] = (await call('log', undefined, { cookie })).json.entries;
    assert.deepEqual([ban.who, ban.action, ban.target, ban.note], ['Chef', 'Gesperrt, 1 Tag', 'Falken (GB-1111-2222) auf Caldera 1', 'Beleidigung']);
    assert.equal(gift.note, '5 Holz, 3 × Helden-XP');
    for (const p of ['gift-all', 'codes', 'codes/stop', 'announce']) assert.equal((await call(p, { world: 'all' })).status, 401, p);
    assert.equal((await call('codes', { world: 7, code: 'WINTER' }, { cookie })).status, 400);
    const added = (await call('codes', { world: 'all', code: 'winter', days: 7, items: { heroXp: 2 } }, { cookie })).json;
    assert.deepEqual(added.results.map((r: any) => [r.world, r.ok]), [['Caldera 1', true]]);
    assert.equal(sent.at(-1).body.code, 'WINTER');
    const wipe = { world: 0, uid: 'u1', confirm: 'GB-1111-2222', reason: 'Neustart' };
    assert.equal((await call('players/reset', wipe)).status, 401, 'nur mit Anmeldung');
    assert.equal((await call('players/reset', wipe, { cookie, origin: 'https://boese.example' })).status, 403);
    assert.equal((await call('players/reset', wipe, { cookie })).status, 200);
    assert.deepEqual([sent.at(-1).route, sent.at(-1).body.confirm], ['players/reset', 'GB-1111-2222']);
    // Welt zurücksetzen: Name der Welt (nicht der aus der Liste), Passwort und ein frischer Code
    const world = { world: 0, confirm: 'Caldera Eins', password: 'nur-ein-testwort', reason: 'Neue Runde' };
    assert.equal((await call('world/reset', world)).status, 401, 'nur mit Anmeldung');
    nowMs += 30_000;
    assert.equal((await call('world/reset', { ...world, world: 'all', code: code() }, { cookie })).status, 400, 'nie alle Welten');
    assert.equal((await call('world/reset', { ...world, confirm: 'Caldera 1', code: code() }, { cookie })).status, 400);
    assert.equal((await call('world/reset', { ...world, password: 'falsch-falsch', code: code() }, { cookie })).status, 400);
    assert.equal((await call('world/reset', world, { cookie })).status, 400, 'ohne Code');
    assert.equal(sent.at(-1).route, 'players/reset', 'bis hier ging nichts an die Welt');
    assert.equal((await call('world/reset', { ...world, code: code() }, { cookie })).status, 200);
    assert.deepEqual(sent.at(-1), { route: 'world/reset', body: { confirm: 'Caldera Eins' } });
    assert.equal((await call('world/reset', { ...world, code: code() }, { cookie })).status, 400, 'jeder Code nur einmal');
    // Zurückholen braucht dieselben Bestätigungen
    nowMs += 30_000;
    assert.equal((await call('world/reset', { ...world, backup: 'a.json' }, { cookie })).status, 400, 'ohne Code');
    assert.equal((await call('world/reset', { ...world, backup: 'a.json', code: code() }, { cookie })).status, 200);
    assert.deepEqual(sent.at(-1), { route: 'world/reset', body: { confirm: 'Caldera Eins', backup: 'a.json' } });
    assert.equal((await call('logout', {}, { cookie })).status, 200);
    assert.equal((await call('overview', undefined, { cookie })).status, 401);

    const login = { name: 'Chef', password: 'nur-ein-testwort' };
    assert.equal((await call('login', { ...login, code: code() })).status, 401, 'Code von der Einrichtung ist verbraucht');
    nowMs += 30_000;
    const again = await call('login', { ...login, code: code() });
    assert.equal(again.status, 200);
    const entries = (await call('log', undefined, { cookie: again.cookie.split(';')[0] })).json.entries;
    assert.deepEqual(entries.map((e: any) => e.action), ['Angemeldet', 'Anmeldung fehlgeschlagen', 'Abgemeldet', 'Welt zurückgeholt', 'Zurückholen der Welt fehlgeschlagen', 'Zurücksetzen der Welt fehlgeschlagen', 'Welt zurückgesetzt', 'Zurücksetzen der Welt fehlgeschlagen', 'Zurücksetzen der Welt fehlgeschlagen', 'Dorf zurückgesetzt', 'Geschenkcode angelegt', 'Post verschickt', 'Gesperrt, 1 Tag', 'Verwaltung eingerichtet']);

    nowMs += 120_000;
    const from = { 'x-forwarded-for': '203.0.113.9' };
    for (let i = 0; i < LOCK_AFTER; i++) assert.equal((await call('login', { ...login, password: 'falsch', code: '000000' }, from)).status, 401);
    assert.equal((await call('login', { ...login, code: code() }, from)).status, 429, 'auch richtige Daten warten jetzt');
    assert.equal((await call('login', { ...login, code: code() }, { 'x-forwarded-for': '203.0.113.10' })).status, 200);
  } finally {
    close();
  }
});

test('Teststart ohne Handy-Code: nur lokal, Passwort bleibt Pflicht', async () => {
  const worlds = async (): Promise<WorldResult[]> => [];
  assert.throws(() => createPanel({ dir: tmp(), secure: true, trustProxyHops: 0, skipCode: true, worlds, worldNames: [], ask: async () => ({ ok: false }) }));
  assert.throws(() => createPanel({ dir: tmp(), secure: false, trustProxyHops: 1, skipCode: true, worlds, worldNames: [], ask: async () => ({ ok: false }) }));
  const { app, setupCode } = createPanel({ dir: tmp(), secure: false, trustProxyHops: 0, skipCode: true, worlds, worldNames: [], ask: async () => ({ ok: false }) });
  const { base, close } = await listen(app);
  const post = async (p: string, body: unknown) => (await fetch(`${base}/api/${p}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: JSON.stringify(body) })).status;
  try {
    assert.equal(await post('setup', { setupCode, name: 'Test', password: 'nur-ein-testwort' }), 200);
    assert.equal(await post('login', { name: 'Test', password: 'falsch' }), 401);
    assert.equal(await post('login', { name: 'Test', password: 'nur-ein-testwort' }), 200);
  } finally {
    close();
  }
});

test('Events: nur angemeldet, bekannte Aktionen, eine Welt, alles im Protokoll', async () => {
  const dir = tmp();
  const asked: unknown[] = [];
  let answer: { ok: boolean; code?: string } = { ok: true };
  const { app, setupCode } = createPanel({ dir, secure: false, trustProxyHops: 0, skipCode: true, worlds: async () => [], worldNames: ['Eins', 'Zwei'], ask: async (w, route, body) => { asked.push([w, route, body]); return answer; } });
  const { base, close } = await listen(app);
  let cookie = '';
  const post = async (p: string, body: unknown) => {
    const r = await fetch(`${base}/api/${p}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base, cookie }, body: JSON.stringify(body) });
    cookie ||= r.headers.get('set-cookie')?.split(';')[0] ?? '';
    return { status: r.status, body: (await r.json()) as { error?: string } };
  };
  try {
    const move = { world: 1, kind: 'caves', action: 'move', start: T0, at: T0 + 3_600_000, minutes: 30 };
    assert.equal((await post('events', move)).status, 401);
    await post('setup', { setupCode, name: 'Test', password: 'nur-ein-testwort' });
    assert.equal((await post('events', { ...move, kind: 'toString' })).status, 400);
    assert.equal((await post('events', { ...move, action: 'constructor' })).status, 400);
    assert.equal((await post('events', { ...move, world: 'all' })).status, 400);
    assert.equal(asked.length, 0);
    assert.equal((await post('events', move)).status, 200);
    assert.deepEqual(asked, [[1, 'events', { kind: 'caves', action: 'move', start: T0, at: T0 + 3_600_000, minutes: 30 }]]);
    answer = { ok: false, code: 'overlap' };
    assert.match((await post('events', move)).body.error ?? '', /schon ein Termin/);
    const lines = new PanelLog(dir).latest(9).filter((e) => e.action.startsWith('Höhlenkampf'));
    assert.deepEqual(lines.map((e) => [e.action, e.target]), [['Höhlenkampf verschoben', 'Zwei']], 'abgelehnte Änderungen stehen nicht im Protokoll');
  } finally {
    close();
  }
});

const source = (dataDir: string): PanelWorldSource => ({
  world: { id: 'w1', name: 'Welt' }, dataDir, online: () => 0, villages: () => 3, alliances: () => 1,
  lastSeen: () => [T0 - 1000, T0 - 3 * 86_400_000, T0 - 30 * 86_400_000], phase: () => 1, startedAt: () => T0, events: () => [], version: () => '1.0.0',
  playerName: (uid) => (uid === 'u1' ? 'Falken' : undefined), eventPlans: () => [], changeEvent: () => ({ ok: true }), resetWorld: () => {}, restoreWorld: () => {}, restart: () => {},
});

const noPlayers: PanelPlayerSource = {
  resetBackup: () => '', resetVillage: () => {}, saves: () => [], settlement: () => undefined, allianceTag: () => undefined, isOnline: () => false,
  moderation: new Moderation(null), disconnect: () => {}, ledger: () => undefined, putLedger: () => {}, mail: () => {}, codes: new GiftCodeRegistry(null), announce: () => {},
};

test('Welt-Schnittstelle: nur mit Schlüssel, ohne interne Kennungen', async () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'backups'));
  fs.writeFileSync(path.join(dir, 'backups', 'world-state-2027-01-10T11-00-00-000Z.json'), '{}');
  fs.writeFileSync(path.join(dir, 'client-reports.log'), [
    JSON.stringify({ at: new Date(T0 - 1000).toISOString(), uid: 'u1', agent: 'Mozilla/5.0 (iPhone; CPU)', kind: 'crash', note: 'x', trail: ['Jagd'], durationMs: 0 }),
    '{kaputt', JSON.stringify({ at: new Date(T0 - 2 * 86_400_000).toISOString(), uid: 'geheim-uid', kind: 'lost', durationMs: 5000 }),
  ].join('\n'));
  assert.throws(() => createPanelApi('kurz', source(dir), noPlayers));
  const token = 'k'.repeat(40);
  const { base, close } = await listen(createPanelApi(token, source(dir), noPlayers, () => T0));
  try {
    assert.equal((await fetch(`${base}/panel/v1/overview`)).status, 401);
    assert.equal((await fetch(`${base}/panel/v1/overview`, { headers: { authorization: `Bearer ${'x'.repeat(40)}` } })).status, 401);
    const text = await (await fetch(`${base}/panel/v1/overview`, { headers: { authorization: `Bearer ${token}` } })).text();
    assert.ok(!text.includes('geheim-uid'));
    const o = JSON.parse(text).overview;
    assert.deepEqual([o.online, o.activeDay, o.activeWeek, o.crashesDay, o.lostDay, o.backup.count], [0, 1, 2, 1, 0, 1]);
    assert.deepEqual([o.reports.length, o.reports[0].player, o.reports[0].device, o.reports[1].player], [2, 'Falken', 'iPhone', 'Unbekannt']);
  } finally {
    close();
  }
});

test('Schlüssel: live nur aus der Einstellung, lokal für beide Programme derselbe', () => {
  const file = path.join(tmp(), '.panel-key');
  assert.equal(panelApiToken({}, true, file), '');
  assert.equal(fs.existsSync(file), false);
  const key = panelApiToken({}, false, file);
  assert.equal(key.length, 64);
  assert.equal(panelApiToken({}, false, file), key);
});

test('Einstellungen und Geräte', () => {
  assert.deepEqual(parsePanelWorlds('A=http://127.0.0.1:3011, B=http://127.0.0.1:3012').map((w) => w.name), ['A', 'B']);
  for (const bad of ['', 'http://127.0.0.1:3011', 'A=http://beispiel.de:80']) assert.throws(() => parsePanelWorlds(bad));
  assert.equal(deviceName('Mozilla/5.0 (Linux; Android 14)'), 'Android');
  assert.deepEqual(readReports(path.join(tmp(), 'fehlt'), () => ''), []);
});
