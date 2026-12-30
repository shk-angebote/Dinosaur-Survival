import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const ICY_DRAGON_CANDIDATE_SOURCES: readonly { url: string; resourcePath: string }[] = [
  { url: './assets/models/textures/icy_dragon_2.glb', resourcePath: './assets/models/textures/' },
  { url: './assets/models/icy_dragon_2.glb', resourcePath: './assets/models/' },
  { url: './assets/models/textures/icy_dragon.glb', resourcePath: './assets/models/textures/' },
  { url: './assets/models/icy_dragon.glb', resourcePath: './assets/models/' },
  { url: '/assets/models/textures/icy_dragon_2.glb', resourcePath: '/assets/models/textures/' },
  { url: '/assets/models/icy_dragon_2.glb', resourcePath: '/assets/models/' },
  { url: '/assets/models/textures/icy_dragon.glb', resourcePath: '/assets/models/textures/' },
  { url: '/assets/models/icy_dragon.glb', resourcePath: '/assets/models/' },
] as const;

export const ICY_DRAGON_TARGET_LOCAL_SIZE = 2.15;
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
  modelYawOffset?: number;
}

let cachedTemplate: NormalizedIcyDragonTemplate | null = null;
let inFlightLoad: Promise<NormalizedIcyDragonTemplate | null> | null = null;
let loadStatus: IcyDragonModelStatus = 'idle';

function selectPreferredDragonClip(
  animations: THREE.AnimationClip[]
): THREE.AnimationClip | null {
  if (!animations || animations.length === 0) return null;
  const validClips = animations.filter(
    (clip) => clip && Array.isArray(clip.tracks) && clip.tracks.length > 0
  );
  if (validClips.length === 0) return null;

  const exactTake = validClips.find((clip) =>
    /^take\s*0*1$/i.test((clip.name || '').trim())
  );
  if (exactTake) return exactTake;

  const flightClip = validClips.find((clip) =>
    /take|fly|flight|wing|glide|soar|move|run|walk|idle/i.test(clip.name || '')
  );
  return flightClip || validClips[0] || null;
}

function configureLoadedMaterial(mat: THREE.Material, maxAniso: number): void {
  try {
    const anyMat = mat as THREE.MeshStandardMaterial & {
      shininess?: number;
    };

    if (anyMat.map) {
      anyMat.map.colorSpace = THREE.SRGBColorSpace;
      anyMat.map.anisotropy = maxAniso;
      anyMat.map.needsUpdate = true;
    }
    if (anyMat.emissiveMap) {
      anyMat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      anyMat.emissiveMap.anisotropy = maxAniso;
      anyMat.emissiveMap.needsUpdate = true;
    }

    const linearMaps = [
      anyMat.normalMap,
      anyMat.roughnessMap,
      anyMat.metalnessMap,
      anyMat.aoMap,
    ];
    for (const tex of linearMaps) {
      if (tex) {
        tex.colorSpace = THREE.NoColorSpace;
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
      }
    }

    if (
      mat instanceof THREE.MeshStandardMaterial ||
      mat instanceof THREE.MeshPhysicalMaterial
    ) {
      if (!mat.map && !mat.emissiveMap && mat.color.getHex() === 0x000000) {
        mat.color.setHex(0x93c5fd);
      }

      // Prevent FBX/glTF full-metal (metalness=1) exports from turning black in twilight lighting
      if (typeof mat.metalness === 'number') {
        const maxMetal = mat.metalnessMap ? 0.62 : 0.48;
        mat.metalness = THREE.MathUtils.clamp(mat.metalness, 0.0, maxMetal);
      }

      // Prevent roughness=0 mirror washout or completely flat chalkiness
      if (typeof mat.roughness === 'number') {
        const minRough = mat.roughnessMap ? 0.22 : 0.28;
        const maxRough = mat.roughnessMap ? 1.0 : 0.86;
        mat.roughness = THREE.MathUtils.clamp(mat.roughness, minRough, maxRough);
      }

      // Keep icy emissive highlights readable without overexposing ACESFilmic tone mapping
      const hasEmissive =
        Boolean(mat.emissiveMap) ||
        (mat.emissive && mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.01);
      if (hasEmissive && typeof mat.emissiveIntensity === 'number') {
        mat.emissiveIntensity = THREE.MathUtils.clamp(
          mat.emissiveIntensity || 0.75,
          0.35,
          1.05
        );
      }

      if (typeof mat.envMapIntensity === 'number') {
        mat.envMapIntensity = THREE.MathUtils.clamp(
          mat.envMapIntensity || 0.95,
          0.8,
          1.15
        );
      }
    }

    if (
      anyMat.transparent ||
      (typeof anyMat.alphaTest === 'number' && anyMat.alphaTest > 0)
    ) {
      mat.side = THREE.DoubleSide;
    }

    mat.needsUpdate = true;
  } catch {
    // Ignore unsupported material properties
  }
}

