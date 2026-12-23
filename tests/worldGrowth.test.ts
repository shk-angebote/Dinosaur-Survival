import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';
import { GROW_BATCH, growDinoWorld, sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import { growNodeWorld, sanitizeNodeWorld } from '../src/server/nodeWorld.ts';
import { WORLD_GRID_COLS, WORLD_GRID_ROWS, isNoSpawnSpot } from '../src/shared/worldDinos.ts';
import { zoneAt } from '../src/shared/worldZones.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const startOnly = (gx: number, gy: number) => zoneAt(gx, gy) === 'start';
const newStore = () => new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'wg-'))));
const dist = (a: { xPct: number; yPct: number }, b: { xPct: number; yPct: number }) =>
  Math.hypot(((a.xPct - b.xPct) / 100) * WORLD_GRID_COLS, ((a.yPct - b.yPct) / 100) * WORLD_GRID_ROWS);

test('Dinos auffüllen: höchstens ein Durchgang, neue Kennungen, Startgebiet, Abstand, Bestand unberührt', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  const before = JSON.stringify(w);
  const added = growDinoWorld(w, 500, T0, [], seededRand(1), [], startOnly);
  assert.equal(added.length, GROW_BATCH, 'nie mehr als ein Durchgang');
  assert.equal(Object.keys(w).length, 40 + GROW_BATCH);
  assert.deepEqual(added.map((d) => d.id), Array.from({ length: GROW_BATCH }, (_, i) => `dino_${41 + i}`));
  const old = JSON.parse(before);
  for (const id of Object.keys(old)) assert.deepEqual(w[id], old[id], 'bestehende Dinos bleiben gleich');
  for (const d of added) {
    assert.equal(zoneAt((d.xPct / 100) * WORLD_GRID_COLS, (d.yPct / 100) * WORLD_GRID_ROWS), 'start');
    assert.ok(!isNoSpawnSpot((d.xPct / 100) * WORLD_GRID_COLS, (d.yPct / 100) * WORLD_GRID_ROWS));
    for (const o of Object.values(w)) if (o.id !== d.id) assert.ok(dist(d, o) >= 21.9, `Abstand ${d.id} zu ${o.id}`);
  }
  assert.equal(growDinoWorld(w, 0, T0, [], seededRand(2), [], startOnly).length, 0);
});

test('Sammelstellen auffüllen: neue Kennungen, volle Vorräte, Startgebiet', () => {
  const w = sanitizeNodeWorld(undefined);
  const added = growNodeWorld(w, 3, T0, [], seededRand(3), [], startOnly);
  assert.deepEqual(added.map((x) => x.id), ['node_49', 'node_50', 'node_51']);
  for (const x of added) {
    assert.equal(x.remaining, x.capacity);
    assert.equal(zoneAt((x.xPct / 100) * WORLD_GRID_COLS, (x.yPct / 100) * WORLD_GRID_ROWS), 'start');
  }
});

test('Laden: zusätzliche Dinos und Stellen bleiben erhalten, kaputte und fremde Kennungen fallen weg', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  growDinoWorld(w, 3, T0, [], seededRand(4), [], startOnly);
  const back = sanitizeDinoWorld(JSON.parse(JSON.stringify(w)), T0);
  assert.equal(Object.keys(back).length, 43);
  assert.deepEqual(back['dino_42'], w['dino_42']);

  const raw = JSON.parse(JSON.stringify(w));
  raw['dino_44'] = { ...raw['dino_41'], id: 'dino_44', xPct: 500 }; // außerhalb der Karte
  raw['boss_9'] = { ...raw['dino_41'], id: 'boss_9' }; // fremde Kennung
  raw['dino_123456'] = { ...raw['dino_41'], id: 'dino_123456' }; // zu lang
  assert.equal(Object.keys(sanitizeDinoWorld(raw, T0)).length, 43);

  const nodes = sanitizeNodeWorld(undefined);
  growNodeWorld(nodes, 2, T0, [], seededRand(5), [], startOnly);
  const nodesBack = sanitizeNodeWorld(JSON.parse(JSON.stringify(nodes)));
  assert.equal(Object.keys(nodesBack).length, 50);
  assert.deepEqual(nodesBack['node_50'], nodes['node_50']);
});

