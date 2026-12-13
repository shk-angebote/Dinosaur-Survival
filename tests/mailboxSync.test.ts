import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MailboxFiles } from '../src/server/mailboxFiles.ts';
import { runMailboxSync } from '../src/services/mailboxSync.ts';
import { MAIL_MAX_CHARS } from '../src/shared/mailSync.ts';

const mail = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, category: 'combat', title: id, sender: 's', summary: '', body: 'b', createdAt: 100, read: false, starred: false, ...over }) as any;

const server = () => new MailboxFiles(mkdtempSync(join(tmpdir(), 'mailsync-')));

/** Ein Gerät: eigener Browser-Speicher und eigene Briefliste. */
function device(box: MailboxFiles, uid = 'u', entries: any[] = []) {
  const store = new Map<string, string>();
  const d = {
    uid,
    entries,
    during: null as null | (() => void),
    async sync() {
      await runMailboxSync({
        uid: d.uid,
        storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
        read: () => d.entries,
        replace: (next) => (d.entries = next),
        post: async (req) => {
          // wie über das Netz: nur JSON
          const sent = JSON.parse(JSON.stringify(req));
          const res = box.sync(d.uid, sent);
          d.during?.();
          d.during = null;
          return JSON.parse(JSON.stringify({ rev: res.rev, entries: res.rev === sent.rev ? undefined : res.entries }));
        },
      });
    },
    ids: () => d.entries.map((m) => m.id).sort(),
  };
  return d;
}

test('vorhandene Briefe wandern hoch und erscheinen auf dem zweiten Geraet', async () => {
  const box = server();
  const a = device(box, 'u', [mail('a1')]);
  const b = device(box);
  await a.sync();
  await b.sync();
  assert.deepEqual(b.ids(), ['a1']);
});

test('gelesen und geloescht gelten auf beiden Geraeten', async () => {
  const box = server();
  const a = device(box, 'u', [mail('x'), mail('y')]);
  const b = device(box);
  await a.sync();
  await b.sync();
  b.entries = b.entries.filter((m) => m.id !== 'y').map((m) => ({ ...m, read: true }));
  await b.sync();
  await a.sync();
  assert.deepEqual(a.ids(), ['x']);
  assert.equal(a.entries[0].read, true);
});

test('was waehrend der Anfrage passiert, geht nicht verloren', async () => {
  const box = server();
  const a = device(box, 'u', [mail('x')]);
  const b = device(box, 'u', [mail('vom_anderen')]);
  await b.sync();
  a.during = () => {
    a.entries = [mail('frisch'), ...a.entries.map((m) => ({ ...m, starred: true }))];
  };
  await a.sync();
  assert.deepEqual(a.ids(), ['frisch', 'vom_anderen', 'x']);
  assert.equal(a.entries.find((m) => m.id === 'x')!.starred, true);
  await a.sync();
  assert.deepEqual(box.load('u').entries.map((m) => m.id).sort(), ['frisch', 'vom_anderen', 'x']);
  assert.equal(box.load('u').entries.find((m) => m.id === 'x')!.starred, true);
});

test('Briefe vom Server erscheinen', async () => {
  const box = server();
  const a = device(box);
  await a.sync();
  box.deliver('u', mail('bericht'));
  await a.sync();
  assert.deepEqual(a.ids(), ['bericht']);
});

test('ein zu grosser Brief bleibt lokal erhalten', async () => {
  const box = server();
  const a = device(box, 'u', [mail('riesig', { body: 'x'.repeat(MAIL_MAX_CHARS) }), mail('klein')]);
  await a.sync();
  await a.sync();
  assert.deepEqual(a.ids(), ['klein', 'riesig']);
});

test('Kontowechsel im selben Browser vermischt die Postfaecher nicht', async () => {
  const box = server();
  const a = device(box, 'eins', [mail('nur_eins')]);
  await a.sync();
  a.uid = 'zwei';
  await a.sync();
  assert.deepEqual(a.ids(), []);
  assert.deepEqual(box.load('zwei').entries, []);
  a.uid = 'eins';
  await a.sync();
  assert.deepEqual(a.ids(), ['nur_eins']);
});
