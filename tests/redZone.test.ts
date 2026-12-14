import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDinoWorld, getStaticWorldTileState, pickFreeSpawnSpot, TILE_FREE } from '../src/shared/worldDinos.ts';
import { createInitialNodeWorld } from '../src/shared/worldNodes.ts';
import { zoneAt } from '../src/shared/worldZones.ts';
import { settleDinos } from '../src/server/dinoWorld.ts';
import { settleNodes } from '../src/server/nodeWorld.ts';

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const misplaced = (p: { xPct: number; yPct: number }) =>
  zoneAt(p.xPct * 12, p.yPct * 12) === 'volcano' || getStaticWorldTileState(Math.floor(p.xPct * 12), Math.floor(p.yPct * 12)) !== TILE_FREE;

test('Im roten Bereich entsteht nie ein neuer Dino oder eine neue Stelle', () => {
  const rand = seeded(11);
  for (let i = 0; i < 500; i++) {
    const s = pickFreeSpawnSpot([], rand);
    assert.notEqual(zoneAt(s.gx, s.gy), 'volcano');
  }
});

test('Was schon im roten Bereich oder auf einer Höhle steht, wird umgesetzt', () => {
  const dinos = createInitialDinoWorld(0);
  const nodes = createInitialNodeWorld();
  const d = Object.values(dinos)[0];
  const n = Object.values(nodes)[0];
  d.xPct = 50; d.yPct = 35; // 180 Felder über der Mitte
  n.xPct = 20; n.yPct = 50; // Westhöhle
  const movedDinos = settleDinos(dinos, 1000, [], seeded(3));
  const movedNodes = settleNodes(nodes, 1000, [], seeded(4));
  assert.ok(movedDinos.includes(d));
  assert.ok(movedNodes.includes(n));
  assert.ok(!Object.values(dinos).some(misplaced));
  assert.ok(!Object.values(nodes).some(misplaced));
});

test('Ein laufender Trupp behält sein Ziel', () => {
  const dinos = createInitialDinoWorld(0);
  const nodes = createInitialNodeWorld();
  const d = Object.values(dinos)[0];
  const n = Object.values(nodes)[0];
  d.xPct = 50; d.yPct = 35;
  d.engagedBy = { uid: 'a', marchId: 'm', arriveAt: 5000, victory: false };
  n.xPct = 50; n.yPct = 35;
  n.pending = [{ uid: 'a', marchId: 'm2', arriveAt: 5000 }];
  settleDinos(dinos, 1000, [], seeded(3));
  settleNodes(nodes, 1000, [], seeded(4));
  assert.equal(d.yPct, 35);
  assert.equal(n.yPct, 35);
});
