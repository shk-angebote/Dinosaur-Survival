import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const ICY_DRAGON_CANDIDATE_SOURCES: readonly { url: string; resourcePath: string }[] = [
  { url: './assets/models/icy_dragon.glb', resourcePath: './assets/models/' },
  { url: './assets/models/textures/icy_dragon.glb', resourcePath: './assets/models/textures/' },
  { url: '/assets/models/icy_dragon.glb', resourcePath: '/assets/models/' },
  { url: '/assets/models/textures/icy_dragon.glb', resourcePath: '/assets/models/textures/' },
] as const;

const ICY_DRAGON_TARGET_LOCAL_SIZE = 2.9;
const GLB_MAGIC_UINT32 = 0x46546c67;

export type IcyDragonModelStatus = 'idle' | 'loading' | 'ready' | 'fallback';

export interface NormalizedIcyDragonTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  baseScale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  footprintRadius: number;
  sourceUrl: string;
}

export interface IcyDragonModelCloneResult {
  group: THREE.Group;
  modelRoot: THREE.Group;
  mixer: THREE.AnimationMixer | null;
}

export interface IcyDragonInstanceOptions {
  targetSize?: number;
  hoverOffsetY?: number;
  timeScale?: number;
}

let cachedTemplate: NormalizedIcyDragonTemplate | null = null;
let inFlightLoad: Promise<NormalizedIcyDragonTemplate | null> | null = null;
let loadStatus: IcyDragonModelStatus = 'idle';

function configureLoadedMaterial(mat: THREE.Material, maxAniso: number): void {
  try {
    const std = mat as THREE.MeshStandardMaterial;
    if (!std.map && !std.emissiveMap) {
      if (!std.color) {
        std.color = new THREE.Color(0x93c5fd);
      }
      if (typeof std.roughness === 'number') {
        std.roughness = THREE.MathUtils.clamp(std.roughness, 0.25, 0.85);
      }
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
      std.envMapIntensity = Math.max(0.75, Math.min(1.25, std.envMapIntensity || 0.95));
    }
    if (std.transparent || (typeof std.alphaTest === 'number' && std.alphaTest > 0)) {
      std.side = THREE.DoubleSide;
    }
    mat.needsUpdate = true;
  } catch {
    // Ignore unsupported material properties
  }
}

function normalizeIcyDragonScene(
  root: THREE.Group,
  animations: THREE.AnimationClip[],
  maxAniso: number,
  sourceUrl: string
): NormalizedIcyDragonTemplate | null {
  try {
    root.traverse((obj) => {
      obj.layers.set(0);
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.frustumCulled = false;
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
    const baseScale =
      Number.isFinite(maxDim) && maxDim > 1e-4
        ? ICY_DRAGON_TARGET_LOCAL_SIZE / maxDim
        : 1.0;
    const offsetX = -center.x * baseScale;
    const offsetY = -box.min.y * baseScale;
    const offsetZ = -center.z * baseScale;
    const footprintRadius = THREE.MathUtils.clamp(
      Math.max(size.x, size.z) * baseScale * 0.44,
      0.95,
      1.75
    );

    return {
      scene: root,
      animations,
      baseScale,
      offsetX,
      offsetY,
      offsetZ,
      footprintRadius,
      sourceUrl,
    };
  } catch {
    return null;
  }
}

async function fetchValidGlbBuffer(url: string): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch(url, { cache: 'force-cache' });
    if (!response.ok) return null;
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) return null;
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength < 12) return null;
    const magic = new DataView(buffer).getUint32(0, true);
    if (magic !== GLB_MAGIC_UINT32) return null;
    return buffer;
  } catch {
    return null;
  }
}

export function loadIcyDragonModelTemplate(
  maxAniso = 4
): Promise<NormalizedIcyDragonTemplate | null> {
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
      let matchedBuffer: ArrayBuffer | null = null;
      let matchedSource: { url: string; resourcePath: string } | null = null;

      for (const candidate of ICY_DRAGON_CANDIDATE_SOURCES) {
        const buf = await fetchValidGlbBuffer(candidate.url);
        if (buf) {
          matchedBuffer = buf;
          matchedSource = candidate;
          break;
        }
      }

      if (!matchedBuffer || !matchedSource) {
        loadStatus = 'fallback';
        return null;
      }

      const loader = new GLTFLoader();
      loader.setResourcePath(matchedSource.resourcePath);

      const gltf = await loader.parseAsync(matchedBuffer, matchedSource.resourcePath);
      if (!gltf || !gltf.scene) {
        loadStatus = 'fallback';
        return null;
      }

      const normalized = normalizeIcyDragonScene(
        gltf.scene,
        Array.isArray(gltf.animations) ? gltf.animations : [],
        maxAniso,
        matchedSource.url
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

export function getCachedIcyDragonModelTemplate(): NormalizedIcyDragonTemplate | null {
  return loadStatus === 'ready' ? cachedTemplate : null;
}

export function getIcyDragonModelStatus(): IcyDragonModelStatus {
  return loadStatus;
}

function selectPreferredDragonClip(
  animations: THREE.AnimationClip[]
): THREE.AnimationClip | null {
  if (!animations || animations.length === 0) return null;
  const exactTake = animations.find((clip) =>
    /^take\s*0*1$/i.test((clip.name || '').trim())
  );
  if (exactTake) return exactTake;

  const flightClip = animations.find((clip) =>
    /take|fly|flight|wing|glide|soar|move|run|walk|idle/i.test(clip.name || '')
  );
  return flightClip || animations[0] || null;
}

export function createIcyDragonModelInstance(
  template: NormalizedIcyDragonTemplate,
  options?: IcyDragonInstanceOptions
): IcyDragonModelCloneResult {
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

  const sizeMultiplier =
    options && typeof options.targetSize === 'number' && options.targetSize > 0
      ? options.targetSize / ICY_DRAGON_TARGET_LOCAL_SIZE
      : 1;
  const hoverOffsetY =
    options && typeof options.hoverOffsetY === 'number' ? options.hoverOffsetY : 0;

  cloned.scale.setScalar(template.baseScale * sizeMultiplier);
  cloned.position.set(
    template.offsetX * sizeMultiplier,
    template.offsetY * sizeMultiplier + hoverOffsetY,
    template.offsetZ * sizeMultiplier
  );
  cloned.traverse((obj) => {
    obj.layers.set(0);
    if (obj instanceof THREE.Mesh) {
      obj.frustumCulled = false;
    }
  });

  const pivotGroup = new THREE.Group();
  pivotGroup.add(cloned);

  let mixer: THREE.AnimationMixer | null = null;
  try {
    const preferredClip = selectPreferredDragonClip(template.animations);
    if (preferredClip) {
      mixer = new THREE.AnimationMixer(cloned);
      const action = mixer.clipAction(preferredClip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.timeScale =
        options && typeof options.timeScale === 'number' ? options.timeScale : 1.0;
      action.play();
    }
  } catch {
    mixer = null;
  }

  return { group: pivotGroup, modelRoot: cloned, mixer };
}

export function releaseIcyDragonModelInstance(
  mixer: THREE.AnimationMixer | null
): void {
  try {
    if (!mixer) return;
    mixer.stopAllAction();
    mixer.uncacheRoot(mixer.getRoot());
  } catch {
    // Ignore cleanup errors on already-released mixers
  }
}
