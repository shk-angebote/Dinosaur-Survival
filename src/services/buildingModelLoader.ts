import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

THREE.Cache.enabled = true;

const GLB_MAGIC_UINT32 = 0x46546c67;

export const RESIDENTIAL_MODEL_URLS: readonly string[] = [
  '/assets/models/textures/Haus/Haus1.glb',
  '/assets/models/textures/Haus/Haus2.glb',
  '/assets/models/textures/Haus/Haus3.glb',
  '/assets/models/textures/Haus/Haus4.glb',
  '/assets/models/textures/Haus/Haus5.glb',
] as const;

export function getResidentialTierForLevel(level: number): number {
  const lvl = Math.floor(Number(level) || 0);
  if (lvl < 1) return 0;
  if (lvl <= 4) return 1;
  if (lvl <= 9) return 2;
  if (lvl <= 14) return 3;
  if (lvl <= 19) return 4;
  return 5;
}

export function getResidentialModelUrlForLevel(level: number): string | null {
  const tier = getResidentialTierForLevel(level);
  if (tier <= 0) return null;
  return RESIDENTIAL_MODEL_URLS[tier - 1] ?? RESIDENTIAL_MODEL_URLS[0];
}

export interface NormalizedStaticGlbTemplate {
  url: string;
  scene: THREE.Group;
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

export interface FitModelOptions {
  /** Target maximum horizontal (X/Z) span in local units */
  targetFootprint: number;
  /** Optional ceiling for height (Y) in local units */
  maxHeight?: number;
  /** Uniform Y-axis orientation in radians (defaults to 0) */
  rotationY?: number;
  /** Enable castShadow on child meshes */
  castShadow?: boolean;
  /** Enable receiveShadow on child meshes */
  receiveShadow?: boolean;
  /** Three.js layer index (defaults to 0 so Layer 1 raycast hit meshes remain isolated) */
  layer?: number;
}

type SurfacePattern =
  | 'stone'
  | 'wood'
  | 'thatch'
  | 'plaster'
  | 'weave'
  | 'sand'
  | 'foliage'
  | 'water'
  | 'lava'
  | 'cloth'
  | 'metal'
  | 'soil';

interface MaterialSurfacePreset {
  color: number;
  accent: number;
  pattern: SurfacePattern;
  roughness: number;
  metalness?: number;
  emissive?: number;
  emissiveIntensity?: number;
  opacity?: number;
}

const templateCache = new Map<string, NormalizedStaticGlbTemplate>();
const failedUrls = new Set<string>();
const inFlightLoads = new Map<string, Promise<NormalizedStaticGlbTemplate | null>>();
const thumbnailCache = new Map<string, string>();
const inFlightThumbnails = new Map<string, Promise<string | null>>();
const proceduralTextureCache = new Map<string, THREE.CanvasTexture>();

const MATERIAL_PRESETS: Array<{ match: RegExp; preset: MaterialSurfacePreset }> = [
  // Molten lava, embers & fire (fix unbaked white emissive [1,1,1] from Blender)
  {
    match: /lava/i,
    preset: {
      color: 0xe64810,
      accent: 0xffa61a,
      pattern: 'lava',
      roughness: 0.42,
      emissive: 0xff4500,
      emissiveIntensity: 1.45,
    },
  },
  {
    match: /feuer|flamme/i,
    preset: {
      color: 0xff7a18,
      accent: 0xffd24c,
      pattern: 'lava',
      roughness: 0.35,
      emissive: 0xff6200,
      emissiveIntensity: 1.65,
    },
  },
  {
    match: /glut/i,
    preset: {
      color: 0x3b1a0c,
      accent: 0xff5a14,
      pattern: 'lava',
      roughness: 0.72,
      emissive: 0xff4800,
      emissiveIntensity: 1.35,
    },
  },
  {
    match: /vulkanfels/i,
    preset: {
      color: 0x322929,
      accent: 0x703018,
      pattern: 'stone',
      roughness: 0.88,
      emissive: 0x9c2808,
      emissiveIntensity: 0.32,
    },
  },
  // Spectral / Ghost town materials
  {
    match: /geisterflamme/i,
    preset: {
      color: 0x74f5e0,
      accent: 0xc2fff5,
      pattern: 'water',
      roughness: 0.3,
      emissive: 0x2de3c5,
      emissiveIntensity: 1.45,
    },
  },
  {
    match: /geisterwasser/i,
    preset: {
      color: 0x10474f,
      accent: 0x36c7b8,
      pattern: 'water',
      roughness: 0.22,
      emissive: 0x1aa89c,
      emissiveIntensity: 0.72,
    },
  },
  {
    match: /geisterzelt/i,
    preset: {
      color: 0x4db5ab,
      accent: 0x2a6966,
      pattern: 'cloth',
      roughness: 0.72,
      emissive: 0x227870,
      emissiveIntensity: 0.42,
    },
  },
  {
    match: /altholz_nacht/i,
    preset: {
      color: 0x323d47,
      accent: 0x1f272e,
      pattern: 'wood',
      roughness: 0.86,
    },
  },
  // Water, waterfalls & foam
  {
    match: /wasserfall_schaum|gischt|nebel/i,
    preset: {
      color: 0xd6f4fa,
      accent: 0x9cdde8,
      pattern: 'water',
      roughness: 0.45,
      emissive: 0x2b6e7d,
      emissiveIntensity: 0.22,
    },
  },
  {
    match: /wasser_kaskade|wasser_fluss|wasser/i,
    preset: {
      color: 0x249fb0,
      accent: 0x6cd8e6,
      pattern: 'water',
      roughness: 0.18,
      emissive: 0x0d4b59,
      emissiveIntensity: 0.28,
    },
  },
  {
    match: /unterwasser_fels/i,
    preset: {
      color: 0x2e4c4f,
      accent: 0x1d3336,
      pattern: 'stone',
      roughness: 0.65,
    },
  },
  // Wood, timber, palisades & wicker
  {
    match: /altholz_vulkan/i,
    preset: {
      color: 0x423028,
      accent: 0x291c17,
      pattern: 'wood',
      roughness: 0.88,
    },
  },
  {
    match: /palisade|holz_stamm|seil_holz|holz/i,
    preset: {
      color: 0x734e2e,
      accent: 0x4f341d,
      pattern: 'wood',
      roughness: 0.84,
    },
  },
  {
    match: /flechtwerk|korbgeflecht/i,
    preset: {
      color: 0x946e40,
      accent: 0x6b4d2a,
      pattern: 'weave',
      roughness: 0.82,
    },
  },
  // Roofs, walls, plaster, hides, pottery
  {
    match: /reetdach|dach_stroh|stroh/i,
    preset: {
      color: 0xad8647,
      accent: 0x7d5d2b,
      pattern: 'thatch',
      roughness: 0.88,
    },
  },
  {
    match: /lehmputz/i,
    preset: {
      color: 0xc2a37a,
      accent: 0x9c7f5a,
      pattern: 'plaster',
      roughness: 0.86,
    },
  },
  {
    match: /fellvorhang|fell/i,
    preset: {
      color: 0x7d5332,
      accent: 0x54351e,
      pattern: 'cloth',
      roughness: 0.86,
    },
  },
  {
    match: /tonkeramik|keramik/i,
    preset: {
      color: 0xa85838,
      accent: 0x7c3c24,
      pattern: 'plaster',
      roughness: 0.66,
    },
  },
  // Stone, rocks, walls, terrain & sand
  {
    match: /stein_mauer|steinplatten|mauer/i,
    preset: {
      color: 0x787166,
      accent: 0x544e46,
      pattern: 'stone',
      roughness: 0.86,
    },
  },
  {
    match: /fels_berg|felsen|fels/i,
    preset: {
      color: 0x635d56,
      accent: 0x423d38,
      pattern: 'stone',
      roughness: 0.88,
    },
  },
  {
    match: /sand_pfad|sand/i,
    preset: {
      color: 0xb8986a,
      accent: 0x94764c,
      pattern: 'sand',
      roughness: 0.9,
    },
  },
  {
    match: /terrain/i,
    preset: {
      color: 0x5f4e3b,
      accent: 0x453b28,
      pattern: 'soil',
      roughness: 0.92,
    },
  },
  // Vegetation
  {
    match: /palme|blatt/i,
    preset: {
      color: 0x356e2b,
      accent: 0x224d1b,
      pattern: 'foliage',
      roughness: 0.78,
    },
  },
  {
    match: /gras/i,
    preset: {
      color: 0x3f6e2d,
      accent: 0x2a4f1e,
      pattern: 'foliage',
      roughness: 0.84,
    },
  },
  {
    match: /bromelie/i,
    preset: {
      color: 0xb83b4d,
      accent: 0x3a6e2d,
      pattern: 'foliage',
      roughness: 0.72,
    },
  },
  // Banners, tents, cloth
  {
    match: /banner_teal/i,
    preset: {
      color: 0x1c7075,
      accent: 0x11494d,
      pattern: 'cloth',
      roughness: 0.82,
    },
  },
  {
    match: /banner_ocker/i,
    preset: {
      color: 0xb86d24,
      accent: 0x854a14,
      pattern: 'cloth',
      roughness: 0.82,
    },
  },
  {
    match: /zelt_canvas|canvas/i,
    preset: {
      color: 0xb89c74,
      accent: 0x8f7653,
      pattern: 'cloth',
      roughness: 0.86,
    },
  },
  {
    match: /banner_stoff|textil_stoff|stoff/i,
    preset: {
      color: 0x913528,
      accent: 0x662219,
      pattern: 'cloth',
      roughness: 0.84,
    },
  },
  // Creatures, bones & metals
  {
    match: /trex_haut|dino/i,
    preset: {
      color: 0x5c6340,
      accent: 0x3d4229,
      pattern: 'stone',
      roughness: 0.76,
    },
  },
  {
    match: /knochen|geweih/i,
    preset: {
      color: 0xc9bc9b,
      accent: 0xa19374,
      pattern: 'plaster',
      roughness: 0.52,
    },
  },
  {
    match: /kettenhemd/i,
    preset: {
      color: 0x737b85,
      accent: 0x4b5159,
      pattern: 'metal',
      roughness: 0.4,
      metalness: 0.72,
    },
  },
  {
    match: /metall/i,
    preset: {
      color: 0x947952,
      accent: 0x634f33,
      pattern: 'metal',
      roughness: 0.38,
      metalness: 0.68,
    },
  },
];

function getMaterialPreset(materialName: string): MaterialSurfacePreset {
  for (const entry of MATERIAL_PRESETS) {
    if (entry.match.test(materialName)) {
      return entry.preset;
    }
  }
  return {
    color: 0x7c6f60,
    accent: 0x594f43,
    pattern: 'stone',
    roughness: 0.84,
  };
}

function getOrCreateProceduralTexture(
  preset: MaterialSurfacePreset,
  maxAniso: number
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${preset.pattern}_${preset.color.toString(16)}_${preset.accent.toString(16)}`;
  const existing = proceduralTextureCache.get(cacheKey);
  if (existing) return existing;

  try {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const baseCol = new THREE.Color(preset.color);
    const accCol = new THREE.Color(preset.accent);
    ctx.fillStyle = `#${baseCol.getHexString()}`;
    ctx.fillRect(0, 0, size, size);

    // Deterministic pseudo-random generator for clean tileable surface grain
    let seed = (preset.color ^ (preset.accent * 17)) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const accHex = `#${accCol.getHexString()}`;
    if (preset.pattern === 'wood' || preset.pattern === 'thatch') {
      const count = preset.pattern === 'thatch' ? 80 : 42;
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,240,210,0.14)' : accHex;
        ctx.globalAlpha = 0.25 + rand() * 0.35;
        const y = rand() * size;
        const h = preset.pattern === 'thatch' ? 1.5 + rand() * 2.5 : 2 + rand() * 4;
        ctx.fillRect(0, y, size, h);
      }
    } else if (preset.pattern === 'weave') {
      ctx.globalAlpha = 0.36;
      ctx.fillStyle = accHex;
      for (let x = 0; x < size; x += 10) {
        ctx.fillRect(x, 0, 3, size);
      }
      for (let y = 0; y < size; y += 10) {
        ctx.fillRect(0, y, size, 3);
      }
    } else if (preset.pattern === 'lava') {
      ctx.strokeStyle = accHex;
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.72;
      for (let i = 0; i < 12; i++) {
        ctx.beginPath();
        const x0 = rand() * size;
        const y0 = rand() * size;
        ctx.moveTo(x0, y0);
        ctx.bezierCurveTo(
          rand() * size,
          rand() * size,
          rand() * size,
          rand() * size,
          rand() * size,
          rand() * size
        );
        ctx.stroke();
      }
    } else if (preset.pattern === 'water') {
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = i % 2 === 0 ? accHex : 'rgba(255,255,255,0.28)';
        ctx.globalAlpha = 0.28 + rand() * 0.3;
        ctx.fillRect(rand() * size, rand() * size, 16 + rand() * 28, 3 + rand() * 5);
      }
    } else {
      // Stone, plaster, sand, soil, foliage, cloth, metal grain
      const blobs = preset.pattern === 'stone' ? 90 : 120;
      for (let i = 0; i < blobs; i++) {
        ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,0.12)' : accHex;
        ctx.globalAlpha = 0.16 + rand() * 0.28;
        const r = 3 + rand() * (preset.pattern === 'stone' ? 12 : 8);
        ctx.beginPath();
        ctx.arc(rand() * size, rand() * size, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    proceduralTextureCache.set(cacheKey, tex);
    return tex;
  } catch (err) {
    console.warn('[BuildingModelLoader] Prozedurale Textur-Erstellung fehlgeschlagen:', err);
    return null;
  }
}

