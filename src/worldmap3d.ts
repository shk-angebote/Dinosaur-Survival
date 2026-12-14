import { NEST_SPOTS } from './shared/nestSpots';
import {
  type MarchCreature,
  MARCH_CREATURES,
  buildMarchCreature,
  getCachedMarchCreature,
  isMarchCreatureId,
  loadMarchCreature
} from './services/marchCreatures';
import { createPaintedEffects, showPaintedColors, skinEffects } from './paintedEffects';
import { type NestArt, NEST_ART_URL, createNestArtFactory } from './worldNestArt';
import { gameNow } from './game/gameClock';
import * as THREE from 'three';
import { BIOME_COLORS, biomeAt, hiddenPlants, scatterWorldPlants, type Biome, type WorldPlant } from './worldBiomes';
import { buildLandscape, createVolcanoSmoke, isWater, paintWater } from './worldLandscape';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  getMarchSkinById,
  getSettlementSkinById,
  normalizeMarchSkinId,
  normalizeSettlementSkinId
} from './shared/settlementSkins';
import {
  createTrexModelInstance,
  getCachedTrexModelTemplate,
  loadTrexModelTemplate,
  releaseTrexModelInstance,
  type NormalizedTrexTemplate
} from './services/trexModelLoader';
import {
  createSpinosaurusModelInstance,
  getCachedSpinosaurusModelTemplate,
  loadSpinosaurusModelTemplate,
  releaseSpinosaurusModelInstance,
  type NormalizedSpinosaurusTemplate
} from './services/spinosaurusModelLoader';
import {
  createTriceratopsModelInstance,
  getCachedTriceratopsModelTemplate,
  loadTriceratopsModelTemplate,
  releaseTriceratopsModelInstance,
  type NormalizedTriceratopsTemplate
} from './services/triceratopsModelLoader';
import {
  OWN_DINO_MODELS,
  createOwnDinoInstance,
  getCachedOwnDinoTemplate,
  ownDinoModelKey,
  loadOwnDinoTemplate,
  releaseOwnDinoInstance,
  type OwnDinoTemplate
} from './services/ownDinoModelLoader';
import {
  createIcyDragonModelInstance,
  getCachedIcyDragonModelTemplate,
  loadIcyDragonModelTemplate,
  releaseIcyDragonModelInstance,
  type NormalizedIcyDragonTemplate
} from './services/icyDragonModelLoader';

export interface WorldMapSettlementItem {
  id: string;
  isOwn: boolean;
  wx: number;
  wy: number;
  bonfireLevel: number;
  tribeName: string;
  skinId?: string;
}

export interface WorldMapNodeItem {
  id: string;
  resource: 'wood' | 'stone' | 'meat' | 'fur' | string;
  level: number;
  wx: number;
  wy: number;
  depleted: boolean;
  activeGather: boolean;
  enemyOccupied: boolean;
}

export interface WorldMapDinoItem {
  id: string;
  speciesId: string;
  level: number;
  accent: string;
  wx: number;
  wy: number;
  respawning: boolean;
  activeHunt: boolean;
  /** Boss: größer dargestellt, mit rotem Ring. */
  boss?: boolean;
}

export interface WorldMapTeleportGhostState {
  active: boolean;
  anchorX: number;
  anchorY: number;
  valid: boolean;
}

export interface WorldMapVolcanoState {
  phase: 'battle' | 'peace';
  holderStatus: 'neutral' | 'own' | 'enemy';
}

export interface WorldMapAllianceStructureItem {
  id: string;
  kind: 'hq' | 'totem';
  allianceId: string;
  tag: string;
  color: string;
  wx: number;
  wy: number;
  fieldSize: number;
}

export interface WorldMapAllianceNodeItem {
  id: string;
  resource: 'wood' | 'stone' | 'meat' | 'fur' | string;
  wx: number;
  wy: number;
  ownerColor: string | null;
}

export interface WorldMapAllianceBuildGhostState {
  active: boolean;
  kind: 'hq' | 'totem';
  cx: number;
  cy: number;
  fieldSize: number;
  valid: boolean;
}

export interface WorldMapMarchItem {
  id: string;
  fromWx: number;
  fromWy: number;
  toWx: number;
  toWy: number;
  startedAt: number;
  endsAt: number;
  color: string;
  marchSkinId?: string;
}

export interface WorldMapEntitiesPayload {
  settlements: WorldMapSettlementItem[];
  nodes: WorldMapNodeItem[];
  dinos: WorldMapDinoItem[];
  teleportGhost: WorldMapTeleportGhostState;
  volcano?: WorldMapVolcanoState;
  allianceStructures?: WorldMapAllianceStructureItem[];
  allianceNodes?: WorldMapAllianceNodeItem[];
  allianceBuildGhost?: WorldMapAllianceBuildGhostState;
  marches?: WorldMapMarchItem[];
}

export interface WorldMapPickResult {
  kind: 'home' | 'player' | 'node' | 'dino' | 'volcano' | 'alliance_node' | 'alliance_hq' | 'alliance_totem';
  id: string;
}

export interface WorldMap3DAPI {
  init: (mountEl: HTMLElement) => boolean;
  isReady: () => boolean;
  setVisible: (visible: boolean) => void;
  resize: () => void;
  setCamera: (cx: number, cy: number, zoom: number, vw: number, vh: number) => void;
  focusCoordinates: (wx: number, wy: number, zoom?: number) => void;
  syncEntities: (payload: WorldMapEntitiesPayload) => void;
  projectWorld: (wx: number, wy: number, yElev?: number) => { sx: number; sy: number; visible: boolean };
  projectWorldSegment: (
    wx1: number,
    wy1: number,
    wx2: number,
    wy2: number,
    yElev?: number
  ) => { x1: number; y1: number; x2: number; y2: number; visible: boolean };
  unprojectScreen: (sx: number, sy: number) => { wx: number; wy: number };
  pickEntityAt: (sx: number, sy: number) => WorldMapPickResult | null;
  getIsoYScale: () => number;
}

declare global {
  interface Window {
    WorldMap3D?: WorldMap3DAPI;
  }
}

const WORLD_GRID_COLS = 1200;
const WORLD_GRID_ROWS = 1200;
const HALF_WORLD = 600;

// Exact same locked isometric viewing direction as village3d.ts
const FIXED_CAM_DIR = new THREE.Vector3(0.0, 1.08, 0.94).normalize();
const CAM_FOV_DEG = 36;
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(CAM_FOV_DEG * 0.5));

// Pre-allocated scratch math helpers (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    const loseExt = gl.getExtension('WEBGL_lose_context');
    if (loseExt) loseExt.loseContext();
    return isSoft;
  } catch {
    return false;
  }
}

function getStaticTileBlocked(gx: number, gy: number): boolean {
  if (gx < 0 || gy < 0 || gx >= WORLD_GRID_COLS || gy >= WORLD_GRID_ROWS) return true;
  const dx = (gx + 0.5 - 600) / 145;
  const dy = (gy + 0.5 - 600) / 145;
  if (dx * dx + dy * dy <= 1.08) return true;
  if (gx >= 525 && gx <= 675 && gy >= 105 && gy <= 235) return true;
  if (gx >= 525 && gx <= 675 && gy >= 965 && gy <= 1095) return true;
  if (gx >= 105 && gx <= 235 && gy >= 525 && gy <= 675) return true;
  if (gx >= 965 && gx <= 1095 && gy >= 525 && gy <= 675) return true;
  if (gx <= 102 && gy <= 102) return true;
  if (gx >= 1098 && gy <= 102) return true;
  if (gx <= 102 && gy >= 1098) return true;
  if (gx >= 1098 && gy >= 1098) return true;
  if (gx >= 225 && gx <= 280 && gy >= 205 && gy <= 260) return true;
  if (gx >= 920 && gx <= 975 && gy >= 205 && gy <= 260) return true;
  if (gx >= 920 && gx <= 975 && gy >= 940 && gy <= 995) return true;
  return false;
}

function createContinentGroundTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  let seed = 90210;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Bodenfarben je Landschaft: erst grob berechnen, dann weich vergrößern
  const small = document.createElement('canvas');
  small.width = small.height = 400;
  const sctx = small.getContext('2d')!;
  const img = sctx.createImageData(400, 400);
  for (let y = 0; y < 400; y++) {
    for (let x = 0; x < 400; x++) {
      const c = BIOME_COLORS[biomeAt(x * 3 + 1.5, y * 3 + 1.5)];
      const k = 0.9 + rand() * 0.2;
      img.data.set([c[0] * k, c[1] * k, c[2] * k, 255], (y * 400 + x) * 4);
    }
  }
  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(small, 0, 0, size, size);

  bCtx.fillStyle = '#747474';
  bCtx.fillRect(0, 0, size, size);

  // Helle und dunkle Flecken
  for (let i = 0; i < 1500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 38;
    const tone = rand() > 0.5 ? '214, 190, 130' : '20, 18, 10';
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(${tone}, ${0.07 + rand() * 0.13})`);
    g.addColorStop(1, `rgba(${tone}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Körnung
  for (let i = 0; i < 46000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 2.6;
    ctx.fillStyle = rand() > 0.5 ? `rgba(232, 214, 160, ${0.05 + rand() * 0.14})` : `rgba(16, 14, 8, ${0.08 + rand() * 0.18})`;
    ctx.fillRect(x, y, r, r);
    if (i % 4 === 0) {
      const bVal = Math.floor(86 + rand() * 82);
      bCtx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.22)`;
      bCtx.fillRect(x, y, r * 1.6, r * 1.6);
    }
  }

  // Faint ancient volcanic trail network connecting outer valleys around the caldera
  ctx.save();
  ctx.strokeStyle = 'rgba(96, 74, 54, 0.32)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.25, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(84, 64, 48, 0.24)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.39, 0, Math.PI * 2);
  ctx.stroke();

  // Radial ancient stone paths
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2 + 0.32;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + Math.cos(ang) * size * 0.14, size * 0.5 + Math.sin(ang) * size * 0.14);
    ctx.lineTo(size * 0.5 + Math.cos(ang) * size * 0.45, size * 0.5 + Math.sin(ang) * size * 0.45);
    ctx.stroke();
  }
  ctx.restore();

  paintWater(ctx, size / WORLD_GRID_COLS);

  // Glowing magma veins radiating slightly out from the central volcanic caldera
  const drawMagmaCrack = (x0: number, y0: number, ang: number, len: number) => {
    ctx.save();
    let cx = x0;
    let cy = y0;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 1; s <= 6; s++) {
      const step = len / 6;
      const jitter = (rand() - 0.5) * 0.42;
      cx += Math.cos(ang + jitter) * step;
      cy += Math.sin(ang + jitter) * step;
      ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = 'rgba(234, 88, 12, 0.48)';
    ctx.lineWidth = 8.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();
  };

  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + rand() * 0.25;
    const r0 = size * 0.085;
    drawMagmaCrack(size * 0.5 + Math.cos(ang) * r0, size * 0.5 + Math.sin(ang) * r0, ang, size * (0.06 + rand() * 0.07));
  }

  // Darkened crater floor under central caldera
  const calderaGrad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.02, size * 0.5, size * 0.5, size * 0.13);
  calderaGrad.addColorStop(0, '#ff6b1a');
  calderaGrad.addColorStop(0.42, '#9a280b');
  calderaGrad.addColorStop(0.76, '#2b1a14');
  calderaGrad.addColorStop(1, 'rgba(30, 22, 18, 0)');
  ctx.fillStyle = calderaGrad;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.13, 0, Math.PI * 2);
  ctx.fill();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function createShadowDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(6, 4, 3, 0.62)');
  g.addColorStop(0.58, 'rgba(6, 4, 3, 0.28)');
  g.addColorStop(1, 'rgba(6, 4, 3, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createLavaTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  g.addColorStop(0, '#fde047');
  g.addColorStop(0.32, '#f97316');
  g.addColorStop(0.68, '#b91c1c');
  g.addColorStop(1, '#3b1008');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Dark cooled crust plates floating on molten magma
  ctx.fillStyle = 'rgba(28, 16, 12, 0.45)';
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const rad = 30 + (i % 5) * 18;
    const px = 128 + Math.cos(a * 1.7) * rad;
    const py = 128 + Math.sin(a * 1.3) * rad;
    ctx.beginPath();
    ctx.ellipse(px, py, 12 + (i % 7) * 2.5, 6 + (i % 4) * 2, a, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

interface WorldMats {
  basalt: THREE.MeshStandardMaterial;
  basaltDark: THREE.MeshStandardMaterial;
  stoneLight: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  thatch: THREE.MeshStandardMaterial;
  hide: THREE.MeshStandardMaterial;
  bone: THREE.MeshStandardMaterial;
  amber: THREE.MeshStandardMaterial;
  foliageDark: THREE.MeshStandardMaterial;
  foliageOlive: THREE.MeshStandardMaterial;
  lava: THREE.MeshStandardMaterial;
  flameOuter: THREE.MeshStandardMaterial;
  flameInner: THREE.MeshStandardMaterial;
  ownBanner: THREE.MeshStandardMaterial;
  otherBanner: THREE.MeshStandardMaterial;
  pvpBanner: THREE.MeshStandardMaterial;
  pvpRing: THREE.MeshBasicMaterial;
  ownRing: THREE.MeshBasicMaterial;
  otherRing: THREE.MeshBasicMaterial;
  gatherRing: THREE.MeshBasicMaterial;
  shadowDisc: THREE.MeshBasicMaterial;
  hitMat: THREE.MeshBasicMaterial;
}

function createWorldMaterials(maxAniso: number): WorldMats {
  const lavaTex = createLavaTexture(maxAniso);
  const shadowTex = createShadowDiscTexture();
  return {
    basalt: new THREE.MeshStandardMaterial({ color: 0x4b433e, roughness: 0.92, metalness: 0.05 }),
    basaltDark: new THREE.MeshStandardMaterial({ color: 0x2c2522, roughness: 0.95, metalness: 0.06 }),
    stoneLight: new THREE.MeshStandardMaterial({ color: 0x7b7168, roughness: 0.86, metalness: 0.05 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.88, metalness: 0.04 }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x4a311f, roughness: 0.92, metalness: 0.04 }),
    thatch: new THREE.MeshStandardMaterial({ color: 0xb78852, roughness: 0.92, metalness: 0.02 }),
    hide: new THREE.MeshStandardMaterial({ color: 0x9b6b43, roughness: 0.88, metalness: 0.02 }),
    bone: new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.72, metalness: 0.04 }),
    amber: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.28,
      metalness: 0.12
    }),
    foliageDark: new THREE.MeshStandardMaterial({ color: 0x2f432b, roughness: 0.92, metalness: 0.02 }),
    foliageOlive: new THREE.MeshStandardMaterial({ color: 0x455834, roughness: 0.9, metalness: 0.02 }),
    lava: new THREE.MeshStandardMaterial({
      map: lavaTex,
      emissive: 0xff5a12,
      emissiveMap: lavaTex,
      emissiveIntensity: 1.55,
      roughness: 0.35,
      metalness: 0.05
    }),
    flameOuter: new THREE.MeshStandardMaterial({
      color: 0xff7315,
      emissive: 0xff5a0a,
      emissiveIntensity: 1.9,
      roughness: 0.35
    }),
    flameInner: new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0xffba24,
      emissiveIntensity: 2.2,
      roughness: 0.25
    }),
    ownBanner: new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x16a34a,
      emissiveIntensity: 0.45,
      roughness: 0.65
    }),
    otherBanner: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.65
    }),
    pvpBanner: new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.8,
      roughness: 0.5
    }),
    pvpRing: new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    }),
    ownRing: new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false
    }),
    otherRing: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false
    }),
    gatherRing: new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false
    }),
    shadowDisc: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    }),
    hitMat: new THREE.MeshBasicMaterial({ visible: false })
  };
}

function addShadowDisc(parent: THREE.Group, radius: number, mats: WorldMats): void {
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.2, radius * 2.2), mats.shadowDisc);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.04;
  parent.add(disc);
}

interface SkinnedSettlementParticle {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  phase: number;
  rise: number;
}

// Grounded 2.5D settlement skin anchored strictly at its bottom foundation pivot (0, 0, 0) with elliptical contact shadow,
// directional cast shadow, carved edge-depth rim, and calm ambient particles — zero distortion, zero hitbox drift.
function buildSkinnedSettlementModel(
  isOwn: boolean,
  skinAspectRatio: number,
  texture: THREE.Texture,
  mats: WorldMats,
  skinId: string
): {
  group: THREE.Group;
  flame: THREE.Group;
  orbitGroup: THREE.Group | null;
  apexCrown: THREE.Group | null;
  skinPivot: THREE.Group;
  skinParticles: SkinnedSettlementParticle[];
} {
  const g = new THREE.Group();
  const planeHeight = skinEffects(skinId) ? 6.8 : 5.0; // Gemälde mit vielen Details größer zeichnen
  const planeWidth = planeHeight * Math.max(0.4, skinAspectRatio);
  const camPitch = Math.atan2(FIXED_CAM_DIR.y, FIXED_CAM_DIR.z);

  // 1. Soft dark elliptical contact shadow hugging the lower fortress island & water moat
  const outerShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(planeWidth * 1.24, planeWidth * 0.82),
    mats.shadowDisc
  );
  outerShadow.rotation.x = -Math.PI / 2;
  outerShadow.position.set(0, 0.04, 0.12);
  outerShadow.renderOrder = 0;
  g.add(outerShadow);

  const coreShadowMat = mats.shadowDisc.clone();
  coreShadowMat.opacity = 0.88;
  const coreShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(planeWidth * 0.86, planeWidth * 0.56),
    coreShadowMat
  );
  coreShadow.rotation.x = -Math.PI / 2;
  coreShadow.position.set(0, 0.046, 0.08);
  coreShadow.renderOrder = 1;
  g.add(coreShadow);

  // Own/other territory ring centered strictly on the exact world tile anchor (0, 0, 0)
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.74, 2.02, 28),
    isOwn ? mats.ownRing : mats.otherRing
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  g.add(ring);

  // 2. Subtle directional silhouette cast shadow projected flat opposite Key Light (+420, +680, +440)
  const castShadowGeo = new THREE.PlaneGeometry(planeWidth * 1.02, planeHeight * 0.82);
  const castShadowMat = new THREE.MeshBasicMaterial({
    map: texture,
    color: 0x050403,
    transparent: true,
    opacity: 0.3,
    depthWrite: false
  });
  const castShadowMesh = new THREE.Mesh(castShadowGeo, castShadowMat);
  castShadowMesh.rotation.x = -Math.PI / 2;
  castShadowMesh.rotation.z = 0.24;
  castShadowMesh.position.set(-0.46, 0.052, -0.72);
  castShadowMesh.renderOrder = 1;
  g.add(castShadowMesh);

  // 3. Bottom-anchored 2.5D pivot group (exact foundation origin at local (0, 0, 0) — rock-solid on zoom/pan)
  const skinPivot = new THREE.Group();
  skinPivot.position.set(0, 0.05, 0.1);
  g.add(skinPivot);

  // Subtle dark edge-depth silhouette behind the main sprite for refined 2.5D thickness
  const backGeo = new THREE.PlaneGeometry(planeWidth * 1.016, planeHeight * 1.014);
  backGeo.translate(0, planeHeight * 0.43, 0);
  const backMat = new THREE.MeshBasicMaterial({
    map: texture,
    color: 0x15100d,
    transparent: true,
    opacity: 0.54,
    alphaTest: 0.08,
    depthWrite: true
  });
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.rotation.x = -camPitch;
  backMesh.position.set(-0.035, -0.02, -0.09);
  backMesh.renderOrder = 2;
  skinPivot.add(backMesh);

  // Primary distortion-free 2.5D sprite perpendicular to FIXED_CAM_DIR
  const planeGeo = new THREE.PlaneGeometry(planeWidth, planeHeight);
  planeGeo.translate(0, planeHeight * 0.43, 0);
  const skinMat = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.1,
    depthWrite: true,
    roughness: 0.72,
    metalness: 0.03,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: texture,
    emissiveIntensity: 0.66
  });
  const skinMesh = new THREE.Mesh(planeGeo, skinMat);
  skinMesh.rotation.x = -camPitch;
  skinMesh.position.set(0, 0, 0);
  skinMesh.renderOrder = 3;
  skinPivot.add(skinMesh);

  // Lava, Flammen und Rauch liegen in der Bildebene (paintedEffects.ts)
  const painted = skinEffects(skinId);
  if (painted) {
    const { crop } = painted;
    const effects = createPaintedEffects(painted.effects, crop.x + crop.width / 2, crop.y + crop.height * 0.93, planeHeight / crop.height);
    skinMesh.add(effects.group);
    showPaintedColors(skinMat);
    skinPivot.userData.paintedEffects = effects;
  }

  // 4. Calm tiny ambient particles (warm torch embers & pale waterfall mist sparkles)
  const sparkGeo = new THREE.OctahedronGeometry(0.055, 0);
  const emberMat = new THREE.MeshBasicMaterial({
    color: 0xffb347,
    transparent: true,
    opacity: 0.85,
    depthWrite: false
  });
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xb8eef8,
    transparent: true,
    opacity: 0.65,
    depthWrite: false
  });
  const specs = [
    { x: 0.52, y: 2.45, z: -0.85, speed: 0.42, phase: 0.2, rise: 0.78, isMist: false },
    { x: -1.02, y: 0.98, z: 0.42, speed: 0.36, phase: 1.9, rise: 0.68, isMist: false },
    { x: 0.98, y: 1.04, z: 0.34, speed: 0.38, phase: 3.4, rise: 0.66, isMist: false },
    { x: -0.08, y: 1.32, z: -0.22, speed: 0.32, phase: 1.1, rise: 0.58, isMist: true },
    { x: 0.2, y: 0.86, z: 0.12, speed: 0.28, phase: 2.7, rise: 0.52, isMist: true }
  ];
  const skinParticles: SkinnedSettlementParticle[] = [];
  for (const ps of painted ? [] : specs) {
    const mesh = new THREE.Mesh(sparkGeo, ps.isMist ? mistMat : emberMat);
    mesh.position.set(ps.x, ps.y, ps.z);
    mesh.renderOrder = 4;
    g.add(mesh);
    skinParticles.push({
      mesh,
      baseX: ps.x,
      baseY: ps.y,
      baseZ: ps.z,
      speed: ps.speed,
      phase: ps.phase,
      rise: ps.rise
    });
  }

  // Empty flame group keeps the zero-allocation tick loop uniform without adding extra geometry over the artwork
  const flame = new THREE.Group();
  flame.visible = false;
  g.add(flame);

  return { group: g, flame, orbitGroup: null, apexCrown: null, skinPivot, skinParticles };
}

// Composite 3D miniature settlement whose Signalfeuer & fortification evolve every 5 levels (Tiers 0..5) in sync with the Village Signalfeuer
function buildSettlementModel(
  isOwn: boolean,
  bonfireLevel: number,
  mats: WorldMats
): {
  group: THREE.Group;
  flame: THREE.Group;
  orbitGroup: THREE.Group | null;
  apexCrown: THREE.Group | null;
} {
  const g = new THREE.Group();
  const epicTier = Math.min(5, Math.floor(Math.max(1, bonfireLevel || 1) / 5));
  addShadowDisc(g, 1.5 + epicTier * 0.08, mats);

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xc28a42,
    roughness: 0.36,
    metalness: 0.68
  });

  // Packed dirt & stone settlement base pad (expands & gains stepped basalt/bronze tiers every 5 levels)
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.38 + epicTier * 0.05, 1.48 + epicTier * 0.06, 0.14 + epicTier * 0.02, 12),
    mats.basaltDark
  );
  pad.position.y = 0.07;
  g.add(pad);

  if (epicTier >= 1) {
    // Tier 1+ (Lv 5+): Bronze perimeter trim ring on foundation
    const bronzeRim = new THREE.Mesh(new THREE.TorusGeometry(1.34 + epicTier * 0.04, 0.05, 6, 16), bronzeMat);
    bronzeRim.rotation.x = Math.PI / 2;
    bronzeRim.position.y = 0.15;
    g.add(bronzeRim);
  }

  if (epicTier >= 2) {
    // Tier 2+ (Lv 10+): Glowing magma/rune ring inlaid around the Signalfeuer plaza
    const runeMoat = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 6, 16), mats.amber);
    runeMoat.rotation.x = Math.PI / 2;
    runeMoat.position.y = 0.16;
    g.add(runeMoat);
  }

  if (epicTier >= 5) {
    // Tier 5 (Lv 25+): Outer molten lava moat & radiating magma channels
    const lavaMoat = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.055, 6, 20), mats.lava);
    lavaMoat.rotation.x = Math.PI / 2;
    lavaMoat.position.y = 0.13;
    g.add(lavaMoat);
  }

  // Outer territory ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.52 + epicTier * 0.06, 1.76 + epicTier * 0.07, 24),
    isOwn ? mats.ownRing : mats.otherRing
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.09;
  g.add(ring);

  // Central Signalfeuer (evolves every 5 levels in direct sync with Village buildBonfire + buildEpicUpgradeRig)
  const hearthDais = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46 + epicTier * 0.05, 0.56 + epicTier * 0.06, 0.16 + epicTier * 0.04, 8),
    epicTier >= 2 ? mats.basaltDark : mats.basalt
  );
  hearthDais.position.y = 0.16;
  g.add(hearthDais);

  // Central jagged volcanic hearth cone (grows taller & more monumental with Signalfeuer tier)
  const coneH = 0.34 + epicTier * 0.11;
  const hearthCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24 + epicTier * 0.02, 0.42 + epicTier * 0.04, coneH, 7),
    mats.basaltDark
  );
  hearthCone.position.y = 0.22 + coneH * 0.5;
  g.add(hearthCone);

  if (epicTier >= 1) {
    const hearthCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.28 + epicTier * 0.02, 0.045, 6, 10),
      bronzeMat
    );
    hearthCollar.rotation.x = Math.PI / 2;
    hearthCollar.position.y = 0.22 + coneH;
    g.add(hearthCollar);
  }

  if (epicTier >= 2) {
    // 4 glowing furnace magma arches on the Signalfeuer cone
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22 + epicTier * 0.03, 0.12), mats.lava);
      arch.position.set(Math.sin(a) * (0.31 + epicTier * 0.02), 0.28 + coneH * 0.3, Math.cos(a) * (0.31 + epicTier * 0.02));
      arch.rotation.y = a;
      g.add(arch);
    }
  }

  // Multi-layer Signalfeuer flame (scales & adds side flame tongues as tier increases)
  const flame = new THREE.Group();
  const flameBaseY = 0.24 + coneH;
  flame.position.y = flameBaseY;
  const fScale = 1 + epicTier * 0.18;
  const fOut = new THREE.Mesh(new THREE.ConeGeometry(0.26 * fScale, 0.78 * fScale, 7), mats.flameOuter);
  fOut.position.y = 0.36 * fScale;
  flame.add(fOut);
  const fIn = new THREE.Mesh(new THREE.ConeGeometry(0.15 * fScale, 0.54 * fScale, 6), mats.flameInner);
  fIn.position.y = 0.28 * fScale;
  flame.add(fIn);

  if (epicTier >= 2) {
    const fSideL = new THREE.Mesh(new THREE.ConeGeometry(0.14 * fScale, 0.48 * fScale, 5), mats.flameOuter);
    fSideL.position.set(-0.14 * fScale, 0.24 * fScale, 0.06);
    fSideL.rotation.z = 0.2;
    flame.add(fSideL);

    const fSideR = new THREE.Mesh(new THREE.ConeGeometry(0.14 * fScale, 0.46 * fScale, 5), mats.flameOuter);
    fSideR.position.set(0.14 * fScale, 0.22 * fScale, -0.06);
    fSideR.rotation.z = -0.2;
    flame.add(fSideR);
  }
  g.add(flame);

  // 3 miniature Village huts orbiting the Signalfeuer (evolve from wood/thatch to stone/bronze/obsidian)
  const hutAngles = [0.4, 2.5, 4.55];
  const wallMat = epicTier >= 3 ? mats.basaltDark : epicTier >= 2 ? mats.basalt : mats.wood;
  const roofMat = epicTier >= 4 ? bronzeMat : mats.thatch;
  for (const ang of hutAngles) {
    const hx = Math.cos(ang) * (0.84 + epicTier * 0.03);
    const hz = Math.sin(ang) * (0.84 + epicTier * 0.03);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.34 + epicTier * 0.03, 7), wallMat);
    wall.position.set(hx, 0.3 + epicTier * 0.015, hz);
    g.add(wall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.38 + epicTier * 0.03, 7), roofMat);
    roof.position.set(hx, 0.62 + epicTier * 0.04, hz);
    g.add(roof);
    if (epicTier >= 1) {
      const finial = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.065, 0),
        epicTier >= 3 ? mats.amber : bronzeMat
      );
      finial.position.set(hx, 0.84 + epicTier * 0.055, hz);
      g.add(finial);
    }
  }

  // Perimeter defenses: evolve from wooden palisade stakes -> bronze-tipped -> obsidian spires with crystals & braziers
  const stakeCount = 10;
  const perimRad = 1.25 + epicTier * 0.05;
  for (let i = 0; i < stakeCount; i++) {
    const a = (i / stakeCount) * Math.PI * 2;
    const sx = Math.cos(a) * perimRad;
    const sz = Math.sin(a) * perimRad;
    const stakeH = 0.44 + epicTier * 0.07;
    const stake = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.075, stakeH, 6),
      epicTier >= 2 ? mats.basaltDark : mats.woodDark
    );
    stake.position.set(sx, 0.14 + stakeH * 0.5, sz);
    g.add(stake);

    if (epicTier >= 1 && i % 2 === 0) {
      const cap = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.08 + epicTier * 0.01, 0),
        epicTier >= 3 ? mats.amber : bronzeMat
      );
      cap.position.set(sx, 0.18 + stakeH, sz);
      g.add(cap);
    }
    if (epicTier >= 2 && i % 2 === 1) {
      const brazierFlame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 5), mats.flameInner);
      brazierFlame.position.set(sx, 0.22 + stakeH, sz);
      g.add(brazierFlame);
    }
  }

  // Tier 4+ (Lv 20+): Orbiting golden rune crystals around the Signalfeuer
  let orbitGroup: THREE.Group | null = null;
  if (epicTier >= 4) {
    orbitGroup = new THREE.Group();
    orbitGroup.position.y = flameBaseY + 0.55 * fScale;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.032, 6, 16), bronzeMat);
    halo.rotation.x = Math.PI / 2;
    orbitGroup.add(halo);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mats.amber);
      orb.position.set(Math.cos(a) * 0.54, 0.06, Math.sin(a) * 0.54);
      orb.scale.set(0.85, 1.35, 0.85);
      orbitGroup.add(orb);
    }
    g.add(orbitGroup);
  }

  // Tier 5 (Lv 25+): Levitating Mythic Titanen-Signalfeuer Apex Crown
  let apexCrown: THREE.Group | null = null;
  if (epicTier >= 5) {
    apexCrown = new THREE.Group();
    apexCrown.position.y = flameBaseY + 0.96 * fScale;
    const apexCrys = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), mats.flameInner);
    apexCrys.scale.set(0.85, 1.5, 0.85);
    apexCrown.add(apexCrys);
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 6, 14), mats.amber);
    crownRing.rotation.x = Math.PI * 0.35;
    apexCrown.add(crownRing);
    g.add(apexCrown);
  }

  // Tribal banner pole
  const poleH = 1.65 + epicTier * 0.12;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.05, poleH, 6),
    epicTier >= 3 ? bronzeMat : mats.woodDark
  );
  pole.position.set(0.68, poleH * 0.5 + 0.06, -0.58);
  g.add(pole);
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.56 + epicTier * 0.04, 0.34 + epicTier * 0.03, 0.04),
    isOwn ? mats.ownBanner : mats.otherBanner
  );
  flag.position.set(0.96 + epicTier * 0.02, poleH - 0.18, -0.58);
  g.add(flag);

  return { group: g, flame, orbitGroup, apexCrown };
}

// Composite 3D miniature resource nodes mirroring Village Lumber, Quarry, Hunter, and Amber camps
function buildResourceNodeModel(
  resource: string,
  mats: WorldMats
): { group: THREE.Group; pvpOverlay: THREE.Group; activeRing: THREE.Mesh } {
  const g = new THREE.Group();
  addShadowDisc(g, 0.92, mats);

  if (resource === 'wood') {
    // Timber logs + chopping stump + 2 dark volcanic pines
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 6), mats.wood);
      log.rotation.z = Math.PI / 2;
      log.position.set(-0.18, 0.12 + (i === 2 ? 0.16 : 0), -0.15 + (i % 2) * 0.22);
      g.add(log);
    }
    const pineOffsets: [number, number, number][] = [
      [0.34, 0.18, 1.0],
      [-0.36, 0.28, 0.78]
    ];
    for (const [px, pz, sc] of pineOffsets) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * sc, 0.1 * sc, 0.45 * sc, 5), mats.woodDark);
      trunk.position.set(px, 0.22 * sc, pz);
      g.add(trunk);
      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.36 * sc, 0.65 * sc, 6), mats.foliageDark);
      cone1.position.set(px, 0.68 * sc, pz);
      g.add(cone1);
      const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.26 * sc, 0.5 * sc, 6), mats.foliageOlive);
      cone2.position.set(px, 1.02 * sc, pz);
      g.add(cone2);
    }
  } else if (resource === 'stone') {
    // Basalt quarry boulders + crystal vein + timber hoist frame
    const r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), mats.basalt);
    r1.scale.set(1.15, 0.85, 1.0);
    r1.position.set(-0.14, 0.34, -0.08);
    g.add(r1);
    const r2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), mats.stoneLight);
    r2.position.set(0.34, 0.24, 0.16);
    g.add(r2);
    const r3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mats.basaltDark);
    r3.position.set(-0.34, 0.18, 0.28);
    g.add(r3);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.85, 0.09), mats.woodDark);
    beam.position.set(0.18, 0.44, -0.28);
    beam.rotation.z = 0.28;
    g.add(beam);
  } else if (resource === 'meat') {
    // Hunter hide tent + bone rack + glowing campfire
    const tent = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.78, 5), mats.hide);
    tent.position.set(-0.18, 0.39, -0.1);
    g.add(tent);
    const rackL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.56, 5), mats.woodDark);
    rackL.position.set(0.24, 0.28, 0.18);
    g.add(rackL);
    const rackR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.56, 5), mats.woodDark);
    rackR.position.set(0.54, 0.28, -0.02);
    g.add(rackR);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.46, 5), mats.bone);
    bar.rotation.z = Math.PI / 2;
    bar.rotation.y = 0.58;
    bar.position.set(0.39, 0.48, 0.08);
    g.add(bar);
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 5), mats.flameOuter);
    fire.position.set(0.08, 0.16, 0.34);
    g.add(fire);
  } else {
    // Fur & Amber outcrop (glowing amber shards + bone & hide rack)
    const shard1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), mats.amber);
    shard1.scale.set(0.75, 1.45, 0.75);
    shard1.position.set(-0.1, 0.42, -0.08);
    shard1.rotation.z = 0.18;
    g.add(shard1);
    const shard2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mats.amber);
    shard2.scale.set(0.7, 1.35, 0.7);
    shard2.position.set(0.28, 0.3, 0.16);
    shard2.rotation.z = -0.24;
    g.add(shard2);
    const hideCanopy = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.38), mats.hide);
    hideCanopy.position.set(-0.28, 0.44, 0.24);
    hideCanopy.rotation.x = 0.25;
    g.add(hideCanopy);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), mats.basaltDark);
    rock.position.set(0.1, 0.16, -0.26);
    g.add(rock);
  }

  // Own active gather golden ring
  const activeRing = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.02, 20), mats.gatherRing);
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.07;
  activeRing.visible = false;
  g.add(activeRing);

  // Enemy PvP occupation banner + crimson ring
  const pvpOverlay = new THREE.Group();
  const pvpRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.08, 20), mats.pvpRing);
  pvpRing.rotation.x = -Math.PI / 2;
  pvpRing.position.y = 0.08;
  pvpOverlay.add(pvpRing);

  const warPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.35, 5), mats.woodDark);
  warPole.position.set(0.55, 0.68, -0.35);
  pvpOverlay.add(warPole);
  const warFlag = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.04), mats.pvpBanner);
  warFlag.position.set(0.78, 1.18, -0.35);
  pvpOverlay.add(warFlag);
  pvpOverlay.visible = false;
  g.add(pvpOverlay);

  return { group: g, pvpOverlay, activeRing };
}

// Composite 3D miniature wild dinosaur silhouette tinted by species
function buildWildDinoModel(accentHex: string, speciesId: string, mats: WorldMats): THREE.Group {
  const g = new THREE.Group();
  addShadowDisc(g, 1.12, mats);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex).lerp(new THREE.Color(0x3a2d24), 0.35),
    roughness: 0.78,
    metalness: 0.05
  });
  const crestMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.24,
    roughness: 0.55,
    metalness: 0.06
  });

  const isHeavy =
    speciesId === 'stegosaurus' ||
    speciesId === 'triceratops' ||
    speciesId === 'ankylosaurus';
  const isApex = speciesId === 'tyrannosaurus' || speciesId === 'spinosaurus';
  const bodyScale = isApex ? 1.42 : isHeavy ? 1.26 : 1.08;

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.78 * bodyScale, 0.42 * bodyScale, 0.44 * bodyScale), bodyMat);
  torso.position.set(0, 0.48 * bodyScale, 0);
  g.add(torso);

  // Tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16 * bodyScale, 0.75 * bodyScale, 5), bodyMat);
  tail.rotation.z = Math.PI / 2 + 0.15;
  tail.position.set(-0.62 * bodyScale, 0.46 * bodyScale, 0);
  g.add(tail);

  // Neck + Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42 * bodyScale, 0.26 * bodyScale, 0.28 * bodyScale), bodyMat);
  head.position.set(0.56 * bodyScale, (isHeavy ? 0.56 : 0.78) * bodyScale, 0);
  g.add(head);

  // Distinctive crest / sail / dorsal plates / horns
  if (speciesId === 'spinosaurus') {
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.62 * bodyScale, 0.42 * bodyScale, 0.08 * bodyScale), crestMat);
    sail.position.set(-0.04, 0.82 * bodyScale, 0);
    g.add(sail);
  } else if (speciesId === 'stegosaurus' || speciesId === 'ankylosaurus') {
    for (let i = -1; i <= 1; i++) {
      const plate = new THREE.Mesh(new THREE.ConeGeometry(0.12 * bodyScale, 0.3 * bodyScale, 4), crestMat);
      plate.position.set(i * 0.22 * bodyScale, 0.78 * bodyScale, 0);
      g.add(plate);
    }
  } else if (speciesId === 'triceratops') {
    const frill = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * bodyScale, 0.28 * bodyScale, 0.08 * bodyScale, 6), crestMat);
    frill.rotation.z = Math.PI / 2;
    frill.position.set(0.36 * bodyScale, 0.66 * bodyScale, 0);
    g.add(frill);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06 * bodyScale, 0.3 * bodyScale, 4), mats.bone);
    horn.rotation.z = -Math.PI / 2;
    horn.position.set(0.84 * bodyScale, 0.64 * bodyScale, 0);
    g.add(horn);
  } else {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.1 * bodyScale, 0.24 * bodyScale, 4), crestMat);
    crest.position.set(0.54 * bodyScale, 0.96 * bodyScale, 0);
    g.add(crest);
  }

  // Legs
  const legOffsets: [number, number][] = isHeavy
    ? [
        [-0.24, -0.18],
        [-0.24, 0.18],
        [0.24, -0.18],
        [0.24, 0.18]
      ]
    : [
        [-0.08, -0.18],
        [-0.08, 0.18]
      ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * bodyScale, 0.09 * bodyScale, 0.38 * bodyScale, 5), bodyMat);
    leg.position.set(lx * bodyScale, 0.19 * bodyScale, lz * bodyScale);
    g.add(leg);
  }

  return g;
}

const BOSS_SIZE_FACTOR = 1.9; // Bosse sind so viel größer als normale Dinos
type DinoRenderMode = 'procedural' | 'trex_2d_fallback' | 'trex_glb' | 'spinosaurus_2d_fallback' | 'spinosaurus_glb' | 'triceratops_2d_fallback' | 'triceratops_glb' | 'own_glb';

/**
 * Generates a crisp 256×256 transparent canvas texture rendering the game's canonical
 * 2D T-Rex sprite silhouette so fallback rendering works synchronously without WebGL/GLB failure.
 */
function createTrexFallbackSpriteTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Subtle volcanic dark-basalt emblem halo behind the T-Rex silhouette for terrain readability
    const radial = ctx.createRadialGradient(128, 134, 18, 128, 134, 108);
    radial.addColorStop(0, 'rgba(34, 15, 13, 0.88)');
    radial.addColorStop(0.68, 'rgba(26, 12, 11, 0.62)');
    radial.addColorStop(0.9, 'rgba(239, 68, 68, 0.28)');
    radial.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(128, 134, 108, 0, Math.PI * 2);
    ctx.fill();

    // Subtle forged ember rim ring
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.62)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 134, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Canonical T-Rex 2D SVG silhouette (matching worldHuntAndCombat.js getDinoIconSVG('tyrannosaurus'))
    ctx.save();
    ctx.translate(32, 34);
    ctx.scale(8.0, 8.0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const bodyPath = new Path2D('M2 17c4-1 6-5 9-5l3-6h6l1 3-3 1 2 2-4 1-1 4-3 1');
    const legsPath = new Path2D('M10 15v5M14 15l2 5');
    const eyePath = new Path2D('M16 8h1');

    // Filled dark-crimson predator body + warm ember highlight stroke
    ctx.fillStyle = 'rgba(127, 29, 29, 0.78)';
    ctx.fill(bodyPath);

    ctx.shadowColor = 'rgba(239, 68, 68, 0.72)';
    ctx.shadowBlur = 2.2;
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2.15;
    ctx.stroke(bodyPath);
    ctx.stroke(legsPath);

    // Bright apex predator eye gleam
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.2;
    ctx.stroke(eyePath);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ground-anchored 2D T-Rex sprite fallback used automatically on the 3D world map
 * whenever /assets/models/dinosaur.glb is unavailable, loading, or fails to parse.
 */
function buildTrex2DSpriteFallback(
  accentHex: string,
  texture: THREE.Texture,
  mats: WorldMats
): { group: THREE.Group; fallbackPivot: THREE.Group } {
  const g = new THREE.Group();
  const camPitch = Math.atan2(FIXED_CAM_DIR.y, FIXED_CAM_DIR.z);

  // Soft dark elliptical contact shadow anchored at world tile center (0, 0, 0)
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(1.24, 24), mats.shadowDisc);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.scale.set(1.12, 0.86, 1);
  contactShadow.position.set(0, 0.04, 0.04);
  contactShadow.renderOrder = 1;
  g.add(contactShadow);

  // Crimson apex ground ring aligned to tile anchor
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(accentHex || '#dc2626'),
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.24, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.055;
  g.add(ring);

  // Bottom-anchored camera-facing 2D sprite plane (no skew, no mirroring)
  const fallbackPivot = new THREE.Group();
  fallbackPivot.position.set(0, 0.05, 0.04);
  g.add(fallbackPivot);

  const spriteSize = 2.45;
  const planeGeo = new THREE.PlaneGeometry(spriteSize, spriteSize);
  planeGeo.translate(0, spriteSize * 0.44, 0);
  const spriteMat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.06,
    depthWrite: true
  });
  const spriteMesh = new THREE.Mesh(planeGeo, spriteMat);
  spriteMesh.rotation.x = -camPitch;
  spriteMesh.renderOrder = 3;
  fallbackPivot.add(spriteMesh);

  return { group: g, fallbackPivot };
}

/**
 * Wraps a cloned GLB T-Rex instance with a grounded shadow disc and apex territory ring
 * so the 3D model sits flush on the world tile at local (0, 0, 0).
 */
function buildTrexGlbVisual(
  template: NormalizedTrexTemplate,
  accentHex: string,
  mats: WorldMats
): { group: THREE.Group; mixer: THREE.AnimationMixer | null } {
  const g = new THREE.Group();

  const shadowRadius = Math.max(1.12, template.footprintRadius * 1.16);
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(shadowRadius, 24), mats.shadowDisc);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.scale.set(1.12, 0.88, 1);
  contactShadow.position.set(0, 0.04, 0.04);
  contactShadow.renderOrder = 1;
  g.add(contactShadow);

  const ringInner = Math.max(1.04, template.footprintRadius * 0.96);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(accentHex || '#dc2626'),
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(ringInner, ringInner + 0.22, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.055;
  g.add(ring);

  const instance = createTrexModelInstance(template);
  // Natural isometric three-quarter profile facing toward the viewer without mirroring
  instance.group.rotation.y = Math.PI * 0.22;
  g.add(instance.group);

  return { group: g, mixer: instance.mixer };
}

function createSpinosaurusFallbackSpriteTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const radial = ctx.createRadialGradient(128, 134, 18, 128, 134, 108);
    radial.addColorStop(0, 'rgba(15, 34, 22, 0.88)');
    radial.addColorStop(0.68, 'rgba(12, 26, 17, 0.62)');
    radial.addColorStop(0.9, 'rgba(52, 211, 153, 0.28)');
    radial.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(128, 134, 108, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.62)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 134, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(32, 34);
    ctx.scale(8.0, 8.0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const bodyPath = new Path2D('M2 17c4-1 6-5 9-5l3-6h6l1 3-3 1 2 2-4 1-1 4-3 1');
    const legsPath = new Path2D('M10 15v5M14 15l2 5');
    const eyePath = new Path2D('M16 8h1');

    ctx.fillStyle = 'rgba(20, 83, 45, 0.78)';
    ctx.fill(bodyPath);

    ctx.shadowColor = 'rgba(52, 211, 153, 0.72)';
    ctx.shadowBlur = 2.2;
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.15;
    ctx.stroke(bodyPath);
    ctx.stroke(legsPath);

    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.2;
    ctx.stroke(eyePath);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function buildSpinosaurus2DSpriteFallback(
  accentHex: string,
  texture: THREE.Texture,
  mats: WorldMats
): { group: THREE.Group; fallbackPivot: THREE.Group } {
  const g = new THREE.Group();
  const camPitch = Math.atan2(FIXED_CAM_DIR.y, FIXED_CAM_DIR.z);

  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(1.24, 24), mats.shadowDisc);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.scale.set(1.12, 0.86, 1);
  contactShadow.position.set(0, 0.04, 0.04);
  contactShadow.renderOrder = 1;
  g.add(contactShadow);

  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(accentHex || '#34d399'),
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.24, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.055;
  g.add(ring);

  const fallbackPivot = new THREE.Group();
  fallbackPivot.position.set(0, 0.05, 0.04);
  g.add(fallbackPivot);

  const spriteSize = 2.45;
  const planeGeo = new THREE.PlaneGeometry(spriteSize, spriteSize);
  planeGeo.translate(0, spriteSize * 0.44, 0);
  const spriteMat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.06,
    depthWrite: true
  });
  const spriteMesh = new THREE.Mesh(planeGeo, spriteMat);
  spriteMesh.rotation.x = -camPitch;
  spriteMesh.renderOrder = 3;
  fallbackPivot.add(spriteMesh);

  return { group: g, fallbackPivot };
}

function buildSpinosaurusGlbVisual(
  template: NormalizedSpinosaurusTemplate,
  accentHex: string,
  mats: WorldMats
): { group: THREE.Group; mixer: THREE.AnimationMixer | null } {
  const g = new THREE.Group();

  const shadowRadius = Math.max(1.12, template.footprintRadius * 1.16);
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(shadowRadius, 24), mats.shadowDisc);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.scale.set(1.12, 0.88, 1);
  contactShadow.position.set(0, 0.04, 0.04);
  contactShadow.renderOrder = 1;
  g.add(contactShadow);

  const ringInner = Math.max(1.04, template.footprintRadius * 0.96);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(accentHex || '#34d399'),
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(ringInner, ringInner + 0.22, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.055;
  g.add(ring);

  const instance = createSpinosaurusModelInstance(template);
  instance.group.rotation.y = Math.PI * 0.22;
  g.add(instance.group);

  return { group: g, mixer: instance.mixer };
}

function createTriceratopsFallbackSpriteTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const radial = ctx.createRadialGradient(128, 134, 18, 128, 134, 108);
    radial.addColorStop(0, 'rgba(26, 36, 24, 0.88)');
    radial.addColorStop(0.68, 'rgba(18, 28, 17, 0.62)');
    radial.addColorStop(0.9, 'rgba(101, 163, 13, 0.28)');
    radial.addColorStop(1, 'rgba(101, 163, 13, 0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(128, 134, 108, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = 'rgba(101, 163, 13, 0.62)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 134, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(32, 34);
    ctx.scale(8.0, 8.0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const bodyPath = new Path2D('M2 17c4-1 6-5 9-5l3-6h6l1 3-3 1 2 2-4 1-1 4-3 1');
    const legsPath = new Path2D('M10 15v5M14 15l2 5');
    const eyePath = new Path2D('M16 8h1');

    ctx.fillStyle = 'rgba(63, 98, 18, 0.78)';
    ctx.fill(bodyPath);

    ctx.shadowColor = 'rgba(101, 163, 13, 0.72)';
    ctx.shadowBlur = 2.2;
    ctx.strokeStyle = '#65a30d';
    ctx.lineWidth = 2.15;
    ctx.stroke(bodyPath);
    ctx.stroke(legsPath);

    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.2;
    ctx.stroke(eyePath);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function buildTriceratops2DSpriteFallback(
  accentHex: string,
  texture: THREE.Texture,
  mats: WorldMats
): { group: THREE.Group; fallbackPivot: THREE.Group } {
  const g = new THREE.Group();
  const camPitch = Math.atan2(FIXED_CAM_DIR.y, FIXED_CAM_DIR.z);

  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(1.24, 24), mats.shadowDisc);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.scale.set(1.12, 0.86, 1);
  contactShadow.position.set(0, 0.04, 0.04);
  contactShadow.renderOrder = 1;
  g.add(contactShadow);

  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(accentHex || '#65a30d'),
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.24, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.055;
  g.add(ring);

  const fallbackPivot = new THREE.Group();
  fallbackPivot.position.set(0, 0.05, 0.04);
  g.add(fallbackPivot);

  const spriteSize = 2.45;
  const planeGeo = new THREE.PlaneGeometry(spriteSize, spriteSize);
  planeGeo.translate(0, spriteSize * 0.44, 0);
  const spriteMat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.06,
    depthWrite: true
  });
  const spriteMesh = new THREE.Mesh(planeGeo, spriteMat);
  spriteMesh.rotation.x = -camPitch;
  spriteMesh.renderOrder = 3;
  fallbackPivot.add(spriteMesh);

  return { group: g, fallbackPivot };
}

function buildTriceratopsGlbVisual(
  template: NormalizedTriceratopsTemplate,
  accentHex: string,
  mats: WorldMats
): { group: THREE.Group; mixer: THREE.AnimationMixer | null } {
  const g = new THREE.Group();

  const shadowRadius = Math.max(1.12, template.footprintRadius * 1.16);
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(shadowRadius, 24), mats.shadowDisc);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.scale.set(1.12, 0.88, 1);
  contactShadow.position.set(0, 0.04, 0.04);
  contactShadow.renderOrder = 1;
  g.add(contactShadow);

  const ringInner = Math.max(1.04, template.footprintRadius * 0.96);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(accentHex || '#65a30d'),
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(ringInner, ringInner + 0.22, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.055;
  g.add(ring);

  const instance = createTriceratopsModelInstance(template);
  instance.group.rotation.y = Math.PI * 0.22;
  g.add(instance.group);

  return { group: g, mixer: instance.mixer };
}

function buildOwnDinoVisual(
  template: OwnDinoTemplate,
  accentHex: string,
  mats: WorldMats
): { group: THREE.Group; mixer: THREE.AnimationMixer | null } {
  const g = new THREE.Group();

  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(1.05, 24), mats.shadowDisc);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.04;
  contactShadow.renderOrder = 1;
  g.add(contactShadow);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.02, 1.22, 24),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex || '#65a30d'),
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.055;
  g.add(ring);

  const instance = createOwnDinoInstance(template);
  instance.group.rotation.y = Math.PI * 0.3; // schräg, damit man die Silhouette sieht
  g.add(instance.group);

  return { group: g, mixer: instance.mixer };
}

function disposeDinoVisualRoot(
  visualRoot: THREE.Group,
  renderMode: DinoRenderMode,
  mixer: THREE.AnimationMixer | null,
  sharedShadowMat: THREE.Material,
  sharedSpriteTex: THREE.Texture | null
): void {
  if (renderMode === 'trex_glb' || renderMode === 'spinosaurus_glb' || renderMode === 'triceratops_glb' || renderMode === 'own_glb') {
    if (renderMode === 'trex_glb') releaseTrexModelInstance(mixer);
    else if (renderMode === 'spinosaurus_glb') releaseSpinosaurusModelInstance(mixer);
    else if (renderMode === 'triceratops_glb') releaseTriceratopsModelInstance(mixer);
    else releaseOwnDinoInstance(mixer);
    // Dispose only the local shadow/ring meshes added around the shared GLB clone
    for (const child of visualRoot.children) {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m && m !== sharedShadowMat) m.dispose();
        }
      }
    }
    return;
  }

  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  visualRoot.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && m !== sharedShadowMat && !disposedMats.has(m)) {
          disposedMats.add(m);
          const basic = m as THREE.MeshBasicMaterial;
          if (basic.map && basic.map !== sharedSpriteTex) {
            basic.map.dispose();
          }
          m.dispose();
        }
      }
    }
  });
}

interface SettlementEntry {
  key: string;
  isOwn: boolean;
  epicTier: number;
  skinId: string;
  root: THREE.Group;
  flame: THREE.Group;
  orbitGroup: THREE.Group | null;
  apexCrown: THREE.Group | null;
  skinPivot: THREE.Group | null;
  skinParticles: SkinnedSettlementParticle[] | null;
  hitMesh: THREE.Mesh;
  baseScale: number;
}

interface SingleRunningRaptorRig {
  unitGroup: THREE.Group;
  bodyGroup: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  tail: THREE.Mesh;
  baseY: number;
  phaseOffset: number;
}

type MarchVisualMode = 'raptor_pack' | 'icy_dragon_glb' | 'creature';

interface MarchRaptorPackEntry {
  id: string;
  color: string;
  marchSkinId: string;
  renderMode: MarchVisualMode;
  mixer: THREE.AnimationMixer | null;
  root: THREE.Group;
  raptors: SingleRunningRaptorRig[];
  fromWx: number;
  fromWy: number;
  toWx: number;
  toWy: number;
  startedAt: number;
  endsAt: number;
}

function buildMarchRaptorPackModel(
  colorHex: string,
  mats: WorldMats,
  marchSkinId?: string
): { group: THREE.Group; raptors: SingleRunningRaptorRig[] } {
  const group = new THREE.Group();
  const normalizedSkinId = normalizeMarchSkinId(marchSkinId);
  const skinDef = getMarchSkinById(normalizedSkinId);
  const isCustomSkin = normalizedSkinId !== 'default';
  const accentCol = new THREE.Color(isCustomSkin ? skinDef.accentHex : colorHex || '#fbbf24');
  const saddleMat = new THREE.MeshStandardMaterial({
    color: accentCol,
    emissive: accentCol,
    emissiveIntensity: isCustomSkin ? 0.65 : 0.45,
    roughness: isCustomSkin ? 0.32 : 0.4,
    metalness: isCustomSkin ? 0.24 : 0.15
  });

  const raptorSpecs: {
    ox: number;
    oz: number;
    sc: number;
    skinColor: number;
    crestColor: number;
    phase: number;
  }[] = isCustomSkin
    ? [
        // Alpha lead raptor at the front of the V-formation
        {
          ox: 0.0,
          oz: 0.56,
          sc: 1.12,
          skinColor: skinDef.raptorPrimaryHex,
          crestColor: skinDef.raptorCrestHex,
          phase: 0.0
        },
        // Left flank raptor
        {
          ox: -0.62,
          oz: -0.4,
          sc: 0.92,
          skinColor: skinDef.raptorFlankHex,
          crestColor: skinDef.raptorCrestHex,
          phase: 2.1
        },
        // Right flank raptor
        {
          ox: 0.62,
          oz: -0.4,
          sc: 0.94,
          skinColor: skinDef.raptorFlankHex,
          crestColor: skinDef.raptorCrestHex,
          phase: 4.2
        }
      ]
    : [
        // Alpha lead raptor at the front of the V-formation
        { ox: 0.0, oz: 0.54, sc: 1.08, skinColor: 0xea580c, crestColor: 0xfbbf24, phase: 0.0 },
        // Left flank raptor
        { ox: -0.6, oz: -0.4, sc: 0.9, skinColor: 0xd97706, crestColor: 0xf59e0b, phase: 2.1 },
        // Right flank raptor
        { ox: 0.6, oz: -0.4, sc: 0.92, skinColor: 0x16a34a, crestColor: 0x4ade80, phase: 4.2 }
      ];

  const raptors: SingleRunningRaptorRig[] = [];

  for (const spec of raptorSpecs) {
    const unitGroup = new THREE.Group();
    unitGroup.position.set(spec.ox, 0, spec.oz);
    unitGroup.scale.setScalar(spec.sc);

    const hideMat = new THREE.MeshStandardMaterial({
      color: spec.skinColor,
      roughness: isCustomSkin ? 0.5 : 0.62,
      metalness: isCustomSkin ? 0.14 : 0.06
    });
    const crestMat = new THREE.MeshStandardMaterial({
      color: spec.crestColor,
      emissive: spec.crestColor,
      emissiveIntensity: isCustomSkin ? 0.48 : 0.28,
      roughness: 0.42
    });

    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 0.28;
    unitGroup.add(bodyGroup);

    // Lean horizontal raptor torso (+Z is forward running direction)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.56), hideMat);
    torso.position.set(0, 0.06, 0.02);
    bodyGroup.add(torso);

    // Tribal saddle blanket in march accent color
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.09, 0.32), saddleMat);
    saddle.position.set(0, 0.16, 0.02);
    bodyGroup.add(saddle);

    // Forward-leaning raptor neck & snout
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.18), hideMat);
    neck.position.set(0, 0.22, 0.26);
    neck.rotation.x = 0.38;
    bodyGroup.add(neck);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.16, 0.32), crestMat);
    head.position.set(0, 0.32, 0.4);
    bodyGroup.add(head);

    // Feathered raptor crest
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), saddleMat);
    crest.position.set(0, 0.42, 0.32);
    crest.rotation.x = -0.65;
    bodyGroup.add(crest);

    // Articulated balancing tail (-Z)
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.68, 5), hideMat);
    tail.rotation.x = -Math.PI * 0.48;
    tail.position.set(0, 0.08, -0.52);
    bodyGroup.add(tail);

    // Articulated left & right running legs
    const legGeo = new THREE.BoxGeometry(0.09, 0.34, 0.13);
    const legL = new THREE.Mesh(legGeo, hideMat);
    legL.position.set(-0.14, 0.17, 0.02);
    unitGroup.add(legL);

    const legR = new THREE.Mesh(legGeo, hideMat);
    legR.position.set(0.14, 0.17, 0.02);
    unitGroup.add(legR);

    group.add(unitGroup);
    raptors.push({
      unitGroup,
      bodyGroup,
      legL,
      legR,
      tail,
      baseY: 0.28,
      phaseOffset: spec.phase
    });
  }

  if (isCustomSkin && skinDef.trailRingHex !== null) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: skinDef.trailRingHex,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.88, 1.18, 24), ringMat);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.08;
    group.add(auraRing);
  }

  addShadowDisc(group, 1.18, mats);
  return { group, raptors };
}

function buildMarchIcyDragonModel(
  template: NormalizedIcyDragonTemplate,
  mats: WorldMats
): { group: THREE.Group; mixer: THREE.AnimationMixer | null } | null {
  try {
    const group = new THREE.Group();
    const instance = createIcyDragonModelInstance(template, {
      targetSize: 2.15,
      hoverOffsetY: 0.18,
      timeScale: 1.0
    });
    group.add(instance.group);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.08, 28), ringMat);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.06;
    group.add(auraRing);

    addShadowDisc(group, Math.max(0.95, template.footprintRadius), mats);
    return { group, mixer: instance.mixer };
  } catch {
    return null;
  }
}

function disposeMarchRaptorPackModel(
  group: THREE.Group,
  sharedShadowMat: THREE.Material,
  renderMode: MarchVisualMode = 'raptor_pack',
  mixer: THREE.AnimationMixer | null = null
): void {
  if (renderMode === 'creature') {
    (group.userData.creature as MarchCreature).release();
    return;
  }

  if (renderMode === 'icy_dragon_glb') {
    releaseIcyDragonModelInstance(mixer);
    for (const child of group.children) {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        const meshMats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of meshMats) {
          if (m && m !== sharedShadowMat) {
            m.dispose();
          }
        }
      }
    }
    return;
  }

  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const meshMats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of meshMats) {
        if (m && m !== sharedShadowMat && !disposedMats.has(m)) {
          disposedMats.add(m);
          m.dispose();
        }
      }
    }
  });
}

interface NodeEntry {
  id: string;
  resource: string;
  root: THREE.Group;
  pvpOverlay: THREE.Group;
  activeRing: THREE.Mesh;
  hitMesh: THREE.Mesh;
}

interface DinoEntry {
  id: string;
  speciesId: string;
  modelKey: string; // Art, bei eigenem Boss-Modell mit "_boss"
  accent: string;
  root: THREE.Group;
  visualRoot: THREE.Group;
  renderMode: DinoRenderMode;
  mixer: THREE.AnimationMixer | null;
  fallbackPivot: THREE.Group | null;
  hitMesh: THREE.Mesh;
  phase: number;
}

interface AllianceStructureEntry {
  id: string;
  kind: 'hq' | 'totem';
  color: string;
  modelRoot: THREE.Group;
  territoryRoot: THREE.Group;
  crownMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
}

interface AllianceNodeEntry {
  id: string;
  resource: string;
  ownerColor: string | null;
  root: THREE.Group;
  crystalMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
}

function buildTerritoryFieldMesh(fieldSize: number, colorHex: string, isHQ: boolean): THREE.Group {
  const g = new THREE.Group();
  const half = fieldSize / 2;
  const col = new THREE.Color(colorHex || '#ea580c');

  const fillMat = new THREE.MeshBasicMaterial({
    color: col,
    transparent: true,
    opacity: isHQ ? 0.2 : 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(fieldSize, fieldSize), fillMat);
  quad.rotation.x = -Math.PI / 2;
  quad.position.y = 0.28;
  g.add(quad);

  const pts = [
    new THREE.Vector3(-half, 0.34, -half),
    new THREE.Vector3(half, 0.34, -half),
    new THREE.Vector3(half, 0.34, half),
    new THREE.Vector3(-half, 0.34, half),
    new THREE.Vector3(-half, 0.34, -half)
  ];
  const borderMat = new THREE.LineBasicMaterial({
    color: col,
    transparent: true,
    opacity: isHQ ? 0.92 : 0.82
  });
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), borderMat));
  return g;
}

function buildAllianceHQModel(
  colorHex: string,
  mats: WorldMats
): { group: THREE.Group; crownMesh: THREE.Mesh } {
  const g = new THREE.Group();
  addShadowDisc(g, 2.2, mats);
  const col = new THREE.Color(colorHex || '#ea580c');
  const accentMat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: 0.45,
    roughness: 0.42,
    metalness: 0.22
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xc28a42,
    roughness: 0.38,
    metalness: 0.65
  });

  // Heavy octagonal basalt fortress base
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.98, 0.45, 8), mats.basaltDark);
  dais.position.y = 0.22;
  g.add(dais);

  const keep = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.18, 1.45, 8), mats.basalt);
  keep.position.y = 1.15;
  g.add(keep);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.22, 8), bronzeMat);
  collar.position.y = 1.88;
  g.add(collar);

  // 4 corner fortress towers with glowing ember braziers
  const corners: [number, number][] = [
    [-1.18, -1.18],
    [1.18, -1.18],
    [-1.18, 1.18],
    [1.18, 1.18]
  ];
  for (const [cx, cz] of corners) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.25, 6), mats.basaltDark);
    tower.position.set(cx, 0.72, cz);
    g.add(tower);
    const brazier = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.48, 5), mats.flameOuter);
    brazier.position.set(cx, 1.56, cz);
    g.add(brazier);
  }

  // Tall sovereign alliance banner
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.55, 6), mats.woodDark);
  pole.position.set(0.75, 1.55, -0.75);
  g.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.52, 0.06), accentMat);
  flag.position.set(1.18, 2.5, -0.75);
  g.add(flag);

  // Glowing rotating crown crystal at apex
  const crownMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), accentMat);
  crownMesh.position.y = 2.55;
  g.add(crownMesh);

  return { group: g, crownMesh };
}

function buildAllianceTotemModel(
  colorHex: string,
  mats: WorldMats
): { group: THREE.Group; crownMesh: THREE.Mesh } {
  const g = new THREE.Group();
  addShadowDisc(g, 1.35, mats);
  const col = new THREE.Color(colorHex || '#ea580c');
  const accentMat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: 0.6,
    roughness: 0.35,
    metalness: 0.18
  });

  // Carved stone plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 1.0, 0.34, 6), mats.basaltDark);
  plinth.position.y = 0.17;
  g.add(plinth);

  // Carved totem trunk
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.95, 6), mats.woodDark);
  shaft.position.y = 1.25;
  g.add(shaft);

  // Totem carved wings
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.14), mats.wood);
  wingL.position.set(-0.55, 1.58, 0);
  wingL.rotation.z = 0.28;
  g.add(wingL);
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.14), mats.wood);
  wingR.position.set(0.55, 1.58, 0);
  wingR.rotation.z = -0.28;
  g.add(wingR);

  // Glowing alliance rune collar
  const runeRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 6, 12), accentMat);
  runeRing.rotation.x = Math.PI / 2;
  runeRing.position.y = 1.15;
  g.add(runeRing);

  // Floating glowing crystal atop totem
  const crownMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), accentMat);
  crownMesh.position.y = 2.52;
  g.add(crownMesh);

  return { group: g, crownMesh };
}

function buildAllianceNodeModel(
  resource: string,
  ownerColor: string | null,
  mats: WorldMats
): { group: THREE.Group; crystalMesh: THREE.Mesh; ringMesh: THREE.Mesh } {
  const g = new THREE.Group();
  addShadowDisc(g, 1.4, mats);

  const ringColor = ownerColor ? new THREE.Color(ownerColor) : new THREE.Color(0xf59e0b);
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xd49b4b,
    roughness: 0.38,
    metalness: 0.62
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: ringColor,
    emissive: ringColor,
    emissiveIntensity: ownerColor ? 0.72 : 0.42,
    roughness: 0.28,
    metalness: 0.15
  });

  // Grand stone & bronze alliance deposit dais
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.26, 8), mats.basalt);
  dais.position.y = 0.13;
  g.add(dais);

  const trim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.08, 6, 16), bronzeMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.28;
  g.add(trim);

  // Resource-specific centerpiece
  if (resource === 'wood') {
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.7, 5), mats.woodDark);
      trunk.position.set(Math.cos(ang) * 0.45, 0.55, Math.sin(ang) * 0.45);
      g.add(trunk);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 6), mats.foliageOlive);
      cone.position.set(Math.cos(ang) * 0.45, 1.15, Math.sin(ang) * 0.45);
      g.add(cone);
    }
  } else if (resource === 'stone') {
    const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), mats.stoneLight);
    b1.position.set(-0.2, 0.62, -0.1);
    g.add(b1);
    const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.44, 0), mats.basaltDark);
    b2.position.set(0.42, 0.48, 0.24);
    g.add(b2);
  } else if (resource === 'meat') {
    const lodge = new THREE.Mesh(new THREE.ConeGeometry(0.66, 1.05, 6), mats.hide);
    lodge.position.set(-0.15, 0.72, -0.1);
    g.add(lodge);
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.52, 5), mats.flameOuter);
    fire.position.set(0.46, 0.48, 0.34);
    g.add(fire);
  } else {
    const s1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), mats.amber);
    s1.scale.set(0.75, 1.5, 0.75);
    s1.position.set(-0.18, 0.72, -0.1);
    g.add(s1);
    const s2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mats.amber);
    s2.scale.set(0.75, 1.4, 0.75);
    s2.position.set(0.38, 0.58, 0.22);
    g.add(s2);
  }

  // Alliance capture crystal hovering above deposit
  const crystalMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), crystalMat);
  crystalMesh.position.y = 1.98;
  g.add(crystalMesh);

  // Outer alliance capture halo on the ground
  const ringMat = new THREE.MeshBasicMaterial({
    color: ringColor,
    transparent: true,
    opacity: ownerColor ? 0.85 : 0.48,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(1.32, 1.56, 24), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.14;
  g.add(ringMesh);

  return { group: g, crystalMesh, ringMesh };
}

class WorldMap3DController implements WorldMap3DAPI {
  private mountEl: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private nestArts: NestArt[] = [];
  private mats: WorldMats | null = null;
  private calderaLight: THREE.PointLight | null = null;
  private calderaLavaMesh: THREE.Mesh | null = null;
  private volcanoMainFlame: THREE.Group | null = null;
  private volcanoPylonFlames: THREE.Mesh[] = [];
  private volcanoLavaFallMat: THREE.MeshStandardMaterial | null = null;
  private volcanoBannerMat: THREE.MeshStandardMaterial | null = null;
  private volcanoRingMat: THREE.MeshBasicMaterial | null = null;
  private volcanoShieldDome: THREE.Mesh | null = null;
  private volcanoBattleBeam: THREE.Mesh | null = null;
  private volcanoHitMesh: THREE.Mesh | null = null;
  private volcanoPhase: 'battle' | 'peace' = 'battle';
  private emberInst: THREE.InstancedMesh | null = null;
  private volcanoSmoke: ReturnType<typeof createVolcanoSmoke> | null = null;
  private emberData: { x: number; y: number; z: number; vy: number; phase: number; size: number }[] = [];
  private gridLineMajor: THREE.LineSegments | null = null;
  private gridLineMinor: THREE.LineSegments | null = null;
  private ghostGroup: THREE.Group | null = null;
  private ghostFillMat: THREE.MeshBasicMaterial | null = null;
  private ghostBorderMat: THREE.LineBasicMaterial | null = null;
  private aliGhostGroup: THREE.Group | null = null;
  private aliGhostFillMat: THREE.MeshBasicMaterial | null = null;
  private aliGhostBorderMat: THREE.LineBasicMaterial | null = null;
  private aliGhostPillarMat: THREE.MeshBasicMaterial | null = null;

  private settlementEntries = new Map<string, SettlementEntry>();
  private plantLayers: { plants: WorldPlant[]; meshes: THREE.InstancedMesh[]; original: Float32Array[] }[] = [];
  private clearingKey = '';
  private settlementSkinTextures = new Map<string, THREE.Texture>();
  private skinTextureLoader = new THREE.TextureLoader();
  private trexFallbackTexture: THREE.Texture | null = null;
  private maxAniso = 4;
  private nodeEntries = new Map<string, NodeEntry>();
  private dinoEntries = new Map<string, DinoEntry>();
  private allianceStructureEntries = new Map<string, AllianceStructureEntry>();
  private allianceNodeEntries = new Map<string, AllianceNodeEntry>();
  private marchPackEntries = new Map<string, MarchRaptorPackEntry>();
  private hitMeshes: THREE.Mesh[] = [];

  private initialized = false;
  private visible = false;
  private isSoftGl = false;
  private frameId = 0;
  private lastTime = 0;
  private width = 380;
  private height = 600;
  private camCx = 240;
  private camCy = 940;
  private camZoom = 1.65;

  public init(mountEl: HTMLElement): boolean {
    if (this.initialized) return true;
    try {
      this.mountEl = mountEl;
      this.isSoftGl = detectSoftwareWebGL();
      this.width = Math.max(1, mountEl.clientWidth || 380);
      this.height = Math.max(1, mountEl.clientHeight || 600);

      const renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftGl,
        powerPreference: 'high-performance',
        alpha: false
      });
      renderer.setPixelRatio(this.isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(this.width, this.height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = false;
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.pointerEvents = 'none';
      mountEl.innerHTML = '';
      mountEl.appendChild(renderer.domElement);
      this.renderer = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x16110e);
      scene.fog = new THREE.FogExp2(0x18120e, 0.00052);
      this.scene = scene;

      // Mandatory PMREM RoomEnvironment (matching village3d.ts)
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.72;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(CAM_FOV_DEG, this.width / this.height, 2, 4200);
      camera.layers.enable(0);
      this.camera = camera;

      // Balanced volcanic twilight lighting rig so PBR models (metallic/roughness/emissive) stay crisp without clipping or black shadows
      const ambient = new THREE.AmbientLight(0xd8e4f0, 0.28);
      scene.add(ambient);

      const hemi = new THREE.HemisphereLight(0xaac4e4, 0x3b2618, 0.88);
      scene.add(hemi);

      const key = new THREE.DirectionalLight(0xffdcb8, 1.42);
      key.position.set(420, 680, 440);
      scene.add(key);

      const rim = new THREE.DirectionalLight(0x88b4e6, 0.62);
      rim.position.set(-460, 340, -480);
      scene.add(rim);

      const calderaLight = new THREE.PointLight(0xff6b1a, 5400, 560, 1.4);
      calderaLight.position.set(0, 88, 0);
      scene.add(calderaLight);
      this.calderaLight = calderaLight;

      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      this.maxAniso = maxAniso;
      const mats = createWorldMaterials(maxAniso);
      this.mats = mats;

      this.buildContinentTerrain(scene, mats, maxAniso);
      this.buildVolcanicLandmarks(scene, mats);
      this.buildInstancedNature(scene, mats);
      scene.add(buildLandscape(HALF_WORLD));
      this.volcanoSmoke = createVolcanoSmoke();
      scene.add(this.volcanoSmoke.group);
      this.buildTacticalGrid(scene);
      this.buildTeleportGhost3D(scene);
      this.buildAllianceGhost3D(scene);
      this.initCalderaEmbers(scene);

      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
      });

      this.initialized = true;
      this.updateCameraTransform();
      this.lastTime = performance.now();

      // Non-blocking preload of dinosaur models
      void loadTrexModelTemplate(maxAniso).then((tpl) => {
        if (tpl && this.initialized) {
          this.upgradeTrexEntriesToGlb(tpl);
        }
      });
      void loadSpinosaurusModelTemplate(maxAniso).then((tpl) => {
        if (tpl && this.initialized) {
          this.upgradeSpinosaurusEntriesToGlb(tpl);
        }
      });
      void loadTriceratopsModelTemplate(maxAniso).then((tpl) => {
        if (tpl && this.initialized) {
          this.upgradeTriceratopsEntriesToGlb(tpl);
        }
      });
      for (const id of Object.keys(MARCH_CREATURES)) if (isMarchCreatureId(id)) void loadMarchCreature(id);
      for (const speciesId of Object.keys(OWN_DINO_MODELS)) {
        void loadOwnDinoTemplate(speciesId).then((tpl) => {
          if (tpl && this.initialized) {
            this.upgradeOwnDinoEntriesToGlb(speciesId, tpl);
          }
        });
      }

      return true;
    } catch {
      return false;
    }
  }

  private getTrexFallbackTexture(): THREE.Texture {
    if (!this.trexFallbackTexture) {
      this.trexFallbackTexture = createTrexFallbackSpriteTexture(this.maxAniso);
    }
    return this.trexFallbackTexture;
  }

  private spinosaurusFallbackTexture: THREE.Texture | null = null;

  private getSpinosaurusFallbackTexture(): THREE.Texture {
    if (!this.spinosaurusFallbackTexture) {
      this.spinosaurusFallbackTexture = createSpinosaurusFallbackSpriteTexture(this.maxAniso);
    }
    return this.spinosaurusFallbackTexture;
  }

  private triceratopsFallbackTexture: THREE.Texture | null = null;

  private getTriceratopsFallbackTexture(): THREE.Texture {
    if (!this.triceratopsFallbackTexture) {
      this.triceratopsFallbackTexture = createTriceratopsFallbackSpriteTexture(this.maxAniso);
    }
    return this.triceratopsFallbackTexture;
  }

  private buildDinoVisual(
    speciesId: string,
    accentHex: string,
    mats: WorldMats
  ): {
    visualRoot: THREE.Group;
    renderMode: DinoRenderMode;
    mixer: THREE.AnimationMixer | null;
    fallbackPivot: THREE.Group | null;
  } {
    if (speciesId === 'tyrannosaurus') {
      const tpl = getCachedTrexModelTemplate();
      if (tpl) {
        const glbBuilt = buildTrexGlbVisual(tpl, accentHex, mats);
        return {
          visualRoot: glbBuilt.group,
          renderMode: 'trex_glb',
          mixer: glbBuilt.mixer,
          fallbackPivot: null
        };
      }
      const fallbackBuilt = buildTrex2DSpriteFallback(accentHex, this.getTrexFallbackTexture(), mats);
      return {
        visualRoot: fallbackBuilt.group,
        renderMode: 'trex_2d_fallback',
        mixer: null,
        fallbackPivot: fallbackBuilt.fallbackPivot
      };
    }
    if (speciesId === 'spinosaurus') {
      const tpl = getCachedSpinosaurusModelTemplate();
      if (tpl) {
        const glbBuilt = buildSpinosaurusGlbVisual(tpl, accentHex, mats);
        return {
          visualRoot: glbBuilt.group,
          renderMode: 'spinosaurus_glb',
          mixer: glbBuilt.mixer,
          fallbackPivot: null
        };
      }
      const fallbackBuilt = buildSpinosaurus2DSpriteFallback(accentHex, this.getSpinosaurusFallbackTexture(), mats);
      return {
        visualRoot: fallbackBuilt.group,
        renderMode: 'spinosaurus_2d_fallback',
        mixer: null,
        fallbackPivot: fallbackBuilt.fallbackPivot
      };
    }
    if (speciesId === 'triceratops') {
      const tpl = getCachedTriceratopsModelTemplate();
      if (tpl) {
        const glbBuilt = buildTriceratopsGlbVisual(tpl, accentHex, mats);
        return {
          visualRoot: glbBuilt.group,
          renderMode: 'triceratops_glb',
          mixer: glbBuilt.mixer,
          fallbackPivot: null
        };
      }
      const fallbackBuilt = buildTriceratops2DSpriteFallback(accentHex, this.getTriceratopsFallbackTexture(), mats);
      return {
        visualRoot: fallbackBuilt.group,
        renderMode: 'triceratops_2d_fallback',
        mixer: null,
        fallbackPivot: fallbackBuilt.fallbackPivot
      };
    }
    if (OWN_DINO_MODELS[speciesId]) {
      const tpl = getCachedOwnDinoTemplate(speciesId);
      if (tpl) {
        const glbBuilt = buildOwnDinoVisual(tpl, accentHex, mats);
        return {
          visualRoot: glbBuilt.group,
          renderMode: 'own_glb',
          mixer: glbBuilt.mixer,
          fallbackPivot: null
        };
      }
    }
    return {
      visualRoot: buildWildDinoModel(accentHex, speciesId.replace(/_boss$/, ''), mats),
      renderMode: 'procedural',
      mixer: null,
      fallbackPivot: null
    };
  }

  private upgradeTrexEntriesToGlb(template: NormalizedTrexTemplate): void {
    if (!this.mats) return;
    const mats = this.mats;
    let upgraded = false;
    for (const entry of this.dinoEntries.values()) {
      if (entry.speciesId !== 'tyrannosaurus' || entry.renderMode === 'trex_glb') continue;
      entry.root.remove(entry.visualRoot);
      disposeDinoVisualRoot(
        entry.visualRoot,
        entry.renderMode,
        entry.mixer,
        mats.shadowDisc,
        this.trexFallbackTexture
      );
      const glbBuilt = buildTrexGlbVisual(template, entry.accent, mats);
      entry.root.rotation.y = 0;
      entry.root.add(glbBuilt.group);
      entry.visualRoot = glbBuilt.group;
      entry.renderMode = 'trex_glb';
      entry.mixer = glbBuilt.mixer;
      entry.fallbackPivot = null;
      upgraded = true;
    }
    if (upgraded && this.visible && this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private upgradeSpinosaurusEntriesToGlb(template: NormalizedSpinosaurusTemplate): void {
    if (!this.mats) return;
    const mats = this.mats;
    let upgraded = false;
    for (const entry of this.dinoEntries.values()) {
      if (entry.speciesId !== 'spinosaurus' || entry.renderMode === 'spinosaurus_glb') continue;
      entry.root.remove(entry.visualRoot);
      disposeDinoVisualRoot(
        entry.visualRoot,
        entry.renderMode,
        entry.mixer,
        mats.shadowDisc,
        this.spinosaurusFallbackTexture
      );
      const glbBuilt = buildSpinosaurusGlbVisual(template, entry.accent, mats);
      entry.root.rotation.y = 0;
      entry.root.add(glbBuilt.group);
      entry.visualRoot = glbBuilt.group;
      entry.renderMode = 'spinosaurus_glb';
      entry.mixer = glbBuilt.mixer;
      entry.fallbackPivot = null;
      upgraded = true;
    }
    if (upgraded && this.visible && this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private upgradeOwnDinoEntriesToGlb(speciesId: string, template: OwnDinoTemplate): void {
    if (!this.mats) return;
    const mats = this.mats;
    let upgraded = false;
    for (const entry of this.dinoEntries.values()) {
      if (entry.modelKey !== speciesId || entry.renderMode === 'own_glb') continue;
      entry.root.remove(entry.visualRoot);
      disposeDinoVisualRoot(entry.visualRoot, entry.renderMode, entry.mixer, mats.shadowDisc, null);
      const glbBuilt = buildOwnDinoVisual(template, entry.accent, mats);
      entry.root.rotation.y = 0;
      entry.root.add(glbBuilt.group);
      entry.visualRoot = glbBuilt.group;
      entry.renderMode = 'own_glb';
      entry.mixer = glbBuilt.mixer;
      upgraded = true;
    }
    if (upgraded && this.visible && this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private upgradeTriceratopsEntriesToGlb(template: NormalizedTriceratopsTemplate): void {
    if (!this.mats) return;
    const mats = this.mats;
    let upgraded = false;
    for (const entry of this.dinoEntries.values()) {
      if (entry.speciesId !== 'triceratops' || entry.renderMode === 'triceratops_glb') continue;
      entry.root.remove(entry.visualRoot);
      disposeDinoVisualRoot(
        entry.visualRoot,
        entry.renderMode,
        entry.mixer,
        mats.shadowDisc,
        this.triceratopsFallbackTexture
      );
      const glbBuilt = buildTriceratopsGlbVisual(template, entry.accent, mats);
      entry.root.rotation.y = 0;
      entry.root.add(glbBuilt.group);
      entry.visualRoot = glbBuilt.group;
      entry.renderMode = 'triceratops_glb';
      entry.mixer = glbBuilt.mixer;
      entry.fallbackPivot = null;
      upgraded = true;
    }
    if (upgraded && this.visible && this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private buildMarchVisual(
    colorHex: string,
    mats: WorldMats,
    marchSkinId: string
  ): {
    group: THREE.Group;
    raptors: SingleRunningRaptorRig[];
    renderMode: MarchVisualMode;
    mixer: THREE.AnimationMixer | null;
  } {
    if (isMarchCreatureId(marchSkinId)) {
      const tpl = getCachedMarchCreature(marchSkinId);
      if (tpl) {
        const creature = buildMarchCreature(MARCH_CREATURES[marchSkinId], tpl, mats.shadowDisc);
        creature.group.userData.creature = creature;
        return { group: creature.group, raptors: [], renderMode: 'creature', mixer: null };
      }
      void loadMarchCreature(marchSkinId); // bis dahin läuft das Raptorenrudel
    }
    if (marchSkinId === 'icy_dragon') {
      const tpl = getCachedIcyDragonModelTemplate();
      if (tpl) {
        const builtDragon = buildMarchIcyDragonModel(tpl, mats);
        if (builtDragon) {
          return {
            group: builtDragon.group,
            raptors: [],
            renderMode: 'icy_dragon_glb',
            mixer: builtDragon.mixer
          };
        }
      } else {
        void loadIcyDragonModelTemplate(this.maxAniso).then((loadedTpl) => {
          if (loadedTpl && this.initialized) {
            this.upgradeIcyDragonMarchesToGlb(loadedTpl);
          }
        });
      }
    }
    const fallbackPack = buildMarchRaptorPackModel(colorHex, mats, marchSkinId);
    return {
      group: fallbackPack.group,
      raptors: fallbackPack.raptors,
      renderMode: 'raptor_pack',
      mixer: null
    };
  }

  private updateMarchEntryTransform(entry: MarchRaptorPackEntry, nowMs: number): boolean {
    const total = Math.max(1000, entry.endsAt - entry.startedAt);
    const prog = (nowMs - entry.startedAt) / total;
    if (prog < 0 || prog >= 1) {
      entry.root.visible = false;
      return false;
    }
    entry.root.visible = true;
    const wx = entry.fromWx + (entry.toWx - entry.fromWx) * prog;
    const wy = entry.fromWy + (entry.toWy - entry.fromWy) * prog;
    entry.root.position.set(wx - HALF_WORLD, 0.12, wy - HALF_WORLD);
    const dx = entry.toWx - entry.fromWx;
    const dz = entry.toWy - entry.fromWy;
    if (dx * dx + dz * dz > 0.0001) {
      entry.root.rotation.y = Math.atan2(dx, dz);
    }
    return true;
  }

  private clearMarchEntries(): void {
    if (!this.scene || !this.mats || this.marchPackEntries.size === 0) return;
    const scene = this.scene;
    const sharedShadowMat = this.mats.shadowDisc;
    for (const entry of this.marchPackEntries.values()) {
      scene.remove(entry.root);
      disposeMarchRaptorPackModel(entry.root, sharedShadowMat, entry.renderMode, entry.mixer);
    }
    this.marchPackEntries.clear();
  }

  private upgradeIcyDragonMarchesToGlb(template: NormalizedIcyDragonTemplate): void {
    if (!this.mats || !this.scene) return;
    const mats = this.mats;
    const scene = this.scene;
    const nowMs = gameNow();
    let upgraded = false;
    for (const entry of this.marchPackEntries.values()) {
      if (entry.marchSkinId !== 'icy_dragon' || entry.renderMode === 'icy_dragon_glb') continue;
      const builtDragon = buildMarchIcyDragonModel(template, mats);
      if (!builtDragon) continue;
      scene.remove(entry.root);
      disposeMarchRaptorPackModel(entry.root, mats.shadowDisc, entry.renderMode, entry.mixer);
      scene.add(builtDragon.group);
      entry.root = builtDragon.group;
      entry.raptors = [];
      entry.renderMode = 'icy_dragon_glb';
      entry.mixer = builtDragon.mixer;
      this.updateMarchEntryTransform(entry, nowMs);
      upgraded = true;
    }
    if (upgraded) {
      this.applyEntityScales();
      if (this.visible && this.renderer && this.camera) {
        this.renderer.render(scene, this.camera);
      }
    }
  }

  public isReady(): boolean {
    return this.initialized && Boolean(this.renderer && this.scene && this.camera);
  }

  public getIsoYScale(): number {
    return FIXED_CAM_DIR.y;
  }

  private buildContinentTerrain(scene: THREE.Scene, mats: WorldMats, maxAniso: number): void {
    // Extended volcanic horizon apron beyond 1200×1200 so there is never an abrupt void cutoff
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(3400, 3400),
      new THREE.MeshStandardMaterial({ color: 0x16110e, roughness: 0.98, metalness: 0.02 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.8;
    scene.add(apron);

    // Main 1200×1200 continent ground with subtle volcanic ridge height relief
    const { map, bumpMap } = createContinentGroundTextures(maxAniso);
    const geo = new THREE.PlaneGeometry(WORLD_GRID_COLS, WORLD_GRID_ROWS, 96, 96);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);
      let y = 0;
      // Central caldera rim elevation
      if (dist > 82 && dist < 168) {
        const ridge = Math.sin(((dist - 82) / 86) * Math.PI);
        y += ridge * 16 + Math.sin(x * 0.09 + z * 0.07) * 2.5 * ridge;
      } else if (dist <= 82) {
        y -= (1 - dist / 82) * 3.5;
      }
      pos.setY(i, y);
    }
    geo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 1.6,
      roughness: 0.93,
      metalness: 0.03
    });
    const groundMesh = new THREE.Mesh(geo, groundMat);
    scene.add(groundMesh);

    // Subtle warm volcanic border outline around the 1200×1200 continent
    const borderPts = [
      new THREE.Vector3(-HALF_WORLD, 0.3, -HALF_WORLD),
      new THREE.Vector3(HALF_WORLD, 0.3, -HALF_WORLD),
      new THREE.Vector3(HALF_WORLD, 0.3, HALF_WORLD),
      new THREE.Vector3(-HALF_WORLD, 0.3, HALF_WORLD),
      new THREE.Vector3(-HALF_WORLD, 0.3, -HALF_WORLD)
    ];
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const borderLine = new THREE.Line(
      borderGeo,
      new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.42 })
    );
    scene.add(borderLine);

    // Glowing molten magma moat ringing the base of the central Obsidian Volcano
    const moatMesh = new THREE.Mesh(new THREE.RingGeometry(126, 144, 42), mats.lava);
    moatMesh.rotation.x = -Math.PI / 2;
    moatMesh.position.y = 0.65;
    scene.add(moatMesh);
  }

  private buildVolcanicLandmarks(scene: THREE.Scene, mats: WorldMats): void {
    // 1. EPIC CENTRAL VOLCANO & CLICKABLE OBSIDIAN CITADEL ("Vulkan-Zitadelle")
    const volcanoGroup = new THREE.Group();
    volcanoGroup.position.set(0, 0, 0);

    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x241d19,
      roughness: 0.9,
      metalness: 0.14,
      flatShading: true
    });
    const obsidianTrimMat = new THREE.MeshStandardMaterial({
      color: 0x382c25,
      roughness: 0.82,
      metalness: 0.22,
      flatShading: true
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xb97a3d,
      roughness: 0.42,
      metalness: 0.68
    });
    const lavaFallMat = new THREE.MeshStandardMaterial({
      color: 0xff5a12,
      emissive: 0xff4500,
      emissiveIntensity: 1.55,
      roughness: 0.3,
      metalness: 0.05
    });
    this.volcanoLavaFallMat = lavaFallMat;

    const bannerMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.55,
      side: THREE.DoubleSide
    });
    this.volcanoBannerMat = bannerMat;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.volcanoRingMat = ringMat;

    // Terraced 3-tier Stratovolcano Mountain (rising dramatically to y = 58)
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(96, 134, 22, 14, 1), obsidianMat);
    tier1.position.y = 11;
    volcanoGroup.add(tier1);

    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(72, 99, 21, 14, 1), obsidianTrimMat);
    tier2.position.y = 31;
    tier2.rotation.y = Math.PI / 14;
    volcanoGroup.add(tier2);

    const tier3 = new THREE.Mesh(new THREE.CylinderGeometry(58, 76, 17, 12, 1), obsidianMat);
    tier3.position.y = 48.5;
    volcanoGroup.add(tier3);

    // 18 Sculpted Jagged Basalt Buttress Ridges flanking the lower volcano slopes
    const ridgeGeo = new THREE.ConeGeometry(16, 48, 5);
    const ridgeInst = new THREE.InstancedMesh(ridgeGeo, mats.basaltDark, 18);
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const rad = 104 + (i % 3) * 10;
      const sc = 0.85 + ((i * 13) % 7) * 0.08;
      _dummy.position.set(Math.cos(ang) * rad, 17 * sc, Math.sin(ang) * rad);
      _dummy.rotation.set(Math.sin(ang) * 0.24, ang, -Math.cos(ang) * 0.24);
      _dummy.scale.set(sc * 1.15, sc * 1.12, sc * 0.9);
      _dummy.updateMatrix();
      ridgeInst.setMatrixAt(i, _dummy.matrix);
    }
    ridgeInst.instanceMatrix.needsUpdate = true;
    ridgeInst.computeBoundingSphere();
    volcanoGroup.add(ridgeInst);

    // 16 Towering Jagged Obsidian Crown Teeth framing the summit caldera rim
    const toothGeo = new THREE.ConeGeometry(11, 30, 5);
    const toothInst = new THREE.InstancedMesh(toothGeo, obsidianMat, 16);
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + 0.19;
      const rad = 61 + (i % 2) * 5;
      const sc = 0.8 + ((i * 7) % 5) * 0.14;
      _dummy.position.set(Math.cos(ang) * rad, 54 + 7 * sc, Math.sin(ang) * rad);
      _dummy.rotation.set(Math.sin(ang) * 0.16, ang + i, -Math.cos(ang) * 0.16);
      _dummy.scale.set(sc, sc * 1.15, sc * 0.85);
      _dummy.updateMatrix();
      toothInst.setMatrixAt(i, _dummy.matrix);
    }
    toothInst.instanceMatrix.needsUpdate = true;
    toothInst.computeBoundingSphere();
    volcanoGroup.add(toothInst);

    // 6 Glowing Cascading Lava Falls flowing from crater lip down into the molten moat
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const fallGroup = new THREE.Group();
      fallGroup.rotation.y = ang;
      const stream = new THREE.Mesh(new THREE.BoxGeometry(6.5 + (i % 2) * 2.2, 68, 3.2), lavaFallMat);
      stream.position.set(0, 29, 92);
      stream.rotation.x = -0.66;
      fallGroup.add(stream);

      const pool = new THREE.Mesh(new THREE.CircleGeometry(13, 12), mats.lava);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.9, 130);
      fallGroup.add(pool);
      volcanoGroup.add(fallGroup);
    }

    // Churning Elevated Summit Magma Vortex Lake inside the Caldera
    const lavaLake = new THREE.Mesh(new THREE.CircleGeometry(56, 36), mats.lava);
    lavaLake.rotation.x = -Math.PI / 2;
    lavaLake.position.y = 53.2;
    volcanoGroup.add(lavaLake);
    this.calderaLavaMesh = lavaLake;

    // 4 Cardinal Obsidian-Bronze Gate Pylons + Suspended Causeway Bridges + Blazing Braziers
    this.volcanoPylonFlames = [];
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const arm = new THREE.Group();
      arm.rotation.y = ang;

      // Suspended causeway bridge from outer rim to central Sovereign Island
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(11, 3.2, 44), obsidianTrimMat);
      bridge.position.set(0, 55.2, 39);
      arm.add(bridge);

      const bridgeRailL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 44), bronzeMat);
      bridgeRailL.position.set(-5.2, 57.2, 39);
      arm.add(bridgeRailL);

      const bridgeRailR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 44), bronzeMat);
      bridgeRailR.position.set(5.2, 57.2, 39);
      arm.add(bridgeRailR);

      // Colossal Carved Gate Pylon on the rim
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 8.2, 24, 6), obsidianMat);
      pylon.position.set(0, 66, 61);
      arm.add(pylon);

      const runeBand = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.8, 3.2, 6), lavaFallMat);
      runeBand.position.set(0, 68, 61);
      arm.add(runeBand);

      const bronzeCap = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 5.4, 3.2, 6), bronzeMat);
      bronzeCap.position.set(0, 78.5, 61);
      arm.add(bronzeCap);

      // Blazing Brazier Flame atop each Pylon
      const pFlame = new THREE.Mesh(new THREE.ConeGeometry(4.6, 13, 6), mats.flameOuter);
      pFlame.position.set(0, 86, 61);
      arm.add(pFlame);
      this.volcanoPylonFlames.push(pFlame);

      // Hanging Sovereign War Banner on each outer Pylon
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 16), bannerMat);
      flag.position.set(0, 63, 68.5);
      arm.add(flag);

      volcanoGroup.add(arm);
    }

    // Central Sovereign Citadel Spire & Forged Bronze Crown Altar
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(23, 27, 8, 8), obsidianTrimMat);
    dais.position.y = 56;
    volcanoGroup.add(dais);

    const crownTorus = new THREE.Mesh(new THREE.TorusGeometry(21, 2.1, 8, 24), bronzeMat);
    crownTorus.rotation.x = Math.PI / 2;
    crownTorus.position.y = 60.5;
    volcanoGroup.add(crownTorus);

    const citadelKeep = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 17, 19, 8), obsidianMat);
    citadelKeep.position.y = 69;
    volcanoGroup.add(citadelKeep);

    const citadelCollar = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 3.4, 8), bronzeMat);
    citadelCollar.position.y = 77.5;
    volcanoGroup.add(citadelCollar);

    const brazierBowl = new THREE.Mesh(new THREE.CylinderGeometry(12, 8.5, 5.5, 8), obsidianTrimMat);
    brazierBowl.position.y = 81.5;
    volcanoGroup.add(brazierBowl);

    // Colossal Roaring Multi-Layer Summit Beacon Flame
    const mainFlameGroup = new THREE.Group();
    mainFlameGroup.position.set(0, 83.5, 0);
    const fOuter = new THREE.Mesh(new THREE.ConeGeometry(10.5, 28, 7), mats.flameOuter);
    fOuter.position.y = 14;
    mainFlameGroup.add(fOuter);
    const fMid = new THREE.Mesh(new THREE.ConeGeometry(7.2, 22, 6), mats.flameInner);
    fMid.position.y = 11.5;
    fMid.rotation.y = 0.5;
    mainFlameGroup.add(fMid);
    const fCore = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 14, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
    );
    fCore.position.y = 8;
    mainFlameGroup.add(fCore);
    volcanoGroup.add(mainFlameGroup);
    this.volcanoMainFlame = mainFlameGroup;

    // Ground Sovereignty Territory Ring around the entire Volcano Monument
    const territoryRing = new THREE.Mesh(new THREE.RingGeometry(147, 155, 48), ringMat);
    territoryRing.rotation.x = -Math.PI / 2;
    territoryRing.position.y = 1.05;
    volcanoGroup.add(territoryRing);

    const summitHalo = new THREE.Mesh(new THREE.RingGeometry(63, 68, 36), ringMat);
    summitHalo.rotation.x = -Math.PI / 2;
    summitHalo.position.y = 56.5;
    volcanoGroup.add(summitHalo);

    // 4-Week Peace Phase Translucent Runic Shield Dome
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(96, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
      shieldMat
    );
    shieldDome.position.y = 40;
    shieldDome.visible = false;
    volcanoGroup.add(shieldDome);
    this.volcanoShieldDome = shieldDome;

    // Active 4-Week Battle Phase Sky-Piercing Molten Beacon Pillar
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff6b1a,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const battleBeam = new THREE.Mesh(new THREE.CylinderGeometry(6, 20, 180, 14, 1, true), beamMat);
    battleBeam.position.y = 152;
    battleBeam.visible = true;
    volcanoGroup.add(battleBeam);
    this.volcanoBattleBeam = battleBeam;

    // Clickable Raycast Hitbox covering the entire Volcano Mountain & Citadel (Layer 1)
    const volcanoHit = new THREE.Mesh(new THREE.CylinderGeometry(68, 134, 92, 12), mats.hitMat);
    volcanoHit.position.y = 46;
    volcanoHit.layers.set(1);
    volcanoHit.userData.pickKind = 'volcano';
    volcanoHit.userData.pickId = 'central_volcano';
    volcanoGroup.add(volcanoHit);
    this.volcanoHitMesh = volcanoHit;

    scene.add(volcanoGroup);

    // 4 Dinonester rund um den Vulkan. Der Zweigring bleibt nur, falls das Bild nicht lädt.
    const twigNests: THREE.Group[] = [];
    const twigMat = new THREE.MeshStandardMaterial({ color: 0x5b4129, roughness: 1, flatShading: true });
    const eggMat = new THREE.MeshStandardMaterial({ color: 0xe8ddc4, roughness: 0.6, flatShading: true });
    const twigGeo = new THREE.TorusGeometry(17, 4.5, 6, 14);
    const eggGeo = new THREE.IcosahedronGeometry(5.5, 1);
    for (const spot of NEST_SPOTS) {
      const nest = new THREE.Group();
      nest.position.set(spot.x - HALF_WORLD, 0, spot.y - HALF_WORLD);
      for (const [height, scale, turn] of [[3, 1, 0], [8, 0.86, 0.6]]) {
        const ring = new THREE.Mesh(twigGeo, twigMat);
        ring.rotation.set(-Math.PI / 2, 0, turn);
        ring.position.y = height;
        ring.scale.setScalar(scale);
        nest.add(ring);
      }
      for (const [ex, ez] of [[-5, -2], [5, -4], [1, 6]]) {
        const egg = new THREE.Mesh(eggGeo, eggMat);
        egg.position.set(ex, 9, ez);
        egg.scale.set(1, 1.35, 1);
        nest.add(egg);
      }
      scene.add(nest);
      twigNests.push(nest);
    }
    this.nestArts = [];
    new THREE.TextureLoader().load(NEST_ART_URL, (art) => {
      const buildNest = createNestArtFactory(art, FIXED_CAM_DIR);
      this.nestArts = NEST_SPOTS.map((spot, i) => {
        const nestArt = buildNest(spot.x - HALF_WORLD, spot.y - HALF_WORLD, i);
        scene.add(nestArt.group);
        twigNests[i].visible = false;
        return nestArt;
      });
    });

    // 2. 4 Ancient Dino Caves (North, South, West, East)
    const caveCoords: [number, number][] = [
      [0, -430],
      [0, 430],
      [-430, 0],
      [430, 0]
    ];
    for (const [cx, cz] of caveCoords) {
      const caveGroup = new THREE.Group();
      // Kleiner und nach hinten gerückt, davor liegt der See
      caveGroup.position.set(cx, 0, cz - 35);
      caveGroup.scale.setScalar(0.55);
      const arch = new THREE.Mesh(new THREE.DodecahedronGeometry(46, 0), mats.basalt);
      arch.scale.set(1.35, 0.72, 1.1);
      arch.position.y = 14;
      caveGroup.add(arch);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(24, 16), mats.lava);
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(0, 0.8, 52);
      caveGroup.add(glow);
      // Felsbrocken links und rechts des Eingangs
      for (const [rx, rz, size] of [[-44, 34, 20], [42, 38, 16], [-62, 4, 14], [60, -6, 22]] as const) {
        const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), mats.stoneLight);
        boulder.position.set(rx, size * 0.45, rz);
        boulder.rotation.set(rz, rx, size);
        caveGroup.add(boulder);
      }
      scene.add(caveGroup);
    }

    // 3. 3 Fortified NPC Tribal Camps (NW, NE, SE)
    const npcCoords: [number, number][] = [
      [252 - HALF_WORLD, 232 - HALF_WORLD],
      [947 - HALF_WORLD, 232 - HALF_WORLD],
      [947 - HALF_WORLD, 967 - HALF_WORLD]
    ];
    for (const [nx, nz] of npcCoords) {
      const camp = new THREE.Group();
      camp.position.set(nx, 0, nz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(18, 20, 2, 10), mats.basalt);
      base.position.y = 1;
      camp.add(base);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 18, 6), mats.woodDark);
      tower.position.set(0, 10, 0);
      camp.add(tower);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(9.5, 8, 6), mats.thatch);
      roof.position.set(0, 22, 0);
      camp.add(roof);
      scene.add(camp);
    }
  }

  private buildInstancedNature(scene: THREE.Scene, mats: WorldMats): void {
    let seed = 424242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const plants = scatterWorldPlants(this.isSoftGl ? 300 : 1200, this.isSoftGl ? 0 : 1800, (x, y) => getStaticTileBlocked(x, y) || isWater(x, y));
    const green = () => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.02, flatShading: true });
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.65, 1.0, 4.4, 5), mats.woodDark, plants.trees.length);
    const crownsLow = new THREE.InstancedMesh(new THREE.ConeGeometry(3.8, 7.6, 6), green(), plants.trees.length);
    const crownsHigh = new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 5.8, 6), green(), plants.trees.length);
    const bushes = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.5, 0), green(), plants.bushes.length);

    plants.trees.forEach((t, i) => {
      const x = t.x - HALF_WORLD;
      const z = t.y - HALF_WORLD;
      _dummy.position.set(x, 2.2 * t.scale, z);
      _dummy.rotation.set(0, t.rot, 0);
      _dummy.scale.setScalar(t.scale);
      _dummy.updateMatrix();
      trunks.setMatrixAt(i, _dummy.matrix);
      _dummy.position.y = 6.2 * t.scale;
      _dummy.updateMatrix();
      crownsLow.setMatrixAt(i, _dummy.matrix);
      _dummy.position.y = 9.8 * t.scale;
      _dummy.updateMatrix();
      crownsHigh.setMatrixAt(i, _dummy.matrix);
      // In Asche stehen verbrannte, sonst grüne Bäume
      const burnt = biomeAt(t.x, t.y) === 'ash';
      crownsLow.setColorAt(i, _color.setHSL(burnt ? 0.07 : 0.27 + t.shade * 0.07, burnt ? 0.15 : 0.42, 0.18 + t.shade * 0.08, THREE.SRGBColorSpace));
      crownsHigh.setColorAt(i, _color.setHSL(burnt ? 0.07 : 0.24 + t.shade * 0.08, burnt ? 0.15 : 0.45, 0.26 + t.shade * 0.1, THREE.SRGBColorSpace));
    });

    const bushTone: Record<Biome, [number, number, number]> = { forest: [0.28, 0.4, 0.22], meadow: [0.2, 0.45, 0.34], steppe: [0.11, 0.45, 0.4], ash: [0.06, 0.1, 0.25] };
    plants.bushes.forEach((b, i) => {
      _dummy.position.set(b.x - HALF_WORLD, 0.6 * b.scale, b.y - HALF_WORLD);
      _dummy.rotation.set(0, b.rot, 0);
      _dummy.scale.set(b.scale, b.scale * 0.6, b.scale);
      _dummy.updateMatrix();
      bushes.setMatrixAt(i, _dummy.matrix);
      const [h, sat, light] = bushTone[biomeAt(b.x, b.y)];
      bushes.setColorAt(i, _color.setHSL(h + (b.shade - 0.5) * 0.05, sat, light + (b.shade - 0.5) * 0.12, THREE.SRGBColorSpace));
    });

    for (const mesh of [trunks, crownsLow, crownsHigh, bushes]) {
      mesh.computeBoundingSphere();
      scene.add(mesh);
    }
    this.plantLayers = [
      { plants: plants.trees, meshes: [trunks, crownsLow, crownsHigh] },
      { plants: plants.bushes, meshes: [bushes] }
    ].map((layer) => ({
      ...layer,
      original: layer.meshes.map((mesh) => Float32Array.from(mesh.instanceMatrix.array))
    }));
    this.clearingKey = '';

    // Instanced basalt boulders scattered across volcanic plains
    const rockPositions: { x: number; z: number; sx: number; sy: number; sz: number; rot: number }[] = [];
    for (let i = 0; i < 420 && rockPositions.length < 260; i++) {
      const gx = 25 + rand() * (WORLD_GRID_COLS - 50);
      const gy = 25 + rand() * (WORLD_GRID_ROWS - 50);
      if (getStaticTileBlocked(gx, gy) || isWater(gx, gy)) continue;
      const base = 1.6 + rand() * 3.4;
      rockPositions.push({
        x: gx - HALF_WORLD,
        z: gy - HALF_WORLD,
        sx: base * (0.8 + rand() * 0.5),
        sy: base * (0.55 + rand() * 0.45),
        sz: base * (0.8 + rand() * 0.5),
        rot: rand() * Math.PI * 2
      });
    }
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, mats.basalt, rockPositions.length);
    for (let i = 0; i < rockPositions.length; i++) {
      const r = rockPositions[i];
      _dummy.position.set(r.x, r.sy * 0.45, r.z);
      _dummy.rotation.set(0.2 * (i % 3), r.rot, 0.15 * (i % 2));
      _dummy.scale.set(r.sx, r.sy, r.sz);
      _dummy.updateMatrix();
      rocks.setMatrixAt(i, _dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    scene.add(rocks);
  }

  private buildTacticalGrid(scene: THREE.Scene): void {
    // 50-tile sector grid (subtle volcanic gold lines)
    const majorPts: number[] = [];
    for (let i = 0; i <= WORLD_GRID_COLS; i += 50) {
      const p = i - HALF_WORLD;
      majorPts.push(p, 0.35, -HALF_WORLD, p, 0.35, HALF_WORLD);
      majorPts.push(-HALF_WORLD, 0.35, p, HALF_WORLD, 0.35, p);
    }
    const majorGeo = new THREE.BufferGeometry();
    majorGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorPts, 3));
    const majorMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.11 });
    this.gridLineMajor = new THREE.LineSegments(majorGeo, majorMat);
    scene.add(this.gridLineMajor);

    // 10-tile tactical block grid (fades in smoothly when zooming closer)
    const minorPts: number[] = [];
    for (let i = 0; i <= WORLD_GRID_COLS; i += 10) {
      if (i % 50 === 0) continue;
      const p = i - HALF_WORLD;
      minorPts.push(p, 0.32, -HALF_WORLD, p, 0.32, HALF_WORLD);
      minorPts.push(-HALF_WORLD, 0.32, p, HALF_WORLD, 0.32, p);
    }
    const minorGeo = new THREE.BufferGeometry();
    minorGeo.setAttribute('position', new THREE.Float32BufferAttribute(minorPts, 3));
    const minorMat = new THREE.LineBasicMaterial({ color: 0xf5efe6, transparent: true, opacity: 0.0 });
    this.gridLineMinor = new THREE.LineSegments(minorGeo, minorMat);
    scene.add(this.gridLineMinor);
  }

  private buildTeleportGhost3D(scene: THREE.Scene): void {
    const g = new THREE.Group();
    const half = 3;
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), fillMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.5;
    g.add(pad);

    const bPts = [
      new THREE.Vector3(-half, 0.56, -half),
      new THREE.Vector3(half, 0.56, -half),
      new THREE.Vector3(half, 0.56, half),
      new THREE.Vector3(-half, 0.56, half),
      new THREE.Vector3(-half, 0.56, -half)
    ];
    const borderMat = new THREE.LineBasicMaterial({ color: 0x4ade80 });
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(bPts), borderMat));

    const innerPts: number[] = [];
    for (let i = -half + 1; i < half; i++) {
      innerPts.push(i, 0.55, -half, i, 0.55, half);
      innerPts.push(-half, 0.55, i, half, 0.55, i);
    }
    const innerGeo = new THREE.BufferGeometry();
    innerGeo.setAttribute('position', new THREE.Float32BufferAttribute(innerPts, 3));
    g.add(new THREE.LineSegments(innerGeo, borderMat));

    g.visible = false;
    scene.add(g);

    this.ghostGroup = g;
    this.ghostFillMat = fillMat;
    this.ghostBorderMat = borderMat;
  }

  private buildAllianceGhost3D(scene: THREE.Scene): void {
    const g = new THREE.Group();
    const half = 7.5;
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), fillMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.46;
    g.add(pad);

    const bPts = [
      new THREE.Vector3(-half, 0.52, -half),
      new THREE.Vector3(half, 0.52, -half),
      new THREE.Vector3(half, 0.52, half),
      new THREE.Vector3(-half, 0.52, half),
      new THREE.Vector3(-half, 0.52, -half)
    ];
    const borderMat = new THREE.LineBasicMaterial({ color: 0x4ade80 });
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(bPts), borderMat));

    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.62
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.15, 10, 6), pillarMat);
    pillar.position.y = 5.2;
    g.add(pillar);

    g.visible = false;
    scene.add(g);
    this.aliGhostGroup = g;
    this.aliGhostFillMat = fillMat;
    this.aliGhostBorderMat = borderMat;
    this.aliGhostPillarMat = pillarMat;
  }

  private initCalderaEmbers(scene: THREE.Scene): void {
    const count = 72;
    const geo = new THREE.OctahedronGeometry(1.75, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.frustumCulled = false;
    scene.add(inst);
    this.emberInst = inst;
    this.emberData = [];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * 54;
      this.emberData.push({
        x: Math.cos(ang) * rad,
        y: 52 + Math.random() * 94,
        z: Math.sin(ang) * rad,
        vy: 8 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
        size: 0.75 + Math.random() * 1.15
      });
    }
  }

  private computeEntityScale(): { settle: number; node: number; dino: number } {
    // Smooth strategy-map scaling: prominent 3D resource nodes & dinosaurs on the world map
    const settle = THREE.MathUtils.clamp(Math.pow(10 / Math.max(0.25, this.camZoom), 0.62) * 1.45, 1.35, 14.5);
    const node = settle * 1.95;
    const dino = settle * 1.55;
    return { settle, node, dino };
  }

  private applyEntityScales(): void {
    const { settle, node, dino } = this.computeEntityScale();
    for (const entry of this.settlementEntries.values()) {
      // Siedlungen größer zeichnen, damit sie zwischen Bäumen und Sammelstellen auffallen
      const s = settle * entry.baseScale * 1.8;
      entry.root.scale.set(s, s, s);
    }
    for (const entry of this.nodeEntries.values()) {
      entry.root.scale.set(node, node, node);
    }
    for (const entry of this.dinoEntries.values()) {
      entry.root.scale.setScalar(dino * (entry.root.userData.sizeFactor || 1));
    }
    for (const entry of this.allianceStructureEntries.values()) {
      const s = entry.kind === 'hq' ? settle * 1.12 : settle * 0.92;
      entry.modelRoot.scale.set(s, s, s);
    }
    for (const entry of this.allianceNodeEntries.values()) {
      const s = settle * 1.95;
      entry.root.scale.set(s, s, s);
    }
    for (const entry of this.marchPackEntries.values()) {
      const s = settle * (entry.renderMode === 'icy_dragon_glb' ? 1.32 : 1.48);
      entry.root.scale.set(s, s, s);
    }
  }

  private updateCameraTransform(): void {
    if (!this.camera) return;
    const targetX = this.camCx - HALF_WORLD;
    const targetZ = this.camCy - HALF_WORLD;

    // Exact screen-space horizontal calibration: 1 tile at screen center === camZoom pixels
    const dist = THREE.MathUtils.clamp(this.height / (2 * TAN_HALF_FOV * Math.max(0.2, this.camZoom)), 24, 2900);

    this.camera.aspect = this.width / Math.max(1, this.height);
    this.camera.position.set(
      targetX + FIXED_CAM_DIR.x * dist,
      FIXED_CAM_DIR.y * dist,
      targetZ + FIXED_CAM_DIR.z * dist
    );
    this.camera.lookAt(targetX, 0, targetZ);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);

    // Update grid visibility smoothly by zoom
    if (this.gridLineMinor) {
      const mat = this.gridLineMinor.material as THREE.LineBasicMaterial;
      const op = this.camZoom >= 2.2 ? Math.min(0.14, (this.camZoom - 2.2) * 0.025) : 0;
      mat.opacity = op;
      this.gridLineMinor.visible = op > 0.005;
    }
    if (this.gridLineMajor) {
      const mat = this.gridLineMajor.material as THREE.LineBasicMaterial;
      mat.opacity = this.camZoom >= 1.5 ? 0.15 : 0.09;
    }

    // Adapt fog slightly with altitude so continent overview stays clear and atmospheric
    if (this.scene && this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = THREE.MathUtils.clamp(0.14 / Math.max(120, dist), 0.00018, 0.0012);
    }

    this.applyEntityScales();
  }

  public setCamera(cx: number, cy: number, zoom: number, vw: number, vh: number): void {
    this.camCx = cx;
    this.camCy = cy;
    this.camZoom = zoom;
    if (vw > 0 && vh > 0 && (vw !== this.width || vh !== this.height)) {
      this.width = vw;
      this.height = vh;
      if (this.renderer) {
        this.renderer.setSize(vw, vh, false);
      }
    }
    this.updateCameraTransform();
    if (this.visible && this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /** Bäume und Büsche rund um Siedlungen, Sammelstellen und Dinos ausblenden, damit man sie sieht. */
  private updateClearings(payload: WorldMapEntitiesPayload): void {
    const spots = [
      ...payload.settlements.map((s) => ({ x: s.wx, y: s.wy, r: 30 })),
      ...payload.nodes.map((n) => ({ x: n.wx, y: n.wy, r: 14 })),
      ...payload.dinos.map((d) => ({ x: d.wx, y: d.wy, r: 14 }))
    ];
    const key = spots.map((s) => `${Math.round(s.x)},${Math.round(s.y)}`).join(';');
    if (key === this.clearingKey) return;
    this.clearingKey = key;
    for (const layer of this.plantLayers) {
      const hidden = hiddenPlants(layer.plants, spots);
      layer.meshes.forEach((mesh, m) => {
        const array = mesh.instanceMatrix.array as Float32Array;
        array.set(layer.original[m]);
        hidden.forEach((hide, i) => {
          if (hide) array.fill(0, i * 16, i * 16 + 15);
        });
        mesh.instanceMatrix.needsUpdate = true;
      });
    }
  }

  public syncEntities(payload: WorldMapEntitiesPayload): void {
    if (!this.scene || !this.mats) return;
    const scene = this.scene;
    const mats = this.mats;

    // 1. Sync settlements (own + multiplayer) — rebuilds 3D Signalfeuer & village miniature whenever 5-level epicTier or active skin changes
    const activeSettleKeys = new Set<string>();
    for (const s of payload.settlements) {
      const key = s.isOwn ? 'home' : `pl:${s.id}`;
      const bfLevel = Math.max(1, Number(s.bonfireLevel) || 1);
      const epicTier = Math.min(5, Math.floor(bfLevel / 5));
      const skinId = normalizeSettlementSkinId(s.skinId);
      activeSettleKeys.add(key);
      let entry = this.settlementEntries.get(key);
      if (entry && (entry.epicTier !== epicTier || entry.skinId !== skinId)) {
        scene.remove(entry.root);
        this.settlementEntries.delete(key);
        entry = undefined;
      }
      if (!entry) {
        const skinDef = getSettlementSkinById(skinId);
        const useCustomSkin = skinId !== 'default' && Boolean(skinDef.imageUrl);
        let built: {
          group: THREE.Group;
          flame: THREE.Group;
          orbitGroup: THREE.Group | null;
          apexCrown: THREE.Group | null;
          skinPivot?: THREE.Group;
          skinParticles?: SkinnedSettlementParticle[];
        };
        if (useCustomSkin && skinDef.imageUrl) {
          let tex = this.settlementSkinTextures.get(skinDef.imageUrl);
          if (!tex) {
            tex = this.skinTextureLoader.load(skinDef.imageUrl);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = this.maxAniso;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            this.settlementSkinTextures.set(skinDef.imageUrl, tex);
          }
          built = buildSkinnedSettlementModel(s.isOwn, skinDef.aspectRatio, tex, mats, skinId);
        } else {
          built = buildSettlementModel(s.isOwn, bfLevel, mats);
        }
        const hitMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.7, 2.2, 8), mats.hitMat);
        hitMesh.position.y = 1.1;
        hitMesh.layers.set(1);
        hitMesh.userData.pickKind = s.isOwn ? 'home' : 'player';
        hitMesh.userData.pickId = s.id;
        built.group.add(hitMesh);
        scene.add(built.group);
        entry = {
          key,
          isOwn: s.isOwn,
          epicTier,
          skinId,
          root: built.group,
          flame: built.flame,
          orbitGroup: built.orbitGroup,
          apexCrown: built.apexCrown,
          skinPivot: built.skinPivot || null,
          skinParticles: built.skinParticles || null,
          hitMesh,
          baseScale: 1
        };
        this.settlementEntries.set(key, entry);
      }
      entry.root.position.set(s.wx - HALF_WORLD, 0, s.wy - HALF_WORLD);
      entry.baseScale = Math.min(1.26, 1 + Math.max(0, bfLevel - 1) * 0.012 + epicTier * 0.022);
    }
    for (const [key, entry] of this.settlementEntries.entries()) {
      if (!activeSettleKeys.has(key)) {
        scene.remove(entry.root);
        this.settlementEntries.delete(key);
      }
    }

    // 2. Sync 48 resource nodes (with dynamic relocation & PvP enemy occupation state)
    const activeNodeIds = new Set<string>();
    for (const n of payload.nodes) {
      activeNodeIds.add(n.id);
      let entry = this.nodeEntries.get(n.id);
      if (entry && entry.resource !== n.resource) {
        scene.remove(entry.root);
        this.nodeEntries.delete(n.id);
        entry = undefined;
      }
      if (!entry) {
        const built = buildResourceNodeModel(n.resource, mats);
        const hitMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.15, 2.8, 8), mats.hitMat);
        hitMesh.position.y = 1.35;
        hitMesh.layers.set(1);
        hitMesh.userData.pickKind = 'node';
        hitMesh.userData.pickId = n.id;
        built.group.add(hitMesh);
        scene.add(built.group);
        entry = {
          id: n.id,
          resource: n.resource,
          root: built.group,
          pvpOverlay: built.pvpOverlay,
          activeRing: built.activeRing,
          hitMesh
        };
        this.nodeEntries.set(n.id, entry);
      }
      entry.root.position.set(n.wx - HALF_WORLD, 0, n.wy - HALF_WORLD);
      entry.root.visible = !n.depleted;
      entry.hitMesh.visible = !n.depleted;
      entry.activeRing.visible = n.activeGather;
      entry.pvpOverlay.visible = n.enemyOccupied && !n.activeGather;
    }
    for (const [id, entry] of this.nodeEntries.entries()) {
      if (!activeNodeIds.has(id)) {
        scene.remove(entry.root);
        this.nodeEntries.delete(id);
      }
    }

    this.updateClearings(payload);

    // 3. Sync 40 wild dinosaurs (T-Rex uses cached GLB model with automatic 2D-sprite fallback)
    const activeDinoIds = new Set<string>();
    for (const d of payload.dinos) {
      activeDinoIds.add(d.id);
      const accent = d.accent || '#ef4444';
      let entry = this.dinoEntries.get(d.id);
      if (entry && entry.speciesId !== d.speciesId) {
        disposeDinoVisualRoot(
          entry.visualRoot,
          entry.renderMode,
          entry.mixer,
          mats.shadowDisc,
          this.trexFallbackTexture
        );
        scene.remove(entry.root);
        this.dinoEntries.delete(d.id);
        entry = undefined;
      }
      if (!entry) {
        const root = new THREE.Group();
        const modelKey = ownDinoModelKey(d.speciesId, d.boss);
        const built = this.buildDinoVisual(modelKey, accent, mats);
        root.add(built.visualRoot);

        const hitMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 2.5, 8), mats.hitMat);
        hitMesh.position.y = 1.25;
        hitMesh.layers.set(1);
        hitMesh.userData.pickKind = 'dino';
        hitMesh.userData.pickId = d.id;
        root.add(hitMesh);

        if (d.boss) {
          root.userData.sizeFactor = BOSS_SIZE_FACTOR; // gilt beim Zoomen weiter (applyEntityScales)
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(1.7, 2.15, 32),
            new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.08;
          root.add(ring);
        }

        scene.add(root);
        entry = {
          id: d.id,
          speciesId: d.speciesId,
          modelKey,
          accent,
          root,
          visualRoot: built.visualRoot,
          renderMode: built.renderMode,
          mixer: built.mixer,
          fallbackPivot: built.fallbackPivot,
          hitMesh,
          phase: Math.random() * Math.PI * 2
        };
        this.dinoEntries.set(d.id, entry);
      }
      entry.root.position.set(d.wx - HALF_WORLD, 0, d.wy - HALF_WORLD);
      entry.root.visible = !d.respawning;
      entry.hitMesh.visible = !d.respawning;
    }
    for (const [id, entry] of this.dinoEntries.entries()) {
      if (!activeDinoIds.has(id)) {
        disposeDinoVisualRoot(
          entry.visualRoot,
          entry.renderMode,
          entry.mixer,
          mats.shadowDisc,
          this.trexFallbackTexture
        );
        scene.remove(entry.root);
        this.dinoEntries.delete(id);
      }
    }

    // 4. Sync 3D 6×6 teleport ghost preview pad
    if (this.ghostGroup && this.ghostFillMat && this.ghostBorderMat) {
      const tg = payload.teleportGhost;
      this.ghostGroup.visible = Boolean(tg && tg.active);
      if (tg && tg.active) {
        this.ghostGroup.position.set(tg.anchorX + 3 - HALF_WORLD, 0, tg.anchorY + 3 - HALF_WORLD);
        this.ghostFillMat.color.setHex(tg.valid ? 0x22c55e : 0xef4444);
        this.ghostBorderMat.color.setHex(tg.valid ? 0x4ade80 : 0xf87171);
      }
    }

    // 5. Sync Epic Central Volcano Citadel phase (battle vs 4-week peace shield) & ruler colors
    if (payload.volcano) {
      this.volcanoPhase = payload.volcano.phase;
      const isBattle = payload.volcano.phase === 'battle';
      const status = payload.volcano.holderStatus;
      const accentHex = status === 'own' ? 0x22c55e : status === 'enemy' ? 0x38bdf8 : 0xf59e0b;
      const emissiveHex = status === 'own' ? 0x15803d : status === 'enemy' ? 0x0284c7 : 0xd97706;
      if (this.volcanoBannerMat) {
        this.volcanoBannerMat.color.setHex(accentHex);
        this.volcanoBannerMat.emissive.setHex(emissiveHex);
      }
      if (this.volcanoRingMat) {
        this.volcanoRingMat.color.setHex(isBattle && status === 'neutral' ? 0xef4444 : accentHex);
      }
      if (this.volcanoShieldDome) {
        this.volcanoShieldDome.visible = !isBattle;
        (this.volcanoShieldDome.material as THREE.MeshBasicMaterial).color.setHex(accentHex);
      }
      if (this.volcanoBattleBeam) {
        this.volcanoBattleBeam.visible = isBattle;
        (this.volcanoBattleBeam.material as THREE.MeshBasicMaterial).color.setHex(
          status === 'own' ? 0x4ade80 : status === 'enemy' ? 0x38bdf8 : 0xff5a1f
        );
      }
    }

    // 6. Sync Alliance HQs & 15×15 Totems (true-scale 15×15 territory field + scaled 3D structure)
    const activeAliStructIds = new Set<string>();
    for (const st of payload.allianceStructures || []) {
      activeAliStructIds.add(st.id);
      let entry = this.allianceStructureEntries.get(st.id);
      if (entry && (entry.kind !== st.kind || entry.color !== st.color)) {
        scene.remove(entry.modelRoot);
        scene.remove(entry.territoryRoot);
        this.allianceStructureEntries.delete(st.id);
        entry = undefined;
      }
      if (!entry) {
        const built =
          st.kind === 'hq'
            ? buildAllianceHQModel(st.color, mats)
            : buildAllianceTotemModel(st.color, mats);
        const territoryRoot = buildTerritoryFieldMesh(st.fieldSize || 15, st.color, st.kind === 'hq');
        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(st.kind === 'hq' ? 2.0 : 1.3, st.kind === 'hq' ? 2.1 : 1.4, 3.0, 8),
          mats.hitMat
        );
        hitMesh.position.y = 1.5;
        hitMesh.layers.set(1);
        hitMesh.userData.pickKind = st.kind === 'hq' ? 'alliance_hq' : 'alliance_totem';
        hitMesh.userData.pickId = st.id;
        built.group.add(hitMesh);
        scene.add(territoryRoot);
        scene.add(built.group);
        entry = {
          id: st.id,
          kind: st.kind,
          color: st.color,
          modelRoot: built.group,
          territoryRoot,
          crownMesh: built.crownMesh,
          hitMesh
        };
        this.allianceStructureEntries.set(st.id, entry);
      }
      const px = st.wx - HALF_WORLD;
      const pz = st.wy - HALF_WORLD;
      entry.modelRoot.position.set(px, 0, pz);
      entry.territoryRoot.position.set(px, 0, pz);
    }
    for (const [id, entry] of this.allianceStructureEntries.entries()) {
      if (!activeAliStructIds.has(id)) {
        scene.remove(entry.modelRoot);
        scene.remove(entry.territoryRoot);
        this.allianceStructureEntries.delete(id);
      }
    }

    // 7. Sync Alliance Gathering Nodes (world-map alliance deposits)
    const activeAliNodeIds = new Set<string>();
    for (const an of payload.allianceNodes || []) {
      activeAliNodeIds.add(an.id);
      let entry = this.allianceNodeEntries.get(an.id);
      if (entry && (entry.resource !== an.resource || entry.ownerColor !== an.ownerColor)) {
        scene.remove(entry.root);
        this.allianceNodeEntries.delete(an.id);
        entry = undefined;
      }
      if (!entry) {
        const built = buildAllianceNodeModel(an.resource, an.ownerColor, mats);
        const hitMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.55, 2.3, 8), mats.hitMat);
        hitMesh.position.y = 1.15;
        hitMesh.layers.set(1);
        hitMesh.userData.pickKind = 'alliance_node';
        hitMesh.userData.pickId = an.id;
        built.group.add(hitMesh);
        scene.add(built.group);
        entry = {
          id: an.id,
          resource: an.resource,
          ownerColor: an.ownerColor,
          root: built.group,
          crystalMesh: built.crystalMesh,
          ringMesh: built.ringMesh,
          hitMesh
        };
        this.allianceNodeEntries.set(an.id, entry);
      }
      entry.root.position.set(an.wx - HALF_WORLD, 0, an.wy - HALF_WORLD);
    }
    for (const [id, entry] of this.allianceNodeEntries.entries()) {
      if (!activeAliNodeIds.has(id)) {
        scene.remove(entry.root);
        this.allianceNodeEntries.delete(id);
      }
    }

    // 8. Sync 15×15 Alliance Build Ghost Preview (HQ / Totem)
    if (this.aliGhostGroup && this.aliGhostFillMat && this.aliGhostBorderMat && this.aliGhostPillarMat) {
      const ag = payload.allianceBuildGhost;
      this.aliGhostGroup.visible = Boolean(ag && ag.active);
      if (ag && ag.active) {
        this.aliGhostGroup.position.set(ag.cx - HALF_WORLD, 0, ag.cy - HALF_WORLD);
        this.aliGhostFillMat.color.setHex(ag.valid ? 0x22c55e : 0xef4444);
        this.aliGhostBorderMat.color.setHex(ag.valid ? 0x4ade80 : 0xf87171);
        this.aliGhostPillarMat.color.setHex(ag.valid ? 0x4ade80 : 0xf87171);
      }
    }

    // 9. Sync 3D Running Raptor Packs for actively traveling marches (hidden as soon as destination is reached)
    const activeMarchIds = new Set<string>();
    const nowMs = gameNow();
    for (const m of payload.marches || []) {
      const dur = Math.max(1000, m.endsAt - m.startedAt);
      const prog = (nowMs - m.startedAt) / dur;
      if (prog < 0 || prog >= 1) continue;
      activeMarchIds.add(m.id);
      // Schwarm und Feuerfürst sind nicht wählbar und stehen deshalb nicht in der Skin-Liste
      const nextSkinId = isMarchCreatureId(m.marchSkinId) ? m.marchSkinId : normalizeMarchSkinId(m.marchSkinId);
      let entry = this.marchPackEntries.get(m.id);
      // Modell erst nach dem Marschbeginn geladen: Ersatzfigur austauschen
      const creatureArrived =
        entry?.renderMode === 'raptor_pack' && isMarchCreatureId(nextSkinId) && getCachedMarchCreature(nextSkinId) !== null;
      if (entry && (entry.color !== m.color || entry.marchSkinId !== nextSkinId || creatureArrived)) {
        scene.remove(entry.root);
        disposeMarchRaptorPackModel(entry.root, mats.shadowDisc, entry.renderMode, entry.mixer);
        this.marchPackEntries.delete(m.id);
        entry = undefined;
      }
      if (!entry) {
        const built = this.buildMarchVisual(m.color, mats, nextSkinId);
        scene.add(built.group);
        entry = {
          id: m.id,
          color: m.color,
          marchSkinId: nextSkinId,
          renderMode: built.renderMode,
          mixer: built.mixer,
          root: built.group,
          raptors: built.raptors,
          fromWx: m.fromWx,
          fromWy: m.fromWy,
          toWx: m.toWx,
          toWy: m.toWy,
          startedAt: m.startedAt,
          endsAt: m.endsAt
        };
        this.updateMarchEntryTransform(entry, nowMs);
        this.marchPackEntries.set(m.id, entry);
      } else {
        entry.fromWx = m.fromWx;
        entry.fromWy = m.fromWy;
        entry.toWx = m.toWx;
        entry.toWy = m.toWy;
        entry.startedAt = m.startedAt;
        entry.endsAt = m.endsAt;
        this.updateMarchEntryTransform(entry, nowMs);
      }
    }
    for (const [id, entry] of this.marchPackEntries.entries()) {
      if (!activeMarchIds.has(id)) {
        scene.remove(entry.root);
        disposeMarchRaptorPackModel(entry.root, mats.shadowDisc, entry.renderMode, entry.mixer);
        this.marchPackEntries.delete(id);
      }
    }

    // Rebuild flat hitMesh array for O(fast) raycasting on tap (entities first, volcano monument fallback)
    this.hitMeshes = [];
    for (const e of this.settlementEntries.values()) this.hitMeshes.push(e.hitMesh);
    for (const e of this.allianceStructureEntries.values()) this.hitMeshes.push(e.hitMesh);
    for (const e of this.allianceNodeEntries.values()) this.hitMeshes.push(e.hitMesh);
    for (const e of this.nodeEntries.values()) if (e.hitMesh.visible) this.hitMeshes.push(e.hitMesh);
    for (const e of this.dinoEntries.values()) if (e.hitMesh.visible) this.hitMeshes.push(e.hitMesh);
    if (this.volcanoHitMesh) this.hitMeshes.push(this.volcanoHitMesh);

    this.applyEntityScales();
  }

  public projectWorld(wx: number, wy: number, yElev = 0): { sx: number; sy: number; visible: boolean } {
    if (!this.camera) {
      return {
        sx: this.width / 2 + (wx - this.camCx) * this.camZoom,
        sy: this.height / 2 + (wy - this.camCy) * this.camZoom,
        visible: true
      };
    }
    // Transform into camera view space first so points behind the near plane never invert/mirror
    _vec3.set(wx - HALF_WORLD, yElev, wy - HALF_WORLD).applyMatrix4(this.camera.matrixWorldInverse);
    if (_vec3.z >= -(this.camera.near + 0.05)) {
      return { sx: -99999, sy: -99999, visible: false };
    }
    _vec3.applyMatrix4(this.camera.projectionMatrix);
    const visible = _vec3.z >= -1 && _vec3.z <= 1;
    const sx = (_vec3.x * 0.5 + 0.5) * this.width;
    const sy = (-_vec3.y * 0.5 + 0.5) * this.height;
    return { sx, sy, visible };
  }

  public projectWorldSegment(
    wx1: number,
    wy1: number,
    wx2: number,
    wy2: number,
    yElev = 0
  ): { x1: number; y1: number; x2: number; y2: number; visible: boolean } {
    if (!this.camera) {
      return {
        x1: this.width / 2 + (wx1 - this.camCx) * this.camZoom,
        y1: this.height / 2 + (wy1 - this.camCy) * this.camZoom,
        x2: this.width / 2 + (wx2 - this.camCx) * this.camZoom,
        y2: this.height / 2 + (wy2 - this.camCy) * this.camZoom,
        visible: true
      };
    }
    // Transform both tile-center world points into camera view space (camera looks along -Z)
    const v1 = _vec3.set(wx1 - HALF_WORLD, yElev, wy1 - HALF_WORLD).applyMatrix4(this.camera.matrixWorldInverse);
    const v2 = _vec3B.set(wx2 - HALF_WORLD, yElev, wy2 - HALF_WORLD).applyMatrix4(this.camera.matrixWorldInverse);
    const nearZ = -(this.camera.near + 0.25);

    if (v1.z > nearZ && v2.z > nearZ) {
      return { x1: 0, y1: 0, x2: 0, y2: 0, visible: false };
    }

    // Clip whichever endpoint crosses behind the camera near plane to prevent perspective mirroring
    if (v1.z > nearZ) {
      const denom = v2.z - v1.z;
      if (Math.abs(denom) < 1e-6) {
        return { x1: 0, y1: 0, x2: 0, y2: 0, visible: false };
      }
      const t = (nearZ - v1.z) / denom;
      v1.x += (v2.x - v1.x) * t;
      v1.y += (v2.y - v1.y) * t;
      v1.z = nearZ;
    } else if (v2.z > nearZ) {
      const denom = v1.z - v2.z;
      if (Math.abs(denom) < 1e-6) {
        return { x1: 0, y1: 0, x2: 0, y2: 0, visible: false };
      }
      const t = (nearZ - v2.z) / denom;
      v2.x += (v1.x - v2.x) * t;
      v2.y += (v1.y - v2.y) * t;
      v2.z = nearZ;
    }

    v1.applyMatrix4(this.camera.projectionMatrix);
    v2.applyMatrix4(this.camera.projectionMatrix);

    const x1 = (v1.x * 0.5 + 0.5) * this.width;
    const y1 = (-v1.y * 0.5 + 0.5) * this.height;
    const x2 = (v2.x * 0.5 + 0.5) * this.width;
    const y2 = (-v2.y * 0.5 + 0.5) * this.height;

    if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
      return { x1: 0, y1: 0, x2: 0, y2: 0, visible: false };
    }
    return { x1, y1, x2, y2, visible: true };
  }

  public unprojectScreen(sx: number, sy: number): { wx: number; wy: number } {
    if (!this.camera) {
      return {
        wx: this.camCx + (sx - this.width / 2) / this.camZoom,
        wy: this.camCy + (sy - this.height / 2) / this.camZoom
      };
    }
    _pointer.set((sx / Math.max(1, this.width)) * 2 - 1, -(sy / Math.max(1, this.height)) * 2 + 1);
    _raycaster.setFromCamera(_pointer, this.camera);
    const hit = _raycaster.ray.intersectPlane(_groundPlane, _vec3B);
    if (!hit) {
      return { wx: this.camCx, wy: this.camCy };
    }
    return {
      wx: hit.x + HALF_WORLD,
      wy: hit.z + HALF_WORLD
    };
  }

  public pickEntityAt(sx: number, sy: number): WorldMapPickResult | null {
    if (!this.camera || this.hitMeshes.length === 0) return null;
    _pointer.set((sx / Math.max(1, this.width)) * 2 - 1, -(sy / Math.max(1, this.height)) * 2 + 1);
    _raycaster.layers.set(1);
    _raycaster.setFromCamera(_pointer, this.camera);
    const hits = _raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length === 0) return null;
    const ud = hits[0].object.userData;
    if (!ud || !ud.pickKind || !ud.pickId) return null;
    return { kind: ud.pickKind, id: String(ud.pickId) };
  }

  public focusCoordinates(wx: number, wy: number, zoom?: number): void {
    const clampedX = Math.max(0, Math.min(WORLD_GRID_COLS, Number(wx || 0)));
    const clampedY = Math.max(0, Math.min(WORLD_GRID_ROWS, Number(wy || 0)));
    this.camCx = clampedX;
    this.camCy = clampedY;
    if (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) {
      this.camZoom = Math.max(0.2, zoom);
    }
    this.updateCameraTransform();
  }

  public setVisible(visible: boolean): void {
    const wasVisible = this.visible;
    this.visible = visible;
    if (visible && !wasVisible && this.initialized) {
      this.resize();
      this.lastTime = performance.now();
      this.scheduleNextFrame();
    } else if (!visible) {
      if (this.frameId) {
        cancelAnimationFrame(this.frameId);
        clearTimeout(this.frameId);
        this.frameId = 0;
      }
      // Release transient march 3D instances & AnimationMixers when leaving worldmap view
      this.clearMarchEntries();
    }
  }

  public resize(): void {
    if (!this.mountEl || !this.renderer || !this.camera) return;
    const w = Math.max(1, this.mountEl.clientWidth || 380);
    const h = Math.max(1, this.mountEl.clientHeight || 600);
    if (w !== this.width || h !== this.height) {
      this.width = w;
      this.height = h;
      this.renderer.setSize(w, h, false);
      this.updateCameraTransform();
    }
  }

  private scheduleNextFrame(): void {
    if (!this.visible || !this.initialized) return;
    if (this.isSoftGl && this.renderer) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (!this.visible) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (st === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(() => this.tick(), 80);
          }
        };
        this.frameId = window.setTimeout(poll, 8);
        return;
      }
      this.frameId = window.setTimeout(() => this.tick(), 80);
      return;
    }
    this.frameId = requestAnimationFrame(() => this.tick());
  }

  private tick(): void {
    if (!this.visible || !this.renderer || !this.scene || !this.camera) return;
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    const t = now * 0.001;

    // Flickering bonfire flames, higher-tier Signalfeuer crowns & calm 2.5D skin idle motion on settlements
    let idx = 0;
    for (const entry of this.settlementEntries.values()) {
      const flick = 0.9 + Math.sin(t * 9.5 + idx * 1.7) * 0.12 + Math.cos(t * 15.2 + idx) * 0.06;
      entry.flame.scale.set(1, flick, 1);
      entry.flame.rotation.y = t * 1.4 + idx;
      if (entry.orbitGroup) {
        entry.orbitGroup.rotation.y = t * 0.95 + idx;
      }
      if (entry.apexCrown) {
        entry.apexCrown.rotation.y = -t * 1.6 + idx;
      }
      if (entry.skinPivot) {
        entry.skinPivot.userData.paintedEffects?.update(t);
        const breathe = Math.sin(t * 1.35 + idx) * 0.007;
        entry.skinPivot.scale.set(1 - breathe * 0.35, 1 + breathe, 1);
        entry.skinPivot.rotation.z = Math.sin(t * 0.85 + idx) * 0.0055;
      }
      if (entry.skinParticles) {
        for (let pi = 0; pi < entry.skinParticles.length; pi++) {
          const p = entry.skinParticles[pi];
          const cycle = (t * p.speed + p.phase) % 1;
          const fade = Math.sin(cycle * Math.PI);
          p.mesh.position.set(
            p.baseX + Math.sin(t * 1.85 + p.phase) * 0.1,
            p.baseY + cycle * p.rise,
            p.baseZ + Math.cos(t * 1.55 + p.phase) * 0.08
          );
          p.mesh.rotation.y = t * 1.4 + p.phase;
          p.mesh.scale.setScalar(Math.max(0.01, 0.55 + fade * 0.72));
        }
      }
      idx++;
    }

    // Animate 3D marches (Ice Dragon GLB or Raptor Pack) and immediately release once destination is reached
    const wallNow = gameNow();
    const finishedMarchIds: string[] = [];
    for (const [id, pack] of this.marchPackEntries.entries()) {
      const stillTraveling = this.updateMarchEntryTransform(pack, wallNow);
      if (!stillTraveling) {
        if (wallNow >= pack.endsAt) {
          finishedMarchIds.push(id);
        }
        continue;
      }
      if (pack.renderMode === 'creature') {
        (pack.root.userData.creature as MarchCreature).update(dt);
      } else if (pack.renderMode === 'icy_dragon_glb') {
        if (pack.mixer) {
          try {
            pack.mixer.update(dt);
          } catch {
            // Keep world map render loop resilient if mixer fails
          }
        }
      } else {
        for (let ri = 0; ri < pack.raptors.length; ri++) {
          const r = pack.raptors[ri];
          const stride = t * 16.5 + r.phaseOffset;
          r.legL.rotation.x = Math.sin(stride) * 0.75;
          r.legR.rotation.x = -Math.sin(stride) * 0.75;
          r.bodyGroup.position.y = r.baseY + Math.abs(Math.sin(stride)) * 0.09;
          r.bodyGroup.rotation.x = Math.cos(stride) * 0.12;
          r.tail.rotation.z = Math.sin(stride * 0.5) * 0.22;
        }
      }
    }
    if (finishedMarchIds.length > 0 && this.mats) {
      const sharedShadowMat = this.mats.shadowDisc;
      for (const id of finishedMarchIds) {
        const finished = this.marchPackEntries.get(id);
        if (finished) {
          this.scene.remove(finished.root);
          disposeMarchRaptorPackModel(finished.root, sharedShadowMat, finished.renderMode, finished.mixer);
          this.marchPackEntries.delete(id);
        }
      }
    }

    // Gentle living animation on wild dinosaurs (GLB mixer, grounded 2D T-Rex fallback, or procedural sway)
    for (const d of this.dinoEntries.values()) {
      if (!d.root.visible) continue;
      if (d.renderMode === 'trex_glb') {
        if (d.mixer) {
          d.mixer.update(dt);
        }
        d.visualRoot.rotation.y = Math.sin(t * 0.48 + d.phase) * 0.14;
      } else if (d.renderMode === 'own_glb') {
        d.mixer?.update(dt);
      } else if (d.renderMode === 'trex_2d_fallback') {
        if (d.fallbackPivot) {
          const breathe = Math.sin(t * 1.55 + d.phase) * 0.022;
          d.fallbackPivot.scale.set(1 - breathe * 0.35, 1 + breathe, 1);
        }
      } else {
        d.root.rotation.y = Math.sin(t * 0.7 + d.phase) * 0.35;
      }
    }

    // Floating alliance crystal rotation on HQs, Totems & Alliance Gathering Nodes
    if (this.camera) {
      for (const nestArt of this.nestArts) nestArt.update(t, this.camera);
    }
    for (const st of this.allianceStructureEntries.values()) {
      st.crownMesh.rotation.y = t * 1.1;
      st.crownMesh.position.y = (st.kind === 'hq' ? 2.55 : 2.52) + Math.sin(t * 2.4) * 0.12;
    }
    for (const an of this.allianceNodeEntries.values()) {
      an.crystalMesh.rotation.y = t * 1.35;
      an.crystalMesh.position.y = 1.98 + Math.sin(t * 2.1) * 0.1;
    }

    // Pulsing central volcanic caldera magma glow, roaring Citadel flames, lava falls & erupting embers
    const isBattle = this.volcanoPhase === 'battle';
    if (this.calderaLight) {
      this.calderaLight.intensity = (isBattle ? 5800 : 4200) + Math.sin(t * 3.1) * 750;
    }
    if (this.calderaLavaMesh) {
      this.calderaLavaMesh.rotation.z = t * (isBattle ? 0.05 : 0.025);
    }
    if (this.volcanoMainFlame) {
      const fScaleY = (isBattle ? 1.16 : 0.92) + Math.sin(t * 7.8) * 0.14 + Math.cos(t * 13.4) * 0.07;
      const fScaleXZ = 1 + Math.sin(t * 5.2) * 0.06;
      this.volcanoMainFlame.scale.set(fScaleXZ, fScaleY, fScaleXZ);
      this.volcanoMainFlame.rotation.y = t * 1.1;
    }
    for (let i = 0; i < this.volcanoPylonFlames.length; i++) {
      const pf = this.volcanoPylonFlames[i];
      const f = 0.88 + Math.sin(t * 8.5 + i * 1.6) * 0.16;
      pf.scale.set(1, f, 1);
      pf.rotation.y = t * 1.3 + i;
    }
    if (this.volcanoLavaFallMat) {
      this.volcanoLavaFallMat.emissiveIntensity = (isBattle ? 1.75 : 1.25) + Math.sin(t * 2.4) * 0.28;
    }
    if (this.volcanoBattleBeam && this.volcanoBattleBeam.visible) {
      const bm = this.volcanoBattleBeam.material as THREE.MeshBasicMaterial;
      bm.opacity = 0.18 + Math.sin(t * 3.2) * 0.08;
      this.volcanoBattleBeam.rotation.y = t * 0.35;
    }
    if (this.volcanoShieldDome && this.volcanoShieldDome.visible) {
      const sm = this.volcanoShieldDome.material as THREE.MeshBasicMaterial;
      sm.opacity = 0.14 + Math.sin(t * 1.8) * 0.04;
      this.volcanoShieldDome.rotation.y = t * 0.08;
    }
    this.volcanoSmoke?.update(t);

    if (this.emberInst) {
      for (let i = 0; i < this.emberData.length; i++) {
        const m = this.emberData[i];
        m.y += m.vy * (isBattle ? 1.35 : 0.85) * dt;
        if (m.y > 148) m.y = 52;
        const spread = 1 + ((m.y - 52) / 96) * 0.55;
        const swayX = Math.sin(t * 1.7 + m.phase) * 4.5;
        const swayZ = Math.cos(t * 1.5 + m.phase) * 4.5;
        const fade = 1 - (m.y - 52) / 98;
        const sc = Math.max(0.18, m.size * fade);
        _dummy.position.set(m.x * spread + swayX, m.y, m.z * spread + swayZ);
        _dummy.rotation.set(t * 1.2 + m.phase, t * 0.9, 0);
        _dummy.scale.set(sc, sc, sc);
        _dummy.updateMatrix();
        this.emberInst.setMatrixAt(i, _dummy.matrix);
      }
      this.emberInst.instanceMatrix.needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }
}

window.WorldMap3D = new WorldMap3DController();

let activeBattlePreview: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  mixer: THREE.AnimationMixer | null;
  animId: number;
} | null = null;

export function cleanupBattleDino3dPreview(): void {
  if (activeBattlePreview) {
    if (activeBattlePreview.animId) {
      cancelAnimationFrame(activeBattlePreview.animId);
    }
    if (activeBattlePreview.mixer) {
      releaseTrexModelInstance(activeBattlePreview.mixer);
    }
    if (activeBattlePreview.renderer) {
      activeBattlePreview.renderer.dispose();
      activeBattlePreview.renderer.domElement?.remove();
    }
    activeBattlePreview = null;
  }
}

export function mountBattleDino3dPreview(containerEl: HTMLElement, speciesId: string): void {
  cleanupBattleDino3dPreview();
  if (!containerEl || (speciesId !== 'tyrannosaurus' && speciesId !== 'spinosaurus' && speciesId !== 'triceratops')) return;

  const width = Math.max(64, containerEl.clientWidth || 76);
  const height = Math.max(64, containerEl.clientHeight || 76);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  containerEl.innerHTML = '';
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
  camera.position.set(0, 1.45, 3.25);
  camera.lookAt(0, 0.82, 0);

  const ambient = new THREE.AmbientLight(0xffe4c4, 1.4);
  scene.add(ambient);
  const dirLight = new THREE.DirectionalLight(0xffeedd, 2.2);
  dirLight.position.set(3, 5, 4);
  scene.add(dirLight);
  const rimLight = new THREE.DirectionalLight(0x88b4e6, 0.65);
  rimLight.position.set(-3, 2, -3);
  scene.add(rimLight);

  const tpl = 
    speciesId === 'tyrannosaurus' ? getCachedTrexModelTemplate() :
    speciesId === 'spinosaurus' ? getCachedSpinosaurusModelTemplate() :
    getCachedTriceratopsModelTemplate();

  if (tpl) {
    const instance = 
      speciesId === 'tyrannosaurus' ? createTrexModelInstance(tpl as NormalizedTrexTemplate) :
      speciesId === 'spinosaurus' ? createSpinosaurusModelInstance(tpl as NormalizedSpinosaurusTemplate) :
      createTriceratopsModelInstance(tpl as NormalizedTriceratopsTemplate);
    instance.group.position.set(0, 0, 0);
    instance.group.rotation.y = Math.PI * 0.25;
    scene.add(instance.group);

    let animId = 0;
    let lastT = performance.now();
    const animate = () => {
      if (!activeBattlePreview || activeBattlePreview.renderer !== renderer) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;

      if (instance.mixer) {
        instance.mixer.update(dt);
      }
      instance.group.rotation.y += dt * 0.52;

      renderer.render(scene, camera);
      animId = requestAnimationFrame(animate);
      activeBattlePreview.animId = animId;
    };
    animId = requestAnimationFrame(animate);

    activeBattlePreview = {
      renderer,
      scene,
      mixer: instance.mixer,
      animId
    };
  } else {
    const loaderFn = 
      speciesId === 'tyrannosaurus' ? loadTrexModelTemplate :
      speciesId === 'spinosaurus' ? loadSpinosaurusModelTemplate :
      loadTriceratopsModelTemplate;

    void loaderFn().then((loadedTpl) => {
      if (loadedTpl && containerEl.isConnected && (!activeBattlePreview || activeBattlePreview.renderer === renderer)) {
        mountBattleDino3dPreview(containerEl, speciesId);
      }
    });
  }
}

(window as any).mountBattleDino3dPreview = mountBattleDino3dPreview;
(window as any).cleanupBattleDino3dPreview = cleanupBattleDino3dPreview;

interface TrexPreviewInstance {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  mixer: THREE.AnimationMixer | null;
  animId: number;
  container: HTMLElement;
}

const activeTrexPreviews = new Set<TrexPreviewInstance>();

export function cleanupTrexPreviews(): void {
  for (const prev of activeTrexPreviews) {
    if (prev.animId) cancelAnimationFrame(prev.animId);
    if (prev.mixer) releaseTrexModelInstance(prev.mixer);
    prev.renderer.dispose();
    prev.renderer.domElement?.remove();
  }
  activeTrexPreviews.clear();
}

export function mountTrex3dPreview(containerEl: HTMLElement): void {
  if (!containerEl || !containerEl.isConnected) return;
  const width = Math.max(48, containerEl.clientWidth || 54);
  const height = Math.max(48, containerEl.clientHeight || 54);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  containerEl.innerHTML = '';
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);
  camera.position.set(0, 1.35, 2.95);
  camera.lookAt(0, 0.78, 0);

  const ambient = new THREE.AmbientLight(0xffe4c4, 1.45);
  scene.add(ambient);
  const dirLight = new THREE.DirectionalLight(0xffeedd, 2.4);
  dirLight.position.set(3, 5, 4);
  scene.add(dirLight);
  const rimLight = new THREE.DirectionalLight(0x88b4e6, 0.7);
  rimLight.position.set(-3, 2, -3);
  scene.add(rimLight);

  const instancePreview: TrexPreviewInstance = {
    renderer,
    scene,
    mixer: null,
    animId: 0,
    container: containerEl
  };
  activeTrexPreviews.add(instancePreview);

  const tpl = getCachedTrexModelTemplate();
  if (tpl) {
    const instance = createTrexModelInstance(tpl);
    instance.group.position.set(0, 0, 0);
    instance.group.rotation.y = Math.PI * 0.22;
    scene.add(instance.group);
    instancePreview.mixer = instance.mixer;

    let lastT = performance.now();
    const animate = () => {
      if (!containerEl.isConnected || !activeTrexPreviews.has(instancePreview)) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;

      if (instance.mixer) {
        instance.mixer.update(dt);
      }
      instance.group.rotation.y += dt * 0.48;

      renderer.render(scene, camera);
      instancePreview.animId = requestAnimationFrame(animate);
    };
    instancePreview.animId = requestAnimationFrame(animate);
  } else {
    void loadTrexModelTemplate().then((loadedTpl) => {
      if (loadedTpl && containerEl.isConnected && activeTrexPreviews.has(instancePreview)) {
        mountTrex3dPreview(containerEl);
      }
    });
  }
}

export function initTrexPreviews(): void {
  cleanupTrexPreviews();
  setTimeout(() => {
    const boxes = document.querySelectorAll('.trex-preview-box[data-trex-preview="1"]');
    boxes.forEach((box) => {
      if (box instanceof HTMLElement) {
        mountTrex3dPreview(box);
      }
    });
  }, 35);
}

(window as any).mountTrex3dPreview = mountTrex3dPreview;
(window as any).cleanupTrexPreviews = cleanupTrexPreviews;
(window as any).initTrexPreviews = initTrexPreviews;

interface SpinosaurusPreviewInstance {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  mixer: THREE.AnimationMixer | null;
  animId: number;
  container: HTMLElement;
}

const activeSpinosaurusPreviews = new Set<SpinosaurusPreviewInstance>();

export function cleanupSpinosaurusPreviews(): void {
  for (const prev of activeSpinosaurusPreviews) {
    if (prev.animId) cancelAnimationFrame(prev.animId);
    if (prev.mixer) releaseSpinosaurusModelInstance(prev.mixer);
    prev.renderer.dispose();
    prev.renderer.domElement?.remove();
  }
  activeSpinosaurusPreviews.clear();
}

export function mountSpinosaurus3dPreview(containerEl: HTMLElement): void {
  if (!containerEl || !containerEl.isConnected) return;
  const width = Math.max(48, containerEl.clientWidth || 54);
  const height = Math.max(48, containerEl.clientHeight || 54);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  containerEl.innerHTML = '';
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);
  camera.position.set(0, 1.35, 2.95);
  camera.lookAt(0, 0.78, 0);

  const ambient = new THREE.AmbientLight(0xffe4c4, 1.45);
  scene.add(ambient);
  const dirLight = new THREE.DirectionalLight(0xffeedd, 2.4);
  dirLight.position.set(3, 5, 4);
  scene.add(dirLight);
  const rimLight = new THREE.DirectionalLight(0x88b4e6, 0.7);
  rimLight.position.set(-3, 2, -3);
  scene.add(rimLight);

  const instancePreview: SpinosaurusPreviewInstance = {
    renderer,
    scene,
    mixer: null,
    animId: 0,
    container: containerEl
  };
  activeSpinosaurusPreviews.add(instancePreview);

  const tpl = getCachedSpinosaurusModelTemplate();
  if (tpl) {
    const instance = createSpinosaurusModelInstance(tpl);
    instance.group.position.set(0, 0, 0);
    instance.group.rotation.y = Math.PI * 0.22;
    scene.add(instance.group);
    instancePreview.mixer = instance.mixer;

    let lastT = performance.now();
    const animate = () => {
      if (!containerEl.isConnected || !activeSpinosaurusPreviews.has(instancePreview)) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;

      if (instance.mixer) {
        instance.mixer.update(dt);
      }
      instance.group.rotation.y += dt * 0.48;

      renderer.render(scene, camera);
      instancePreview.animId = requestAnimationFrame(animate);
    };
    instancePreview.animId = requestAnimationFrame(animate);
  } else {
    void loadSpinosaurusModelTemplate().then((loadedTpl) => {
      if (loadedTpl && containerEl.isConnected && activeSpinosaurusPreviews.has(instancePreview)) {
        mountSpinosaurus3dPreview(containerEl);
      }
    });
  }
}

export function initSpinosaurusPreviews(): void {
  cleanupSpinosaurusPreviews();
  setTimeout(() => {
    const boxes = document.querySelectorAll('.spinosaurus-preview-box[data-spinosaurus-preview="1"]');
    boxes.forEach((box) => {
      if (box instanceof HTMLElement) {
        mountSpinosaurus3dPreview(box);
      }
    });
  }, 35);
}

(window as any).mountSpinosaurus3dPreview = mountSpinosaurus3dPreview;
(window as any).cleanupSpinosaurusPreviews = cleanupSpinosaurusPreviews;
(window as any).initSpinosaurusPreviews = initSpinosaurusPreviews;

interface TriceratopsPreviewInstance {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  mixer: THREE.AnimationMixer | null;
  animId: number;
  container: HTMLElement;
}

const activeTriceratopsPreviews = new Set<TriceratopsPreviewInstance>();

export function cleanupTriceratopsPreviews(): void {
  for (const prev of activeTriceratopsPreviews) {
    if (prev.animId) cancelAnimationFrame(prev.animId);
    if (prev.mixer) releaseTriceratopsModelInstance(prev.mixer);
    prev.renderer.dispose();
    prev.renderer.domElement?.remove();
  }
  activeTriceratopsPreviews.clear();
}

export function mountTriceratops3dPreview(containerEl: HTMLElement): void {
  if (!containerEl || !containerEl.isConnected) return;
  const width = Math.max(48, containerEl.clientWidth || 54);
  const height = Math.max(48, containerEl.clientHeight || 54);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  containerEl.innerHTML = '';
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);
  camera.position.set(0, 1.35, 2.95);
  camera.lookAt(0, 0.78, 0);

  const ambient = new THREE.AmbientLight(0xffe4c4, 1.45);
  scene.add(ambient);
  const dirLight = new THREE.DirectionalLight(0xffeedd, 2.4);
  dirLight.position.set(3, 5, 4);
  scene.add(dirLight);
  const rimLight = new THREE.DirectionalLight(0x88b4e6, 0.7);
  rimLight.position.set(-3, 2, -3);
  scene.add(rimLight);

  const instancePreview: TriceratopsPreviewInstance = {
    renderer,
    scene,
    mixer: null,
    animId: 0,
    container: containerEl
  };
  activeTriceratopsPreviews.add(instancePreview);

  const tpl = getCachedTriceratopsModelTemplate();
  if (tpl) {
    const instance = createTriceratopsModelInstance(tpl);
    instance.group.position.set(0, 0, 0);
    instance.group.rotation.y = Math.PI * 0.22;
    scene.add(instance.group);
    instancePreview.mixer = instance.mixer;

    let lastT = performance.now();
    const animate = () => {
      if (!containerEl.isConnected || !activeTriceratopsPreviews.has(instancePreview)) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;

      if (instance.mixer) {
        instance.mixer.update(dt);
      }
      instance.group.rotation.y += dt * 0.48;

      renderer.render(scene, camera);
      instancePreview.animId = requestAnimationFrame(animate);
    };
    instancePreview.animId = requestAnimationFrame(animate);
  } else {
    void loadTriceratopsModelTemplate().then((loadedTpl) => {
      if (loadedTpl && containerEl.isConnected && activeTriceratopsPreviews.has(instancePreview)) {
        mountTriceratops3dPreview(containerEl);
      }
    });
  }
}

export function initTriceratopsPreviews(): void {
  cleanupTriceratopsPreviews();
  setTimeout(() => {
    const boxes = document.querySelectorAll('.triceratops-preview-box[data-triceratops-preview="1"]');
    boxes.forEach((box) => {
      if (box instanceof HTMLElement) {
        mountTriceratops3dPreview(box);
      }
    });
  }, 35);
}

(window as any).mountTriceratops3dPreview = mountTriceratops3dPreview;
(window as any).cleanupTriceratopsPreviews = cleanupTriceratopsPreviews;
(window as any).initTriceratopsPreviews = initTriceratopsPreviews;


