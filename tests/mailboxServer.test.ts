import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAIL_MAX, MAIL_MAX_CHARS, sanitizeMail } from '../src/shared/mailSync.ts';
import { MailboxFiles } from '../src/server/mailboxFiles.ts';

const mail = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, category: 'combat', title: id, sender: 's', summary: '', body: 'b', createdAt: 100, read: false, ...over }) as any;
const dir = () => mkdtempSync(join(tmpdir(), 'mail-'));
const ids = (box: { entries: Array<{ id: string }> }) => box.entries.map((m) => m.id);

test('nur gueltige Briefe: Kennung, Kategorie, Groesse', () => {
  assert.equal(sanitizeMail(mail('m1'))?.id, 'm1');
  for (const bad of [null, mail(''), mail('x'.repeat(200)), mail('m', { category: 'boese' }), mail('m', { createdAt: 'gestern' }), mail('m', { body: 'x'.repeat(MAIL_MAX_CHARS) })]) {
    assert.equal(sanitizeMail(bad), null);
  }
});

test('Briefe bleiben nach Neustart, neueste zuerst, jeder sieht nur seine', () => {
  const d = dir();
  const a = new MailboxFiles(d);
  a.sync('u1', { upsert: [mail('alt', { createdAt: 1 }), mail('neu', { createdAt: 2 })], remove: [] });
  a.sync('u2', { upsert: [mail('fremd')], remove: [] });
  const b = new MailboxFiles(d);
  assert.deepEqual(ids(b.load('u1')), ['neu', 'alt']);
  assert.deepEqual(ids(b.load('u2')), ['fremd']);
});

test('gelesen und markiert folgen der letzten Meldung, eingesammelt bleibt eingesammelt', () => {
  const f = new MailboxFiles(dir());
  f.sync('u', { upsert: [mail('m', { rewards: { claimed: true } })], remove: [] });
  const box = f.sync('u', { upsert: [mail('m', { read: true, starred: true, body: 'anders', rewards: { claimed: false } })], remove: [] });
  assert.equal(box.entries[0].read, true);
  assert.equal(box.entries[0].starred, true);
  assert.equal(box.entries[0].body, 'b');
  assert.equal(box.entries[0].rewards?.claimed, true);
});

test('geloeschte Briefe kommen nicht zurueck', () => {
  const f = new MailboxFiles(dir());
  f.sync('u', { upsert: [mail('m')], remove: [] });
  f.sync('u', { upsert: [], remove: ['m'] });
  assert.deepEqual(ids(f.sync('u', { upsert: [mail('m')], remove: [] })), []);
});

test('hoechstens MAIL_MAX Briefe', () => {
  const f = new MailboxFiles(dir());
  const many = Array.from({ length: MAIL_MAX + 5 }, (_, i) => mail(`m${i}`, { createdAt: i }));
  const box = f.sync('u', { upsert: many, remove: [] });
  assert.equal(box.entries.length, MAIL_MAX);
  assert.equal(box.entries[0].id, `m${MAIL_MAX + 4}`);
});

test('die Stand-Nummer steigt nur bei Aenderungen', () => {
  const f = new MailboxFiles(dir());
  const first = f.sync('u', { upsert: [mail('m')], remove: [] });
  assert.equal(f.sync('u', { upsert: [], remove: [] }).rev, first.rev);
  assert.equal(f.sync('u', { upsert: [mail('m')], remove: [] }).rev, first.rev);
  assert.ok(f.deliver('u', mail('server')).rev > first.rev);
});

test('Gast wird Google-Konto: Briefe ziehen mit um', () => {
  const f = new MailboxFiles(dir());
  f.sync('gast', { upsert: [mail('g')], remove: [] });
  f.sync('google', { upsert: [mail('alt', { createdAt: 1 })], remove: [] });
  f.move('gast', 'google');
  assert.deepEqual(ids(f.load('google')), ['g', 'alt']);
  assert.deepEqual(ids(f.load('gast')), []);
});

test('eine defekte Datei wird aufgehoben statt ueberschrieben', () => {
  const d = dir();
  new MailboxFiles(d).sync('u', { upsert: [mail('m')], remove: [] });
  writeFileSync(join(d, readdirSync(d)[0]), '{kaputt');
  const f = new MailboxFiles(d);
  assert.deepEqual(ids(f.load('u')), []);
  assert.ok(readdirSync(d).some((n) => n.includes('.defekt-')));
});
