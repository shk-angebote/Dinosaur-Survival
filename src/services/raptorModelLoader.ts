import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

/** Eigenes Modell, Blender-Quelle: art/raptor/raptor.blend (Bewegungen "Idle" und "Run"). */
export const RAPTOR_MODEL_URL = '/assets/models/raptor.glb';

// Längste Kante auf der Karte (der Raptor ist vor allem lang)
const RAPTOR_TARGET_LOCAL_SIZE = 3.0;

export interface NormalizedRaptorTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  baseScale: number;
  offset: THREE.Vector3;
}

let cachedTemplate: NormalizedRaptorTemplate | null = null;
let loadPromise: Promise<NormalizedRaptorTemplate | null> | null = null;

/** Liefert null, wenn die Datei fehlt oder kaputt ist; die Karte behält dann die einfache Figur. */
export function loadRaptorModelTemplate(): Promise<NormalizedRaptorTemplate | null> {
  loadPromise ??= new GLTFLoader()
    .loadAsync(RAPTOR_MODEL_URL)
    .then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const baseScale = RAPTOR_TARGET_LOCAL_SIZE / Math.max(size.x, size.y, size.z, 1e-4);
      cachedTemplate = {
        scene: gltf.scene,
        animations: gltf.animations,
        baseScale,
        offset: new THREE.Vector3(-center.x, -box.min.y, -center.z).multiplyScalar(baseScale)
      };
      return cachedTemplate;
    })
    .catch(() => null);
  return loadPromise;
}

export function getCachedRaptorModelTemplate(): NormalizedRaptorTemplate | null {
  return cachedTemplate;
}

export function createRaptorModelInstance(template: NormalizedRaptorTemplate): {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
} {
  const model = SkeletonUtils.clone(template.scene) as THREE.Group;
  model.scale.setScalar(template.baseScale);
  model.position.copy(template.offset);

  const group = new THREE.Group();
  group.add(model);

  const idle = THREE.AnimationClip.findByName(template.animations, 'Idle');
  if (!idle) return { group, mixer: null };
  const mixer = new THREE.AnimationMixer(model);
  const action = mixer.clipAction(idle);
  action.time = Math.random() * idle.duration; // nicht alle im Gleichtakt
  action.play();
  return { group, mixer };
}

export function releaseRaptorModelInstance(mixer: THREE.AnimationMixer | null): void {
  if (!mixer) return;
  mixer.stopAllAction();
  mixer.uncacheRoot(mixer.getRoot());
}
