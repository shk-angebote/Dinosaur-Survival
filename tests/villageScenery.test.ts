import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scatterScenery, VOLCANO } from '../src/villageScenery.ts';
import { groundPaths, distanceToPath, type GroundSpot } from '../src/villageGround.ts';

const spots: GroundSpot[] = [
  { id: 'bonfire', x: 0, z: 0, radius: 2.4 },
  { id: 'a', x: 14, z: -7, radius: 2 },
  { id: 'b', x: -8, z: 12, radius: 2 },
];
const free = (x: number, z: number) => spots.every((s) => Math.hypot(x - s.x, z - s.z) > s.radius * 1.6);

test('Bäume stehen nur am Rand, damit sie kein Gebäude verdecken', () => {
  const { trees } = scatterScenery(spots);
  assert.ok(trees.length >= 40);
  for (const t of trees) {
    assert.ok(Math.abs(t.x) >= 17.5 || t.z <= -16.5 || t.z >= 21, `mitten im Dorf: ${t.x}/${t.z}`);
    assert.ok(Math.hypot(t.x - VOLCANO.x, t.z - VOLCANO.z) > VOLCANO.radius, 'im Vulkan');
  }
});

test('Farne und Felsbrocken liegen weder auf Wegen noch auf Gebäuden', () => {
  const paths = groundPaths(spots);
  const { ferns, boulders } = scatterScenery(spots);
  assert.ok(ferns.length >= 80 && boulders.length >= 30);
  for (const p of [...ferns, ...boulders]) {
    assert.ok(free(p.x, p.z), 'auf Gebäude');
    for (const path of paths) assert.ok(distanceToPath(p.x, p.z, path) > 1.2, 'auf dem Weg');
    assert.ok(Math.hypot(p.x, p.z) > 6, 'am Feuer');
    assert.ok(!(p.z > 15.5 && p.z < 20 && Math.abs(p.x) < 20), 'auf dem Südwall');
  }
  assert.deepEqual(scatterScenery(spots).ferns, ferns, 'bei jedem Start gleich');
});