function expandBoxByRenderedMeshes(root: THREE.Object3D, targetBox: THREE.Box3): void {
  root.updateMatrixWorld(true);
  const meshBox = new THREE.Box3();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    try {
      if (obj instanceof THREE.SkinnedMesh) {
        obj.skeleton?.update();
        obj.computeBoundingBox();
        if (obj.boundingBox && !obj.boundingBox.isEmpty()) {
          meshBox.copy(obj.boundingBox).applyMatrix4(obj.matrixWorld);
          if (
            Number.isFinite(meshBox.min.x) &&
            Number.isFinite(meshBox.min.y) &&
            Number.isFinite(meshBox.min.z) &&
            Number.isFinite(meshBox.max.x) &&
            Number.isFinite(meshBox.max.y) &&
            Number.isFinite(meshBox.max.z)
          ) {
            targetBox.union(meshBox);
            return;
          }
        }
      }

      if (obj.geometry) {
        if (!obj.geometry.boundingBox) {
          obj.geometry.computeBoundingBox();
        }
        if (obj.geometry.boundingBox && !obj.geometry.boundingBox.isEmpty()) {
          meshBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
          if (
            Number.isFinite(meshBox.min.x) &&
            Number.isFinite(meshBox.min.y) &&
            Number.isFinite(meshBox.min.z) &&
            Number.isFinite(meshBox.max.x) &&
            Number.isFinite(meshBox.max.y) &&
            Number.isFinite(meshBox.max.z)
          ) {
            targetBox.union(meshBox);
          }
        }
      }
    } catch {
      // Skip malformed mesh bounds
    }
  });
}

/** So viel größer als der Körper darf ein Teil höchstens sein. */
const STRAY_PART_FACTOR = 5;

/**
 * In der Modelldatei liegen Reste aus dem 3D-Programm: drei Teile, rund hundertmal so groß wie der Drache
 * und weit weg von ihm. Sie bestimmten die Größe, der Drache selbst schrumpfte auf einen Punkt.
 * Der Körper ist das Teil mit den meisten Punkten.
 */
export function dropStrayParts(root: THREE.Object3D): void {
  const parts: { mesh: THREE.Mesh; points: number; size: number }[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const box = new THREE.Box3();
    expandBoxByRenderedMeshes(obj, box);
    const size = box.isEmpty() ? 0 : box.getSize(new THREE.Vector3()).length();
    parts.push({ mesh: obj, points: obj.geometry?.attributes?.position?.count ?? 0, size });
  });
  if (parts.length < 2) return;
  const body = parts.reduce((a, b) => (b.points > a.points ? b : a));
  if (!(body.size > 0)) return;
  for (const p of parts) if (p.size > body.size * STRAY_PART_FACTOR) p.mesh.removeFromParent();
}