/**
 * Generates clean tri-planar / box-projected UV coordinates for meshes exported
 * without TEXCOORD_0 so procedural PBR textures wrap naturally without stretching.
 */
function ensureMeshUVs(mesh: THREE.Mesh): boolean {
  const geom = mesh.geometry;
  if (!geom || geom.attributes.uv) return false;
  const pos = geom.attributes.position;
  if (!pos || pos.count <= 0) return false;

  const norm = geom.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm ? Math.abs(norm.getX(i)) : 0;
    const ny = norm ? Math.abs(norm.getY(i)) : 1;
    const nz = norm ? Math.abs(norm.getZ(i)) : 0;

    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x * 0.35;
      uvs[i * 2 + 1] = z * 0.35;
    } else if (nx >= nz) {
      uvs[i * 2] = z * 0.35;
      uvs[i * 2 + 1] = y * 0.35;
    } else {
      uvs[i * 2] = x * 0.35;
      uvs[i * 2 + 1] = y * 0.35;
    }
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return true;
}

function isNearPureWhite(color: THREE.Color): boolean {
  return color.r >= 0.96 && color.g >= 0.96 && color.b >= 0.96;
}

function configureLoadedMaterial(
  mat: THREE.Material,
  maxAniso: number,
  diagnostics: { unbakedCount: number; missingTexCount: number }
): void {
  try {
    const std = mat as THREE.MeshStandardMaterial;
    const matName = String(mat.name || '');

    if (std.map) {
      // Preserve embedded GLB albedo textures strictly and enforce SRGB color space
      std.map.colorSpace = THREE.SRGBColorSpace;
      std.map.anisotropy = maxAniso;
      std.map.needsUpdate = true;
    } else if (std.color) {
      // Detect unbaked Blender procedural materials (no map + pure default white baseColor or white emissive [1,1,1])
      const hasWhiteDefaultColor = isNearPureWhite(std.color);
      const hasWhiteEmissive =
        Boolean(std.emissive) &&
        isNearPureWhite(std.emissive) &&
        (std.emissiveIntensity ?? 1) > 0.05;

      if (hasWhiteDefaultColor || hasWhiteEmissive) {
        diagnostics.unbakedCount += 1;
        const preset = getMaterialPreset(matName);
        if (hasWhiteDefaultColor) {
          std.color.setHex(preset.color);
          const procTex = getOrCreateProceduralTexture(preset, maxAniso);
          if (procTex) {
            std.map = procTex;
            // When map is applied, modulate near-white so the sRGB CanvasTexture renders true to color
            std.color.setHex(0xffffff);
          }
          if (typeof preset.roughness === 'number') {
            std.roughness = preset.roughness;
          }
          if (typeof preset.metalness === 'number') {
            std.metalness = preset.metalness;
          }
        }
        if (typeof preset.emissive === 'number') {
          std.emissive = new THREE.Color(preset.emissive);
          std.emissiveIntensity = preset.emissiveIntensity ?? 0.8;
        } else if (hasWhiteEmissive) {
          // Neutralize accidental pure-white emissive washout
          std.emissive = new THREE.Color(0x000000);
          std.emissiveIntensity = 0;
        }
      } else {
        diagnostics.missingTexCount += 1;
      }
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
      std.envMapIntensity = Math.max(0.75, Math.min(1.15, std.envMapIntensity || 0.9));
    }
    mat.needsUpdate = true;
  } catch (err) {
    console.warn(`[BuildingModelLoader] Material-Konfiguration fehlgeschlagen (${mat.name || 'unnamed'}):`, err);
  }
}

