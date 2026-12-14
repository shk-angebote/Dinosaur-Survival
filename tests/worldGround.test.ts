import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createGroundGeometry } from '../src/worldLandscape.ts';
import { getStaticWorldTileState } from '../src/shared/gameEngine.ts';
import { TILE_FREE } from '../src/shared/worldDinos.ts';

test('Auf freien Feldern rund um den Vulkan liegt der Boden flach, nichts versinkt darin', () => {
  const ground = new THREE.Mesh(createGroundGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  let checked = 0;
  let highest = 0;
  for (let gy = 420; gy <= 780; gy += 4) {
    for (let gx = 420; gx <= 780; gx += 4) {
      if (getStaticWorldTileState(gx, gy) !== TILE_FREE) continue;
      ray.set(new THREE.Vector3(gx + 0.5 - 600, 100, gy + 0.5 - 600), down);
      const hit = ray.intersectObject(ground)[0];
      assert.ok(hit, 'kein Boden bei ' + gx + '/' + gy);
      highest = Math.max(highest, hit.point.y);
      checked++;
    }
  }
  assert.ok(checked > 500);
  // Figuren stehen auf Höhe 0,12
  assert.ok(highest < 0.5, 'Boden ragt ' + highest.toFixed(1) + ' hoch');
});
