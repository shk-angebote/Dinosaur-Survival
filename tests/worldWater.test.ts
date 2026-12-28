import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as landscape from '../src/worldLandscape.ts';
import { STREAMS, isStreamTile, isWater } from '../src/shared/worldWater.ts';
import { getStaticWorldTileState as forVillages, TILE_BLOCKED, TILE_FREE } from '../src/shared/gameEngine.ts';
import {
  DINO_SPECIES_WEIGHTS_BY_ZONE, createInitialDinoWorld, generateDenseSpawns, getAllBaseNodePoints, getStaticWorldTileState as forSpawns, isNoSpawnSpot, isSpeciesAllowedAt, pickFreeSpawnSpot,
} from '../src/shared/worldDinos.ts';
import { createInitialNodeWorld } from '../src/shared/worldNodes.ts';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { isPointOpen, zoneAt } from '../src/shared/worldZones.ts';
import { checkTeleportTarget, randomSpawnSpot, relocateFromFog, settlementPosition } from '../src/server/settlementPlacement.ts';
import { ensureBosses, type BossWorld } from '../src/server/bossWorld.ts';
import { sanitizeDinoWorld, settleDinos } from '../src/server/dinoWorld.ts';
import { sanitizeNodeWorld, settleNodes } from '../src/server/nodeWorld.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { tm } from '../src/shared/mailI18n.ts';
import type { WorldSettlementDTO } from '../src/shared/apiTypes.ts';
import { fn } from './fixtures/gameRuntime.ts';

/** Im Wasser steht nichts: keine Dörfer, keine Dinos, keine Sammelstellen, keine Bauwerke (28.12.2026). */
const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const rnd = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Mitten im südlichen Bach, dort steht sonst nichts. */
const IN_STREAM = { x: 530, y: 1043 };
const village = (uid: string, tileX: number, tileY: number) => ({ uid, tileX, tileY, tribeName: uid }) as WorldSettlementDTO;
const footprintWet = (x: number, y: number) => {
  for (let dx = 0; dx < 6; dx++) for (let dy = 0; dy < 6; dy++) if (isWater(x + dx, y + dy)) return true;
  return false;
};

test('Jedes Feld im Bach ist gesperrt, für Dörfer und Bauwerke genauso wie für Dinos und Sammelstellen', () => {
  let wet = 0;
  for (let x = 0; x < 1200; x++) {
    for (let y = 0; y < 1200; y++) {
      if (!isStreamTile(x, y)) continue;
      wet += 1;
      assert.notEqual(forVillages(x, y), TILE_FREE, `${x}/${y}`);
      assert.notEqual(forSpawns(x, y), TILE_FREE, `${x}/${y}`);
    }
  }
  assert.ok(wet > 9000, String(wet));
  assert.equal(forVillages(IN_STREAM.x, IN_STREAM.y), TILE_BLOCKED);
  assert.equal(isNoSpawnSpot(IN_STREAM.x, IN_STREAM.y), true);
});

test('Gesperrt ist genau das Wasser: Daneben bleibt das Feld frei, und die Karte malt denselben Bach', () => {
  assert.equal(landscape.isWater, isWater);
  assert.equal(landscape.STREAMS, STREAMS);
  for (let x = 380; x < 640; x++) {
    for (let y = 1096; y < 1200; y++) assert.equal(forSpawns(x, y) === TILE_FREE, !isWater(x, y), `${x}/${y}`);
  }
  assert.equal(isStreamTile(400, 400), false);
});

test('Beide Prüfungen für gesperrte Felder sind sich überall einig', () => {
  for (let x = -3; x < 1203; x += 2) for (let y = -3; y < 1203; y += 3) assert.equal(forVillages(x, y), forSpawns(x, y), `${x}/${y}`);
});