function getResourceBasePath(url: string): string {
  const idx = url.lastIndexOf('/');
  return idx >= 0 ? url.slice(0, idx + 1) : '/';
}

const OUTLIER_HELPER_NODE_PATTERN = /^(Dschungel_Dapple_Schirm|Geisterschiffe_Hintergrund)$/i;

function normalizeStaticGlbScene(
  url: string,
  root: THREE.Group,
  maxAniso: number
): NormalizedStaticGlbTemplate | null {
  try {
    const diagnostics = { unbakedCount: 0, missingTexCount: 0 };
    const visitedMaterials = new Set<THREE.Material>();
    const outlierNodes: THREE.Object3D[] = [];
    let generatedUvCount = 0;

    root.traverse((child) => {
      if (child !== root && child.name && OUTLIER_HELPER_NODE_PATTERN.test(child.name)) {
        outlierNodes.push(child);
        return;
      }
      child.layers.set(0);
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        if (ensureMeshUVs(mesh)) {
          generatedUvCount += 1;
        }

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!m) continue;
          if (!visitedMaterials.has(m)) {
            visitedMaterials.add(m);
            configureLoadedMaterial(m, maxAniso, diagnostics);
          } else {
            m.needsUpdate = true;
          }
        }
      }
    });

    for (const outlier of outlierNodes) {
      outlier.parent?.remove(outlier);
    }

    if (diagnostics.unbakedCount > 0) {
      console.warn(
        `[BuildingModelLoader] ${url}: ${diagnostics.unbakedCount} ungebackene Blender-Materialien ohne Textur erkannt und automatisch mit prozeduralen PBR-Oberflächen versehen` +
          (generatedUvCount > 0 ? ` (${generatedUvCount} Meshes ohne UV-Koordinaten ergänzt).` : '.')
      );
    }

    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) {
      console.warn(`[BuildingModelLoader] Leere BoundingBox für GLB-Modell: ${url}`);
      return null;
    }

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    if (
      !Number.isFinite(size.x) ||
      !Number.isFinite(size.y) ||
      !Number.isFinite(size.z) ||
      Math.max(size.x, size.y, size.z) < 1e-4
    ) {
      console.warn(`[BuildingModelLoader] Ungültige Modell-Abmessungen für GLB: ${url}`);
      return null;
    }

    return {
      url,
      scene: root,
      size,
      center,
      minY: box.min.y,
    };
  } catch (err) {
    console.warn(`[BuildingModelLoader] Fehler beim Normalisieren von ${url}:`, err);
    return null;
  }
}

