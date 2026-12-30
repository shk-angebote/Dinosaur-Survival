import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import * as THREE from 'three';
import { dropStrayParts } from '../src/services/icyDragonModelLoader.ts';

const part = (name: string, size: number, detail: number, x = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size, detail, detail, detail));
  mesh.name = name;
  mesh.position.x = x;
  return mesh;
};

test('Eisdrache: verirrte Riesenteile fliegen raus, Körper, Krallen und Zunge bleiben', () => {
  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(0.5);
  inner.add(part('koerper', 1, 12), part('krallen', 1.1, 4), part('zunge', 0.05, 2), part('rest', 80, 3, 200));
  root.add(inner);
  dropStrayParts(root);
  assert.deepEqual(inner.children.map((c) => c.name), ['koerper', 'krallen', 'zunge']);
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  assert.ok(size.x < 1, `Der Drache bestimmt die Größe, nicht der Rest: ${size.x}`);
});

test('Eisdrache: ohne verirrte Teile bleibt alles, ein leeres Modell stört nicht', () => {
  const root = new THREE.Group();
  root.add(part('a', 1, 5), part('b', 2, 3));
  dropStrayParts(root);
  assert.equal(root.children.length, 2);
  dropStrayParts(new THREE.Group());
});

test('Eisdrache: die Modelldatei bleibt klein genug fürs Handy (vorher 13,4 MB)', () => {
  const { size } = statSync('public/assets/models/textures/icy_dragon.glb');
  assert.ok(size < 3_000_000, `${size} Bytes`);
});
