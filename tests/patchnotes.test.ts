import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { compareVersions, loadPatchNotes, nextVersion, patchNotesAfter, sanitizePatchNote } from '../src/server/patchnotes.ts';
import { createAdminApp } from '../src/server/adminApi.ts';
import { GiftCodeRegistry } from '../src/server/giftCodeRegistry.ts';

const note = (version: string, kind = 'patch', over: Record<string, unknown> = {}) => ({ version, kind, date: '2026-12-19', title: 'T ' + version, points: ['Punkt'], ...over });

test('Versionen werden zahlenweise verglichen (0.10.0 > 0.9.0)', () => {
  assert.ok(compareVersions('0.10.0', '0.9.0') > 0);
  assert.ok(compareVersions('0.2.1', '0.2.0') > 0);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
});

test('Nummerierung: Patch erhöht die mittlere, Hotfix die letzte Zahl', () => {
  assert.equal(nextVersion([], 'patch'), '0.1.0');
  assert.equal(nextVersion(['0.1.0'], 'patch'), '0.2.0');
  assert.equal(nextVersion(['0.1.0'], 'hotfix'), '0.1.1');
  assert.equal(nextVersion(['0.2.0', '0.2.3', '0.1.9'], 'hotfix'), '0.2.4');
  assert.equal(nextVersion(['0.2.3', '0.1.0'], 'patch'), '0.3.0');
});

test('Eintrag prüfen: ungültige werden abgelehnt, Texte gekürzt', () => {
  assert.ok(sanitizePatchNote(note('0.1.0')));
  for (const bad of [null, 'x', note('abc'), note('0.1.0', 'neu'), note('0.1.0', 'patch', { date: 'gestern' }), note('0.1.0', 'patch', { title: '' }), note('0.1.0', 'patch', { points: [] })]) {
    assert.equal(sanitizePatchNote(bad), null);
  }
  const long = sanitizePatchNote(note('0.1.0', 'patch', { title: 'x'.repeat(500), points: ['y'.repeat(900)], commit: 'zzz' }))!;
  assert.equal(long.title.length, 100);
  assert.equal(long.points[0].length, 300);
  assert.equal(long.commit, undefined);
});

function tmpDir(files: Record<string, string>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-'));
  for (const [n, c] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), c);
  return dir;
}

test('Laden: sortiert, überspringt kaputte Dateien und doppelte Nummern; fehlender Ordner ist leer', () => {
  const dir = tmpDir({
    'b.json': JSON.stringify(note('0.2.0')),
    'a.json': JSON.stringify(note('0.1.0')),
    'dup.json': JSON.stringify(note('0.1.0', 'hotfix')),
    'kaputt.json': '{nicht json',
    'leer.json': JSON.stringify({}),
    'readme.txt': 'ignoriert',
  });
  const notes = loadPatchNotes(dir);
  assert.deepEqual(notes.map((n) => n.version), ['0.1.0', '0.2.0']);
  assert.deepEqual(loadPatchNotes(path.join(dir, 'gibtsnicht')), []);
  assert.deepEqual(patchNotesAfter(notes, '0.1.0').map((n) => n.version), ['0.2.0']);
  assert.equal(patchNotesAfter(notes, 'quatsch').length, 2);
});

async function withApi(dir: string, run: (call: (p: string, auth?: boolean) => Promise<{ status: number; json: any }>) => Promise<void>) {
  const app = createAdminApp({ token: 'a'.repeat(40), registry: new GiftCodeRegistry(null), worldStore: {} as any, patchnotesDir: dir });
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as AddressInfo).port;
  const call = async (p: string, auth = true) => {
    const r = await fetch(`http://127.0.0.1:${port}${p}`, { headers: auth ? { Authorization: 'Bearer ' + 'a'.repeat(40) } : {} });
    return { status: r.status, json: await r.json() };
  };
  try {
    await run(call);
  } finally {
    server.close();
  }
}

test('Schnittstelle: Liste, after-Filter, latest, ohne Schlüssel gesperrt', async () => {
  const dir = tmpDir({ 'a.json': JSON.stringify(note('0.1.0')), 'b.json': JSON.stringify(note('0.1.1', 'hotfix')) });
  await withApi(dir, async (call) => {
    assert.equal((await call('/admin/v1/patchnotes', false)).status, 401);
    const all = await call('/admin/v1/patchnotes');
    assert.deepEqual(all.json.notes.map((n: any) => n.version), ['0.1.0', '0.1.1']);
    assert.deepEqual((await call('/admin/v1/patchnotes?after=0.1.0')).json.notes.map((n: any) => n.version), ['0.1.1']);
    assert.equal((await call('/admin/v1/patchnotes/latest')).json.note.version, '0.1.1');
  });
  await withApi(path.join(dir, 'leer'), async (call) => {
    assert.deepEqual((await call('/admin/v1/patchnotes')).json.notes, []);
    assert.equal((await call('/admin/v1/patchnotes/latest')).status, 404);
  });
});
