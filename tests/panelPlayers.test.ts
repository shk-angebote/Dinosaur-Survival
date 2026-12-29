import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { sanitizePendingGifts } from '../src/server/giftCodeRegistry.ts';
import { KICK_MS, Moderation } from '../src/server/moderation.ts';
import { penalize, searchPlayers, sendGift, type PanelPlayerSource } from '../src/server/panelPlayers.ts';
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
  const src: PanelPlayerSource = {
    saves: () => saves,
    settlement: (uid) => (uid === 'u1' ? { tribeName: 'Falken', bonfireLevel: 7, power: 900 } : undefined),
    allianceTag: () => undefined, isOnline: (a) => a === 'u1', moderation: new Moderation(null), disconnect: (a) => kicked.push(a),
    ledger: (uid) => ledgers.get(uid), putLedger: (uid, l) => ledgers.set(uid, l),
  };
  return { src, ledgers, kicked };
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

test('Geschenk: Ablehnungen', () => {
  const { src } = world();
  const send = (body: Record<string, unknown>) => (sendGift(src, { uid: 'u1', id: 'ABCDEF123456', ...body }, T0) as { code?: string }).code;
  assert.equal(send({}), 'empty_gift');
  for (const bad of [{ items: { gibtsNicht: 1 } }, { items: { heroXp: -1 } }, { items: { heroXp: 1e9 } }, { resources: { gold: 1 } }, { resources: { wood: 1.5 } }, { sapphires: -3 }]) assert.equal(send(bad), 'bad_amount', JSON.stringify(bad));
  assert.equal(send({ items: Object.fromEntries(GIFT_ITEMS.slice(0, 21).map((i) => [i.id, 1])) }), 'too_many_kinds');
  assert.equal(send({ uid: 'u2', sapphires: 1 }), 'not_synced');
  assert.equal(send({ uid: 'fremd', sapphires: 1 }), 'unknown_player');
  for (let i = 0; i < 10; i++) assert.equal(send({ id: `GESCHENK${i}`, sapphires: 1 }), undefined);
  assert.equal(send({ id: 'GESCHENK10', sapphires: 1 }), 'mailbox_full', 'das älteste darf nicht still verschwinden');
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
