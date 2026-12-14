import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LAKES, STREAMS, isWater, lakeOutline, buildLandscape } from '../src/worldLandscape.ts';
import { getStaticWorldTileState, TILE_FREE } from '../src/shared/worldDinos.ts';

test('Seen liegen ganz auf gesperrten Feldern, dort steht also nie ein Dorf oder Dino', () => {
  assert.equal(LAKES.length, 4);
  for (const lake of LAKES) {
    for (let x = lake.x - 70; x <= lake.x + 70; x++) {
      for (let y = lake.y - 50; y <= lake.y + 50; y++) {
        if (isWater(x, y, false)) assert.notEqual(getStaticWorldTileState(x, y), TILE_FREE, `${x}/${y}`);
      }
    }
    assert.ok(isWater(lake.x, lake.y));
    for (const [x, y] of lakeOutline(lake)) assert.notEqual(getStaticWorldTileState(Math.floor(x), Math.floor(y)), TILE_FREE);
  }
});

test('Jeder Bach fließt von seinem See bis zum Kartenrand und meidet den Vulkan', () => {
  assert.equal(STREAMS.length, 4);
  STREAMS.forEach((points, i) => {
    const [sx, sy] = points[0];
    const [ex, ey] = points[points.length - 1];
    assert.ok(Math.hypot(sx - LAKES[i].x, sy - LAKES[i].y) < 45, 'beginnt am See');
    assert.ok(ex <= 1 || ey <= 1 || ex >= 1199 || ey >= 1199, 'endet am Rand');
    for (const [x, y] of points) assert.ok(Math.hypot(x - 600, y - 600) > 200);
    assert.ok(isWater(points[5][0], points[5][1]));
  });
  assert.ok(!isWater(400, 400));
});

test('Außerhalb der Karte steht nichts, damit später Server-Karten nebeneinander passen', () => {
  const group = buildLandscape(600);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  for (const v of [box.min.x, box.min.z, box.max.x, box.max.z]) assert.ok(Math.abs(v) <= 610, `${v}`);
});