export function getCachedBuildingModelTemplate(url: string): NormalizedStaticGlbTemplate | null {
  return templateCache.get(url) ?? null;
}

export function loadBuildingModelTemplate(
  url: string,
  maxAniso = 4
): Promise<NormalizedStaticGlbTemplate | null> {
  if (!url) return Promise.resolve(null);

  const cached = templateCache.get(url);
  if (cached) {
    return Promise.resolve(cached);
  }
  if (failedUrls.has(url)) {
    return Promise.resolve(null);
  }

  const existing = inFlightLoads.get(url);
  if (existing) {
    return existing;
  }

  const promise = (async (): Promise<NormalizedStaticGlbTemplate | null> => {
    try {
      const response = await fetch(url, { cache: 'force-cache' });
      if (!response.ok) {
        console.warn(`[BuildingModelLoader] HTTP ${response.status} beim Laden von ${url}`);
        failedUrls.add(url);
        return null;
      }
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        console.warn(`[BuildingModelLoader] Unerwarteter HTML-Content-Type für GLB: ${url}`);
        failedUrls.add(url);
        return null;
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 12) {
        console.warn(`[BuildingModelLoader] Ungültige Dateigröße für GLB: ${url}`);
        failedUrls.add(url);
        return null;
      }
      const magic = new DataView(buffer).getUint32(0, true);
      if (magic !== GLB_MAGIC_UINT32) {
        console.warn(`[BuildingModelLoader] Ungültiger GLB-Header für: ${url}`);
        failedUrls.add(url);
        return null;
      }

      const resourcePath = getResourceBasePath(url);
      const loader = new GLTFLoader();
      loader.setResourcePath(resourcePath);

      const gltf = await loader.parseAsync(buffer, resourcePath);
      if (!gltf || !gltf.scene) {
        console.warn(`[BuildingModelLoader] GLTFLoader lieferte keine Szene für: ${url}`);
        failedUrls.add(url);
        return null;
      }

      const normalized = normalizeStaticGlbScene(url, gltf.scene, maxAniso);
      if (!normalized) {
        failedUrls.add(url);
        return null;
      }

      templateCache.set(url, normalized);
      return normalized;
    } catch (err) {
      console.warn(`[BuildingModelLoader] Fehler beim Laden/Parsen von ${url}:`, err);
      failedUrls.add(url);
      return null;
    } finally {
      inFlightLoads.delete(url);
    }
  })();

  inFlightLoads.set(url, promise);
  return promise;
}

