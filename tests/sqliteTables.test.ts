import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SqliteWorldPersistence } from '../src/server/sqlitePersistence.ts';

const START = 1_800_000_000_000;
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ashvale-tab-'));

function quiet<T>(fn: () => T): T {
  const e = console.error, w = console.warn, l = console.log;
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

const world = () => ({
  version: 4,
  resetVersion: 'r1',
  savedAt: START,
  settlements: [
    { uid: 'u1', tileX: 1, tileY: 2, tribeName: 'Eins' },
    { uid: 'u2', tileX: 3, tileY: 4, tribeName: 'Zwei' },
  ],
  chatHistory: [{ messageId: 'm1', text: 'hallo' }],
  playerSaves: { u1: { state: { wood: 5 }, updatedAt: 10 }, u2: { state: { wood: 7 }, updatedAt: 11 } },
  trades: [{ tradeId: 't1' }],
  dynamicSpawns: [],
  dinoWorld: { dinos: [1, 2, 3] },
  nodeWorld: { nodes: [] },
  bossWorld: { boss: null },
  nests: { a: 1 },
  rallies: [],
  pvpAttacks: [],
  volcanoState: { phase: 'x' },
  alliances: [{ allianceId: 'a1', name: 'Bund', members: [] }],
  allianceChats: { a1: [{ messageId: 'c1', text: 'hi' }] },
  allianceNodes: [{ nodeId: 'n1' }],
  economyLedgers: { u1: { atMs: 5, resources: { wood: 1 } }, u2: { atMs: 6, resources: { wood: 2 } } },
  avatars: { u1: { type: 'hero', heroId: 'mira' } },
  zukunftsfeld: { neu: true },
});

const load = (dir: string) => JSON.parse(new SqliteWorldPersistence(dir, { now: () => START }).load()!.raw);

test('Tabellen: Gesamtstand kommt nach Aufteilen und Zusammensetzen identisch zurück', () => {
  const dir = tempDir();
  new SqliteWorldPersistence(dir, { now: () => START }).saveSnapshot(world());
  assert.deepEqual(load(dir), world());
});

test('Tabellen: nur geänderte Zeilen werden geschrieben', () => {
  const dir = tempDir();
  const p = new SqliteWorldPersistence(dir, { now: () => START });
  p.saveSnapshot(world());
  assert.ok(p.lastWriteStats.rowsWritten >= 5, 'erstes Speichern schreibt alles');
  p.saveSnapshot(world());
  assert.equal(p.lastWriteStats.rowsWritten, 0, 'unveränderte Welt schreibt nichts');
  const w = world();
  w.economyLedgers.u1.resources.wood = 99;
  p.saveSnapshot(w);
  assert.equal(p.lastWriteStats.rowsWritten, 1, 'nur die Zeile von Spieler u1');
  const w2 = world();
  w2.economyLedgers.u1.resources.wood = 99;
  w2.dinoWorld = { dinos: [9] };
  w2.allianceChats.a1.push({ messageId: 'c2', text: 'zwei' });
  p.saveSnapshot(w2);
  assert.equal(p.lastWriteStats.rowsWritten, 2, 'gemeinsamer Teil und Allianzzeile');
  assert.equal(JSON.parse(new SqliteWorldPersistence(dir).load()!.raw).dinoWorld.dinos[0], 9);
});

test('Tabellen: nach Neustart schreibt das erste Speichern nur Geändertes', () => {
  const dir = tempDir();
  new SqliteWorldPersistence(dir, { now: () => START }).saveSnapshot(world());
  const p = new SqliteWorldPersistence(dir, { now: () => START });
  p.load();
  p.saveSnapshot(world());
  assert.equal(p.lastWriteStats.rowsWritten, 0);
});

test('Tabellen: entfernte Spieler und Allianzen verschwinden', () => {
  const dir = tempDir();
  const p = new SqliteWorldPersistence(dir, { now: () => START });
  p.saveSnapshot(world());
  const w = world();
  w.settlements = [w.settlements[0]];
  delete (w.playerSaves as Record<string, unknown>).u2;
  delete (w.economyLedgers as Record<string, unknown>).u2;
  w.alliances = [];
  w.allianceChats = {} as typeof w.allianceChats;
  p.saveSnapshot(w);
  assert.ok(p.lastWriteStats.rowsDeleted >= 2);
  const back = load(dir);
  assert.equal(back.settlements.length, 1);
  assert.equal(back.playerSaves.u2, undefined);
  assert.equal(back.economyLedgers.u2, undefined);
  assert.equal((back.alliances || []).length, 0);
});

test('Tabellen: Fehler beim Aufbereiten lässt den alten Stand unangetastet', () => {
  const dir = tempDir();
  const p = new SqliteWorldPersistence(dir, { now: () => START });
  p.saveSnapshot(world());
  const bad = world() as Record<string, unknown>;
  (bad.playerSaves as Record<string, unknown>).u1 = { kaputt: BigInt(1) };
  assert.throws(() => p.saveSnapshot(bad));
  assert.deepEqual(load(dir), world());
  p.saveSnapshot(world());
  assert.equal(p.lastWriteStats.rowsWritten, 0, 'Zwischenspeicher bleibt nach Fehler korrekt');
});

test('Tabellen: Stufe-1-Datenbank (ein Gesamtstand) wird in Tabellen verteilt, alte Zeile bleibt', () => {
  const dir = tempDir();
  const db = new DatabaseSync(path.join(dir, 'world.db'));
  db.exec('CREATE TABLE world (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL, saved_at INTEGER NOT NULL)');
  db.prepare('INSERT INTO world (id, json, saved_at) VALUES (1, ?, ?)').run(JSON.stringify(world()), START);
  db.close();
  const first = quiet(() => load(dir));
  assert.deepEqual(first, world());
  const check = new DatabaseSync(path.join(dir, 'world.db'));
  assert.equal((check.prepare('SELECT COUNT(*) AS n FROM players').get() as { n: number }).n, 2);
  assert.equal((check.prepare('SELECT COUNT(*) AS n FROM world').get() as { n: number }).n, 1);
  check.close();
  // Danach zählt nur noch das Tabellenformat.
  const p = new SqliteWorldPersistence(dir, { now: () => START });
  const w = world();
  w.economyLedgers.u2.resources.wood = 42;
  p.saveSnapshot(w);
  assert.equal(load(dir).economyLedgers.u2.resources.wood, 42);
});

test('Tabellen: defekte Zelle verhindert den Start und wird nicht überschrieben', () => {
  const dir = tempDir();
  new SqliteWorldPersistence(dir, { now: () => START }).saveSnapshot(world());
  const db = new DatabaseSync(path.join(dir, 'world.db'));
  db.prepare("UPDATE players SET ledger = '{kaputt' WHERE uid = 'u1'").run();
  db.close();
  assert.throws(() => quiet(() => new SqliteWorldPersistence(dir, { now: () => START }).load()), /u1/);
  const db2 = new DatabaseSync(path.join(dir, 'world.db'));
  const row = db2.prepare("SELECT ledger FROM players WHERE uid = 'u1'").get() as { ledger: string };
  db2.close();
  assert.equal(row.ledger, '{kaputt');
});

test('Tabellen: Backup enthält den vollständigen Gesamtstand', () => {
  const dir = tempDir();
  const p = new SqliteWorldPersistence(dir, { now: () => START });
  p.saveSnapshot(world());
  p.snapshotNow();
  const files = fs.readdirSync(path.join(dir, 'backups'));
  assert.equal(files.length, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'backups', files[0]), 'utf8')), world());
});
