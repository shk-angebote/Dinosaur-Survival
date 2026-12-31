import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { GiftCodeRegistry, sanitizePendingGifts } from '../src/server/giftCodeRegistry.ts';
import { KICK_MS, Moderation } from '../src/server/moderation.ts';
import { announce, createCode, listCodes, penalize, resetVillage, searchPlayers, sendGift, sendGiftToAll, stopCode, type PanelPlayerSource } from '../src/server/panelPlayers.ts';
import { GIFT_ITEMS } from '../src/shared/giftItems.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const HOUR = 3_600_000;

function world() {
  const saves = [
    { uid: 'u1', tribeName: 'Alt', updatedAt: T0 - 1000, state: { playerId: 'GB-1111-2222' } },
    { uid: 'u1_c2', tribeName: 'Falken Zwei', updatedAt: T0 - 3000, state: { playerId: 'GB-3333-4444' } },
    { uid: 'u2', tribeName: 'Bären', updatedAt: T0 - 2000, state: {} },
  ];
  const ledgers = new Map<string, EconomyLedgerDTO>([['u1', { pendingGifts: [], giftCodes: [] } as unknown as EconomyLedgerDTO]]);
  const kicked: string[] = [];
  const mails: [string, string][] = [];
  const said: string[] = [];
  const reset: string[] = [];
  const src: PanelPlayerSource = {
    resetBackup: (label) => (reset.push(label), label), resetVillage: (uid) => reset.push(uid),
    saves: () => saves,
    settlement: (uid) => (uid === 'u1' ? { tribeName: 'Falken', bonfireLevel: 7, power: 900 } : undefined),
    allianceTag: () => undefined, isOnline: (a) => a === 'u1', moderation: new Moderation(null), disconnect: (a) => kicked.push(a),
    ledger: (uid) => ledgers.get(uid), putLedger: (uid, l) => ledgers.set(uid, l),
    mail: (uid, m) => mails.push([uid, m.body]), codes: new GiftCodeRegistry(null), announce: (t) => said.push(t),
  };
  return { src, ledgers, kicked, mails, said, reset };
}

test('Suche: Name, Spieler-ID mit und ohne Striche, Kennung, leer = zuletzt aktive', () => {
  const { src } = world();
  const uids = (q: string) => searchPlayers(src, q, T0).players.map((p) => p.uid);
  assert.deepEqual(uids(''), ['u1', 'u2', 'u1_c2']);
  assert.deepEqual(uids('falken'), ['u1', 'u1_c2'], 'der Name auf der Karte zählt');
  assert.deepEqual([uids('gb-3333-4444'), uids('33334444'), uids('u1_c2'), uids('xyz')], [['u1_c2'], ['u1_c2'], ['u1_c2'], []]);
  assert.deepEqual(searchPlayers(src, 'u1_c2', T0).players.map((p) => [p.second, p.online]), [[true, true]]);
});

test('Sperre gilt für beide Charaktere, läuft ab und lässt sich aufheben', () => {
  const { src, kicked } = world();
  const m = src.moderation;
  assert.deepEqual(penalize(src, { uid: 'u1_c2', action: 'ban', minutes: 60, reason: 'Test' }, T0), { ok: true });
  assert.deepEqual(kicked, ['u1']);
  assert.ok(m.ban('u1', T0) && m.ban('u1_c2', T0) && m.anyBan(T0));
  assert.deepEqual([m.ban('u2', T0), m.ban('u1', T0 + HOUR), m.anyBan(T0 + HOUR)], [null, null, false]);
  penalize(src, { uid: 'u1', action: 'kick' }, T0);
  assert.equal(m.ban('u1', T0)?.until, T0 + HOUR, 'Rauswerfen verkürzt die Sperre nicht');
  penalize(src, { uid: 'u1', action: 'unban' }, T0);
  penalize(src, { uid: 'u1', action: 'kick' }, T0);
  assert.equal(m.ban('u1', T0)?.until, T0 + KICK_MS);
  assert.equal(m.mute('u1', T0), null);
});

test('Dorf zurücksetzen: nur mit abgetippter ID, immer erst sichern, ohne Sicherung passiert nichts', () => {
  const { src, reset } = world();
  const run = (body: Record<string, unknown>) => { const r = resetVillage(src, body, T0); return r.ok ? 'ok' : r.code; };
  assert.deepEqual([run({ uid: 'fremd', confirm: 'x' }), run({ uid: 'u1' }), run({ uid: 'u1', confirm: 'Falken' }), run({ uid: 'u1', confirm: 'GB-3333-4444' }), run({ uid: 'u2', confirm: '' })],
    ['unknown_player', 'bad_confirm', 'bad_confirm', 'bad_confirm', 'bad_confirm']);
  assert.deepEqual(reset, []);
  assert.equal(run({ uid: 'u1', confirm: ' gb-1111-2222 ' }), 'ok');
  assert.equal(run({ uid: 'u2', confirm: 'Bären' }), 'ok', 'ohne Spieler-ID zählt der Name');
  assert.deepEqual(reset, ['dorf-GB-1111-2222', 'u1', 'dorf-u2', 'u2']);
  src.resetBackup = () => { throw new Error('Platte voll'); };
  assert.equal(run({ uid: 'u1', confirm: 'GB-1111-2222' }), 'backup_failed');
  assert.equal(reset.length, 4);
});