/**
 * Loads a primary GLB URL and falls back to fallbackUrl if the primary fails.
 */
export async function loadBuildingModelWithFallback(
  primaryUrl: string,
  fallbackUrl?: string,
  maxAniso = 4
): Promise<NormalizedStaticGlbTemplate | null> {
  const primary = await loadBuildingModelTemplate(primaryUrl, maxAniso);
  if (primary) return primary;
  if (fallbackUrl && fallbackUrl !== primaryUrl) {
    console.warn(`[BuildingModelLoader] Primärmodell ${primaryUrl} fehlgeschlagen – nutze Fallback ${fallbackUrl}`);
    return loadBuildingModelTemplate(fallbackUrl, maxAniso);
  }
  return null;
}

/**
 * Clones a cached GLB template (reusing shared geometries/materials),
 * applies uniform scale to match targetFootprint / maxHeight,
 * centers X/Z at 0, and anchors exact ground contact at Y = 0.
 */
export function createFittedModelInstance(
  template: NormalizedStaticGlbTemplate,
  options: FitModelOptions
): THREE.Group {
  const cloned = template.scene.clone(true);
  const maxXZ = Math.max(template.size.x, template.size.z, 1e-4);
  let uniformScale = options.targetFootprint / maxXZ;

  if (options.maxHeight && options.maxHeight > 0 && template.size.y > 1e-4) {
    uniformScale = Math.min(uniformScale, options.maxHeight / template.size.y);
  }

  if (!Number.isFinite(uniformScale) || uniformScale <= 0) {
    uniformScale = 1;
  }

  cloned.scale.setScalar(uniformScale);
  cloned.position.set(0, 0, 0);
  cloned.updateMatrixWorld(true);

  // Recalculate bounding box after scaling so X/Z are dead-centered and min.y sits strictly on Y = 0
  const scaledBox = new THREE.Box3().setFromObject(cloned);
  if (!scaledBox.isEmpty()) {
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    cloned.position.set(
      -scaledCenter.x,
      -scaledBox.min.y,
      -scaledCenter.z
    );
    cloned.updateMatrixWorld(true);
  } else {
    cloned.position.set(
      -template.center.x * uniformScale,
      -template.minY * uniformScale,
      -template.center.z * uniformScale
    );
  }

  const layer = options.layer ?? 0;
  const castShadow = Boolean(options.castShadow);
  const receiveShadow = options.receiveShadow ?? true;
  cloned.traverse((child) => {
    child.layers.set(layer);
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m) m.needsUpdate = true;
      }
    }
  });

  const pivot = new THREE.Group();
  pivot.rotation.y = options.rotationY ?? 0;
  pivot.add(cloned);
  pivot.layers.set(layer);
  return pivot;
}

