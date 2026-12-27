import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPointOpen, zoneAt } from '../src/shared/worldZones.ts';
import { createInitialDinoWorld, isNoSpawnSpot, pickFreeSpawnSpot } from '../src/shared/worldDinos.ts';
import { createInitialNodeWorld } from '../src/shared/worldNodes.ts';
import { settleDinos } from '../src/server/dinoWorld.ts';
import { settleNodes } from '../src/server/nodeWorld.ts';
import { ensureBosses, sanitizeBossWorld, settleBosses } from '../src/server/bossWorld.ts';

const rnd = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const phase1 = (gx: number, gy: number) => isPointOpen(gx, gy, 1);
const phase2 = (gx: number, gy: number) => isPointOpen(gx, gy, 2);
/** Alles belegt: Nirgends ist genug Abstand. */
const full = [{ gx: 600, gy: 600, minDist: 5000 }];
/** Zufall, der genau diese Felder auswählt. */
const pick = (...tiles: number[]) => () => (tiles.shift()! - 65 + 0.5) / 1070;
const inStart = (p: { xPct: number; yPct: number }) => zoneAt(p.xPct * 12, p.yPct * 12) === 'start';
const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

test('Ein Punkt ist offen, wenn sein Gebiet freigeschaltet ist', () => {
  assert.equal(isPointOpen(100, 100, 1), true);
  assert.equal(isPointOpen(600, 600, 1), false);
  assert.equal(isPointOpen(240, 600, 1), false);
  assert.equal(isPointOpen(240, 600, 2), true);
  assert.equal(isPointOpen(600, 600, 3), true);
});

test('Freie Plätze werden nur in offenen Gebieten gewählt, auch wenn alles belegt ist', () => {
  const rand = rnd();
  for (let i = 0; i < 300; i++) {
    const spot = pickFreeSpawnSpot([], rand, phase1);
    assert.equal(zoneAt(spot.gx, spot.gy), 'start');
  }
  for (let i = 0; i < 20; i++) {
    const spot = pickFreeSpawnSpot(full, rand, phase1);
    assert.equal(zoneAt(spot.gx, spot.gy), 'start');
  }
});

test('Am Rand zählt die Lage, wie sie gespeichert wird: Feld 350 steht als 29,17 % da, also bei 350,04 und schon im Nebel', () => {
  assert.equal(phase2(350, 646), true, 'das Feld selbst ist offen');
  const spot = pickFreeSpawnSpot([], pick(350, 646, 340, 646), phase2);
  assert.deepEqual([spot.gx, spot.gy], [340, 646]);
});

test('Das Feld selbst muss ebenfalls frei sein: 181 ist gesperrt, gespeichert liegt es bei 180,96 auf freiem Boden', () => {
  assert.deepEqual([isNoSpawnSpot(181, 540), isNoSpawnSpot(180.96, 540)], [true, false]);
  const spot = pickFreeSpawnSpot([], pick(181, 540, 340, 646), phase2);
  assert.deepEqual([spot.gx, spot.gy], [340, 646]);
});

test('Das gilt auch, wenn alles belegt ist und der Platz ohne Abstand gewählt wird', () => {
  // 180 vergebliche Versuche, dann zweimal genau links der Mitte: 250 Felder entfernt (Feld 350) und 260 Felder (Feld 340)
  const values = [...Array(360).fill(0.5), 0.5, 0.02, 0.5, 0.04];
  const spot = pickFreeSpawnSpot(full, () => values.shift()!, phase2);
  assert.deepEqual([spot.gx, spot.gy], [340, 600]);
});

test('Besiegte Dinos und leere Sammelstellen erscheinen nicht im Nebel neu', () => {
  const dinos = createInitialDinoWorld(NOW);
  const rand = rnd(11);
  for (let round = 0; round < 3; round++) {
    for (const d of Object.values(dinos)) d.engagedBy = { uid: 'u', marchId: d.id, arriveAt: NOW, victory: true };
    for (const d of settleDinos(dinos, NOW, [], rand, undefined, phase1)) assert.ok(inStart(d), d.id);
  }
  const nodes = createInitialNodeWorld();
  for (const n of Object.values(nodes)) {
    n.remaining = 0;
    n.relocateAt = NOW;
  }
  const moved = settleNodes(nodes, NOW, [], rand, undefined, phase1);
  assert.equal(moved.length, Object.keys(nodes).length);
  for (const n of moved) assert.ok(inStart(n), n.id);
});

test('Bosse stehen nur in offenen Gebieten; ein Boss im Nebel zieht um', () => {
  const world = sanitizeBossWorld(undefined, NOW - 100 * DAY);
  ensureBosses(world, NOW, true, [], rnd(3), phase1);
  const all = Object.values(world.bosses);
  assert.ok(all.length > 0);
  for (const b of all) assert.ok(inStart(b), b.id);

  const boss = all[0];
  Object.assign(boss, { xPct: 50, yPct: 30 });
  const version = boss.spawnVersion;
  assert.equal(ensureBosses(world, NOW, true, [], rnd(5), phase1), true);
  assert.ok(inStart(world.bosses[boss.id]));
  assert.equal(world.bosses[boss.id].spawnVersion, version + 1);

  world.bosses[boss.id].respawnAt = NOW;
  settleBosses(world, NOW, [], rnd(9), phase1);
  assert.ok(inStart(world.bosses[boss.id]));
});
