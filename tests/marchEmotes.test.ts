import test from 'node:test';
import assert from 'node:assert/strict';
import { sendMarchEmote } from '../src/server/marchEmotes.ts';
import { EMOTE_COOLDOWN_MS, MARCH_EMOTES } from '../src/shared/marchEmotes.ts';
import { emoteBubble, squadSheetHtml, type Squad } from '../src/game/squads.ts';

const T = 1_000_000;
const marches = new Map<string, any>([
  ['pvp_1', { marchId: 'pvp_1', uid: 'a', status: 'active', endsAt: T + 60_000 }],
  ['alt', { marchId: 'alt', uid: 'a', status: 'active', endsAt: T - 1 }],
]);
const alliances: any[] = [{ allianceId: 'ali', hq: null, totems: [], construction: { id: 'bau', kind: 'nest', tileX: 5, tileY: 5, builders: [{ uid: 'a', arriveAt: T + 30_000, sentAt: T, troops: {}, heroIds: [] }] } }];
const send = (last: Map<string, number>, uid: string, marchId: unknown, emote: unknown, now = T) => {
  const r = sendMarchEmote(last, { uid, marchId, emote }, marches, alliances, now);
  return r.ok ? r.event : r.code;
};

test('Emote über dem eigenen Trupp, auch beim Bautrupp', () => {
  assert.deepEqual(send(new Map(), 'a', 'pvp_1', 'dino'), { marchId: 'pvp_1', emote: 'dino' });
  assert.deepEqual(send(new Map(), 'a', 'con:ali:bau:a', 'wave'), { marchId: 'con:ali:bau:a', emote: 'wave' });
});

test('Abgelehnt: fremder oder beendeter Trupp, unbekanntes Zeichen, Müll', () => {
  const last = new Map<string, number>();
  assert.equal(send(last, 'b', 'pvp_1', 'dino'), 'no_march');
  assert.equal(send(last, 'b', 'con:ali:bau:a', 'dino'), 'no_march');
  assert.equal(send(last, 'a', 'alt', 'dino'), 'no_march');
  assert.equal(send(last, 'a', 'con:ali:bau:a', 'dino', T + 30_000), 'no_march', 'steht schon an der Baustelle');
  for (const bad of ['<b>', undefined, {}, 'toString']) assert.equal(send(last, 'a', 'pvp_1', bad), 'invalid_emote');
  assert.equal(send(last, 'a', { x: 1 }, 'dino'), 'no_march');
  assert.equal(last.size, 0, 'eine Ablehnung startet keine Wartezeit');
});

test('Zwischen zwei Emotes liegt eine kurze Pause je Spieler', () => {
  const last = new Map<string, number>();
  assert.ok(typeof send(last, 'a', 'pvp_1', 'dino') === 'object');
  assert.equal(send(last, 'a', 'con:ali:bau:a', 'dino', T + EMOTE_COOLDOWN_MS - 1), 'wait');
  assert.ok(typeof send(last, 'a', 'pvp_1', 'dino', T + EMOTE_COOLDOWN_MS) === 'object');
});

test('Auswahl nur bei Trupps, die andere sehen, und Sprechblase über dem Trupp', () => {
  const squad = { id: 'x', own: true, title: 'Angriff', name: 'A', tag: '', fromName: '', toName: '', from: { wx: 0, wy: 0 }, to: { wx: 1, wy: 1 }, startedAt: 0, endsAt: 9, back: false, color: '#fff' } as Squad;
  const purse = { horns: 0, sapphires: 0, boosts: '' };
  assert.equal(squadSheetHtml({ ...squad, publicId: 'x' }, purse).split('data-squad-emote=').length - 1, MARCH_EMOTES.length);
  assert.doesNotMatch(squadSheetHtml(squad, purse), /data-squad-emote/);
  assert.doesNotMatch(squadSheetHtml({ ...squad, own: false, publicId: 'x' }, purse), /data-squad-emote/);
  assert.match(emoteBubble('dino', 10, 50), /🦖/);
  assert.equal(emoteBubble('unbekannt', 10, 50), '');
});
