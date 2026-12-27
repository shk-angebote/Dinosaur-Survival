import test from 'node:test';
import assert from 'node:assert/strict';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';
import { TILE_FREE, getStaticWorldTileState, WORLD_GRID_COLS, WORLD_GRID_ROWS } from '../src/shared/worldDinos.ts';
import { createInitialNodeWorld, nodeStatsFor, pickNodeRelocation, NODE_RESOURCES } from '../src/shared/worldNodes.ts';
import { giveBackToNode, sanitizeNodeWorld, settleNodes, takeFromNode } from '../src/server/nodeWorld.ts';

const Browser = BrowserModule as any;
const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const dist = (a: { xPct: number; yPct: number }, b: { xPct: number; yPct: number }) =>
  Math.hypot(((a.xPct - b.xPct) / 100) * WORLD_GRID_COLS, ((a.yPct - b.yPct) / 100) * WORLD_GRID_ROWS);

test('Startstellen: alle 48 identisch mit dem bisherigen Browser-Code (Ort, Rohstoff, Stufe, Vorrat, Arbeiter, Zeiten)', () => {
  Browser.populateDenseWorldSpawns();
  const mine = createInitialNodeWorld();
  assert.equal(Object.keys(mine).length, 48);
  for (const b of Browser.WORLD_NODES) {
    const m = mine[b.id];
    assert.ok(m, b.id);
    assert.deepEqual(
      { x: m.xPct, y: m.yPct, r: m.resource, l: m.level, c: m.capacity, rem: m.remaining },
      { x: b.xPct, y: b.yPct, r: b.resource, l: b.level, c: b.capacity, rem: b.capacity },
      b.id
    );
    const st = nodeStatsFor(b.resource, b.level);
    // Arbeiter, Sammelzeit: der Browser nimmt für alle Stellen die Formel (getWorldNodeInfo), nicht die Handwerte
    const meta = Browser.buildNodeMetadataForSpot(b.resource, b.level);
    assert.equal(st.workersNeeded, meta.workersNeeded, b.id);
    assert.equal(st.baseGatherSec, meta.baseGatherSec, b.id);
  }
});

test('Formel nodeStatsFor stimmt mit buildNodeMetadataForSpot im Browser überein (alle Rohstoffe, Stufe 1 bis 8)', () => {
  for (const r of NODE_RESOURCES) {
    for (let l = 1; l <= 8; l++) {
      const b = Browser.buildNodeMetadataForSpot(r, l);
      assert.deepEqual(nodeStatsFor(r, l), { capacity: b.capacity, workersNeeded: b.workersNeeded, baseGatherSec: b.baseGatherSec, respawnSec: b.respawnSec }, `${r} ${l}`);
    }
  }
});

test('Reservieren: nie mehr als der Rest, leere Stelle wird gesperrt und zum Ende der Sammelzeit neu gesetzt', () => {
  const w = sanitizeNodeWorld(undefined);
  const before = w.wood_south.remaining;
  const a = takeFromNode(w, 'wood_south', 50, T0 + 60_000);
  assert.ok(a.ok && a.taken === 50);
  assert.equal(w.wood_south.remaining, before - 50);
  const b = takeFromNode(w, 'wood_south', 500, T0 + 90_000);
  assert.ok(b.ok && b.taken === before - 50, 'zweiter Trupp bekommt nur den Rest');
  assert.equal(w.wood_south.remaining, 0);
  assert.equal(w.wood_south.relocateAt, T0 + 90_000);
  const c: any = takeFromNode(w, 'wood_south', 10, T0 + 99_000);
  assert.equal(c.ok, false);
  assert.equal(c.code, 'node_empty');
  assert.equal((takeFromNode(w, 'gibt_es_nicht', 10, T0) as any).code, 'no_node');
  assert.equal((takeFromNode(w, 'fur_west', 0, T0) as any).code, 'node_empty');
});

test('Zurückgeben: Menge kommt zurück, Neusetzen wird abgesagt, Vorrat nie über Höchstwert', () => {
  const w = sanitizeNodeWorld(undefined);
  takeFromNode(w, 'fur_west', 1000, T0 + 1000);
  assert.equal(w.fur_west.remaining, 0);
  giveBackToNode(w, 'fur_west', 20);
  assert.equal(w.fur_west.remaining, 20);
  assert.equal(w.fur_west.relocateAt, undefined);
  giveBackToNode(w, 'fur_west', 99999);
  assert.equal(w.fur_west.remaining, w.fur_west.capacity);
});

