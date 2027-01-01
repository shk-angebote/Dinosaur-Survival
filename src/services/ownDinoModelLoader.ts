import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cloneRigged, releaseRig } from './sharedSkeleton';

/**
 * Selbst gebaute Dino-Modelle (Blender-Quellen in art/<name>/, Bewegungen "Idle" und "Run").
 * HIER ANPASSEN: neue Art mit Datei und Größe (längste Kante auf der Karte) eintragen.
 */
export const OWN_DINO_MODELS: Record<string, { url: string; size: number }> = {
  compsognathus: { url: '/assets/models/compsognathus.glb', size: 4.8 }, // Rudel aus drei Tieren
  velociraptor: { url: '/assets/models/raptor.glb', size: 3.0 },
  dilophosaurus: { url: '/assets/models/dilophosaurus.glb', size: 3.4 },
  triceratops: { url: '/assets/models/triceratops.glb', size: 3.6 },
  spinosaurus: { url: '/assets/models/spinosaurus.glb', size: 4.6 },
  tyrannosaurus: { url: '/assets/models/trex.glb', size: 4.8 },
  stegosaurus: { url: '/assets/models/stegosaurus.glb', size: 3.4 },
  ankylosaurus: { url: '/assets/models/ankylosaurus.glb', size: 3.4 },
  // "_boss" = eigenes Aussehen für den Boss dieser Art
  spinosaurus_boss: { url: '/assets/models/spinosaurus_boss.glb', size: 4.9 },
  velociraptor_boss: { url: '/assets/models/raptor_boss.glb', size: 3.3 },
  tyrannosaurus_boss: { url: '/assets/models/trex_boss.glb', size: 5.1 },
  stegosaurus_boss: { url: '/assets/models/stegosaurus_boss.glb', size: 3.6 },
  ankylosaurus_boss: { url: '/assets/models/ankylosaurus_boss.glb', size: 3.7 }
};

/** Welches Modell eine Figur zeigt: Bosse mit eigenem Modell bekommen dieses, sonst gilt die Art. */
export function ownDinoModelKey(speciesId: string, boss?: boolean): string {
  return boss && OWN_DINO_MODELS[`${speciesId}_boss`] ? `${speciesId}_boss` : speciesId;
}

export interface OwnDinoTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  baseScale: number;
  offset: THREE.Vector3;
}

const cachedTemplates = new Map<string, OwnDinoTemplate>();
const loadPromises = new Map<string, Promise<OwnDinoTemplate | null>>();

/** Liefert null, wenn die Datei fehlt oder kaputt ist; die Karte behält dann die einfache Figur. */
export function loadOwnDinoTemplate(speciesId: string): Promise<OwnDinoTemplate | null> {
  const def = OWN_DINO_MODELS[speciesId];
  if (!def) return Promise.resolve(null);
  let promise = loadPromises.get(speciesId);
  if (!promise) {
    promise = new GLTFLoader()
      .loadAsync(def.url)
      .then((gltf) => {
        gltf.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const baseScale = def.size / Math.max(size.x, size.y, size.z, 1e-4);
        const template: OwnDinoTemplate = {
          scene: gltf.scene,
          animations: gltf.animations,
          baseScale,
          offset: new THREE.Vector3(-center.x, -box.min.y, -center.z).multiplyScalar(baseScale)
        };
        cachedTemplates.set(speciesId, template);
        return template;
      })
      .catch(() => null);
    loadPromises.set(speciesId, promise);
  }
  return promise;
}

export function getCachedOwnDinoTemplate(speciesId: string): OwnDinoTemplate | null {
  return cachedTemplates.get(speciesId) || null;
}
export function createOwnDinoInstance(template: OwnDinoTemplate): {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
} {
  const model = cloneRigged(template.scene);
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

export function releaseOwnDinoInstance(mixer: THREE.AnimationMixer | null): void {
  if (!mixer) return;
  mixer.stopAllAction();
  releaseRig(mixer.getRoot() as THREE.Object3D);
  mixer.uncacheRoot(mixer.getRoot());
}
