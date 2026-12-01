import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

/**
 * Expected Vite public asset paths for the Tyrannosaurus Rex 3D model
 * (extracted from tyrannosaurus-rex.zip: source/dinosaur.glb + companion textures).
 * Workspace path: /public/assets/models/dinosaur.glb
 */
export const TREX_MODEL_URL = '/assets/models/textures/dinosaur.glb';
export const TREX_TEXTURE_RESOURCE_PATH = '/assets/models/textures/';

/** Target normalized footprint / height in WorldMap3D local entity units (pre-zoom scale). */
const TREX_TARGET_LOCAL_SIZE = 2.7;

/** GLB binary magic header: ASCII "glTF" (little-endian 0x46546c67). */
const GLB_MAGIC_UINT32 = 0x46546c67;

export type TrexModelStatus = 'idle' | 'loading' | 'ready' | 'fallback';

export interface NormalizedTrexTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  baseScale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  footprintRadius: number;
}

export interface TrexModelCloneResult {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
}

let cachedTemplate: NormalizedTrexTemplate | null = null;
let inFlightLoad: Promise<NormalizedTrexTemplate | null> | null = null;
let loadStatus: TrexModelStatus = 'idle';

function configureLoadedMaterial(mat: THREE.Material, maxAniso: number): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.map) {
    std.color = new THREE.Color(0xa07850);
    std.roughness = 0.78;
    std.metalness = 0.04;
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
  if (std.normalMap) {
    std.normalMap.anisotropy = maxAniso;
  }
  if (std.roughnessMap) {
    std.roughnessMap.anisotropy = maxAniso;
  }
  if (std.metalnessMap) {
    std.metalnessMap.anisotropy = maxAniso;
  }
  if (std.aoMap) {
    std.aoMap.anisotropy = maxAniso;
  }
  if ('envMapIntensity' in std && typeof std.envMapIntensity === 'number') {
    std.envMapIntensity = Math.max(0.75, Math.min(1.15, std.envMapIntensity || 0.88));
  }
  mat.needsUpdate = true;
}

function normalizeTrexScene(
  root: THREE.Group,
  animations: THREE.AnimationClip[],
  maxAniso: number
): NormalizedTrexTemplate | null {
  root.traverse((obj) => {
    // Keep visual meshes strictly on Layer 0 so Layer 1 raycast hitboxes remain exact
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

  const baseScale = TREX_TARGET_LOCAL_SIZE / maxDim;
  const offsetX = -center.x * baseScale;
  // Exact ground alignment: lowest vertex (feet) sits cleanly at local y = 0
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

/**
 * Fetches and parses /assets/models/dinosaur.glb at most once via GLTFLoader.
 * Returns null cleanly (without throwing or retrying endlessly) if the file is
 * missing (404 / SPA HTML fallback), corrupted, or fails to parse.
 */
export function loadTrexModelTemplate(maxAniso = 4): Promise<NormalizedTrexTemplate | null> {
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
      const response = await fetch(TREX_MODEL_URL, { cache: 'force-cache' });
      if (!response.ok) {
        loadStatus = 'fallback';
        return null;
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      // Guard against Vite SPA fallback returning index.html with HTTP 200 for missing assets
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
      loader.setResourcePath(TREX_TEXTURE_RESOURCE_PATH);

      const gltf = await loader.parseAsync(buffer, TREX_TEXTURE_RESOURCE_PATH);
      if (!gltf || !gltf.scene) {
        loadStatus = 'fallback';
        return null;
      }

      const normalized = normalizeTrexScene(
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

export function getCachedTrexModelTemplate(): NormalizedTrexTemplate | null {
  return loadStatus === 'ready' ? cachedTemplate : null;
}

export function getTrexModelStatus(): TrexModelStatus {
  return loadStatus;
}

/**
 * Safely clones the cached T-Rex GLB template (including skeletons/skinned meshes)
 * and wraps it in a ground-pivoted Group with optional AnimationMixer.
 */
export function createTrexModelInstance(template: NormalizedTrexTemplate): TrexModelCloneResult {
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
      template.animations.find((clip) => /idle|stand|breath|wait|walk/i.test(clip.name)) ||
      template.animations[0];
    if (preferredClip) {
      const action = mixer.clipAction(preferredClip);
      action.timeScale = 0.82;
      action.play();
    }
  }

  return { group: pivotGroup, mixer };
}

/**
 * Stops animation mixers cleanly without disposing shared geometries or textures
 * owned by the singleton GLB template cache.
 */
export function releaseTrexModelInstance(mixer: THREE.AnimationMixer | null): void {
  if (!mixer) return;
  mixer.stopAllAction();
  mixer.uncacheRoot(mixer.getRoot());
}
