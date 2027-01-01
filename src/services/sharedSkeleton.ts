import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

/**
 * Kopiert eine bewegliche Figur. `SkeletonUtils.clone` gibt jedem Körperteil ein eigenes Skelett, das bei jedem Bild
 * einzeln an die Grafik geht (ein Dino hat rund elf Teile). Hier teilen sie sich wieder eins, wie im Original.
 */
export function cloneRigged<T extends THREE.Object3D>(source: T): T {
  const copy = SkeletonUtils.clone(source) as T;
  const originals: THREE.Skeleton[] = [];
  source.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) originals.push((obj as THREE.SkinnedMesh).skeleton);
  });
  const own = new Map<THREE.Skeleton, THREE.Skeleton>();
  let i = 0;
  copy.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const original = originals[i++];
    const skeleton = own.get(original);
    if (skeleton) mesh.skeleton = skeleton;
    else own.set(original, mesh.skeleton);
  });
  return copy;
}

/** Gibt die Skelette einer entfernten Figur frei. Formen und Farben sind mit der Vorlage geteilt und bleiben. */
export function releaseRig(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) (obj as THREE.SkinnedMesh).skeleton.dispose();
  });
}
