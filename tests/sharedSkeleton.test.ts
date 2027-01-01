import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cloneRigged, releaseRig } from '../src/services/sharedSkeleton.ts';

function model() {
  const root = new THREE.Group();
  const bone = new THREE.Bone();
  bone.position.y = 2;
  root.add(bone);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([bone]);
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.BoxGeometry();
    const n = geo.attributes.position.count;
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, k) => (k % 4 ? 0 : 1)), 4));
    const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
    root.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
  }
  return root;
}
const skinned = (root: THREE.Object3D) => {
  const out: THREE.SkinnedMesh[] = [];
  root.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && out.push(o as THREE.SkinnedMesh));
  return out;
};

test('alle Körperteile einer Figur teilen sich ein Skelett, zwei Figuren nicht', () => {
  const source = model();
  const a = cloneRigged(source);
  const b = cloneRigged(source);
  assert.equal(new Set(skinned(a).map((m) => m.skeleton)).size, 1);
  assert.notEqual(skinned(a)[0].skeleton, skinned(b)[0].skeleton);
  assert.notEqual(skinned(a)[0].skeleton, skinned(source)[0].skeleton);
});

test('die Figur bewegt sich mit ihren eigenen Knochen', () => {
  const source = model();
  const copy = cloneRigged(source);
  const mesh = skinned(copy)[2];
  mesh.skeleton.bones[0].position.y += 5;
  copy.updateMatrixWorld(true);
  const at = (m: THREE.SkinnedMesh) => m.getVertexPosition(0, new THREE.Vector3()).y;
  assert.equal(at(mesh) - at(skinned(source)[2]), 5);
});

test('beim Entfernen wird das Skelett im Grafikspeicher freigegeben', () => {
  const copy = cloneRigged(model());
  const { skeleton } = skinned(copy)[0];
  skeleton.computeBoneTexture();
  let freed = 0;
  skeleton.boneTexture!.addEventListener('dispose', () => freed++);
  releaseRig(copy);
  assert.equal(freed, 1);
});