test('Falsche Angaben werden abgelehnt', () => {
  const { src } = world();
  const code = (body: Record<string, unknown>) => (penalize(src, body, T0) as { code?: string }).code;
  assert.equal(code({ uid: 'fremd', action: 'ban', minutes: 5 }), 'unknown_player');
  for (const minutes of [undefined, 0, -5, 1.5, '60', 1e9]) assert.equal(code({ uid: 'u1', action: 'ban', minutes }), 'bad_duration');
  assert.equal(code({ uid: 'u1', action: 'löschen' }), 'bad_action');
  assert.equal(src.moderation.anyBan(T0), false);
});

test('Sperren überstehen einen Neustart, eine kaputte Datei bricht den Start ab', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mod-')), 'moderation.json');
  const m = new Moderation(file);
  m.set('bans', 'u1', null, 'dauerhaft', T0);
  m.set('mutes', 'gast', HOUR, '', T0);
  m.move('gast', 'google', T0);
  const again = new Moderation(file);
  assert.deepEqual([again.ban('u1', T0 + 1000 * HOUR)?.reason, again.mute('gast', T0), again.mute('google', T0)?.until], ['dauerhaft', null, T0 + HOUR]);
  fs.writeFileSync(file, '{kaputt');
  assert.throws(() => new Moderation(file));
});

test('Geschenk: landet einmal im Buch und übersteht das Laden', () => {
  const { src, ledgers } = world();
  const gift = { uid: 'u1', id: 'ABCDEF123456', resources: { wood: 500 }, sapphires: 20, items: { heroXp: 3, shield_1h: 1 }, message: ' Danke! ' };
  assert.deepEqual(sendGift(src, gift, T0), { ok: true });
  assert.deepEqual(sendGift(src, gift, T0), { ok: true }, 'Doppelklick');
  const stored = ledgers.get('u1')!.pendingGifts!;
  assert.equal(stored.length, 1);
  assert.deepEqual(sanitizePendingGifts(stored), stored);
  assert.deepEqual([stored[0].body, stored[0].rewards.items[0]], ['Danke!', { id: 'heroXp', label: 'Helden-XP', quantity: 3 }]);
});

test('Geschenk: auch Herrscherpunkte, Fragmente und Marschskin', () => {
  const { src, ledgers } = world();
  assert.deepEqual(sendGift(src, { uid: 'u1', id: 'ROULETTE1234', items: { rulerPoints: 100_000, obsidianFragment: 200, rulerMarchSkin: 1, rally_boost_50: 4 } }, T0), { ok: true });
  const stored = ledgers.get('u1')!.pendingGifts!;
  assert.deepEqual(sanitizePendingGifts(stored), stored);
  assert.deepEqual(stored[0].rewards.items.map((i) => i.label), ['Herrscherpunkte', 'Obsidian-Fragmente', 'Marschskin des Herrschers', 'Rallye-Tempo 50 %']);
});

test('Geschenk: Ablehnungen', () => {
  const { src } = world();
  const send = (body: Record<string, unknown>) => (sendGift(src, { uid: 'u1', id: 'ABCDEF123456', ...body }, T0) as { code?: string }).code;
  assert.equal(send({}), 'empty_gift');
  for (const bad of [{ items: { gibtsNicht: 1 } }, { items: { heroXp: -1 } }, { items: { heroXp: 1e9 } }, { resources: { gold: 1 } }, { resources: { wood: 1.5 } }, { sapphires: -3 }, { items: { obsidianFragment: 201 } }, { items: { rulerMarchSkin: 2 } }]) assert.equal(send(bad), 'bad_amount', JSON.stringify(bad));
  assert.equal(send({ items: Object.fromEntries(GIFT_ITEMS.slice(0, 21).map((i) => [i.id, 1])) }), 'too_many_kinds');
  assert.equal(send({ uid: 'u2', sapphires: 1 }), 'not_synced');
  assert.equal(send({ uid: 'fremd', sapphires: 1 }), 'unknown_player');
  for (let i = 0; i < 10; i++) assert.equal(send({ id: `GESCHENK${i}`, sapphires: 1 }), undefined);
  assert.equal(send({ id: 'GESCHENK10', sapphires: 1 }), 'mailbox_full', 'das älteste darf nicht still verschwinden');
});