test('Weltwachstum im Speicher: wächst mit aktiven Spielern, füllt Schritt für Schritt, baut nie ab', () => {
  const s = newStore();
  const now = T0;
  assert.equal(s.growWorld(now, seededRand(6)).dinos.length, 0, 'ohne Spieler nichts Neues');
  for (let i = 0; i < 5; i++) s.playerSaves.set(`u${i}`, { uid: `u${i}`, schemaVersion: 1, tribeName: 'x', state: {}, updatedAt: now - 1000 } as any);
  s.playerSaves.set('alt', { uid: 'alt', schemaVersion: 1, tribeName: 'x', state: {}, updatedAt: now - 30 * 24 * 3600 * 1000 } as any);
  const first = s.growWorld(now, seededRand(7));
  assert.equal(first.dinos.length, 10, 'Ziel 50 Dinos, ein Durchgang schafft 10');
  assert.equal(first.nodes.length, 10);
  for (const p of [...first.dinos, ...first.nodes]) {
    assert.equal(zoneAt((p.xPct / 100) * WORLD_GRID_COLS, (p.yPct / 100) * WORLD_GRID_ROWS), 'start', 'Neues entsteht nur im Startgebiet');
  }
  const second = s.growWorld(now + 3000, seededRand(8));
  assert.equal(second.dinos.length, 0, 'Ziel 50 erreicht');
  assert.equal(Object.keys(s.dinoWorld).length, 50);
  assert.equal(Object.keys(s.nodeWorld).length, 58);
  // Spieler werden inaktiv: nichts wird entfernt
  for (let i = 0; i < 5; i++) s.playerSaves.delete(`u${i}`);
  assert.equal(s.growWorld(now + 6000, seededRand(9)).dinos.length, 0);
  assert.equal(Object.keys(s.dinoWorld).length, 50);
});

test('Schalter WORLD_GROWTH=false: die Welt wächst nicht', () => {
  const s = newStore();
  s.playerSaves.set('u', { uid: 'u', schemaVersion: 1, tribeName: 'x', state: {}, updatedAt: T0 } as any);
  process.env.WORLD_GROWTH = 'false';
  try {
    assert.equal(s.growWorld(T0).dinos.length, 0);
  } finally {
    delete process.env.WORLD_GROWTH;
  }
  assert.equal(s.growWorld(T0, seededRand(1)).dinos.length, 2);
});

test('Speichern und Neustart: die gewachsene Welt ist danach noch da, bei 20 aktiven Spielern 80 Dinos und 88 Stellen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wg-persist-'));
  const s = new PersistentWorldStore(new FileWorldPersistence(dir));
  for (let i = 0; i < 20; i++) s.playerSaves.set(`u${i}`, { uid: `u${i}`, schemaVersion: 1, tribeName: 'x', state: {}, updatedAt: T0 } as any);
  const rand = seededRand(11);
  for (let tick = 0; tick < 8; tick++) s.growWorld(T0 + tick * 3000, rand);
  assert.equal(Object.keys(s.dinoWorld).length, 80);
  assert.equal(Object.keys(s.nodeWorld).length, 88);
  const ids = new Set(Object.keys(s.dinoWorld));
  s.flushSync();

  const again = new PersistentWorldStore(new FileWorldPersistence(dir));
  assert.equal(Object.keys(again.dinoWorld).length, 80, 'nach dem Neustart noch alle Dinos');
  assert.equal(Object.keys(again.nodeWorld).length, 88);
  assert.deepEqual(new Set(Object.keys(again.dinoWorld)), ids);
  assert.deepEqual(again.dinoWorld['dino_80'], s.dinoWorld['dino_80']);
});
