import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const TRICERATOPS_MODEL_URL = '/assets/models/textures/triceratops.glb';
export const TRICERATOPS_TEXTURE_RESOURCE_PATH = '/assets/models/textures/';

const TRICERATOPS_TARGET_LOCAL_SIZE = 2.7;
const GLB_MAGIC_UINT32 = 0x46546c67;

export type TriceratopsModelStatus = 'idle' | 'loading' | 'ready' | 'fallback';

export interface NormalizedTriceratopsTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  baseScale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  footprintRadius: number;
}

export interface TriceratopsModelCloneResult {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
}

let cachedTemplate: NormalizedTriceratopsTemplate | null = null;
let inFlightLoad: Promise<NormalizedTriceratopsTemplate | null> | null = null;
let loadStatus: TriceratopsModelStatus = 'idle';

function configureLoadedMaterial(mat: THREE.Material, maxAniso: number): void {
  try {
    const std = mat as THREE.MeshStandardMaterial;
    if (!std.map) {
      std.color = new THREE.Color(0x5a6854);
      std.roughness = 0.76;
      std.metalness = 0.05;
    }
    if (std.map) {
      std.map.colorSpace = THREE.SRGBColorSpace;
      std.map.anisotropy = maxAniso;
      std.map.needsUpdate = true;
    }
    if (std.emissiveMap) {
      std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      std.emissiveMap.anisotropy = maxAniso;
      std.emissiveMap.needsUpdate = true;
    }
    if (std.normalMap) std.normalMap.anisotropy = maxAniso;
    if (std.roughnessMap) std.roughnessMap.anisotropy = maxAniso;
    if (std.metalnessMap) std.metalnessMap.anisotropy = maxAniso;
    if (std.aoMap) std.aoMap.anisotropy = maxAniso;
    if ('envMapIntensity' in std && typeof std.envMapIntensity === 'number') {
      std.envMapIntensity = Math.max(0.75, Math.min(1.15, std.envMapIntensity || 0.88));
    }
    mat.needsUpdate = true;
  } catch {}
}

function normalizeTriceratopsScene(
  root: THREE.Group,
  animations: THREE.AnimationClip[],
  maxAniso: number
): NormalizedTriceratopsTemplate | null {
  try {
    root.traverse((obj) => {
      obj.layers.set(0);
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m) configureLoadedMaterial(m, maxAniso);
        }
      }
    });

    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) {
      box.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
    }

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z);
    const baseScale = Number.isFinite(maxDim) && maxDim > 1e-4 ? TRICERATOPS_TARGET_LOCAL_SIZE / maxDim : 1.0;
    const offsetX = -center.x * baseScale;
    const offsetY = -box.min.y * baseScale;
    const offsetZ = -center.z * baseScale;
    const footprintRadius = THREE.MathUtils.clamp(
      Math.max(size.x, size.z) * baseScale * 0.48,
      0.95,
      1.65
    );

    return {
      scene: root,
      animations,
      baseScale,
      offsetX,
      offsetY,
      offsetZ,
      footprintRadius
    };
  } catch {
    return null;
  }
}

export function loadTriceratopsModelTemplate(maxAniso = 4): Promise<NormalizedTriceratopsTemplate | null> {
  if (loadStatus === 'ready' && cachedTemplate) {
    return Promise.resolve(cachedTemplate);
  }
  if (loadStatus === 'fallback') {
    return Promise.resolve(null);
  }
  if (inFlightLoad) {
    return inFlightLoad;
  }

  loadStatus = 'loading';
  inFlightLoad = (async () => {
    try {
      const response = await fetch(TRICERATOPS_MODEL_URL, { cache: 'force-cache' });
      if (!response.ok) {
        loadStatus = 'fallback';
        return null;
      }
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        loadStatus = 'fallback';
        return null;
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 12) {
        loadStatus = 'fallback';
        return null;
      }
      const magic = new DataView(buffer).getUint32(0, true);
      if (magic !== GLB_MAGIC_UINT32) {
        loadStatus = 'fallback';
        return null;
      }

      const loader = new GLTFLoader();
      loader.setResourcePath(TRICERATOPS_TEXTURE_RESOURCE_PATH);

      const gltf = await loader.parseAsync(buffer, TRICERATOPS_TEXTURE_RESOURCE_PATH);
      if (!gltf || !gltf.scene) {
        loadStatus = 'fallback';
        return null;
      }

      const normalized = normalizeTriceratopsScene(
        gltf.scene,
        Array.isArray(gltf.animations) ? gltf.animations : [],
        maxAniso
      );
      if (!normalized) {
        loadStatus = 'fallback';
        return null;
      }

      cachedTemplate = normalized;
      loadStatus = 'ready';
      return normalized;
    } catch {
      loadStatus = 'fallback';
      return null;
    } finally {
      inFlightLoad = null;
    }
  })();

  return inFlightLoad;
}

export function getCachedTriceratopsModelTemplate(): NormalizedTriceratopsTemplate | null {
  return loadStatus === 'ready' ? cachedTemplate : null;
}

export function createTriceratopsModelInstance(template: NormalizedTriceratopsTemplate): TriceratopsModelCloneResult {
  let cloned: THREE.Group;
  try {
    cloned = SkeletonUtils.clone(template.scene) as THREE.Group;
  } catch {
    cloned = template.scene.clone(true);
  }
  if (!cloned) {
    cloned = new THREE.Group();
    cloned.add(template.scene.clone(true));
  }

  cloned.scale.setScalar(template.baseScale);
  cloned.position.set(template.offsetX, template.offsetY, template.offsetZ);
  cloned.traverse((obj) => {
    obj.layers.set(0);
  });

  const pivotGroup = new THREE.Group();
  pivotGroup.add(cloned);

  let mixer: THREE.AnimationMixer | null = null;
  try {
    if (template.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      const preferredClip =
        template.animations.find((clip) => /idle|stand|breath|wait|walk|action|Armature\|idle/i.test(clip.name)) ||
        template.animations[0];
      if (preferredClip) {
        const action = mixer.clipAction(preferredClip);
        action.timeScale = 0.85;
        action.play();
      }
    }
  } catch {
    mixer = null;
  }

  return { group: pivotGroup, mixer };
}

export function releaseTriceratopsModelInstance(mixer: THREE.AnimationMixer | null): void {
  try {
    if (!mixer) return;
    mixer.stopAllAction();
    mixer.uncacheRoot(mixer.getRoot());
  } catch {}
}