test('An alle: Geschenk nur mit Buch und nie doppelt, Brief an jedes Dorf', () => {
  const { src, ledgers, mails } = world();
  const gift = { id: 'ALLE12345678', sapphires: 5 };
  assert.deepEqual(sendGiftToAll(src, gift, T0), { ok: true, sent: 1, skipped: 2 });
  sendGiftToAll(src, gift, T0);
  assert.equal(ledgers.get('u1')!.pendingGifts!.length, 1);
  assert.deepEqual(sendGiftToAll(src, { id: 'BRIEF1234567', message: 'Hallo' }, T0), { ok: true, sent: 3, skipped: 0 });
  assert.deepEqual(mails, [['u1', 'Hallo'], ['u1_c2', 'Hallo'], ['u2', 'Hallo']]);
  assert.deepEqual(sendGiftToAll(src, { id: 'LEER12345678' }, T0), { ok: false, code: 'empty_gift' });
});

test('Geschenkcodes: anlegen, zählen, ablaufen, beenden', () => {
  const { src, ledgers } = world();
  const make = (over: Record<string, unknown>) => (createCode(src, { code: 'winter', days: 7, items: { heroXp: 2 }, ...over }, T0) as { code?: string }).code;
  assert.equal(make({}), undefined);
  assert.equal(make({}), 'code_exists');
  for (const code of ['abc', 'mit leer', 'GRÜN', 'BASALT2026', 'ADMINTEST2026', 'SPIELLEITUNG-X']) assert.equal(make({ code }), 'bad_code', code);
  assert.equal(make({ code: 'LEER', items: {} }), 'empty_code');
  for (const days of [undefined, 0, 1.5, 999]) assert.equal(make({ code: 'DAUER', days }), 'bad_duration');
  assert.equal(make({ code: 'EWIG', days: null }), undefined);
  ledgers.get('u1')!.giftCodes = ['WINTER'];
  assert.deepEqual(listCodes(src, T0).map((c) => [c.code, c.uses, c.active]).sort(), [['EWIG', 0, true], ['WINTER', 1, true]]);
  assert.ok(src.codes.get('WINTER', T0 + 7 * 24 * HOUR - 1));
  assert.equal(src.codes.get('WINTER', T0 + 7 * 24 * HOUR), undefined);
  assert.deepEqual(stopCode(src, { code: 'EWIG' }, T0), { ok: true });
  assert.equal(src.codes.get('EWIG', T0), undefined);
  assert.deepEqual(stopCode(src, { code: 'EWIG' }, T0), { ok: false, code: 'unknown_code' });
  assert.equal(make({ code: 'EWIG' }), 'code_exists', 'ein beendeter Name bleibt vergeben');
});

test('Geschenkcodes: Das Ende übersteht einen Neustart', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'codes-')), 'gift-codes.json');
  const input = { title: 'T', summary: 'S', sapphires: 1 };
  const reg = new GiftCodeRegistry(file);
  reg.add({ ...input, code: 'KURZ' }, T0, T0 + HOUR);
  reg.add({ ...input, code: 'LANG' }, T0);
  const again = new GiftCodeRegistry(file);
  assert.deepEqual([again.get('KURZ', T0)?.expiresAt, again.get('KURZ', T0 + HOUR), again.get('LANG', T0 + 1e12)?.code], [T0 + HOUR, undefined, 'LANG']);
});

test('Ankündigung: Länge und leere Texte', () => {
  const { src, said } = world();
  assert.deepEqual(announce(src, { text: '  Wartung\n um 18 Uhr ' }, T0), { ok: true });
  for (const text of ['', '   ', 5, 'x'.repeat(241)]) assert.deepEqual(announce(src, { text }, T0), { ok: false, code: 'bad_text' });
  assert.deepEqual(said, ['Wartung um 18 Uhr']);
});

test('Die Geschenkliste passt zum Rucksack im Spiel', () => {
  const src = fs.readFileSync('src/game/gameRuntime.js', 'utf8').replace(/\r\n/g, '\n');
  const from = src.indexOf('const INVENTORY_ITEMS = [');
  const block = src.slice(from, src.indexOf('\n        ];', from));
  const listed = new Map(GIFT_ITEMS.map((i) => [i.id, i.name]));
  assert.equal(listed.size, GIFT_ITEMS.length, 'keine doppelte Kennung');
  const own = [...block.matchAll(/^ {12}id: '([^']+)',\n\s+name: '([^']+)'/gm)];
  assert.ok(own.length >= 20, String(own.length));
  for (const [, id, name] of own) assert.equal(listed.get(id), name, id);
});
