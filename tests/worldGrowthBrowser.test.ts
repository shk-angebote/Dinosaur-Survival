import test from 'node:test';
import assert from 'node:assert/strict';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';

const B = BrowserModule as any;

test('Browser meldet neue Dinos des Servers an (dino_41), prüft Art, Stufe und Lage', () => {
  B.populateDenseWorldSpawns();
  assert.equal(B.WORLD_DINOS.length, 40);
  assert.equal(B.getWorldDinoDef('dino_41'), null, 'vorher unbekannt');

  const def = B.registerServerDino({ id: 'dino_41', speciesId: 'velociraptor', level: 5, xPct: 30.5, yPct: 60 });
  assert.ok(def);
  assert.equal(B.WORLD_DINOS.length, 41);
  assert.equal(B.getWorldDinoDef('dino_41').speciesId, 'velociraptor');
  assert.equal(B.registerServerDino({ id: 'dino_41', speciesId: 'velociraptor', level: 5, xPct: 1, yPct: 1 }), null, 'doppelt wird nicht angemeldet');

  const bad = [
    { id: 'boss_9', speciesId: 'velociraptor', level: 5, xPct: 1, yPct: 1 },
    { id: 'dino_42', speciesId: 'gibtsnicht', level: 5, xPct: 1, yPct: 1 },
    { id: 'dino_43', speciesId: 'velociraptor', level: 5, xPct: 150, yPct: 1 },
    { id: 'dino_1234567', speciesId: 'velociraptor', level: 5, xPct: 1, yPct: 1 },
    null,
  ];
  for (const b of bad) assert.equal(B.registerServerDino(b), null);
  assert.equal(B.WORLD_DINOS.length, 41);
});

test('Browser meldet neue Sammelstellen des Servers an (node_49), prüft Rohstoff und Lage', () => {
  assert.equal(B.WORLD_NODES.length, 48);
  const node = B.registerServerNode({ id: 'node_49', resource: 'stone', level: 3, xPct: 45, yPct: 52.5 });
  assert.ok(node);
  assert.equal(B.WORLD_NODES.length, 49);
  const found = B.getWorldNodeDef('node_49');
  assert.equal(found.resource, 'stone');
  assert.equal(found.xPct, 45);
  assert.ok(typeof found.name === 'string' && found.name.length > 0);
  assert.equal(B.registerServerNode({ id: 'node_49', resource: 'stone', level: 3, xPct: 1, yPct: 1 }), null);

  for (const b of [
    { id: 'node_50', resource: 'gold', level: 3, xPct: 1, yPct: 1 },
    { id: 'node_51', resource: 'wood', level: 3, xPct: -1, yPct: 1 },
    { id: 'tree_1', resource: 'wood', level: 3, xPct: 1, yPct: 1 },
    undefined,
  ]) assert.equal(B.registerServerNode(b), null);
  assert.equal(B.WORLD_NODES.length, 49);
});

test('Browser: neue Einträge zählen für die Karte (Belegung der Felder)', () => {
  B.initWorldStaticGrid(null);
  const cx = Math.floor((30.5 / 100) * 1200);
  const cy = Math.floor((60 / 100) * 1200);
  assert.ok(B.STATIC_NODE_TILES.has(`${cx},${cy}`) || B.STATIC_NODE_TILES.has(`${cx - 1},${cy - 1}`), 'das Feld des neuen Dinos ist belegt');
});
