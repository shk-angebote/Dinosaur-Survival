import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BACKUP_KEEP_COUNT, BACKUP_INTERVAL_MS } from '../src/server/worldPersistence.ts';
import { SqliteWorldPersistence } from '../src/server/sqlitePersistence.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';

const START = 1_800_000_000_000;
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ashvale-sql-'));
const names = (d: string) => fs.readdirSync(d).sort();

function quiet<T>(fn: () => T): T {
  const e = console.error;
  const w = console.warn;
  const l = console.log;
  console.error = () => {};
  console.warn = () => {};
  console.log = () => {};
  try {
    return fn();
  } finally {
    console.error = e;
    console.warn = w;
    console.log = l;
  }
}

test('SQLite: ohne Daten startet eine frische Welt', () => {
  assert.equal(new SqliteWorldPersistence(tempDir()).load(), null);
});

test('SQLite: Speichern und Laden über neue Instanz, Stand bleibt erhalten', () => {
  const dir = tempDir();
  new SqliteWorldPersistence(dir, { now: () => START }).save(JSON.stringify({ a: 1 }));
  const loaded = new SqliteWorldPersistence(dir, { now: () => START }).load();
  assert.equal(loaded?.source, 'main');
  assert.equal(JSON.parse(loaded!.raw).a, 1);
});

test('SQLite: zweites Speichern überschreibt den Stand, nichts bleibt doppelt', () => {
  const dir = tempDir();
  const p = new SqliteWorldPersistence(dir, { now: () => START });
  p.save(JSON.stringify({ a: 1 }));
  p.save(JSON.stringify({ a: 2 }));
  assert.equal(JSON.parse(new SqliteWorldPersistence(dir).load()!.raw).a, 2);
  const db = new DatabaseSync(path.join(dir, 'world.db'));
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM kv WHERE key = ?').get('a') as { n: number }).n, 1);
  db.close();
});

test('SQLite: alte Weltdatei wird beim ersten Start übernommen und bleibt unverändert liegen', () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, 'world-state.json'), JSON.stringify({ alt: true }), 'utf8');
  const loaded = new SqliteWorldPersistence(dir, { now: () => START }).load();
  assert.equal(JSON.parse(loaded!.raw).alt, true);
  assert.ok(names(dir).includes('world-state.json'), 'alte Datei darf nicht gelöscht werden');
  // Ab jetzt gilt die Datenbank, nicht mehr die alte Datei.
  fs.writeFileSync(path.join(dir, 'world-state.json'), JSON.stringify({ alt: 'geaendert' }), 'utf8');
  const again = new SqliteWorldPersistence(dir, { now: () => START }).load();
  assert.equal(JSON.parse(again!.raw).alt, true);
});

test('SQLite: defekte alte Weltdatei wird nicht übernommen und nicht gelöscht', () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, 'world-state.json'), '{kaputt', 'utf8');
  const loaded = quiet(() => new SqliteWorldPersistence(dir, { now: () => START }).load());
  assert.equal(loaded, null);
  assert.equal(fs.readFileSync(path.join(dir, 'world-state.json'), 'utf8'), '{kaputt');
});

test('SQLite: defekter Gesamtstand einer Stufe-1-Datenbank wird nicht übernommen, Wiederherstellung aus dem neuesten Backup', () => {
  const dir = tempDir();
  // Ein gültiges Backup anlegen (über eine normale Datenbank), dann eine Stufe-1-Datenbank mit defektem Eintrag bauen.
  const first = new SqliteWorldPersistence(dir, { now: () => START });
  first.save(JSON.stringify({ stand: 'gut' }));
  first.snapshotNow();
  first.close();
  fs.rmSync(path.join(dir, 'world.db'));
  const db = new DatabaseSync(path.join(dir, 'world.db'));
  db.exec('CREATE TABLE world (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL, saved_at INTEGER NOT NULL)');
  db.prepare('INSERT INTO world (id, json, saved_at) VALUES (1, ?, ?)').run('{kaputt', START);
  db.close();
  const loaded = quiet(() => new SqliteWorldPersistence(dir, { now: () => START + 1000 }).load());
  assert.equal(loaded?.source, 'backup');
  assert.equal(JSON.parse(loaded!.raw).stand, 'gut');
  const db2 = new DatabaseSync(path.join(dir, 'world.db'));
  const row = db2.prepare('SELECT json FROM world WHERE id = 1').get() as { json: string };
  db2.close();
  assert.equal(row.json, '{kaputt', 'der defekte Eintrag darf nicht gelöscht werden');
});

test('SQLite: Backups höchstens alle 30 Minuten und nur die letzten BACKUP_KEEP_COUNT', () => {
  const dir = tempDir();
  let now = START;
  const p = new SqliteWorldPersistence(dir, { now: () => now });
  p.save(JSON.stringify({ n: 0 })); // erstes Speichern: noch nichts zu sichern
  p.save(JSON.stringify({ n: 1 }));
  p.save(JSON.stringify({ n: 2 })); // gleiche Zeit: kein zweites Backup
  assert.equal(names(path.join(dir, 'backups')).length, 1);
  for (let i = 0; i < BACKUP_KEEP_COUNT + 5; i++) {
    now += BACKUP_INTERVAL_MS + 1000;
    p.save(JSON.stringify({ n: 10 + i }));
  }
  assert.equal(names(path.join(dir, 'backups')).length, BACKUP_KEEP_COUNT);
});

test('SQLite: PersistentWorldStore speichert und lädt eine Welt über die Datenbank', () => {
  const dir = tempDir();
  const first = new PersistentWorldStore(new SqliteWorldPersistence(dir));
  first.setAvatar('u1', { type: 'hero', heroId: 'mira' });
  first.flushSync();
  const second = new PersistentWorldStore(new SqliteWorldPersistence(dir));
  assert.deepEqual(second.getAvatar('u1'), { type: 'hero', heroId: 'mira' });
  assert.ok(names(dir).includes('world.db'));
});