let sharedThumbRenderer: THREE.WebGLRenderer | null = null;
let sharedThumbEnvTex: THREE.Texture | null = null;

function ensureThumbnailRenderer(): {
  renderer: THREE.WebGLRenderer;
  envTex: THREE.Texture | null;
} | null {
  try {
    if (!sharedThumbRenderer) {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(1);
      renderer.setSize(384, 240, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.debug.onShaderError = (_gl, _program, glVertexShader, glFragmentShader) => {
        console.warn('[BuildingModelLoader] Shader-Kompilierungsfehler im Vorschaurenderer:', {
          vertex: glVertexShader,
          fragment: glFragmentShader,
        });
      };
      sharedThumbRenderer = renderer;

      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        sharedThumbEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
      } catch (err) {
        console.warn('[BuildingModelLoader] PMREM-Umgebung für Vorschau nicht verfügbar:', err);
        sharedThumbEnvTex = null;
      }
    }
    return { renderer: sharedThumbRenderer, envTex: sharedThumbEnvTex };
  } catch (err) {
    console.warn('[BuildingModelLoader] WebGL-Vorschaurenderer konnte nicht initialisiert werden:', err);
    return null;
  }
}

/**
 * Renders a cached isometric 3D preview data URL for a GLB model using a single pooled renderer.
 */
