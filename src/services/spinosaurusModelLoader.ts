import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const SPINOSAURUS_MODEL_URL = '/assets/models/textures/spoinosaurus animated for brainrotking.glb';
export const SPINOSAURUS_TEXTURE_RESOURCE_PATH = '/assets/models/textures/';

const SPINOSAURUS_TARGET_LOCAL_SIZE = 2.7;
const GLB_MAGIC_UINT32 = 0x46546c67;

export type SpinosaurusModelStatus = 'idle' | 'loading' | 'ready' | 'fallback';

export interface NormalizedSpinosaurusTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  baseScale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  footprintRadius: number;
}

export interface SpinosaurusModelCloneResult {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
}

let cachedTemplate: NormalizedSpinosaurusTemplate | null = null;
let inFlightLoad: Promise<NormalizedSpinosaurusTemplate | null> | null = null;
let loadStatus: SpinosaurusModelStatus = 'idle';

function configureLoadedMaterial(mat: THREE.Material, maxAniso: number): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.map) {
    std.color = new THREE.Color(0x38523b);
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
}

function normalizeSpinosaurusScene(
  root: THREE.Group,
  animations: THREE.AnimationClip[],
  maxAniso: number
): NormalizedSpinosaurusTemplate | null {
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
  if (box.isEmpty()) return null;

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDim) || maxDim < 1e-4) return null;

  const baseScale = SPINOSAURUS_TARGET_LOCAL_SIZE / maxDim;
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
}

export function loadSpinosaurusModelTemplate(maxAniso = 4): Promise<NormalizedSpinosaurusTemplate | null> {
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
      const response = await fetch(SPINOSAURUS_MODEL_URL, { cache: 'force-cache' });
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
      loader.setResourcePath(SPINOSAURUS_TEXTURE_RESOURCE_PATH);

      const gltf = await loader.parseAsync(buffer, SPINOSAURUS_TEXTURE_RESOURCE_PATH);
      if (!gltf || !gltf.scene) {
        loadStatus = 'fallback';
        return null;
      }

      const normalized = normalizeSpinosaurusScene(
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

export function getCachedSpinosaurusModelTemplate(): NormalizedSpinosaurusTemplate | null {
  return loadStatus === 'ready' ? cachedTemplate : null;
}

export function createSpinosaurusModelInstance(template: NormalizedSpinosaurusTemplate): SpinosaurusModelCloneResult {
  const cloned = SkeletonUtils.clone(template.scene) as THREE.Group;
  cloned.scale.setScalar(template.baseScale);
  cloned.position.set(template.offsetX, template.offsetY, template.offsetZ);
  cloned.traverse((obj) => {
    obj.layers.set(0);
  });

  const pivotGroup = new THREE.Group();
  pivotGroup.add(cloned);

  let mixer: THREE.AnimationMixer | null = null;
  if (template.animations.length > 0) {
    mixer = new THREE.AnimationMixer(cloned);
    const preferredClip =
      template.animations.find((clip) => /idle|stand|breath|wait|walk|action|skeletonAction/i.test(clip.name)) ||
      template.animations[0];
    if (preferredClip) {
      const action = mixer.clipAction(preferredClip);
      action.timeScale = 0.85;
      action.play();
    }
  }

  return { group: pivotGroup, mixer };
}

export function releaseSpinosaurusModelInstance(mixer: THREE.AnimationMixer | null): void {
  if (!mixer) return;
  mixer.stopAllAction();
  mixer.uncacheRoot(mixer.getRoot());
}