test('Neue Welt: Dinos, Sammelstellen, Allianz-Quellen und Bosse stehen im Trockenen, die Anzahl bleibt', () => {
  const dinos = Object.values(createInitialDinoWorld(T0));
  const nodes = Object.values(createInitialNodeWorld());
  assert.equal(dinos.length, 40);
  assert.equal(nodes.length, 48);
  for (const d of [...dinos, ...nodes, ...getAllBaseNodePoints()]) assert.equal(isWater(d.xPct * 12, d.yPct * 12), false, d.id);
  const store = new PersistentWorldStore({ load: () => null, save: () => {}, snapshotNow: () => {} } as any);
  for (const n of store.allianceNodes.values()) assert.equal(isWater(n.tileX, n.tileY), false, n.nodeId);
  const bosses: BossWorld = { startedAt: T0, bosses: {} };
  ensureBosses(bosses, T0, true, [], rnd(3));
  assert.ok(Object.keys(bosses.bosses).length > 0);
  for (const b of Object.values(bosses.bosses)) assert.equal(isWater(b.xPct * 12, b.yPct * 12), false, b.id);
});

test('Neue Welt: Im Startgebiet stehen nur Arten, die dort hingehören, der Triceratops nicht', () => {
  const dinos = Object.values(createInitialDinoWorld(T0));
  for (const d of dinos) assert.equal(isSpeciesAllowedAt(d.speciesId, d.xPct * 12, d.yPct * 12), true, `${d.id} ${d.speciesId} ${d.level}`);
  const start = dinos.filter((d) => zoneAt(d.xPct * 12, d.yPct * 12) === 'start');
  assert.ok(start.length >= 10, String(start.length));
  const allowed = DINO_SPECIES.slice(0, DINO_SPECIES_WEIGHTS_BY_ZONE.start.length).map((s) => s.id);
  for (const d of start) assert.ok(allowed.includes(d.speciesId), `${d.id} ${d.speciesId}`);
  for (const d of dinos) {
    const [low, high] = DINO_SPECIES.find((s) => s.id === d.speciesId)!.levelRange;
    assert.ok(d.level >= low && d.level <= high, `${d.id} ${d.speciesId} ${d.level}`);
  }
  // Die feste Verteilung hält sich bei jedem Zufallsstart an das Gebiet, nicht nur zufällig beim heutigen
  for (let seed = 1; seed <= 60; seed++) {
    for (const d of generateDenseSpawns(seed * 104_729).dinos) {
      assert.equal(isSpeciesAllowedAt(d.speciesId, d.xPct * 12, d.yPct * 12), true, `${seed}: ${d.id} ${d.speciesId}`);
      const [low, high] = DINO_SPECIES.find((s) => s.id === d.speciesId)!.levelRange;
      assert.ok(d.defaultLevel >= low && d.defaultLevel <= high);
    }
  }
});

test('Neue Welt nach dem ersten Durchgang des Servers: alle Dinos im Startgebiet, darunter schwache für Einsteiger', () => {
  const dinos = sanitizeDinoWorld(undefined, T0);
  settleDinos(dinos, T0, [], rnd(3), undefined, (x, y) => isPointOpen(x, y, 1));
  const all = Object.values(dinos);
  for (const d of all) assert.equal(zoneAt(d.xPct * 12, d.yPct * 12), 'start', d.id);
  assert.ok(all.filter((d) => d.speciesId === 'compsognathus').length >= 5);
});

test('Was neu gesetzt wird, landet nie im Wasser, auch wenn der Zufall genau dorthin zeigt', () => {
  const at = (x: number, y: number) => [(x - 65 + 0.5) / 1070, (y - 65 + 0.5) / 1070];
  const values = [...at(IN_STREAM.x, IN_STREAM.y), ...at(300, 1000)];
  const spot = pickFreeSpawnSpot([], () => values.shift() ?? 0.5);
  assert.deepEqual([spot.gx, spot.gy], [300, 1000]);
  const rand = rnd(11);
  for (let i = 0; i < 4000; i++) {
    const s = pickFreeSpawnSpot([], rand);
    assert.equal(isWater(s.xPct * 12, s.yPct * 12), false, `${s.gx}/${s.gy}`);
  }
});