export function renderGlbThumbnailDataUrl(url: string): Promise<string | null> {
  if (!url) return Promise.resolve(null);
  const cached = thumbnailCache.get(url);
  if (cached) return Promise.resolve(cached);

  const pending = inFlightThumbnails.get(url);
  if (pending) return pending;

  const promise = (async (): Promise<string | null> => {
    try {
      const template = await loadBuildingModelTemplate(url, 4);
      if (!template) return null;

      const ctx = ensureThumbnailRenderer();
      if (!ctx) return null;

      const scene = new THREE.Scene();
      if (ctx.envTex) {
        scene.environment = ctx.envTex;
        scene.environmentIntensity = 0.78;
      }

      const ambient = new THREE.AmbientLight(0xffffff, 1.15);
      scene.add(ambient);

      const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x3b2618, 0.55);
      scene.add(hemi);

      const key = new THREE.DirectionalLight(0xffe0bd, 1.75);
      key.position.set(5, 8, 6);
      scene.add(key);

      const rim = new THREE.DirectionalLight(0x7dd3fc, 0.65);
      rim.position.set(-5, 4, -5);
      scene.add(rim);

      const instance = createFittedModelInstance(template, {
        targetFootprint: 2.9,
        maxHeight: 2.6,
        rotationY: Math.PI * 0.16,
        castShadow: false,
        receiveShadow: false,
      });
      scene.add(instance);

      const box = new THREE.Box3().setFromObject(instance);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const camera = new THREE.PerspectiveCamera(34, 384 / 240, 0.1, 100);
      const radius = Math.max(size.x, size.y, size.z, 1.4);
      camera.position.set(center.x + radius * 0.95, center.y + radius * 1.15, center.z + radius * 1.48);
      camera.lookAt(center.x, center.y * 0.88, center.z);

      ctx.renderer.clear();
      ctx.renderer.render(scene, camera);
      const dataUrl = ctx.renderer.domElement.toDataURL('image/png');
      if (dataUrl && dataUrl.startsWith('data:image/')) {
        thumbnailCache.set(url, dataUrl);
        return dataUrl;
      }
      return null;
    } catch (err) {
      console.warn(`[BuildingModelLoader] 3D-Vorschau für ${url} fehlgeschlagen:`, err);
      return null;
    } finally {
      inFlightThumbnails.delete(url);
    }
  })();

  inFlightThumbnails.set(url, promise);
  return promise;
}
