import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BACKUP_KEEP_COUNT, FileWorldPersistence } from '../src/server/worldPersistence.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';

const START = 1_800_000_000_000;
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ashvale-test-'));
const names = (d: string) => fs.readdirSync(d).sort();

/** Unterdrückt erwartete Fehlermeldungen im Testlauf. */
function quiet<T>(fn: () => T): T {
  const e = console.error;
  const w = console.warn;
  console.error = () => {};
  console.warn = () => {};
  try {
    return fn();
  } finally {
    console.error = e;
    console.warn = w;
  }
}

test('Ohne Datei startet eine frische Welt', () => {
  assert.equal(new FileWorldPersistence(tempDir()).load(), null);
});

test('Speichern und Laden: Stand bleibt erhalten, keine Hilfsdatei übrig', () => {
  const dir = tempDir();
  const p = new FileWorldPersistence(dir, { now: () => START });
  p.save(JSON.stringify({ a: 1 }));
  assert.ok(names(dir).includes('world-state.json'));
  assert.ok(!names(dir).includes('world-state.json.tmp'));
  const loaded = new FileWorldPersistence(dir, { now: () => START }).load();
  assert.equal(loaded?.source, 'main');
  assert.equal(JSON.parse(loaded!.raw).a, 1);
});

test('Backups: enthalten den vorherigen Stand, höchstens alle 30 Minuten', () => {
  const dir = tempDir();
  let clock = START;
  const p = new FileWorldPersistence(dir, { now: () => clock });
  p.save(JSON.stringify({ v: 1 }));
  assert.ok(!fs.existsSync(path.join(dir, 'backups')), 'beim ersten Speichern gibt es nichts zu sichern');
  clock += 60_000;
  p.save(JSON.stringify({ v: 2 }));
  const first = fs.readdirSync(path.join(dir, 'backups'));
  assert.equal(first.length, 1);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'backups', first[0]), 'utf8')).v, 1);
  clock += 5 * 60_000;
  p.save(JSON.stringify({ v: 3 }));
  assert.equal(fs.readdirSync(path.join(dir, 'backups')).length, 1);
  clock += 31 * 60_000;
  p.save(JSON.stringify({ v: 4 }));
  assert.equal(fs.readdirSync(path.join(dir, 'backups')).length, 2);
});

test('Defekte Hauptdatei: wird aufgehoben, das neueste gültige Backup wird eingespielt', () => {
  const dir = tempDir();
  let clock = START;
  const p = new FileWorldPersistence(dir, { now: () => clock });
  p.save(JSON.stringify({ v: 1 }));
  clock += 60_000;
  p.save(JSON.stringify({ v: 2 }));
  clock += 31 * 60_000;
  p.save(JSON.stringify({ v: 3 }));
  fs.writeFileSync(path.join(dir, 'world-state.json'), '{"kaputt": ');
  const loaded = quiet(() => new FileWorldPersistence(dir, { now: () => clock }).load());
  assert.equal(loaded?.source, 'backup');
  assert.equal(JSON.parse(loaded!.raw).v, 2);
  assert.ok(names(dir).some((n) => n.startsWith('world-state.defekt-')));
  assert.ok(!names(dir).includes('world-state.json'));
});

test('Defekte oder leere Datei ohne Backup: frische Welt, defekte Datei bleibt erhalten', () => {
  for (const content of ['kein json', '']) {
    const dir = tempDir();
    fs.writeFileSync(path.join(dir, 'world-state.json'), content);
    assert.equal(quiet(() => new FileWorldPersistence(dir, { now: () => START }).load()), null);
    assert.ok(names(dir).some((n) => n.startsWith('world-state.defekt-')));
  }
});

test('Nur die letzten Backups bleiben erhalten', () => {
  const dir = tempDir();
  let clock = START;
  const p = new FileWorldPersistence(dir, { now: () => clock });
  p.save(JSON.stringify({ n: 0 }));
  for (let i = 1; i <= BACKUP_KEEP_COUNT + 12; i++) {
    clock += 31 * 60_000;
    p.save(JSON.stringify({ n: i }));
  }
  assert.equal(fs.readdirSync(path.join(dir, 'backups')).length, BACKUP_KEEP_COUNT);
});

test('Datei bewusst entfernt: frische Welt, Backups werden nicht automatisch zurückgespielt', () => {
  const dir = tempDir();
  let clock = START;
  const p = new FileWorldPersistence(dir, { now: () => clock });
  p.save(JSON.stringify({ n: 0 }));
  clock += 31 * 60_000;
  p.save(JSON.stringify({ n: 1 }));
  fs.renameSync(path.join(dir, 'world-state.json'), path.join(dir, 'world-state.alt.json'));
  assert.equal(new FileWorldPersistence(dir, { now: () => clock }).load(), null);
});

test('Gesamte Welt: Siedlung überlebt einen Neustart', () => {
  const dir = tempDir();
  let store = new PersistentWorldStore(new FileWorldPersistence(dir));
  store.upsertSettlement({ uid: 'guest_test1', tribeName: 'Testclan', bonfireLevel: 3, power: 120, tileX: 10, tileY: 12, chunkKey: '0_0', updatedAt: Date.now() });
  store.flushSync();
  store = new PersistentWorldStore(new FileWorldPersistence(dir));
  assert.equal(store.settlements.get('guest_test1')?.tribeName, 'Testclan');
});

test('Gesamte Welt: beschädigte Datei führt NICHT zu einer leeren Welt', () => {
  const dir = tempDir();
  let store = new PersistentWorldStore(new FileWorldPersistence(dir));
  store.upsertSettlement({ uid: 'guest_test1', tribeName: 'Testclan', bonfireLevel: 3, power: 120, tileX: 10, tileY: 12, chunkKey: '0_0', updatedAt: Date.now() });
  store.flushSync();
  store.upsertSettlement({ uid: 'guest_test2', tribeName: 'Zweitclan', bonfireLevel: 1, power: 10, tileX: 20, tileY: 22, chunkKey: '0_0', updatedAt: Date.now() });
  store.flushSync();
  fs.writeFileSync(path.join(dir, 'world-state.json'), '{ abgebrochen');
  const restored = quiet(() => new PersistentWorldStore(new FileWorldPersistence(dir)));
  assert.equal(restored.settlements.get('guest_test1')?.tribeName, 'Testclan');
  restored.flushSync();
  assert.doesNotThrow(() => JSON.parse(fs.readFileSync(path.join(dir, 'world-state.json'), 'utf8')));
  assert.ok(names(dir).some((n) => n.startsWith('world-state.defekt-')));
});