test('Dinos und Sammelstellen, die schon im Wasser stehen, setzt der Server um, sobald kein Trupp unterwegs ist', () => {
  const allowed = (x: number, y: number) => isPointOpen(x, y, 1);
  const wet = { xPct: 44.17, yPct: 86.92 };
  const dinos = sanitizeDinoWorld(undefined, T0);
  settleDinos(dinos, T0, [], rnd(3), undefined, allowed);
  Object.assign(dinos.dino_1, wet);
  Object.assign(dinos.dino_2, wet, { engagedBy: { uid: 'u', marchId: 'm', arriveAt: T0 + 60_000, victory: false } });
  const moved = settleDinos(dinos, T0 + 1000, [], rnd(5), undefined, allowed).map((d) => d.id);
  assert.deepEqual(moved, ['dino_1']);
  assert.equal(isWater(dinos.dino_1.xPct * 12, dinos.dino_1.yPct * 12), false);
  settleDinos(dinos, T0 + 61_000, [], rnd(6), undefined, allowed);
  assert.equal(isWater(dinos.dino_2.xPct * 12, dinos.dino_2.yPct * 12), false, 'nach der Jagd zieht auch er um');

  const nodes = sanitizeNodeWorld(undefined);
  Object.assign(nodes.wood_south, wet);
  Object.assign(nodes.fur_west, wet, { holder: { uid: 'u', marchId: 'm', arriveAt: T0, gatherEndsAt: T0 + 60_000 } });
  const changed = settleNodes(nodes, T0 + 1000, [], rnd(5), undefined, allowed).map((x) => x.id);
  assert.ok(changed.includes('wood_south') && !changed.includes('fur_west'), String(changed));
  assert.equal(isWater(nodes.wood_south.xPct * 12, nodes.wood_south.yPct * 12), false);
});

test('Neue Dörfer und Teleports: nie auch nur mit einem Feld im Wasser', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const s = randomSpawnSpot({ uid: 'neu', settlements: [], alliances: [], avoid: [], rand: rnd(seed * 7919) });
    assert.equal(footprintWet(s.tileX, s.tileY), false, `${s.tileX}/${s.tileY}`);
  }
  const teleport = (tileX: number, tileY: number) => checkTeleportTarget({ uid: 'u', settlements: [], alliances: [], tileX, tileY, phase: 1 });
  assert.equal((teleport(IN_STREAM.x, IN_STREAM.y) as { code?: string }).code, 'occupied');
  assert.equal(teleport(120, 800).ok, true);
});

test('Ein Dorf, das schon am Bach steht, bleibt stehen', () => {
  const kept = village('alt', IN_STREAM.x, IN_STREAM.y);
  assert.deepEqual(
    settlementPosition({ uid: 'alt', settlements: [kept], alliances: [], avoid: [], rand: rnd(), existing: kept, reset: false, phase: 1 }),
    { tileX: IN_STREAM.x, tileY: IN_STREAM.y }
  );
  assert.deepEqual(relocateFromFog({ settlements: [kept], alliances: [], avoid: [], rand: rnd(), phase: 1 }), []);
});

test('Teleport-Vorschau: Am Bach steht der Grund dabei, in allen Sprachen', () => {
  const run = new Function('deps', `
    const { SETTLEMENT_FOOTPRINT_SIZE, WORLD_GRID_COLS, WORLD_GRID_ROWS, TILE_FREE, TILE_BLOCKED, TILE_OCCUPIED, getWorldTileState, isStreamTile } = deps;
    const mpWorld = { session: { uid: 'u' }, alliances: [], settlements: [] };
    const worldZones = null;
    const foreignTerritory = () => null, getMyAllianceLive = () => null, isZoneOpen = () => true, zoneOfArea = () => 'start';
    ${fn('validateGhost2x2')}
    return validateGhost2x2;
  `)({ SETTLEMENT_FOOTPRINT_SIZE: 6, WORLD_GRID_COLS: 1200, WORLD_GRID_ROWS: 1200, TILE_FREE: 0, TILE_BLOCKED: 1, TILE_OCCUPIED: 2, getWorldTileState: forSpawns, isStreamTile });
  assert.deepEqual([run(IN_STREAM.x, IN_STREAM.y).valid, run(IN_STREAM.x, IN_STREAM.y).reason], [false, 'Hier fließt ein Bach']);
  assert.equal(run(600, 600).reason, 'Hindernis (Vulkan / Höhle / Klippe)');
  assert.equal(run(300, 1000).valid, true);
  for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) assert.notEqual(tm('Hier fließt ein Bach', lang), 'Hier fließt ein Bach', lang);
});