test('Neusetzen: erst nach Ablauf der Zeit, dann neuer Ort/Rohstoff/Stufe, voller Vorrat, Version +1', () => {
  const w = sanitizeNodeWorld(undefined);
  const old = { ...w.stone_ne };
  takeFromNode(w, 'stone_ne', 99999, T0 + 120_000);
  assert.equal(settleNodes(w, T0 + 119_999, [], seededRand(1)).length, 0, 'zu früh');
  assert.equal(w.stone_ne.remaining, 0);
  const changed = settleNodes(w, T0 + 120_000, [], seededRand(1));
  assert.deepEqual(changed.map((x) => x.id), ['stone_ne']);
  const n = w.stone_ne;
  assert.equal(n.spawnVersion, old.spawnVersion + 1);
  assert.equal(n.updatedAt, T0 + 120_000);
  assert.equal(n.relocateAt, undefined);
  assert.equal(n.remaining, n.capacity);
  assert.equal(n.capacity, nodeStatsFor(n.resource, n.level).capacity);
  assert.ok(n.level >= 1 && n.level <= 8);
  assert.ok(dist(n, old) > 0);
});

test('Neusetzen: freies Gelände, Abstand zu anderen Stellen, Dörfern und Dinos', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const w = sanitizeNodeWorld(undefined);
    takeFromNode(w, 'wood_nw', 99999, T0);
    const village = { tileX: 400, tileY: 400 };
    settleNodes(w, T0, [village], seededRand(seed));
    const n = w.wood_nw;
    // Runden statt abschneiden: Die Lage ist in Prozent mit zwei Stellen gespeichert (Feld 424 steht da als 423,96)
    const gx = Math.round((n.xPct / 100) * WORLD_GRID_COLS);
    const gy = Math.round((n.yPct / 100) * WORLD_GRID_ROWS);
    assert.equal(getStaticWorldTileState(gx, gy), TILE_FREE, `seed ${seed}`);
    for (const o of Object.values(w)) if (o.id !== n.id) assert.ok(dist(n, o) >= 21.5, `seed ${seed} ${o.id}`);
    assert.ok(Math.hypot(gx - 401, gy - 401) >= 23.5, `seed ${seed} Dorf`);
  }
});

test('Mehrere leere Stellen werden nacheinander ohne gegenseitigen Überlapp neu gesetzt', () => {
  const w = sanitizeNodeWorld(undefined);
  for (const id of ['wood_south', 'fur_west', 'meat_west']) takeFromNode(w, id, 99999, T0);
  const changed = settleNodes(w, T0, [], seededRand(7));
  assert.equal(changed.length, 3);
  for (const a of changed) for (const b of changed) if (a.id < b.id) assert.ok(dist(a, b) >= 21.5);
});

test('Laden: kaputte oder fehlende Werte fallen auf den Startstand zurück, gültige bleiben', () => {
  const start = createInitialNodeWorld();
  const w = sanitizeNodeWorld({
    wood_south: { id: 'wood_south', xPct: 10, yPct: 20, resource: 'stone', level: 3, capacity: 200, remaining: 50, spawnVersion: 4, updatedAt: 99 },
    fur_west: { resource: 'gold', level: 3, capacity: 100, remaining: 5, xPct: 1, yPct: 1 },
    meat_west: { resource: 'meat', level: 99, capacity: 100, remaining: 5, xPct: 1, yPct: 1 },
    stone_nw: { resource: 'stone', level: 3, capacity: 100, remaining: 5000, xPct: 1, yPct: 1 },
    wood_nw: { resource: 'wood', level: 3, capacity: 100, remaining: 0, xPct: 500, yPct: 1 },
  });
  assert.deepEqual(w.wood_south, { id: 'wood_south', xPct: 10, yPct: 20, resource: 'stone', level: 3, capacity: 200, remaining: 50, spawnVersion: 4, updatedAt: 99 });
  assert.deepEqual(w.fur_west, start.fur_west);
  assert.deepEqual(w.meat_west, start.meat_west);
  assert.equal(w.stone_nw.remaining, 100, 'Vorrat wird auf den Höchstwert begrenzt');
  assert.deepEqual(w.wood_nw, start.wood_nw);
  assert.equal(Object.keys(sanitizeNodeWorld('müll')).length, 48);
});