function measureNormalizedDragonBox(
  root: THREE.Group,
  preferredClip: THREE.AnimationClip | null
): THREE.Box3 {
  const animatedBox = new THREE.Box3();

  if (preferredClip) {
    let measureClone: THREE.Object3D | null = null;
    let measureMixer: THREE.AnimationMixer | null = null;
    try {
      measureClone = SkeletonUtils.clone(root);
      measureMixer = new THREE.AnimationMixer(measureClone);
      const action = measureMixer.clipAction(preferredClip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.play();

      const dur = Number.isFinite(preferredClip.duration) && preferredClip.duration > 0.05
        ? preferredClip.duration
        : 0;
      const sampleTimes = dur > 0 ? [0, dur * 0.25, dur * 0.5] : [0];
      for (const sampleT of sampleTimes) {
        measureMixer.setTime(sampleT);
        expandBoxByRenderedMeshes(measureClone, animatedBox);
      }
    } catch {
      animatedBox.makeEmpty();
    } finally {
      if (measureMixer) {
        try {
          measureMixer.stopAllAction();
          measureMixer.uncacheRoot(measureMixer.getRoot());
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }

  if (!animatedBox.isEmpty()) {
    return animatedBox;
  }

  const staticBox = new THREE.Box3();
  expandBoxByRenderedMeshes(root, staticBox);
  if (!staticBox.isEmpty()) {
    return staticBox;
  }

  try {
    const fallbackBox = new THREE.Box3().setFromObject(root);
    if (!fallbackBox.isEmpty()) return fallbackBox;
  } catch {
    // Ignore
  }

  return new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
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

    const preferredClip = selectPreferredDragonClip(animations);
    if (preferredClip) {
      // Erst in der Flughaltung stimmen die Größen der Teile
      const mixer = new THREE.AnimationMixer(root);
      mixer.clipAction(preferredClip).play();
      mixer.setTime(0);
      root.updateMatrixWorld(true);
      dropStrayParts(root);
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    } else {
      root.updateMatrixWorld(true);
      dropStrayParts(root);
    }
    const box = measureNormalizedDragonBox(root, preferredClip);

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z);
    const baseScale =
      Number.isFinite(maxDim) && maxDim > 1e-4
        ? ICY_DRAGON_TARGET_LOCAL_SIZE / maxDim
        : 1.0;
    const offsetX = Number.isFinite(center.x) ? -center.x * baseScale : 0;
    const offsetY = Number.isFinite(box.min.y) ? -box.min.y * baseScale : 0;
    const offsetZ = Number.isFinite(center.z) ? -center.z * baseScale : 0;
    const footprintRadius = THREE.MathUtils.clamp(
      Math.max(size.x, size.z) * baseScale * 0.42,
      0.78,
      1.32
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
      const triedResolved = new Set<string>();

      for (const candidate of ICY_DRAGON_CANDIDATE_SOURCES) {
        let resolvedKey = candidate.url;
        try {
          resolvedKey = new URL(candidate.url, window.location.href).href;
        } catch {
          // Keep raw url key
        }
        if (triedResolved.has(resolvedKey)) continue;
        triedResolved.add(resolvedKey);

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

  cloned.traverse((obj) => {
    obj.layers.set(0);
    if (obj instanceof THREE.Mesh) {
      obj.frustumCulled = false;
    }
  });

  const sizeMultiplier =
    options && typeof options.targetSize === 'number' && options.targetSize > 0
      ? options.targetSize / ICY_DRAGON_TARGET_LOCAL_SIZE
      : 1;
  const hoverOffsetY =
    options && typeof options.hoverOffsetY === 'number' ? options.hoverOffsetY : 0;
  const modelYawOffset =
    options && typeof options.modelYawOffset === 'number' ? options.modelYawOffset : 0;

  // Keep normalization transforms on a dedicated wrapper group so AnimationMixer
  // tracks targeting the GLTF root node can never overwrite scale or centering!
  const fitGroup = new THREE.Group();
  fitGroup.add(cloned);
  fitGroup.scale.setScalar(template.baseScale * sizeMultiplier);
  fitGroup.position.set(
    template.offsetX * sizeMultiplier,
    template.offsetY * sizeMultiplier + hoverOffsetY,
    template.offsetZ * sizeMultiplier
  );

  const pivotGroup = new THREE.Group();
  pivotGroup.rotation.y = modelYawOffset;
  pivotGroup.add(fitGroup);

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
      // Pose skeleton on frame 0 immediately so there is never a bind-pose flash
      mixer.update(0);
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
