import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFallTracker, createFireChunkLayer, fireChunkFall } from '../src/fireChunk3d.ts';
import { buildPreviewPayload } from '../src/shared/worldPreview.ts';

/** Karte mit Kamera von oben. Gezeichnet wird nichts, die Zeichenfläche für die Muster ist eine Attrappe. */
function world() {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  Object.assign(globalThis, { window: {}, document: { createElement: () => ({ getContext: () => ctx }) } });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 500);
  camera.position.set(0, 60, 40);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const layer = createFireChunkLayer(scene, new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial());
  return { scene, camera, layer };
}

test('Flug: startet oben, wird schneller, liegt nach dem Einschlag still', () => {
  assert.deepEqual(fireChunkFall(0), { path: 1, impact: null });
  const steps = [0, 200, 400, 600, 800].map((ms) => fireChunkFall(ms).path);
  const drops = steps.slice(1).map((s, i) => steps[i] - s);
  drops.forEach((d, i) => assert.ok(i === 0 || d > drops[i - 1], 'jedes Stück ist länger als das davor'));
  assert.equal(fireChunkFall(5000).path, 0);
  assert.equal(fireChunkFall(5000).impact, null);
  assert.equal(fireChunkFall(Infinity).path, 0, 'liegt schon');
});

test('Einschlag: beginnt genau, wenn der Brocken unten ist', () => {
  const landing = [...Array(3000).keys()].find((ms) => fireChunkFall(ms).path === 0)!;
  assert.equal(fireChunkFall(landing - 1).impact, null);
  assert.equal(fireChunkFall(landing).impact, 0);
  assert.ok(fireChunkFall(landing + 100).impact! > 0);
});

test('Ein Brocken fällt erst, wenn man ihn zum ersten Mal sieht', () => {
  const falls = createFallTracker(false);
  assert.equal(falls.age('a', false, false, 1000), null, 'noch nie im Bild');
  const start = falls.age('a', false, true, 2000)!;
  assert.ok(start <= 0 && start > -1000, 'kurz nach dem ersten Blick');
  assert.equal(falls.age('a', false, false, 5000), start + 3000, 'fällt weiter, auch wenn man wegschaut');
});

test('Ein Brocken fällt nur einmal, vergebene liegen gleich da', () => {
  const falls = createFallTracker(false);
  falls.age('a', false, true, 1000);
  assert.ok(falls.age('a', false, true, 60_000)! > 50_000);
  assert.ok(falls.age('a', true, true, 61_000)! > 50_000, 'später vergeben: liegt weiter');
  assert.equal(falls.age('b', true, false, 1000), Infinity);
  assert.equal(falls.age('b', false, true, 2000), Infinity);
});

test('Viele gleichzeitig sichtbare Brocken fallen nacheinander, höchstens 4 Sekunden lang', () => {
  const falls = createFallTracker(false);
  const waits = [...Array(120).keys()].map((i) => -falls.age(`c${i}`, false, true, 1000)!);
  assert.ok(new Set(waits).size >= 10);
  assert.ok(Math.max(...waits) < 4000);
  assert.equal(-falls.age('später', false, true, 9000)!, waits[0], 'der nächste einzelne beginnt wieder ohne Wartezeit');
});

test('Gerät mit „Bewegung reduzieren“: nichts fällt', () => {
  assert.equal(createFallTracker(true).age('a', false, true, 1000), Infinity);
});

test('3D-Karte: Brocken erscheinen, sind antippbar und verschwinden wieder', () => {
  const { scene, camera, layer } = world();
  layer.sync([{ id: 'fire_a_1', x: 3, z: -4, taken: false }, { id: 'fire_a_2', x: 9, z: 0, taken: true }]);
  layer.update(1000, camera);
  layer.update(60_000, camera);
  assert.equal(scene.children.length, 2);
  assert.deepEqual(scene.children.map((c) => [c.position.x, c.position.z, c.visible]), [[3, -4, true], [9, 0, true]]);
  assert.deepEqual(layer.hitMeshes().map((m) => [m.userData.pickKind, m.userData.pickId]), [['fire_chunk', 'fire_a_1'], ['fire_chunk', 'fire_a_2']]);
  layer.sync([{ id: 'fire_a_2', x: 9, z: 0, taken: true }]);
  assert.equal(scene.children.length, 1);
  layer.sync([]);
  layer.update(61_000, camera);
  assert.equal(scene.children.length, 0);
  assert.equal(layer.hitMeshes().length, 0);
});

test('Andere Welt, gleiche Kennung: Der Brocken liegt dort, wo er in dieser Welt liegt', () => {
  const { scene, layer } = world();
  layer.sync([{ id: 'fire_a_1', x: 3, z: -4, taken: false }]);
  layer.sync([{ id: 'fire_a_1', x: 20, z: 7, taken: false }]);
  assert.deepEqual(scene.children.map((c) => [c.position.x, c.position.z]), [[20, 7]]);
});

test('Ansehen-Modus: Brocken der anderen Welt, vergebene als solche', () => {
  const NOW = 5_000_000;
  const fireRain = {
    active: true, startsAt: NOW - 1000, endsAt: NOW + 1000, nextStartsAt: NOW + 9000,
    chunks: [{ id: 'fire_a_1', xPct: 50, yPct: 25 }, { id: 'fire_a_2', xPct: 10, yPct: 10, takenUntil: NOW + 5 }, { id: 'fire_a_3', xPct: 1, yPct: 1, takenUntil: NOW }],
  };
  assert.deepEqual(buildPreviewPayload({ fireRain }, null, NOW).fireChunks, [
    { id: 'fire_a_1', wx: 600, wy: 300, taken: false },
    { id: 'fire_a_2', wx: 120, wy: 120, taken: true },
  ]);
  assert.deepEqual(buildPreviewPayload({}, null, NOW).fireChunks, []);
  assert.deepEqual(buildPreviewPayload({ fireRain: { chunks: 'kaputt' } }, null, NOW).fireChunks, []);
});
