import { labelUnderBar, pickTapped, placeActionBar, placeLabel } from './game/buildingActions';
import { isDrag } from './game/tapGuard';
import * as THREE from 'three';
import { releaseSceneTextures, texturesToUpload, uploadNext } from './services/gpuMemory';
import { guardView, roomEnvironment } from './services/contextGuard';
import { reportContext } from './services/clientDiag';
import { buildGrassTufts, createGroundTexture, type GroundSpot } from './villageGround';
import { createFireEffects } from './villageFire';
import { applyVillageOverride, mountVillageTestPanel, villageOverride, villageTestModeRequested } from './villageTestMode';
import {
  bonfireTierLoaded,
  cloneBonfireModel,
  cloneSiteModel,
  dropOtherSiteTiers,
  type SiteModelInstance,
  isSiteModelId,
  loadBonfireTier,
  loadSiteTier,
  siteTierLoaded,
  villageModelsEnabled,
  type SiteModelId
} from './villageModels';
import { VOLCANO, buildVillageScenery } from './villageScenery';
import { getSettlementSkinById, normalizeSettlementSkinId } from './shared/settlementSkins';
import { OBSIDIAN_MARK, loadObsidianTexture } from './obsidianAura';
import { createPaintedEffects, showPaintedColors, skinEffects } from './paintedEffects';
import { registerPerfRenderer } from './perfOverlay';
import { createCompanionFigure, type CompanionFigure } from './services/companionModels';
import type { CompanionId, CompanionSkin } from './shared/companionRules';
import { getBuildingEpicTierDisplayMeta } from './shared/i18nBuildingsAndUnits';

export type BuildingId =
  | 'bonfire'
  | 'lumber'
  | 'quarry'
  | 'hunter'
  | 'hut'
  | 'slinger'
  | 'clubman'
  | 'dinorider'
  | 'hero_cave'
  | 'workshop'
  | 'scout'
  | 'infirmary'
  | 'graveyard'
  | 'marketplace'
  | 'warehouse'
  | 'barricade'
  | 'stable'
  | 'tavern';

export interface BuildingSnapshot {
  id: BuildingId;
  shortName: string;
  name: string;
  level: number;
  isMain?: boolean;
  isHeroCave?: boolean;
  isBuilding: boolean;
  isResearching: boolean;
  isTraining: boolean;
  isHealing?: boolean;
  isVisible?: boolean;
  isLocked: boolean;
  requiredBonfireLevel?: number;
  unlockHint?: string;
  canUpgrade: boolean;
  metaText: string;
  metaClass: string;
  progressPct: number | null;
  workers: number;
  freeBoneReady?: boolean;
  hasMarketClaim?: boolean;
  fallenCount?: number;
  injuredCount?: number;
  volcanoInjuredCount?: number;
}

export interface VillageSnapshot {
  ember: number;
  overheat: boolean;
  autoFeedActive: boolean;
  weatherPhase: 'calm' | 'warning' | 'storm';
  weatherType: 'cold' | 'ash' | string;
  popTotal: number;
  activeSettlementSkin?: string;
  /** Der gewählte Begleiter steht in der Koppel des Stalls */
  guard?: { id: CompanionId; skin: CompanionSkin } | null;
  buildings: BuildingSnapshot[];
}

export interface Village3DAPI {
  init: (
    mountEl: HTMLElement,
    labelLayerEl: HTMLElement,
    callbacks: { onSelectBuilding: (id: BuildingId) => void }
  ) => void;
  syncState: (snapshot: VillageSnapshot) => void;
  setVisible: (visible: boolean) => void;
  centerOn: (id?: BuildingId) => void;
  /** Angetipptes Gebäude: federt kurz, die Knopfleiste `#bldgActions` bleibt an ihm (`null` = keines). */
  setSelected: (id: BuildingId | null) => void;
  resize: () => void;
  isDragging: () => boolean;
}

declare global {
  interface Window {
    Village3D?: Village3DAPI;
  }
}

interface BuildingLayout {
  x: number;
  z: number;
  radius: number;
  hitHeight: number;
  labelOffsetY: number;
  labelOffsetZ: number;
}

/** Dorfgröße: Plätze (und die Landschaft) rücken um diesen Faktor auseinander. */
const DORF_WEITE = 1.25;
/** Vergrößerung der Gebäude. Das Signalfeuer ist schon groß; der Südwall wächst mit der Dorfbreite. */
const gebaeudeGroesse = (id: string): number => (id === 'bonfire' ? 1 : id === 'barricade' ? DORF_WEITE : 1.3);

/** Plätze im Grundmaß; `radius` und `hitHeight` wachsen mit dem Gebäude (über dessen Maßstab). */
const BASE_LAYOUTS: Record<BuildingId, BuildingLayout> = {
  bonfire: { x: 0.0, z: 0.0, radius: 2.35, hitHeight: 3.4, labelOffsetY: 0.25, labelOffsetZ: 2.15 },
  hero_cave: { x: 0.0, z: -13.2, radius: 2.4, hitHeight: 3.2, labelOffsetY: 0.25, labelOffsetZ: 2.05 },
  quarry: { x: -6.8, z: -7.6, radius: 2.15, hitHeight: 2.6, labelOffsetY: 0.2, labelOffsetZ: 1.95 },
  hut: { x: 7.0, z: -7.2, radius: 2.35, hitHeight: 2.7, labelOffsetY: 0.2, labelOffsetZ: 2.1 },
  lumber: { x: -9.8, z: -1.2, radius: 2.1, hitHeight: 2.3, labelOffsetY: 0.2, labelOffsetZ: 1.85 },
  hunter: { x: 9.8, z: -1.2, radius: 2.1, hitHeight: 2.3, labelOffsetY: 0.2, labelOffsetZ: 1.85 },
  slinger: { x: -9.6, z: 5.8, radius: 2.15, hitHeight: 2.2, labelOffsetY: 0.2, labelOffsetZ: 1.95 },
  clubman: { x: 9.6, z: 5.8, radius: 2.2, hitHeight: 2.2, labelOffsetY: 0.2, labelOffsetZ: 1.95 },
  dinorider: { x: -6.8, z: 12.2, radius: 2.4, hitHeight: 2.4, labelOffsetY: 0.2, labelOffsetZ: 2.15 },
  scout: { x: 6.8, z: 12.0, radius: 1.95, hitHeight: 3.8, labelOffsetY: 0.2, labelOffsetZ: 1.85 },
  workshop: { x: 0.0, z: 12.6, radius: 2.05, hitHeight: 3.1, labelOffsetY: 0.2, labelOffsetZ: 1.85 },
  warehouse: { x: -14.4, z: -7.8, radius: 2.15, hitHeight: 2.7, labelOffsetY: 0.2, labelOffsetZ: 1.95 },
  marketplace: { x: 14.6, z: -7.0, radius: 2.15, hitHeight: 2.7, labelOffsetY: 0.2, labelOffsetZ: 1.95 },
  infirmary: { x: -14.2, z: 12.2, radius: 2.15, hitHeight: 2.5, labelOffsetY: 0.2, labelOffsetZ: 1.95 },
  graveyard: { x: 14.2, z: 12.0, radius: 2.15, hitHeight: 2.7, labelOffsetY: 0.2, labelOffsetZ: 1.95 },
  stable: { x: 15.0, z: 2.4, radius: 2.2, hitHeight: 2.6, labelOffsetY: 0.2, labelOffsetZ: 1.95 },
  tavern: { x: -15.0, z: 2.4, radius: 2.2, hitHeight: 2.7, labelOffsetY: 0.2, labelOffsetZ: 1.95 },
  barricade: { x: 0.0, z: 21.5, radius: 2.5, hitHeight: 2.9, labelOffsetY: 0.3, labelOffsetZ: 1.75 }
};

const BUILDING_IDS = Object.keys(BASE_LAYOUTS) as BuildingId[];

const BUILDING_LAYOUTS = Object.fromEntries(
  BUILDING_IDS.map((id) => {
    const l = BASE_LAYOUTS[id];
    const g = gebaeudeGroesse(id);
    return [id, { ...l, x: l.x * DORF_WEITE, z: l.z * DORF_WEITE, labelOffsetY: l.labelOffsetY * g, labelOffsetZ: l.labelOffsetZ * g }];
  })
) as Record<BuildingId, BuildingLayout>;

// Pre-allocated scratch math objects (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _dummy = new THREE.Object3D();

// Fixed isometric viewing direction (strictly locked — never orbits/rotates)
// Gemalter Siedlungsskin im Dorf; HIER ANPASSEN
const PAINTED_VILLAGE_HEIGHT = 10; // Bildhöhe in der Szene (Breite rund 11)
const PAINTED_GROUND_Y = 1030; // Bildzeile der Vorlage in der Mitte der Grundfläche
const PAINTED_VILLAGE_LIFT = 4.5; // so weit rückt das Bild zur Kamera
const FIXED_CAM_DIR = new THREE.Vector3(0.0, 1.08, 0.94).normalize();
const PAN_BOUNDS = { minX: -15.5 * DORF_WEITE, maxX: 15.5 * DORF_WEITE, minZ: -14.5 * DORF_WEITE, maxZ: 22 * DORF_WEITE };
const ZOOM_BOUNDS = { min: 15.0, max: 50.0 };

interface BuildingRig {
  id: BuildingId;
  root: THREE.Group;
  builtGroup: THREE.Group;
  unbuiltGroup: THREE.Group;
  scaffoldGroup: THREE.Group;
  epicTiers: THREE.Group[];
  currentEpicTier: number;
  evolvePop: number;
  /** Kurzes Federn beim Antippen (1 → 0) */
  tapPop: number;
  builtUpdate: (t: number, dt: number, snap: BuildingSnapshot | undefined, globalSnap: VillageSnapshot) => void;
  epicUpdate: (t: number, activeTier: number) => void;
  hitMesh: THREE.Mesh;
  labelAnchor: THREE.Vector3;
  baseScale: number;
  hoverAmount: number;
  animate: (t: number, dt: number, snap: BuildingSnapshot | undefined, globalSnap: VillageSnapshot) => void;
}

interface VillagerAgent {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  from: THREE.Vector2;
  to: THREE.Vector2;
  progress: number;
  speed: number;
  dir: 1 | -1;
  phase: number;
}

interface EmberMote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
}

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

function createThatchTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9b6e42';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 480; i++) {
    const x = (i * 37) % 256;
    const y = (i * 71) % 256;
    ctx.strokeStyle = i % 3 === 0 ? '#b78552' : i % 3 === 1 ? '#7c532e' : '#c69963';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 5) - 2) * 3, y + 26);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

function createWoodTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6c492f';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(35, 20, 10, 0.35)' : 'rgba(145, 100, 62, 0.18)';
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createRockTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#47403c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 360; i++) {
    const x = (i * 53) % 256;
    const y = (i * 89) % 256;
    const r = 4 + (i % 14);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(26, 22, 20, 0.32)' : 'rgba(105, 96, 90, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(6, 4, 3, 0.62)');
  g.addColorStop(0.55, 'rgba(6, 4, 3, 0.30)');
  g.addColorStop(1, 'rgba(6, 4, 3, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createTargetTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e7dec8';
  ctx.fillRect(0, 0, 128, 128);
  const rings: [number, string][] = [
    [58, '#b91c1c'],
    [42, '#f5efe6'],
    [27, '#b91c1c'],
    [13, '#f59e0b']
  ];
  for (const [r, col] of rings) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(64, 64, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createTipiTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cbb694';
  ctx.fillRect(0, 0, 256, 256);
  // Decorative tribal bands
  ctx.fillStyle = '#8b361a';
  ctx.fillRect(0, 162, 256, 22);
  ctx.fillStyle = '#3a2b22';
  ctx.fillRect(0, 186, 256, 8);
  ctx.fillStyle = '#d97706';
  for (let x = 8; x < 256; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 160);
    ctx.lineTo(x + 10, 140);
    ctx.lineTo(x + 20, 160);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

interface SharedMaterials {
  basalt: THREE.MeshStandardMaterial;
  basaltDark: THREE.MeshStandardMaterial;
  stoneLight: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  thatch: THREE.MeshStandardMaterial;
  hide: THREE.MeshStandardMaterial;
  tipi: THREE.MeshStandardMaterial;
  bone: THREE.MeshStandardMaterial;
  lava: THREE.MeshStandardMaterial;
  flameOuter: THREE.MeshStandardMaterial;
  flameInner: THREE.MeshStandardMaterial;
  amberGlow: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  target: THREE.MeshStandardMaterial;
  dinoGreen: THREE.MeshStandardMaterial;
  dinoTeal: THREE.MeshStandardMaterial;
  clothRed: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  tunicA: THREE.MeshStandardMaterial;
  tunicB: THREE.MeshStandardMaterial;
  shadowDisc: THREE.MeshBasicMaterial;
  dirtPad: THREE.MeshStandardMaterial;
  smoke: THREE.MeshStandardMaterial;
  runeGlow: THREE.MeshStandardMaterial;
  paleHide: THREE.MeshStandardMaterial;
  herbGlow: THREE.MeshStandardMaterial;
  spiritGlow: THREE.MeshStandardMaterial;
  awningGold: THREE.MeshStandardMaterial;
  clayPot: THREE.MeshStandardMaterial;
  mossStone: THREE.MeshStandardMaterial;
  hitMat: THREE.MeshBasicMaterial;
}

function createSharedMaterials(maxAniso: number): SharedMaterials {
  const rockTex = createRockTexture(maxAniso);
  const woodTex = createWoodTexture(maxAniso);
  const thatchTex = createThatchTexture(maxAniso);
  const targetTex = createTargetTexture(maxAniso);
  const tipiTex = createTipiTexture(maxAniso);
  const shadowTex = createShadowTexture();

  return {
    basalt: new THREE.MeshStandardMaterial({ map: rockTex, color: 0x625852, roughness: 0.9, metalness: 0.05 }),
    basaltDark: new THREE.MeshStandardMaterial({ map: rockTex, color: 0x3a332f, roughness: 0.92, metalness: 0.08 }),
    stoneLight: new THREE.MeshStandardMaterial({ map: rockTex, color: 0x857a71, roughness: 0.86, metalness: 0.04 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTex, color: 0x8b603d, roughness: 0.84, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: woodTex, color: 0x573a24, roughness: 0.88, metalness: 0.02 }),
    thatch: new THREE.MeshStandardMaterial({ map: thatchTex, color: 0xc89a64, roughness: 0.94, metalness: 0.0 }),
    hide: new THREE.MeshStandardMaterial({ color: 0xb7966e, roughness: 0.88, metalness: 0.0 }),
    tipi: new THREE.MeshStandardMaterial({ map: tipiTex, color: 0xead8be, roughness: 0.85, metalness: 0.0 }),
    bone: new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.56, metalness: 0.04 }),
    lava: new THREE.MeshStandardMaterial({
      color: 0xff5a12,
      emissive: 0xff4d0a,
      emissiveIntensity: 2.1,
      roughness: 0.32,
      metalness: 0.1
    }),
    flameOuter: new THREE.MeshStandardMaterial({
      color: 0xff6b1a,
      emissive: 0xf97316,
      emissiveIntensity: 2.4,
      roughness: 0.25,
      transparent: true,
      opacity: 0.92
    }),
    flameInner: new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 2.8,
      roughness: 0.2
    }),
    amberGlow: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.9,
      roughness: 0.22,
      metalness: 0.35
    }),
    bronze: new THREE.MeshStandardMaterial({ color: 0xa47144, roughness: 0.38, metalness: 0.65 }),
    target: new THREE.MeshStandardMaterial({ map: targetTex, roughness: 0.78, metalness: 0.02 }),
    dinoGreen: new THREE.MeshStandardMaterial({ color: 0x7c8a48, roughness: 0.68, metalness: 0.04 }),
    dinoTeal: new THREE.MeshStandardMaterial({ color: 0x567a6e, roughness: 0.64, metalness: 0.06 }),
    clothRed: new THREE.MeshStandardMaterial({ color: 0xb93c23, roughness: 0.85, side: THREE.DoubleSide }),
    skin: new THREE.MeshStandardMaterial({ color: 0xc9936b, roughness: 0.78 }),
    tunicA: new THREE.MeshStandardMaterial({ color: 0x7c4a2b, roughness: 0.88 }),
    tunicB: new THREE.MeshStandardMaterial({ color: 0x55473c, roughness: 0.88 }),
    shadowDisc: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    }),
    dirtPad: new THREE.MeshStandardMaterial({ color: 0x544132, roughness: 0.94, metalness: 0.0 }),
    smoke: new THREE.MeshStandardMaterial({
      color: 0xc7c0b8,
      roughness: 1.0,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    }),
    runeGlow: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.25,
      metalness: 0.35
    }),
    paleHide: new THREE.MeshStandardMaterial({ color: 0xe6dbc6, roughness: 0.88, metalness: 0.0 }),
    herbGlow: new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 1.6,
      roughness: 0.28,
      metalness: 0.1
    }),
    spiritGlow: new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.9,
      roughness: 0.2,
      metalness: 0.2,
      transparent: true,
      opacity: 0.92
    }),
    awningGold: new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide }),
    clayPot: new THREE.MeshStandardMaterial({ color: 0xa65a3a, roughness: 0.76, metalness: 0.04 }),
    mossStone: new THREE.MeshStandardMaterial({ map: rockTex, color: 0x4f5c50, roughness: 0.92, metalness: 0.04 }),
    hitMat: new THREE.MeshBasicMaterial({ visible: false })
  };
}

function addContactShadow(parent: THREE.Object3D, radius: number, mats: SharedMaterials): THREE.Mesh {
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.1, radius * 2.1), mats.shadowDisc);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.025;
  parent.add(disc);
  return disc;
}

function addTerracePad(
  parent: THREE.Object3D,
  w: number,
  d: number,
  mats: SharedMaterials,
  beveledStone = true
): void {
  const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), mats.dirtPad);
  pad.position.y = 0.08;
  pad.receiveShadow = true;
  parent.add(pad);

  if (beveledStone) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.12, d + 0.22), mats.basalt);
    rim.position.y = 0.06;
    rim.receiveShadow = true;
    parent.add(rim);
  }
}

function createTribalFigure(
  mats: SharedMaterials,
  tunicMat: THREE.Material,
  withClub = false
): { group: THREE.Group; armR: THREE.Group; leftLeg: THREE.Mesh; rightLeg: THREE.Mesh } {
  const group = new THREE.Group();
  const legGeo = new THREE.CylinderGeometry(0.06, 0.055, 0.28, 6);
  const leftLeg = new THREE.Mesh(legGeo, mats.skin);
  leftLeg.position.set(-0.08, 0.14, 0);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, mats.skin);
  rightLeg.position.set(0.08, 0.14, 0);
  group.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.38, 7), tunicMat);
  torso.position.y = 0.44;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), mats.skin);
  head.position.y = 0.73;
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.138, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), mats.woodDark);
  hair.position.set(0, 0.75, -0.01);
  group.add(hair);

  const armR = new THREE.Group();
  armR.position.set(0.19, 0.56, 0);
  const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.28, 6), mats.skin);
  armMesh.position.y = -0.1;
  armR.add(armMesh);

  if (withClub) {
    const club = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.032, 0.48, 6), mats.wood);
    club.position.set(0, -0.24, 0.16);
    club.rotation.x = Math.PI * 0.42;
    club.castShadow = true;
    armR.add(club);
  }
  group.add(armR);

  return { group, armR, leftLeg, rightLeg };
}

function createUnbuiltPlot(radius: number, mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  addTerracePad(g, radius * 1.45, radius * 1.35, mats, true);

  // Corner wooden construction stakes
  const halfX = radius * 0.62;
  const halfZ = radius * 0.56;
  const stakeGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.7, 6);
  const corners: [number, number][] = [
    [-halfX, -halfZ],
    [halfX, -halfZ],
    [halfX, halfZ],
    [-halfX, halfZ]
  ];
  for (const [cx, cz] of corners) {
    const stake = new THREE.Mesh(stakeGeo, mats.wood);
    stake.position.set(cx, 0.45, cz);
    stake.castShadow = true;
    g.add(stake);
  }

  // Scattered foundation stones
  for (let i = 0; i < 4; i++) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + (i % 2) * 0.1, 0), mats.basalt);
    rock.position.set(Math.cos(i * 1.7) * 0.6, 0.24, Math.sin(i * 1.7) * 0.5);
    rock.scale.set(1.2, 0.7, 1.0);
    rock.castShadow = true;
    g.add(rock);
  }

  return g;
}

function createScaffoldOverlay(radius: number, mats: SharedMaterials): {
  group: THREE.Group;
  hammerPivot: THREE.Group;
} {
  const group = new THREE.Group();
  const half = radius * 0.82;
  const poleGeo = new THREE.CylinderGeometry(0.055, 0.065, 2.2, 6);
  const beamGeo = new THREE.BoxGeometry(half * 2.05, 0.09, 0.1);

  const posts: [number, number][] = [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half]
  ];
  for (const [px, pz] of posts) {
    const p = new THREE.Mesh(poleGeo, mats.wood);
    p.position.set(px, 1.1, pz);
    p.castShadow = true;
    group.add(p);
  }

  // Cross rails on front and sides
  for (const y of [0.95, 1.75]) {
    const bFront = new THREE.Mesh(beamGeo, mats.woodDark);
    bFront.position.set(0, y, half);
    group.add(bFront);
    const bRight = new THREE.Mesh(beamGeo, mats.woodDark);
    bRight.position.set(half, y, 0);
    bRight.rotation.y = Math.PI / 2;
    group.add(bRight);
  }

  // Animated wooden mallet hammering at the front corner
  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(half * 0.65, 1.55, half + 0.15);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 6), mats.wood);
  handle.position.y = 0.25;
  hammerPivot.add(handle);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.18), mats.stoneLight);
  head.position.y = 0.56;
  hammerPivot.add(head);
  group.add(hammerPivot);

  group.visible = false;
  return { group, hammerPivot };
}

/**
 * Creates a distinct material palette for each 5-level Epic Evolution Tier (Tiers 0..5)
 * so that swapping a building's 3D model at Level 5, 10, 15, 20, 25 visibly transforms
 * its walls, roofs, timber, stonework, and glowing accents into a more epic variant.
 */
function createTierMaterialVariant(base: SharedMaterials, epicTier: number): SharedMaterials {
  if (epicTier <= 0) return base;

  const cloneMat = (
    m: THREE.MeshStandardMaterial,
    opts: {
      color?: number;
      roughness?: number;
      metalness?: number;
      emissive?: number;
      emissiveIntensity?: number;
    }
  ): THREE.MeshStandardMaterial => {
    const c = m.clone();
    if (opts.color !== undefined) c.color.setHex(opts.color);
    if (opts.roughness !== undefined) c.roughness = opts.roughness;
    if (opts.metalness !== undefined) c.metalness = opts.metalness;
    if (opts.emissive !== undefined) c.emissive.setHex(opts.emissive);
    if (opts.emissiveIntensity !== undefined) c.emissiveIntensity = opts.emissiveIntensity;
    return c;
  };

  if (epicTier === 1) {
    // Tier 1 (Level 5–9): Bronze-Ausbau — Burnished bronze roofs, dark ironwood & dressed basalt
    return {
      ...base,
      wood: cloneMat(base.wood, { color: 0x6e472b, roughness: 0.72, metalness: 0.12 }),
      woodDark: cloneMat(base.woodDark, { color: 0x422918, roughness: 0.74, metalness: 0.15 }),
      thatch: cloneMat(base.thatch, { color: 0xb87b3e, roughness: 0.46, metalness: 0.52 }),
      hide: cloneMat(base.hide, { color: 0xa67042, roughness: 0.52, metalness: 0.35 }),
      tipi: cloneMat(base.tipi, { color: 0xd9a76a, roughness: 0.58, metalness: 0.25 }),
      basalt: cloneMat(base.basalt, { color: 0x544b46, roughness: 0.78, metalness: 0.18 }),
      dirtPad: cloneMat(base.dirtPad, { color: 0x46382e, roughness: 0.86, metalness: 0.08 })
    };
  }

  if (epicTier === 2) {
    // Tier 2 (Level 10–14): Obsidian-Bastion — Dark volcanic obsidian walls & crimson-bronze armor roofs
    return {
      ...base,
      wood: cloneMat(base.wood, { color: 0x35292e, roughness: 0.54, metalness: 0.32 }),
      woodDark: cloneMat(base.woodDark, { color: 0x221a1f, roughness: 0.48, metalness: 0.38 }),
      thatch: cloneMat(base.thatch, {
        color: 0xa84324,
        roughness: 0.38,
        metalness: 0.58,
        emissive: 0x3b0d04,
        emissiveIntensity: 0.35
      }),
      hide: cloneMat(base.hide, { color: 0x8f3922, roughness: 0.44, metalness: 0.42 }),
      tipi: cloneMat(base.tipi, { color: 0xb85d38, roughness: 0.48, metalness: 0.35 }),
      basalt: cloneMat(base.basalt, { color: 0x2c2429, roughness: 0.56, metalness: 0.34 }),
      basaltDark: cloneMat(base.basaltDark, { color: 0x1a151a, roughness: 0.46, metalness: 0.44 }),
      dirtPad: cloneMat(base.dirtPad, { color: 0x2d2426, roughness: 0.75, metalness: 0.2 })
    };
  }

  if (epicTier === 3) {
    // Tier 3 (Level 15–19): Glutrunen-Heiligtum — Gleaming golden-bronze roofs & ember-veined obsidian
    return {
      ...base,
      wood: cloneMat(base.wood, { color: 0x2b2128, roughness: 0.44, metalness: 0.45 }),
      woodDark: cloneMat(base.woodDark, { color: 0x1c151a, roughness: 0.38, metalness: 0.52 }),
      thatch: cloneMat(base.thatch, {
        color: 0xd99b2e,
        roughness: 0.3,
        metalness: 0.72,
        emissive: 0x78350f,
        emissiveIntensity: 0.42
      }),
      hide: cloneMat(base.hide, {
        color: 0xc88a28,
        roughness: 0.34,
        metalness: 0.65,
        emissive: 0x451a03,
        emissiveIntensity: 0.3
      }),
      tipi: cloneMat(base.tipi, { color: 0xe6b44c, roughness: 0.35, metalness: 0.62 }),
      basalt: cloneMat(base.basalt, { color: 0x241d24, roughness: 0.46, metalness: 0.45 }),
      basaltDark: cloneMat(base.basaltDark, {
        color: 0x171219,
        roughness: 0.38,
        metalness: 0.55,
        emissive: 0x3b1506,
        emissiveIntensity: 0.25
      }),
      dirtPad: cloneMat(base.dirtPad, { color: 0x231b1f, roughness: 0.68, metalness: 0.28 })
    };
  }

  if (epicTier === 4) {
    // Tier 4 (Level 20–24): Erhabenes Ahnen-Monument — Sovereign royal gold & azure-obsidian marble
    return {
      ...base,
      wood: cloneMat(base.wood, { color: 0x1e2636, roughness: 0.36, metalness: 0.58 }),
      woodDark: cloneMat(base.woodDark, { color: 0x131924, roughness: 0.32, metalness: 0.64 }),
      thatch: cloneMat(base.thatch, {
        color: 0xf5b82e,
        roughness: 0.24,
        metalness: 0.82,
        emissive: 0x92400e,
        emissiveIntensity: 0.5
      }),
      hide: cloneMat(base.hide, {
        color: 0xe0a82e,
        roughness: 0.28,
        metalness: 0.76,
        emissive: 0x78350f,
        emissiveIntensity: 0.4
      }),
      tipi: cloneMat(base.tipi, {
        color: 0xfcd34d,
        roughness: 0.26,
        metalness: 0.78,
        emissive: 0x78350f,
        emissiveIntensity: 0.35
      }),
      basalt: cloneMat(base.basalt, { color: 0x1d2533, roughness: 0.38, metalness: 0.56 }),
      basaltDark: cloneMat(base.basaltDark, {
        color: 0x111722,
        roughness: 0.32,
        metalness: 0.66,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.32
      }),
      stoneLight: cloneMat(base.stoneLight, { color: 0xd8e2ec, roughness: 0.42, metalness: 0.35 }),
      dirtPad: cloneMat(base.dirtPad, { color: 0x18202c, roughness: 0.55, metalness: 0.4 })
    };
  }

  // Tier 5 (Level 25–30): Mythische Titanen-Zitadelle — Crimson-gold Titan armor & magma-infused obsidian
  return {
    ...base,
    wood: cloneMat(base.wood, {
      color: 0x231419,
      roughness: 0.28,
      metalness: 0.68,
      emissive: 0x4c0519,
      emissiveIntensity: 0.35
    }),
    woodDark: cloneMat(base.woodDark, {
      color: 0x160c10,
      roughness: 0.25,
      metalness: 0.74,
      emissive: 0x3b0712,
      emissiveIntensity: 0.3
    }),
    thatch: cloneMat(base.thatch, {
      color: 0xffbe2e,
      roughness: 0.18,
      metalness: 0.88,
      emissive: 0xb45309,
      emissiveIntensity: 0.65
    }),
    hide: cloneMat(base.hide, {
      color: 0xf59e0b,
      roughness: 0.22,
      metalness: 0.84,
      emissive: 0x9a3412,
      emissiveIntensity: 0.55
    }),
    tipi: cloneMat(base.tipi, {
      color: 0xfde047,
      roughness: 0.2,
      metalness: 0.85,
      emissive: 0xb45309,
      emissiveIntensity: 0.5
    }),
    basalt: cloneMat(base.basalt, {
      color: 0x1f1318,
      roughness: 0.32,
      metalness: 0.65,
      emissive: 0x450a0a,
      emissiveIntensity: 0.35
    }),
    basaltDark: cloneMat(base.basaltDark, {
      color: 0x130b0e,
      roughness: 0.26,
      metalness: 0.75,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.42
    }),
    stoneLight: cloneMat(base.stoneLight, {
      color: 0xfef3c7,
      roughness: 0.28,
      metalness: 0.72,
      emissive: 0x78350f,
      emissiveIntensity: 0.3
    }),
    dirtPad: cloneMat(base.dirtPad, { color: 0x1a1014, roughness: 0.46, metalness: 0.52 })
  };
}

/**
 * Builds 5 cumulative Epic Upgrade visual tiers AND central architectural superstructures for any village building (unlocked at Lv. 5, 10, 15, 20, 25).
 * Tier 1 (Lv 5+):  Bronze-Ausbau — Stepped bronze-trimmed podium, 4 corner bronze-capped basalt bollards, roof crestspire & tribal war banner.
 * Tier 2 (Lv 10+): Obsidian-Bastion — Obsidian central dorsal keep ridge, 4 angled dark obsidian buttress monoliths, glowing ground rune ring & front flame braziers.
 * Tier 3 (Lv 15+): Glutrunen-Heiligtum — Elevated Second-Tier Sovereign Sanctum Dome on the building core, 4 corner obsidian spire pylons with levitating glowing crystals & bronze-stone arch portal.
 * Tier 4 (Lv 20+): Ahnen-Monument — Towering Ahnen-Citadel central keep spire + twin flanking watchtowers, sovereign golden-bronze halo ring with 4 orbiting rune crystals & royal banners.
 * Tier 5 (Lv 25+): Titanen-Zitadelle — Colossal Mythic Titan Citadel bastion wings, stepped magma-channeled outer moat, levitating apex titan crystal obelisk & counter-rotating golden rings.
 */
function buildEpicUpgradeRig(
  id: BuildingId,
  lay: BuildingLayout,
  mats: SharedMaterials
): {
  tiers: THREE.Group[];
  update: (t: number, activeTier: number) => void;
} {
  const r = lay.radius * 0.84;
  const hTop = Math.max(2.1, lay.hitHeight * 0.85);
  const isMystic = id === 'hero_cave' || id === 'graveyard' || id === 'infirmary';
  const isMilitary = id === 'slinger' || id === 'clubman' || id === 'dinorider' || id === 'scout';
  const isBonfire = id === 'bonfire';
  const crystalMat = isMystic ? mats.spiritGlow : isMilitary ? mats.lava : mats.amberGlow;

  // --- TIER 1 (Stufe 5–9): Bronze-Ausbau ---
  const t1 = new THREE.Group();
  t1.visible = false;
  const t1Ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.88, 0.055, 6, 12), mats.bronze);
  t1Ring.rotation.x = Math.PI / 2;
  t1Ring.position.y = 0.16;
  t1.add(t1Ring);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const px = Math.cos(a) * (r * 0.84);
    const pz = Math.sin(a) * (r * 0.84);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.68, 6), mats.basaltDark);
    post.position.set(px, 0.34, pz);
    post.castShadow = true;
    t1.add(post);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.14, 6), mats.bronze);
    cap.position.set(px, 0.72, pz);
    t1.add(cap);
  }

  // Tier 1 Tribal Banner Pole
  const bannerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 1.85, 6), mats.woodDark);
  bannerPole.position.set(r * 0.74, 0.95, r * 0.56);
  bannerPole.castShadow = true;
  t1.add(bannerPole);
  const bannerFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), mats.bronze);
  bannerFinial.position.set(r * 0.74, 1.92, r * 0.56);
  t1.add(bannerFinial);
  const bannerCloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.52, 0.03),
    isMilitary ? mats.clothRed : mats.awningGold
  );
  bannerCloth.position.set(r * 0.74 + 0.22, 1.54, r * 0.56);
  t1.add(bannerCloth);

  // --- TIER 2 (Stufe 10–14): Obsidian-Bastion ---
  const t2 = new THREE.Group();
  t2.visible = false;
  const t2RuneRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.94, 0.045, 6, 16), mats.runeGlow);
  t2RuneRing.rotation.x = Math.PI / 2;
  t2RuneRing.position.y = 0.19;
  t2.add(t2RuneRing);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const bx = Math.cos(a) * (r * 0.92);
    const bz = Math.sin(a) * (r * 0.92);
    const monolith = new THREE.Mesh(new THREE.ConeGeometry(0.19, 1.15, 5), mats.basaltDark);
    monolith.position.set(bx, 0.58, bz);
    monolith.rotation.y = -a;
    monolith.castShadow = true;
    t2.add(monolith);

    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72, 0.22), crystalMat);
    vein.position.set(bx * 0.96, 0.52, bz * 0.96);
    vein.rotation.y = -a;
    t2.add(vein);
  }

  const t2Flames: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const fx = side * (r * 0.56);
    const fz = r * 0.84;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.88, 6), mats.basalt);
    stand.position.set(fx, 0.44, fz);
    t2.add(stand);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.1, 0.18, 6), mats.bronze);
    bowl.position.set(fx, 0.92, fz);
    t2.add(bowl);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 5), mats.flameOuter);
    flame.position.set(fx, 1.16, fz);
    t2.add(flame);
    t2Flames.push(flame);
  }

  // --- TIER 3 (Stufe 15–19): Glutrunen-Heiligtum ---
  const t3 = new THREE.Group();
  t3.visible = false;
  const t3Crystals: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const px = Math.cos(a) * (r * 0.95);
    const pz = Math.sin(a) * (r * 0.95);
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.48, 6), mats.basaltDark);
    pylon.position.set(px, 0.74, pz);
    pylon.castShadow = true;
    t3.add(pylon);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 5, 8), mats.bronze);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(px, 1.42, pz);
    t3.add(collar);

    const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), crystalMat);
    crys.position.set(px, 1.76, pz);
    crys.scale.set(0.85, 1.35, 0.85);
    t3.add(crys);
    t3Crystals.push(crys);
  }

  // Front ceremonial bronze-crowned arch
  const archW = r * 0.76;
  const archZ = r * 0.88;
  for (const s of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 0.16), mats.basaltDark);
    col.position.set(s * archW * 0.5, 0.72, archZ);
    t3.add(col);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(archW + 0.34, 0.16, 0.22), mats.bronze);
  lintel.position.set(0, 1.48, archZ);
  t3.add(lintel);
  const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), crystalMat);
  keystone.position.set(0, 1.62, archZ);
  t3.add(keystone);

  // --- TIER 4 (Stufe 20–24): Erhabenes Ahnen-Monument ---
  const t4 = new THREE.Group();
  t4.visible = false;
  const t4OrbitGroup = new THREE.Group();
  t4OrbitGroup.position.y = hTop + 0.35;
  t4.add(t4OrbitGroup);

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.56, 0.045, 6, 18), mats.bronze);
  haloRing.rotation.x = Math.PI / 2;
  t4OrbitGroup.add(haloRing);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), mats.runeGlow);
    orb.position.set(Math.cos(a) * (r * 0.56), 0.08, Math.sin(a) * (r * 0.56));
    orb.scale.set(0.85, 1.3, 0.85);
    t4OrbitGroup.add(orb);
  }

  // Twin sovereign golden banners at entrance
  for (const s of [-1, 1]) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.05, 6), mats.bronze);
    sp.position.set(s * (archW * 0.5 + 0.24), 1.02, archZ);
    t4.add(sp);
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.68, 0.03), mats.clothRed);
    sb.position.set(s * (archW * 0.5 + 0.24), 1.45, archZ + 0.06);
    t4.add(sb);
  }

  // --- TIER 5 (Stufe 25–30): Mythische Titanen-Zitadelle ---
  const t5 = new THREE.Group();
  t5.visible = false;
  const t5LavaMoat = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, 0.065, 6, 20), mats.lava);
  t5LavaMoat.rotation.x = Math.PI / 2;
  t5LavaMoat.position.y = 0.14;
  t5.add(t5LavaMoat);

  // 4 radiating magma veins on the ground pad
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const channel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, r * 0.55), mats.lava);
    channel.position.set(Math.sin(a) * (r * 0.72), 0.15, Math.cos(a) * (r * 0.72));
    channel.rotation.y = a;
    t5.add(channel);
  }

  // Levitating Titan Apex Obelisk Crown above the building
  const t5CrownGroup = new THREE.Group();
  t5CrownGroup.position.y = hTop + 0.78;
  t5.add(t5CrownGroup);

  const apexCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mats.flameInner);
  apexCrystal.scale.set(0.85, 1.55, 0.85);
  t5CrownGroup.add(apexCrystal);

  const outerCrownRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 6, 16), mats.amberGlow);
  outerCrownRing.rotation.x = Math.PI * 0.35;
  t5CrownGroup.add(outerCrownRing);

  const innerCrownRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.032, 6, 14), mats.bronze);
  innerCrownRing.rotation.y = Math.PI * 0.25;
  t5CrownGroup.add(innerCrownRing);

  // Tier 1 Central Architectural Superstructure: Stepped octagonal basalt podium + bronze roof finial spire
  const t1Podium = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.94, 0.22, 8), mats.basaltDark);
  t1Podium.position.y = 0.11;
  t1Podium.receiveShadow = true;
  t1.add(t1Podium);
  if (!isBonfire) {
    const t1RoofSpire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 6), mats.bronze);
    t1RoofSpire.position.set(0, hTop * 0.72, 0);
    t1RoofSpire.castShadow = true;
    t1.add(t1RoofSpire);
  }

  // Tier 2 Central Architectural Superstructure: Obsidian dorsal keep buttresses on building core
  if (!isBonfire) {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.22, hTop * 0.65, 0.36), mats.basaltDark);
      rib.position.set(Math.sin(a) * (r * 0.42), hTop * 0.35, Math.cos(a) * (r * 0.42));
      rib.rotation.y = a;
      rib.castShadow = true;
      t2.add(rib);
    }
  }

  // Tier 3 Central Architectural Superstructure: Second-Tier Sovereign Sanctum Dome & Bronze Crown
  if (!isBonfire) {
    const sanctumDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.36, r * 0.44, hTop * 0.45, 8),
      mats.basaltDark
    );
    sanctumDrum.position.y = hTop * 0.64;
    sanctumDrum.castShadow = true;
    t3.add(sanctumDrum);

    const sanctumDome = new THREE.Mesh(new THREE.ConeGeometry(r * 0.46, hTop * 0.42, 8), mats.bronze);
    sanctumDome.position.y = hTop * 0.96;
    sanctumDome.castShadow = true;
    t3.add(sanctumDome);
  }

  // Tier 4 Central Architectural Superstructure: Twin Flanking Ahnen-Watchtowers on the building
  for (const side of [-1, 1]) {
    const tx = side * (r * 0.64);
    const tz = -r * 0.32;
    const towerShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.31, hTop * 0.92, 6),
      mats.basaltDark
    );
    towerShaft.position.set(tx, hTop * 0.46, tz);
    towerShaft.castShadow = true;
    t4.add(towerShaft);

    const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.56, 6), mats.bronze);
    towerRoof.position.set(tx, hTop * 0.92 + 0.24, tz);
    towerRoof.castShadow = true;
    t4.add(towerRoof);

    const towerRune = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 5, 10), crystalMat);
    towerRune.rotation.x = Math.PI / 2;
    towerRune.position.set(tx, hTop * 0.74, tz);
    t4.add(towerRune);
  }

  // Tier 5 Central Architectural Superstructure: 4 Corner Blazing Titan Bastion Towers & Citadel Crown
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const bx = Math.cos(a) * (r * 0.78);
    const bz = Math.sin(a) * (r * 0.78);
    const bastion = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, hTop * 0.78, 6), mats.basaltDark);
    bastion.position.set(bx, hTop * 0.39, bz);
    bastion.castShadow = true;
    t5.add(bastion);

    const goldCollar = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.04, 5, 10), mats.bronze);
    goldCollar.rotation.x = Math.PI / 2;
    goldCollar.position.set(bx, hTop * 0.75, bz);
    t5.add(goldCollar);

    const titanFlame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 6), mats.flameInner);
    titanFlame.position.set(bx, hTop * 0.78 + 0.24, bz);
    t5.add(titanFlame);
  }

  return {
    tiers: [t1, t2, t3, t4, t5],
    update: (t, activeTier) => {
      if (activeTier >= 2) {
        for (let i = 0; i < t2Flames.length; i++) {
          const f = 0.84 + Math.sin(t * 10.5 + i * 2.1) * 0.18;
          t2Flames[i].scale.set(1, f, 1);
        }
      }
      if (activeTier >= 3) {
        for (let i = 0; i < t3Crystals.length; i++) {
          const c = t3Crystals[i];
          c.rotation.y = t * 1.4 + i * 1.57;
          c.position.y = 1.76 + Math.sin(t * 2.6 + i * 1.3) * 0.08;
        }
      }
      if (activeTier >= 4) {
        t4OrbitGroup.rotation.y = t * 0.85;
        t4OrbitGroup.position.y = hTop + 0.35 + Math.sin(t * 2.1) * 0.07;
      }
      if (activeTier >= 5) {
        t5CrownGroup.position.y = hTop + 0.78 + Math.sin(t * 2.8) * 0.1;
        apexCrystal.rotation.y = -t * 1.8;
        outerCrownRing.rotation.z = t * 1.3;
        innerCrownRing.rotation.x = -t * 1.6;
      }
    }
  };
}

function buildBonfire(mats: SharedMaterials, epicTier: number): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  // Ist das 3D-Modell geladen, ersetzt es Sockel, Stufen, Herd, Schale und Fackeln aus Formen (Notlauf)
  const modelInst = cloneBonfireModel(epicTier);
  const model = modelInst ? modelInst.object : null;
  if (model) group.add(model);
  const fk = modelInst ? modelInst.flameScale : 1; // Flammengröße (beim Modell angepasst)

  // Wide octagonal volcanic plinth
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.55, 0.34, 8), mats.basalt);
  base.position.y = 0.17;
  base.receiveShadow = true;
  base.castShadow = true;
  if (!model) group.add(base);

  // Carved stone steps on 4 sides
  for (let i = 0; i < (model ? 0 : 4); i++) {
    const a = (i * Math.PI) / 2;
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 0.62), mats.stoneLight);
    step.position.set(Math.sin(a) * 2.15, 0.13, Math.cos(a) * 2.15);
    step.rotation.y = a;
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }

  // Central jagged volcanic hearth cone
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.68, 1.75, 7), mats.basaltDark);
  cone.position.y = 1.12;
  cone.castShadow = true;
  cone.receiveShadow = true;
  if (!model) group.add(cone);

  // Glowing furnace arches on 4 sides + magma veins
  const magmaParts: THREE.Mesh[] = [];
  for (let i = 0; i < (model ? 0 : 4); i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.45), mats.lava);
    arch.position.set(Math.sin(a) * 1.15, 0.72, Math.cos(a) * 1.15);
    arch.rotation.y = a;
    group.add(arch);
    magmaParts.push(arch);
  }

  // Crater lava bowl
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.65, 0.22, 8), mats.lava);
  bowl.position.y = 1.92;
  if (!model) group.add(bowl);

  // Multi-layered animated 3D flames
  const flameGroup = new THREE.Group();
  flameGroup.position.y = modelInst ? modelInst.bowlY : 2.02;
  if (modelInst) flameGroup.position.set(modelInst.bowlX, modelInst.bowlY, modelInst.bowlZ);
  group.add(flameGroup);

  // Beim Modell etwas dunklere, weniger grelle Flammen (eigene Materialien, damit die anderen Gebäude gleich bleiben)
  const fOutMat = modelInst ? mats.flameOuter.clone() : mats.flameOuter;
  const fInMat = modelInst ? mats.flameInner.clone() : mats.flameInner;
  if (modelInst) {
    fOutMat.color.set(0xc2410c);
    fOutMat.emissive.set(0xb93a0a);
    fOutMat.opacity = 0.85;
    fInMat.color.set(0xf59e0b);
    fInMat.emissive.set(0xd97706);
  }
  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.85, 7), fOutMat);
  flameOuter.position.y = 0.78;
  flameGroup.add(flameOuter);

  const flameMidL = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.25, 6), fOutMat);
  flameMidL.position.set(-0.32, 0.56, 0.12);
  flameMidL.rotation.z = 0.18;
  flameGroup.add(flameMidL);

  const flameMidR = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.18, 6), fOutMat);
  flameMidR.position.set(0.3, 0.52, -0.14);
  flameMidR.rotation.z = -0.2;
  flameGroup.add(flameMidR);

  const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.15, 6), fInMat);
  flameCore.position.y = 0.54;
  flameGroup.add(flameCore);

  // 4 corner stone torches / braziers
  const brazierFlames: THREE.Mesh[] = [];
  for (let i = 0; i < (model ? 0 : 4); i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const bx = Math.sin(a) * 2.05;
    const bz = Math.cos(a) * 2.05;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.18, 6), mats.basalt);
    stand.position.set(bx, 0.75, bz);
    stand.castShadow = true;
    group.add(stand);

    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.12, 0.22, 6), mats.bronze);
    cup.position.set(bx, 1.38, bz);
    group.add(cup);

    const bf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.44, 5), mats.flameInner);
    bf.position.set(bx, 1.66, bz);
    group.add(bf);
    brazierFlames.push(bf);
  }

  const effects = createFireEffects();
  // Funken und Rauch steigen aus der Schale des Modells auf, nicht aus dem alten Herd
  let coals: THREE.Mesh | null = null;
  let coalMat: THREE.MeshStandardMaterial | null = null;
  if (modelInst) {
    effects.group.scale.setScalar(fk);
    effects.group.position.set(modelInst.bowlX, modelInst.bowlY - 2.02 * fk, modelInst.bowlZ);
    // Glühende Kohlen unter der Flamme; bei ausgegangenem Ofen das Einzige, was noch leuchtet
    coalMat = mats.lava.clone();
    coals = new THREE.Mesh(new THREE.CylinderGeometry(1.0 * fk, 0.8 * fk, 0.14, 10), coalMat);
    coals.position.set(modelInst.bowlX, modelInst.bowlY - 0.04, modelInst.bowlZ);
    group.add(coals);
  }
  group.add(effects.group);

  // Kleine Feuerschalen im Modell (Hof, Ecktürme): eigene kleine Flammen
  const smallFlames: THREE.Group[] = [];
  if (modelInst) {
    modelInst.smallBowls.forEach((bp, i) => {
      const sf = createPitFlame(fOutMat, fInMat);
      sf.position.set(bp.x, bp.y, bp.z);
      sf.userData.phase = i * 1.7;
      group.add(sf);
      smallFlames.push(sf);
    });
  }

  return {
    group,
    update: (t, _dt, _snap, g) => {
      const emberNorm = Math.max(0.08, g.ember / 100);
      const hotBoost = g.overheat && g.autoFeedActive ? 1.38 : g.autoFeedActive ? 1.0 : 0.42;
      // Beim Modell unterscheiden sich die drei Zustände deutlich: Ofen aus (nur Glut), normal, Max-Modus (hoch, breit, unruhig)
      const fireOff = !g.autoFeedActive;
      const fireMax = g.overheat && g.autoFeedActive;
      const modeH = modelInst ? (fireOff ? 0.28 : fireMax ? 1.05 : 1.0) : 1;
      const modeW = modelInst ? (fireOff ? 0.5 : fireMax ? 1.0 : 1.0) : 1;
      const modePower = modelInst ? (fireOff ? 0.4 : fireMax ? 1.0 : 1.0) : 1;
      const flickSpeed = modelInst && fireMax ? 1.4 : 1;
      const flicker = 0.92 + Math.sin(t * 11.3 * flickSpeed) * 0.08 + Math.sin(t * 17.9 * flickSpeed) * 0.06;
      const sXZ = (0.7 + emberNorm * 0.35) * (g.overheat && g.autoFeedActive ? 1.18 : 1.0) * modeW;
      const sY = emberNorm * hotBoost * flicker * modeH;

      // Ofen aus und kaum Glut: keine Flamme, nur die glimmenden Kohlen in der Schale
      flameGroup.visible = !(modelInst && fireOff && g.ember < 15);
      flameGroup.scale.set(sXZ * fk, Math.max(modelInst ? 0.1 : 0.2, sY) * fk, sXZ * fk);
      if (coalMat) coalMat.emissiveIntensity = (fireOff ? 1.5 : 0.7) + Math.sin(t * 3.1) * 0.35;
      if (coals) coals.visible = !fireOff && !fireMax; // Ofen aus: nur das Holz in der Schale
      effects.update(t, emberNorm * hotBoost * modePower);
      effects.group.visible = !(modelInst && fireOff);
      if (smallFlames.length) {
        const smallK = modelInst ? modelInst.smallFlameScale : 1;
        for (const sf of smallFlames) {
          const ph = sf.userData.phase as number;
          const fl = 0.88 + Math.sin(t * 9.5 + ph) * 0.1 + Math.sin(t * 15.3 + ph * 2) * 0.06;
          sf.visible = !fireOff;
          sf.scale.set(smallK * (fireMax ? 1.05 : 1), smallK * fl * (fireMax ? 1.15 : 1), smallK * (fireMax ? 1.05 : 1));
          sf.rotation.y = t * 1.2 + ph;
        }
      }
      flameOuter.rotation.y = t * 1.4;
      flameCore.rotation.y = -t * 2.1;
      flameMidL.rotation.z = 0.18 + Math.sin(t * 8.4) * 0.12;
      flameMidR.rotation.z = -0.2 + Math.cos(t * 7.6) * 0.12;

      const darkK = modelInst ? (fireMax ? 0.55 : 0.5) : 1;
      fOutMat.emissiveIntensity = (1.6 + emberNorm * 1.2) * hotBoost * darkK;
      fInMat.emissiveIntensity = (2.0 + emberNorm * 1.2) * hotBoost * darkK;
      mats.lava.emissiveIntensity = 1.4 + Math.sin(t * 2.6) * 0.35 + (g.overheat && g.autoFeedActive ? 0.8 : 0);

      for (let i = 0; i < brazierFlames.length; i++) {
        const bf = brazierFlames[i];
        const f = 0.82 + Math.sin(t * 10 + i * 1.9) * 0.18;
        bf.scale.set(1, Math.max(0.25, f * emberNorm * (hotBoost > 1 ? 1.2 : 1)), 1);
      }
      for (let i = 0; i < magmaParts.length; i++) {
        magmaParts[i].scale.y = 0.95 + Math.sin(t * 3.1 + i) * 0.05;
      }
    }
  };
}

function buildHutCluster(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.9, 4.2, mats, true);

  const smokePuffs: { mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number }[] = [];

  const addSingleHut = (hx: number, hz: number, scale: number, rotY: number) => {
    const hg = new THREE.Group();
    hg.position.set(hx, 0.16, hz);
    hg.rotation.y = rotY;
    hg.scale.setScalar(scale);

    const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.04, 0.88, 10), mats.hide);
    wall.position.y = 0.44;
    wall.castShadow = true;
    wall.receiveShadow = true;
    hg.add(wall);

    // Timber posts around wall
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.92, 5), mats.woodDark);
      post.position.set(Math.sin(a) * 0.98, 0.45, Math.cos(a) * 0.98);
      hg.add(post);
    }

    // Domed thatched roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.26, 0.92, 10), mats.thatch);
    roof.position.y = 1.26;
    roof.castShadow = true;
    hg.add(roof);

    // Crossed roof ridge bones/sticks
    for (const r of [-0.45, 0.45]) {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.55, 5), mats.bone);
      stick.position.set(0, 1.72, 0);
      stick.rotation.z = r;
      hg.add(stick);
    }

    // Warm glowing doorway
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.2), mats.woodDark);
    doorFrame.position.set(0, 0.28, 0.96);
    hg.add(doorFrame);

    const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.23), mats.amberGlow);
    doorGlow.position.set(0, 0.25, 0.97);
    hg.add(doorGlow);

    // Chimney pipe
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.42, 6), mats.basalt);
    chimney.position.set(0.38, 1.56, -0.2);
    hg.add(chimney);

    group.add(hg);

    // 3 rising smoke puffs per hut
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), mats.smoke);
      const basePos = new THREE.Vector3(hx + 0.38 * scale, 0.16 + 1.85 * scale, hz - 0.2 * scale);
      puff.position.copy(basePos);
      group.add(puff);
      smokePuffs.push({ mesh: puff, basePos, phase: p * 0.33 + hx * 0.2 });
    }
  };

  addSingleHut(-1.05, -0.75, 1.0, 0.22);
  addSingleHut(1.15, -0.45, 0.94, -0.35);
  addSingleHut(0.05, 0.98, 0.86, 0.1);

  // Small shared campfire in courtyard
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.1, 7), mats.basalt);
  pit.position.set(0.92, 0.21, 0.88);
  group.add(pit);
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 5), mats.flameOuter);
  fire.position.set(0.92, 0.42, 0.88);
  group.add(fire);

  return {
    group,
    update: (t) => {
      fire.scale.y = 0.85 + Math.sin(t * 9.5) * 0.22;
      for (const s of smokePuffs) {
        const u = (t * 0.28 + s.phase) % 1;
        s.mesh.position.set(
          s.basePos.x + Math.sin(u * 4 + s.phase * 6) * 0.22 + u * 0.35,
          s.basePos.y + u * 1.45,
          s.basePos.z - u * 0.15
        );
        const sc = 0.65 + u * 1.35;
        s.mesh.scale.setScalar(sc);
      }
    }
  };
}

function buildQuarry(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.1, 3.7, mats, true);

  // Recessed dark pit illusion
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.95, 0.08, 9), mats.basaltDark);
  pit.position.set(0.15, 0.17, 0.25);
  group.add(pit);

  // Jagged stepped basalt rock face at rear
  const boulders: [number, number, number, number][] = [
    [-0.9, 0.65, -0.85, 0.72],
    [-0.1, 0.82, -1.05, 0.85],
    [0.85, 0.72, -0.85, 0.76],
    [1.35, 0.52, -0.2, 0.58],
    [1.15, 0.42, 0.55, 0.46]
  ];
  for (const [bx, by, bz, bs] of boulders) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(bs, 0), mats.stoneLight);
    rock.position.set(bx, by, bz);
    rock.scale.set(1.1, 0.95, 0.9);
    rock.rotation.set(bx * 0.7, bz * 1.1, 0.3);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Minecart with stone chunks
  const cart = new THREE.Group();
  cart.position.set(0.65, 0.32, 0.82);
  cart.rotation.y = -0.35;
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.34, 0.46), mats.woodDark);
  cartBody.castShadow = true;
  cart.add(cartBody);
  const ore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mats.stoneLight);
  ore.position.y = 0.22;
  cart.add(ore);
  group.add(cart);

  // Animated wooden hoisting crane
  const cranePivot = new THREE.Group();
  cranePivot.position.set(-1.15, 0.16, 0.15);
  group.add(cranePivot);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.05, 6), mats.wood);
  mast.position.y = 1.02;
  mast.castShadow = true;
  cranePivot.add(mast);

  const boom = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, 0.12), mats.wood);
  boom.position.set(0.65, 1.92, 0);
  boom.rotation.z = 0.18;
  boom.castShadow = true;
  cranePivot.add(boom);

  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.08), mats.woodDark);
  strut.position.set(0.35, 1.55, 0);
  strut.rotation.z = 0.65;
  cranePivot.add(strut);

  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 5), mats.bone);
  rope.position.set(1.22, 1.55, 0);
  cranePivot.add(rope);

  const block = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.44), mats.stoneLight);
  block.position.set(1.22, 1.0, 0);
  block.castShadow = true;
  cranePivot.add(block);

  return {
    group,
    update: (t) => {
      cranePivot.rotation.y = Math.sin(t * 0.55) * 0.52;
      const hoist = 0.5 + Math.sin(t * 1.1) * 0.45; // 0.05..0.95
      const ropeLen = 0.45 + hoist * 0.85;
      rope.scale.y = ropeLen;
      rope.position.y = 2.02 - ropeLen * 0.5;
      block.position.y = 2.02 - ropeLen - 0.18;
      block.rotation.y = t * 0.4;
    }
  };
}

function buildLumber(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 3.9, 3.4, mats, true);

  // Sloped timber shelter shed
  const posts: [number, number, number][] = [
    [-1.15, 1.28, -0.95],
    [0.55, 1.28, -0.95],
    [-1.15, 0.96, 0.25],
    [0.55, 0.96, 0.25]
  ];
  for (const [px, ph, pz] of posts) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, ph, 6), mats.woodDark);
    p.position.set(px, 0.16 + ph * 0.5, pz);
    p.castShadow = true;
    group.add(p);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 1.65), mats.wood);
  roof.position.set(-0.3, 1.34, -0.35);
  roof.rotation.x = 0.26;
  roof.castShadow = true;
  group.add(roof);

  // Stacked timber log pile
  const logGeo = new THREE.CylinderGeometry(0.14, 0.15, 1.45, 7);
  logGeo.rotateZ(Math.PI / 2);
  const logPositions: [number, number, number][] = [
    [-0.78, 0.3, 0.62],
    [-0.78, 0.3, 0.94],
    [-0.78, 0.54, 0.78],
    [-0.3, 0.3, -0.4],
    [-0.3, 0.55, -0.4]
  ];
  for (const [lx, ly, lz] of logPositions) {
    const log = new THREE.Mesh(logGeo, mats.wood);
    log.position.set(lx, ly, lz);
    log.castShadow = true;
    group.add(log);
  }

  // Chopping stump + animated lumberjack swinging axe
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.42, 8), mats.woodDark);
  stump.position.set(0.88, 0.37, 0.42);
  stump.castShadow = true;
  group.add(stump);

  const worker = createTribalFigure(mats, mats.tunicA, false);
  worker.group.position.set(1.22, 0.16, 0.65);
  worker.group.rotation.y = -2.1;
  // Axe attached to worker arm
  const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.55, 5), mats.wood);
  axeHandle.position.set(0, -0.22, 0.18);
  axeHandle.rotation.x = Math.PI * 0.42;
  worker.armR.add(axeHandle);
  const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.18), mats.stoneLight);
  axeBlade.position.set(0, -0.28, 0.42);
  worker.armR.add(axeBlade);
  group.add(worker.group);

  return {
    group,
    update: (t) => {
      const swing = Math.pow(Math.abs(Math.sin(t * 2.8)), 1.6);
      worker.armR.rotation.x = -1.35 + swing * 1.45;
      worker.group.position.y = 0.16 + Math.max(0, Math.sin(t * 5.6)) * 0.04;
    }
  };
}

function buildHunter(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 3.8, 3.4, mats, true);

  // Hide-covered hunting lodge A-frame
  const lodge = new THREE.Mesh(new THREE.ConeGeometry(1.18, 1.52, 4), mats.hide);
  lodge.position.set(-0.55, 0.92, -0.35);
  lodge.rotation.y = Math.PI / 4;
  lodge.castShadow = true;
  group.add(lodge);

  const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.15), mats.amberGlow);
  doorGlow.position.set(-0.55, 0.42, 0.35);
  group.add(doorGlow);

  // Antler/bone trophy over entrance
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.55, 5), mats.bone);
    horn.position.set(-0.55 + side * 0.25, 1.56, -0.1);
    horn.rotation.z = side * -0.65;
    group.add(horn);
  }

  // Drying meat rack with gently swaying hides
  const rack = new THREE.Group();
  rack.position.set(0.95, 0.16, 0.18);
  group.add(rack);
  for (const sx of [-0.55, 0.55]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 6), mats.woodDark);
    p.position.set(sx, 0.65, 0);
    p.castShadow = true;
    rack.add(p);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.35, 6), mats.wood);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 1.24;
  rack.add(bar);

  const hangings: THREE.Mesh[] = [];
  for (const hx of [-0.28, 0.02, 0.32]) {
    const pelt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 0.06), hx === 0.02 ? mats.clothRed : mats.hide);
    pelt.position.set(hx, 0.96, 0);
    pelt.castShadow = true;
    rack.add(pelt);
    hangings.push(pelt);
  }

  // Small campfire in front
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 5), mats.flameOuter);
  fire.position.set(0.18, 0.36, 0.92);
  group.add(fire);

  return {
    group,
    update: (t) => {
      fire.scale.y = 0.8 + Math.sin(t * 10.2) * 0.22;
      for (let i = 0; i < hangings.length; i++) {
        hangings[i].rotation.x = Math.sin(t * 2.1 + i * 0.9) * 0.16;
      }
    }
  };
}

function buildSlinger(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.2, 3.6, mats, true);

  // Small supply tent on left
  const tent = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.15, 5), mats.hide);
  tent.position.set(-1.28, 0.73, 0.45);
  tent.castShadow = true;
  group.add(tent);

  // Wooden fence rail behind targets
  const rail = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.09), mats.wood);
  rail.position.set(0.3, 0.72, -1.22);
  group.add(rail);

  // 2 Painted round archery/sling targets that recoil on hit
  const targets: THREE.Group[] = [];
  for (const tx of [-0.45, 0.65]) {
    const tg = new THREE.Group();
    tg.position.set(tx, 0.16, -0.82);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.82, 5), mats.woodDark);
    post.position.y = 0.41;
    tg.add(post);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.09, 14), mats.target);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, 0.82, 0.05);
    disc.castShadow = true;
    tg.add(disc);
    group.add(tg);
    targets.push(tg);
  }

  // Training slinger figure
  const slinger = createTribalFigure(mats, mats.tunicB, false);
  slinger.group.position.set(0.08, 0.16, 0.98);
  slinger.group.rotation.y = Math.PI;
  group.add(slinger.group);

  // Flying stone pebble arcing from slinger to targets
  const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), mats.stoneLight);
  group.add(pebble);

  return {
    group,
    update: (t, _dt, snap) => {
      const rate = snap?.isTraining ? 1.6 : 0.95;
      const cycle = (t * rate) % 2;
      const targetIdx = cycle < 1 ? 0 : 1;
      const u = cycle % 1;

      if (u < 0.35) {
        // Wind-up spin
        slinger.armR.rotation.x = -Math.PI * 0.8 + Math.sin(u * 28) * 0.5;
        pebble.visible = false;
      } else {
        // Release & parabolic arc to target
        slinger.armR.rotation.x = -0.3;
        pebble.visible = true;
        const flightU = (u - 0.35) / 0.65;
        const tx = targetIdx === 0 ? -0.45 : 0.65;
        pebble.position.set(
          THREE.MathUtils.lerp(0.08, tx, flightU),
          0.75 + Math.sin(flightU * Math.PI) * 0.85,
          THREE.MathUtils.lerp(0.85, -0.76, flightU)
        );
      }

      // Target rock-back upon impact
      for (let i = 0; i < targets.length; i++) {
        const hitPhase = i === targetIdx && u > 0.92 ? (1 - u) * 12.5 : 0;
        targets[i].rotation.x = -hitPhase * 0.28;
      }
    }
  };
}

function buildClubman(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.3, 3.7, mats, true);

  // Sparring ring corner posts & rope perimeter
  const ringHalfX = 1.45;
  const ringHalfZ = 1.15;
  const ringPosts: [number, number][] = [
    [-ringHalfX, -ringHalfZ],
    [ringHalfX, -ringHalfZ],
    [ringHalfX, ringHalfZ],
    [-ringHalfX, ringHalfZ]
  ];
  for (const [rx, rz] of ringPosts) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.95, 6), mats.woodDark);
    p.position.set(rx, 0.62, rz);
    p.castShadow = true;
    group.add(p);
  }
  // Ropes
  const ropeH = new THREE.BoxGeometry(ringHalfX * 2, 0.045, 0.045);
  const ropeV = new THREE.BoxGeometry(0.045, 0.045, ringHalfZ * 2);
  for (const y of [0.55, 0.88]) {
    for (const rz of [-ringHalfZ, ringHalfZ]) {
      const r = new THREE.Mesh(ropeH, mats.hide);
      r.position.set(0, y, rz);
      group.add(r);
    }
    for (const rx of [-ringHalfX, ringHalfX]) {
      const r = new THREE.Mesh(ropeV, mats.hide);
      r.position.set(rx, y, 0);
      group.add(r);
    }
  }

  // Weapon rack along back edge
  for (let i = 0; i < 4; i++) {
    const club = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.038, 0.72, 6), mats.wood);
    club.position.set(-0.9 + i * 0.55, 0.55, -1.38);
    club.rotation.x = 0.2;
    group.add(club);
  }

  // Two animated sparring clubmen facing each other
  const fighterA = createTribalFigure(mats, mats.tunicA, true);
  fighterA.group.position.set(-0.62, 0.16, 0.08);
  fighterA.group.rotation.y = Math.PI * 0.5;
  group.add(fighterA.group);

  const fighterB = createTribalFigure(mats, mats.tunicB, true);
  fighterB.group.position.set(0.62, 0.16, -0.08);
  fighterB.group.rotation.y = -Math.PI * 0.5;
  group.add(fighterB.group);

  return {
    group,
    update: (t, _dt, snap) => {
      const spd = snap?.isTraining ? 4.4 : 2.7;
      fighterA.armR.rotation.x = -0.6 + Math.sin(t * spd) * 0.95;
      fighterB.armR.rotation.x = -0.6 + Math.cos(t * spd) * 0.95;
      fighterA.group.position.x = -0.56 + Math.sin(t * spd * 0.5) * 0.16;
      fighterB.group.position.x = 0.56 - Math.sin(t * spd * 0.5) * 0.16;
      fighterA.group.position.y = 0.16 + Math.abs(Math.sin(t * spd)) * 0.05;
      fighterB.group.position.y = 0.16 + Math.abs(Math.cos(t * spd)) * 0.05;
    }
  };
}

/**
 * Der Stall: offener Unterstand mit Koppel, Stallmeister davor. Jede Stufe bringt etwas Sichtbares dazu:
 * 2 Übungspfahl, 3 Werkbank, 4 Schleifstein, 5 goldenes Banner. Der gewählte Begleiter steht in der Koppel.
 */
function buildStable(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.9, 4.1, mats, true);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // Unterstand hinten: Rückwand, Trennwände, Strohdach
  add(new THREE.BoxGeometry(4.1, 1.25, 0.12), mats.wood, 0, 0.8, -1.62);
  for (const x of [-2.0, -0.68, 0.68, 2.0]) {
    add(new THREE.BoxGeometry(0.1, 0.95, 1.1), mats.wood, x, 0.64, -1.08);
    add(new THREE.CylinderGeometry(0.075, 0.09, 1.55, 6), mats.woodDark, x, 0.92, -0.5);
  }
  const roof = add(new THREE.BoxGeometry(4.6, 0.16, 1.75), mats.thatch, 0, 1.78, -1.05);
  roof.rotation.x = 0.2;
  add(new THREE.CylinderGeometry(0.08, 0.08, 4.7, 6), mats.woodDark, 0, 2.02, -1.86).rotation.z = Math.PI / 2;
  // Tierschädel über dem Eingang
  add(new THREE.ConeGeometry(0.16, 0.4, 5), mats.bone, 0, 1.6, -0.14).rotation.x = Math.PI * 0.8;
  for (const x of [-1, 1]) add(new THREE.ConeGeometry(0.045, 0.42, 5), mats.bone, x * 0.2, 1.78, -0.16).rotation.z = -x * 0.9;
  // Stroh in den Boxen
  for (const x of [-1.34, 0, 1.34]) add(new THREE.CylinderGeometry(0.48, 0.55, 0.12, 9), mats.thatch, x, 0.23, -1.05);

  // Koppelzaun vorn, in der Mitte offen
  const rail = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    for (const y of [0.42, 0.72]) {
      const r = add(new THREE.CylinderGeometry(0.04, 0.045, len, 5), mats.wood, (x1 + x2) / 2, y, (z1 + z2) / 2);
      r.rotation.set(Math.PI / 2, 0, -Math.atan2(x2 - x1, z2 - z1));
    }
    for (const u of [0, 0.5, 1]) add(new THREE.CylinderGeometry(0.06, 0.075, 0.95, 5), mats.woodDark, x1 + (x2 - x1) * u, 0.58, z1 + (z2 - z1) * u);
  };
  rail(-2.2, -0.5, -2.2, 1.8);
  rail(2.2, -0.5, 2.2, 1.8);
  rail(-2.2, 1.8, -0.75, 1.8);
  rail(0.75, 1.8, 2.2, 1.8);

  // Futtertrog und Heuballen
  add(new THREE.BoxGeometry(0.95, 0.28, 0.4), mats.woodDark, -1.6, 0.32, 0.1);
  add(new THREE.BoxGeometry(0.8, 0.1, 0.28), mats.amberGlow, -1.6, 0.45, 0.1).castShadow = false;
  add(new THREE.CylinderGeometry(0.32, 0.32, 0.6, 9), mats.thatch, 1.78, 0.48, 0.0).rotation.z = Math.PI / 2;

  // Stallmeister mit Stab
  const keeper = new THREE.Group();
  keeper.position.set(-1.35, 0.16, 1.15);
  keeper.rotation.y = 0.35;
  add(new THREE.ConeGeometry(0.27, 0.82, 7), mats.tunicA, 0, 0.42, 0, keeper);
  add(new THREE.SphereGeometry(0.17, 8, 7), mats.skin, 0, 0.95, 0, keeper);
  add(new THREE.SphereGeometry(0.19, 8, 7), mats.hide, 0, 1.02, -0.05, keeper);
  add(new THREE.CylinderGeometry(0.028, 0.034, 1.4, 5), mats.woodDark, 0.32, 0.7, 0.08, keeper);
  add(new THREE.OctahedronGeometry(0.09, 0), mats.amberGlow, 0.32, 1.45, 0.08, keeper);
  group.add(keeper);

  // Sichtbare Ausbauten je Stufe
  const extras: THREE.Group[] = [];
  const extra = (level: number, build: (g: THREE.Group) => void) => {
    const g = new THREE.Group();
    build(g);
    g.visible = false;
    group.add(g);
    extras[level] = g;
  };
  extra(2, (g) => {
    add(new THREE.CylinderGeometry(0.1, 0.12, 1.15, 7), mats.woodDark, 1.75, 0.72, 0.95, g);
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 8), mats.hide, 1.75, 0.95, 0.95, g);
  });
  extra(3, (g) => {
    add(new THREE.BoxGeometry(0.85, 0.09, 0.46), mats.wood, -2.75, 0.62, 0.4, g);
    for (const z of [0.24, 0.56]) add(new THREE.BoxGeometry(0.7, 0.5, 0.07), mats.woodDark, -2.75, 0.34, z, g);
    add(new THREE.TorusGeometry(0.14, 0.035, 5, 12), mats.bronze, -2.85, 0.7, 0.4, g).rotation.x = Math.PI / 2;
    add(new THREE.BoxGeometry(0.2, 0.06, 0.24), mats.hide, -2.5, 0.69, 0.4, g);
  });
  extra(4, (g) => {
    add(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 14), mats.stoneLight, 2.75, 0.62, 0.5, g).rotation.x = Math.PI / 2;
    for (const z of [0.38, 0.62]) add(new THREE.BoxGeometry(0.09, 0.62, 0.05), mats.woodDark, 2.75, 0.36, z, g);
  });
  extra(5, (g) => {
    for (const x of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.045, 0.055, 2.3, 6), mats.woodDark, x * 0.85, 1.2, 1.85, g);
      add(new THREE.BoxGeometry(0.42, 0.75, 0.03), mats.awningGold, x * 1.08, 1.85, 1.85, g);
      add(new THREE.OctahedronGeometry(0.11, 0), mats.bronze, x * 0.85, 2.42, 1.85, g);
    }
  });

  // Gewählter Begleiter: wird erst geladen, wenn der Schnappschuss sie nennt
  const spot = new THREE.Group();
  spot.position.set(0.35, 0.16, 0.75);
  spot.rotation.y = 0.25;
  group.add(spot);
  let shown = '';
  let figure: CompanionFigure | null = null;
  const showGuard = (guard: VillageSnapshot['guard']) => {
    const key = guard ? `${guard.id}/${guard.skin}` : '';
    if (key === shown) return;
    shown = key;
    if (figure) {
      spot.remove(figure.group);
      figure.dispose();
      figure = null;
    }
    if (!guard) return;
    void createCompanionFigure(guard.id, guard.skin).then((f) => {
      if (!f) return;
      if (shown !== key) return f.dispose();
      figure = f;
      spot.add(f.group);
    });
  };

  return {
    group,
    update: (t, dt, snap, g) => {
      const level = snap?.level ?? 0;
      for (let lv = 2; lv <= 5; lv++) extras[lv].visible = level >= lv;
      keeper.rotation.y = 0.35 + Math.sin(t * 0.4) * 0.25;
      showGuard(g.guard);
      figure?.update(t, dt);
    }
  };
}

/**
 * Die Taverne: offene Halle, davor der große Kessel und Tische mit Kriegern. Mit den Stufen wird es voller:
 * 3 Fässer, 7 zweiter Tisch, 12 Laternen, 17 Hörner über dem Eingang, 22 Banner.
 */
function buildTavern(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.9, 4.1, mats, true);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // Halle hinten: Steinsockel, Holzwände, vorn offen, mit Satteldach
  add(new THREE.BoxGeometry(3.9, 0.34, 1.7), mats.basalt, 0, 0.32, -1.02);
  add(new THREE.BoxGeometry(3.7, 1.15, 0.12), mats.wood, 0, 1.02, -1.75);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.12, 1.15, 1.45), mats.wood, s * 1.8, 1.02, -1.05);
    add(new THREE.CylinderGeometry(0.09, 0.11, 1.6, 6), mats.woodDark, s * 1.8, 1.0, -0.26);
    add(new THREE.CylinderGeometry(0.075, 0.09, 1.55, 6), mats.woodDark, s * 0.72, 1.0, -0.26);
  }
  for (const s of [-1, 1]) {
    const half = add(new THREE.BoxGeometry(4.35, 0.15, 1.25), mats.thatch, 0, 2.0, -1.02 + s * 0.5);
    half.rotation.x = s * 0.62;
  }
  add(new THREE.CylinderGeometry(0.09, 0.09, 4.6, 6), mats.woodDark, 0, 2.38, -1.02).rotation.z = Math.PI / 2;
  // Theke mit Krügen und warmes Licht darin
  add(new THREE.BoxGeometry(2.5, 0.5, 0.34), mats.woodDark, 0, 0.74, -0.75);
  for (const x of [-0.9, -0.3, 0.45, 0.95]) add(new THREE.CylinderGeometry(0.075, 0.09, 0.18, 7), mats.clayPot, x, 1.08, -0.75);
  add(new THREE.SphereGeometry(0.12, 8, 6), mats.amberGlow, 0, 1.52, -1.1).castShadow = false;

  // Schild: ein Trinkhorn am Galgen
  add(new THREE.CylinderGeometry(0.06, 0.08, 1.9, 6), mats.woodDark, 2.2, 1.0, 0.35);
  add(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 5), mats.woodDark, 1.9, 1.85, 0.35).rotation.z = Math.PI / 2;
  const sign = new THREE.Group();
  sign.position.set(1.72, 1.82, 0.35);
  add(new THREE.BoxGeometry(0.56, 0.5, 0.06), mats.wood, 0, -0.38, 0, sign);
  add(new THREE.ConeGeometry(0.12, 0.38, 7), mats.bone, 0, -0.4, 0.07, sign).rotation.z = Math.PI * 0.8;
  add(new THREE.TorusGeometry(0.1, 0.03, 5, 10), mats.bronze, -0.1, -0.24, 0.09, sign);
  group.add(sign);

  // Großer Kessel über dem Feuer
  const kettle = new THREE.Group();
  kettle.position.set(0, 0.16, 0.72);
  group.add(kettle);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    add(new THREE.DodecahedronGeometry(0.15, 0), mats.stoneLight, Math.cos(a) * 0.62, 0.08, Math.sin(a) * 0.62, kettle);
  }
  const flames = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2;
    const f = add(new THREE.ConeGeometry(0.15, 0.42, 5), i ? mats.flameOuter : mats.flameInner, Math.cos(a) * 0.24, 0.24, Math.sin(a) * 0.24, kettle);
    f.castShadow = false;
    return f;
  });
  add(new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.68), mats.basaltDark, 0, 0.82, 0, kettle);
  add(new THREE.TorusGeometry(0.45, 0.055, 6, 16), mats.bronze, 0, 1.1, 0, kettle).rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.43, 0.43, 0.04, 14), mats.amberGlow, 0, 1.06, 0, kettle).castShadow = false;
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.065, 1.75, 5), mats.woodDark, s * 0.78, 0.85, 0, kettle);
  add(new THREE.CylinderGeometry(0.045, 0.045, 1.8, 5), mats.woodDark, 0, 1.68, 0, kettle).rotation.z = Math.PI / 2;
  const steam = [0, 1, 2].map((i) => {
    const p = add(new THREE.DodecahedronGeometry(0.15 + i * 0.03, 0), mats.smoke, 0, 1.2, 0, kettle);
    p.castShadow = false;
    return p;
  });

  // Krieger am Tisch: heben ab und zu den Krug
  const arms: { arm: THREE.Group; phase: number }[] = [];
  const guest = (parent: THREE.Object3D, x: number, z: number, turn: number, tunic: THREE.Material) => {
    const g = new THREE.Group();
    g.position.set(x, 0.3, z);
    g.rotation.y = turn;
    add(new THREE.ConeGeometry(0.21, 0.58, 7), tunic, 0, 0.3, 0, g);
    add(new THREE.SphereGeometry(0.14, 8, 7), mats.skin, 0, 0.7, 0, g);
    add(new THREE.SphereGeometry(0.155, 8, 7), mats.woodDark, 0, 0.76, -0.04, g);
    const arm = new THREE.Group();
    arm.position.set(0.17, 0.48, 0.02);
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 5), mats.skin, 0, 0, 0.14, arm).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 7), mats.clayPot, 0, 0.05, 0.31, arm);
    g.add(arm);
    arms.push({ arm, phase: arms.length * 1.7 });
    parent.add(g);
  };
  const table = (parent: THREE.Object3D, x: number, z: number, a: THREE.Material, b: THREE.Material) => {
    add(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 10), mats.wood, x, 0.62, z, parent);
    add(new THREE.CylinderGeometry(0.1, 0.16, 0.46, 7), mats.woodDark, x, 0.38, z, parent);
    add(new THREE.CylinderGeometry(0.14, 0.1, 0.07, 8), mats.clayPot, x, 0.69, z, parent);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.17, 0.19, 0.24, 8), mats.woodDark, x, 0.28, z + s * 0.62, parent);
    guest(parent, x, z - 0.62, 0, a);
    guest(parent, x, z + 0.62, Math.PI, b);
  };
  table(group, -1.6, 0.85, mats.tunicA, mats.tunicB);

  // Sichtbare Ausbauten je Stufe
  const extras: { level: number; g: THREE.Group }[] = [];
  const extra = (level: number, build: (g: THREE.Group) => void) => {
    const g = new THREE.Group();
    build(g);
    g.visible = false;
    group.add(g);
    extras.push({ level, g });
  };
  extra(3, (g) => {
    for (const [x, y, z] of [[-2.2, 0.42, -0.55], [-2.2, 0.42, -1.1], [-2.2, 0.88, -0.82]]) {
      add(new THREE.CylinderGeometry(0.25, 0.25, 0.5, 10), mats.wood, x, y, z, g).rotation.z = Math.PI / 2;
      add(new THREE.TorusGeometry(0.255, 0.025, 5, 12), mats.bronze, x, y, z, g).rotation.y = Math.PI / 2;
    }
  });
  extra(7, (g) => table(g, 1.55, 1.05, mats.clothRed, mats.tunicA));
  extra(12, (g) => {
    for (const x of [-1.8, -0.72, 0.72, 1.8]) add(new THREE.OctahedronGeometry(0.12, 0), mats.amberGlow, x, 1.6, -0.1, g).castShadow = false;
  });
  extra(17, (g) => {
    add(new THREE.SphereGeometry(0.2, 8, 7), mats.bone, 0, 1.95, -0.02, g).scale.z = 1.4;
    for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.07, 0.75, 6), mats.bone, s * 0.42, 2.12, -0.05, g).rotation.z = -s * 0.95;
  });
  extra(22, (g) => {
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 6), mats.woodDark, s * 2.3, 1.3, 1.85, g);
      add(new THREE.BoxGeometry(0.44, 0.85, 0.03), mats.clothRed, s * 2.06, 2.0, 1.85, g);
      add(new THREE.OctahedronGeometry(0.11, 0), mats.bronze, s * 2.3, 2.62, 1.85, g);
    }
  });

  return {
    group,
    update: (t, _dt, snap) => {
      const level = snap?.level ?? 0;
      for (const e of extras) e.g.visible = level >= e.level;
      flames.forEach((f, i) => f.scale.setScalar(0.9 + Math.sin(t * 9 + i * 2.1) * 0.16));
      steam.forEach((p, i) => {
        const u = (t * 0.35 + i / 3) % 1;
        p.position.set(Math.sin(t * 1.6 + i * 2) * 0.1, 1.15 + u * 1.1, 0);
        p.scale.setScalar(0.5 + u * 0.8);
      });
      for (const a of arms) a.arm.rotation.x = -Math.max(0, Math.sin(t * 0.9 + a.phase)) * 0.95;
      sign.rotation.x = Math.sin(t * 1.1) * 0.07;
    }
  };
}

function buildDinorider(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.9, 4.1, mats, true);

  // Wooden palisade fence enclosing paddock
  const stakeGeo = new THREE.ConeGeometry(0.08, 0.92, 5);
  const addFenceLine = (x1: number, z1: number, x2: number, z2: number, count: number, skipMid = false) => {
    for (let i = 0; i <= count; i++) {
      if (skipMid && i >= Math.floor(count * 0.38) && i <= Math.ceil(count * 0.62)) continue;
      const u = i / count;
      const s = new THREE.Mesh(stakeGeo, mats.wood);
      s.position.set(THREE.MathUtils.lerp(x1, x2, u), 0.56, THREE.MathUtils.lerp(z1, z2, u));
      s.castShadow = true;
      group.add(s);
    }
  };
  addFenceLine(-2.25, -1.85, 2.25, -1.85, 14);
  addFenceLine(-2.25, 1.85, 2.25, 1.85, 14, true);
  addFenceLine(-2.25, -1.85, -2.25, 1.85, 12);
  addFenceLine(2.25, -1.85, 2.25, 1.85, 12);

  // Shade canopy in back-left corner
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 1.25), mats.hide);
  canopy.position.set(-1.25, 1.38, -0.95);
  canopy.rotation.z = -0.14;
  canopy.castShadow = true;
  group.add(canopy);
  for (const [px, pz] of [
    [-1.95, -1.45],
    [-0.55, -1.45],
    [-1.95, -0.45],
    [-0.55, -0.45]
  ]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 1.25, 5), mats.woodDark);
    p.position.set(px, 0.75, pz);
    group.add(p);
  }

  // Procedural 3D Triceratops
  const trike = new THREE.Group();
  trike.position.set(-0.95, 0.16, 0.25);
  trike.rotation.y = 0.72;
  const tBody = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.62, 1.18), mats.dinoGreen);
  tBody.position.y = 0.56;
  tBody.castShadow = true;
  trike.add(tBody);

  for (const [lx, lz] of [
    [-0.28, -0.36],
    [0.28, -0.36],
    [-0.28, 0.36],
    [0.28, 0.36]
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.38, 6), mats.dinoGreen);
    leg.position.set(lx, 0.19, lz);
    trike.add(leg);
  }

  const tHeadPivot = new THREE.Group();
  tHeadPivot.position.set(0, 0.62, 0.62);
  const tFrill = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.44, 0.12, 8), mats.dinoGreen);
  tFrill.rotation.x = Math.PI * 0.42;
  tFrill.position.set(0, 0.15, 0.04);
  tHeadPivot.add(tFrill);
  const tSnout = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.52), mats.dinoGreen);
  tSnout.position.set(0, -0.02, 0.26);
  tHeadPivot.add(tSnout);
  for (const hx of [-0.15, 0.15]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.42, 5), mats.bone);
    horn.rotation.x = Math.PI * 0.44;
    horn.position.set(hx, 0.14, 0.38);
    tHeadPivot.add(horn);
  }
  const noseHorn = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.22, 5), mats.bone);
  noseHorn.rotation.x = Math.PI * 0.28;
  noseHorn.position.set(0, 0.14, 0.46);
  tHeadPivot.add(noseHorn);
  trike.add(tHeadPivot);

  const tTail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.78, 6), mats.dinoGreen);
  tTail.rotation.x = -Math.PI * 0.45;
  tTail.position.set(0, 0.48, -0.82);
  trike.add(tTail);
  group.add(trike);

  // Procedural 3D Agile Raptor patrolling paddock
  const raptor = new THREE.Group();
  raptor.position.set(0.95, 0.16, 0.2);
  const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.85), mats.dinoTeal);
  rBody.position.y = 0.62;
  rBody.rotation.x = -0.18;
  rBody.castShadow = true;
  raptor.add(rBody);

  for (const lx of [-0.15, 0.15]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.54, 6), mats.dinoTeal);
    leg.position.set(lx, 0.28, -0.04);
    raptor.add(leg);
  }
  const rHead = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.46), mats.dinoTeal);
  rHead.position.set(0, 0.94, 0.5);
  rHead.castShadow = true;
  raptor.add(rHead);
  const rTail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.95, 5), mats.dinoTeal);
  rTail.rotation.x = -Math.PI * 0.48;
  rTail.position.set(0, 0.65, -0.78);
  raptor.add(rTail);
  group.add(raptor);

  return {
    group,
    update: (t, _dt, snap) => {
      const spd = snap?.isTraining ? 1.55 : 1.0;
      tHeadPivot.rotation.x = Math.sin(t * 1.4 * spd) * 0.16;
      tHeadPivot.rotation.y = Math.sin(t * 0.85 * spd) * 0.22;
      tTail.rotation.z = Math.sin(t * 2.2 * spd) * 0.2;

      // Raptor patrols gently in a figure-8 arc inside right half of enclosure
      const a = t * 0.72 * spd;
      const rx = 0.85 + Math.cos(a) * 0.68;
      const rz = 0.15 + Math.sin(a * 1.3) * 0.65;
      const dx = -Math.sin(a) * 0.68;
      const dz = Math.cos(a * 1.3) * 0.65 * 1.3;
      raptor.position.set(rx, 0.16 + Math.abs(Math.sin(t * 5.2 * spd)) * 0.07, rz);
      raptor.rotation.y = Math.atan2(dx, dz);
      rHead.position.y = 0.94 + Math.sin(t * 5.2 * spd) * 0.05;
      rTail.rotation.z = Math.sin(t * 4.2 * spd) * 0.22;
    }
  };
}

function buildHeroCave(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.6, 3.8, mats, true);

  // Volcanic rock cavern dome
  const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), mats.basaltDark);
  mound.position.set(0, 1.15, -0.35);
  mound.scale.set(1.22, 0.95, 0.95);
  mound.castShadow = true;
  mound.receiveShadow = true;
  group.add(mound);

  // Glowing cavern mouth recess
  const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.96, 0.55, 8, 1, false, 0, Math.PI), mats.lava);
  mouth.rotation.x = Math.PI / 2;
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, 0.86, 0.92);
  group.add(mouth);

  // Giant curved prehistoric ribcage bones framing entrance
  const ribGeo = new THREE.TorusGeometry(1.25, 0.1, 6, 12, Math.PI * 0.72);
  for (let i = 0; i < 3; i++) {
    const zOff = 0.68 + i * 0.34;
    const ribL = new THREE.Mesh(ribGeo, mats.bone);
    ribL.position.set(-0.22, 0.25, zOff);
    ribL.rotation.z = 0.35;
    ribL.castShadow = true;
    group.add(ribL);

    const ribR = new THREE.Mesh(ribGeo, mats.bone);
    ribR.position.set(0.22, 0.25, zOff);
    ribR.rotation.y = Math.PI;
    ribR.rotation.z = 0.35;
    ribR.castShadow = true;
    group.add(ribR);
  }

  // Skull totem mounted above cave arch
  const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), mats.bone);
  skull.position.set(0, 2.25, 0.88);
  skull.scale.set(1.15, 0.95, 0.9);
  skull.castShadow = true;
  group.add(skull);

  // Mystical levitating golden crystal above altar
  const altar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.42, 6), mats.basalt);
  altar.position.set(0, 0.36, 1.38);
  group.add(altar);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), mats.amberGlow);
  crystal.position.set(0, 1.25, 1.38);
  crystal.scale.set(0.75, 1.35, 0.75);
  group.add(crystal);

  return {
    group,
    update: (t, _dt, snap) => {
      const readyBoost = snap?.freeBoneReady ? 1.55 : 1.0;
      crystal.rotation.y = t * 1.35 * readyBoost;
      crystal.position.y = 1.22 + Math.sin(t * 2.4 * readyBoost) * 0.16;
      const sc = snap?.freeBoneReady ? 1.0 + Math.sin(t * 4.5) * 0.12 : 1.0;
      crystal.scale.set(0.75 * sc, 1.35 * sc, 0.75 * sc);
    }
  };
}

function buildWorkshop(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 3.6, 3.3, mats, true);

  // Shamanic painted hide tipi
  const tipi = new THREE.Mesh(new THREE.ConeGeometry(1.18, 2.15, 10), mats.tipi);
  tipi.position.y = 1.23;
  tipi.castShadow = true;
  tipi.receiveShadow = true;
  group.add(tipi);

  // Protruding wooden tipi poles at spire
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.85, 5), mats.woodDark);
    pole.position.set(Math.sin(a) * 0.12, 2.38, Math.cos(a) * 0.12);
    pole.rotation.set(Math.cos(a) * 0.32, 0, -Math.sin(a) * 0.32);
    group.add(pole);
  }

  // Tent entrance glow
  const flap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.78, 3), mats.amberGlow);
  flap.position.set(0, 0.54, 0.84);
  group.add(flap);

  // Orbiting obsidian/amber rune stones around the spire
  const runeOrbit = new THREE.Group();
  runeOrbit.position.y = 1.95;
  group.add(runeOrbit);

  const runes: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.runeGlow);
    rune.position.set(Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92);
    rune.scale.set(0.75, 1.3, 0.75);
    runeOrbit.add(rune);
    runes.push(rune);
  }

  return {
    group,
    update: (t, _dt, snap) => {
      const active = Boolean(snap?.isResearching);
      runeOrbit.rotation.y = t * (active ? 2.4 : 0.85);
      for (let i = 0; i < runes.length; i++) {
        runes[i].position.y = Math.sin(t * (active ? 4.2 : 1.9) + i * 2.1) * 0.18;
        runes[i].rotation.x = t * 1.4 + i;
      }
      mats.runeGlow.emissiveIntensity = active ? 2.4 + Math.sin(t * 5.0) * 0.5 : 1.35;
    }
  };
}

function buildScout(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 3.2, 3.0, mats, true);

  // 4 Tall angled corner watchtower legs
  const legGeo = new THREE.CylinderGeometry(0.08, 0.11, 2.5, 6);
  const corners: [number, number][] = [
    [-0.58, -0.58],
    [0.58, -0.58],
    [0.58, 0.58],
    [-0.58, 0.58]
  ];
  for (const [cx, cz] of corners) {
    const leg = new THREE.Mesh(legGeo, mats.woodDark);
    leg.position.set(cx * 0.85, 1.38, cz * 0.85);
    leg.rotation.z = cx > 0 ? 0.1 : -0.1;
    leg.rotation.x = cz > 0 ? -0.1 : 0.1;
    leg.castShadow = true;
    group.add(leg);
  }

  // Lookout deck platform & railings
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 1.42), mats.wood);
  deck.position.y = 2.45;
  deck.castShadow = true;
  group.add(deck);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.1, 0.08), mats.woodDark);
    rail.position.set(Math.sin(a) * 0.66, 2.86, Math.cos(a) * 0.66);
    rail.rotation.y = a;
    group.add(rail);
  }

  // Thatched roof canopy
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.06, 0.72, 4), mats.thatch);
  roof.position.y = 3.62;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  group.add(roof);

  // Sweeping signal flame lantern on lookout
  const beaconPivot = new THREE.Group();
  beaconPivot.position.y = 2.75;
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), mats.flameInner);
  lantern.position.set(0.45, 0.15, 0);
  beaconPivot.add(lantern);
  group.add(beaconPivot);

  // Fluttering tribal banner hanging off tower side
  const bannerPivot = new THREE.Group();
  bannerPivot.position.set(0.75, 2.38, 0.45);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.85, 1, 3), mats.clothRed);
  banner.position.y = -0.42;
  bannerPivot.add(banner);
  group.add(bannerPivot);

  return {
    group,
    update: (t) => {
      beaconPivot.rotation.y = t * 1.15;
      bannerPivot.rotation.z = Math.sin(t * 3.4) * 0.16;
      bannerPivot.rotation.x = Math.cos(t * 2.6) * 0.1;
    }
  };
}

function buildInfirmary(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.2, 3.6, mats, true);

  // Vaulted pale-hide medical pavilion roof (half-cylinder ridge)
  const tentRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.24, 2.35, 10, 1, false, 0, Math.PI),
    mats.paleHide
  );
  tentRoof.rotation.z = Math.PI / 2;
  tentRoof.rotation.y = Math.PI / 2;
  tentRoof.position.set(-0.2, 0.88, -0.25);
  tentRoof.scale.set(1.0, 1.05, 1.12);
  tentRoof.castShadow = true;
  tentRoof.receiveShadow = true;
  group.add(tentRoof);

  // Side lower hide walls & timber support poles
  for (const sx of [-1.28, 0.88]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 2.25), mats.hide);
    wall.position.set(sx, 0.56, -0.25);
    wall.castShadow = true;
    group.add(wall);
    for (const sz of [-1.3, 0.82]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 1.38, 6), mats.woodDark);
      pole.position.set(sx, 0.82, sz);
      pole.castShadow = true;
      group.add(pole);
    }
  }

  // Red-ochre healer's cross emblem above front arch
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.08), mats.clothRed);
  crossV.position.set(-0.2, 1.68, 0.96);
  group.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.08), mats.clothRed);
  crossH.position.set(-0.2, 1.68, 0.96);
  group.add(crossH);

  // Two woven recovery cots inside pavilion
  for (const cx of [-0.68, 0.28]) {
    const cotFrame = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 1.18), mats.wood);
    cotFrame.position.set(cx, 0.34, -0.15);
    cotFrame.castShadow = true;
    group.add(cotFrame);
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.78), mats.tunicA);
    blanket.position.set(cx, 0.44, -0.25);
    group.add(blanket);
  }

  // Herbal healing cauldron outside right side with glowing brew & rising steam
  const cauldron = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.44, 8), mats.basaltDark);
  cauldron.position.set(1.42, 0.38, 0.45);
  cauldron.castShadow = true;
  group.add(cauldron);

  const brew = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 8), mats.herbGlow);
  brew.position.set(1.42, 0.58, 0.45);
  group.add(brew);

  // Herbal drying rack behind cauldron
  const rackL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.18, 5), mats.woodDark);
  rackL.position.set(1.18, 0.72, -0.78);
  group.add(rackL);
  const rackR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.18, 5), mats.woodDark);
  rackR.position.set(1.78, 0.72, -0.78);
  group.add(rackR);
  const rackBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.74, 5), mats.wood);
  rackBar.rotation.z = Math.PI / 2;
  rackBar.position.set(1.48, 1.24, -0.78);
  group.add(rackBar);
  for (let i = 0; i < 3; i++) {
    const herb = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 5), mats.dinoGreen);
    herb.position.set(1.3 + i * 0.18, 1.02, -0.78);
    herb.rotation.z = Math.PI;
    group.add(herb);
  }

  const steamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 + i * 0.03, 0), mats.smoke);
    puff.position.set(1.42, 0.75 + i * 0.34, 0.45);
    group.add(puff);
    steamPuffs.push(puff);
  }

  // Soft herbal-emerald healing aura ring around the pavilion floor (visible while healing is active)
  const healAuraMat = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const healAuraRing = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.92, 24), healAuraMat);
  healAuraRing.rotation.x = -Math.PI / 2;
  healAuraRing.position.set(0, 0.21, 0);
  healAuraRing.visible = false;
  group.add(healAuraRing);

  // Rising emerald healing motes floating above the recovery cots & pavilion during active healing
  const healMoteMat = new THREE.MeshBasicMaterial({
    color: 0x6ee7b7,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const healMotes: { mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }[] = [];
  const moteCoords: [number, number][] = [
    [-0.72, -0.1],
    [0.24, -0.2],
    [-0.22, 0.32],
    [0.72, 0.28],
    [1.36, 0.42],
    [-0.18, -0.58]
  ];
  for (let i = 0; i < moteCoords.length; i++) {
    const [mx, mz] = moteCoords[i];
    const mote = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), healMoteMat);
    mote.position.set(mx, 0.65, mz);
    mote.visible = false;
    group.add(mote);
    healMotes.push({ mesh: mote, baseX: mx, baseZ: mz, phase: i / moteCoords.length });
  }

  // Rising volcanic ash-ember flecks dissipating off the tent when volcano-wounded soldiers are treated
  const volcAshMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const volcEmbers: { mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }[] = [];
  const emberCoords: [number, number][] = [
    [-0.6, 0.15],
    [0.25, -0.05],
    [-0.15, 0.45]
  ];
  for (let i = 0; i < emberCoords.length; i++) {
    const [ex, ez] = emberCoords[i];
    const ember = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), volcAshMat);
    ember.position.set(ex, 0.9, ez);
    ember.visible = false;
    group.add(ember);
    volcEmbers.push({ mesh: ember, baseX: ex, baseZ: ez, phase: i * 0.34 });
  }

  return {
    group,
    update: (t, _dt, snap) => {
      const isActiveHeal = Boolean(snap?.isHealing);
      const hasWaiting = (snap?.injuredCount || 0) > 0;
      const hasVolcanoWounded = (snap?.volcanoInjuredCount || 0) > 0;
      const healing = isActiveHeal || hasWaiting;
      const speed = isActiveHeal ? 1.85 : hasWaiting ? 1.25 : 0.72;

      for (let i = 0; i < steamPuffs.length; i++) {
        const u = (t * 0.55 * speed + i * 0.33) % 1;
        steamPuffs[i].position.y = 0.68 + u * 1.15;
        steamPuffs[i].position.x = 1.42 + Math.sin(t * 2.1 + i * 1.9) * 0.1;
        steamPuffs[i].scale.setScalar(0.55 + u * 0.75);
      }
      mats.herbGlow.emissiveIntensity = isActiveHeal
        ? 2.6 + Math.sin(t * 5.2) * 0.55
        : hasWaiting
        ? 1.8 + Math.sin(t * 3.2) * 0.35
        : 1.15;

      healAuraRing.visible = isActiveHeal;
      if (isActiveHeal) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
        healAuraMat.opacity = 0.16 + pulse * 0.2;
        const s = 0.96 + pulse * 0.08;
        healAuraRing.scale.set(s, s, 1);
      }

      for (let i = 0; i < healMotes.length; i++) {
        const item = healMotes[i];
        item.mesh.visible = isActiveHeal;
        if (isActiveHeal) {
          const u = (t * 0.42 + item.phase) % 1;
          item.mesh.position.y = 0.65 + u * 2.05;
          item.mesh.position.x = item.baseX + Math.sin(t * 2.6 + i * 1.5) * 0.14;
          item.mesh.position.z = item.baseZ + Math.cos(t * 2.1 + i * 1.3) * 0.12;
          item.mesh.rotation.y = t * 2.2 + i;
          const sc = Math.sin(u * Math.PI) * 1.15;
          item.mesh.scale.setScalar(Math.max(0.01, sc));
        }
      }

      const showVolcAsh = isActiveHeal && hasVolcanoWounded;
      for (let i = 0; i < volcEmbers.length; i++) {
        const item = volcEmbers[i];
        item.mesh.visible = showVolcAsh;
        if (showVolcAsh) {
          const u = (t * 0.55 + item.phase) % 1;
          item.mesh.position.y = 0.95 + u * 1.85;
          item.mesh.position.x = item.baseX + Math.cos(t * 3.1 + i * 2.1) * 0.18;
          item.mesh.position.z = item.baseZ + Math.sin(t * 2.5 + i * 1.7) * 0.14;
          const sc = (1 - u) * 1.1;
          item.mesh.scale.setScalar(Math.max(0.01, sc));
        }
      }
    }
  };
}

function buildGraveyard(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.2, 3.7, mats, true);

  // Basalt entrance pillars & prehistoric curved rib-bone archway
  for (const px of [-0.95, 0.95]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.32, 0.36), mats.basaltDark);
    pillar.position.set(px, 0.78, 1.18);
    pillar.castShadow = true;
    group.add(pillar);
  }
  const boneArch = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.085, 6, 12, Math.PI), mats.bone);
  boneArch.position.set(0, 1.36, 1.18);
  boneArch.castShadow = true;
  group.add(boneArch);

  // Weathered memorial basalt headstones & stone cairns in crescent
  const graveSpecs: [number, number, number, number][] = [
    [-1.25, -0.35, 0.88, 0.12],
    [-0.78, -1.12, 1.02, -0.08],
    [0.82, -1.08, 0.96, 0.1],
    [1.28, -0.28, 0.84, -0.14]
  ];
  for (const [gx, gz, gh, rotZ] of graveSpecs) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.42, gh, 0.18), mats.mossStone);
    slab.position.set(gx, 0.16 + gh * 0.5, gz);
    slab.rotation.y = Math.atan2(-gx, -gz);
    slab.rotation.z = rotZ;
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.16, 6), mats.dirtPad);
    mound.position.set(gx * 0.86, 0.2, gz + 0.36);
    group.add(mound);
  }

  // Central carved Schamanen-Totem altar
  const altarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.68, 0.28, 8), mats.basalt);
  altarBase.position.set(0, 0.26, -0.18);
  altarBase.castShadow = true;
  group.add(altarBase);

  const totemPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.85, 7), mats.woodDark);
  totemPole.position.set(0, 1.28, -0.18);
  totemPole.castShadow = true;
  group.add(totemPole);

  const totemWings = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.14), mats.bone);
  totemWings.position.set(0, 1.72, -0.18);
  totemWings.castShadow = true;
  group.add(totemWings);

  const totemSkull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mats.bone);
  totemSkull.position.set(0, 2.26, -0.18);
  totemSkull.castShadow = true;
  group.add(totemSkull);

  // Floating spirit-jade wisps orbiting the Shaman Totem
  const wispOrbit = new THREE.Group();
  wispOrbit.position.set(0, 1.62, -0.18);
  group.add(wispOrbit);

  const wisps: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const wisp = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), mats.spiritGlow);
    wisp.position.set(Math.cos(a) * 0.78, 0, Math.sin(a) * 0.78);
    wispOrbit.add(wisp);
    wisps.push(wisp);
  }

  return {
    group,
    update: (t, _dt, snap) => {
      const hasFallen = (snap?.fallenCount || 0) > 0;
      wispOrbit.rotation.y = t * (hasFallen ? 1.5 : 0.72);
      for (let i = 0; i < wisps.length; i++) {
        wisps[i].position.y = Math.sin(t * (hasFallen ? 3.2 : 1.7) + i * 2.1) * 0.22;
        wisps[i].scale.setScalar(hasFallen ? 1.15 + Math.sin(t * 4.0 + i) * 0.18 : 0.82);
      }
      mats.spiritGlow.emissiveIntensity = hasFallen ? 2.4 + Math.sin(t * 3.8) * 0.5 : 1.3;
    }
  };
}

function buildMarketplace(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.4, 3.7, mats, true);

  // 4 Timber pavilion corner posts
  for (const [px, pz] of [
    [-1.45, -1.05],
    [1.45, -1.05],
    [1.45, 0.92],
    [-1.45, 0.92]
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.72, 6), mats.woodDark);
    post.position.set(px, 0.98, pz);
    post.castShadow = true;
    group.add(post);
  }

  // Striped ochre & crimson pitched market awning panels
  for (let i = 0; i < 5; i++) {
    const stripeMat = i % 2 === 0 ? mats.awningGold : mats.clothRed;
    const x = -1.24 + i * 0.62;
    const panelF = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.07, 1.28), stripeMat);
    panelF.position.set(x, 1.88, 0.5);
    panelF.rotation.x = 0.26;
    panelF.castShadow = true;
    group.add(panelF);

    const panelB = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.07, 1.28), stripeMat);
    panelB.position.set(x, 1.88, -0.58);
    panelB.rotation.x = -0.26;
    panelB.castShadow = true;
    group.add(panelB);
  }

  // Two stocked wooden barter tables & trade wares (amphorae, crates, fur rolls)
  for (const tx of [-0.72, 0.72]) {
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.56, 0.64), mats.wood);
    counter.position.set(tx, 0.44, 0.15);
    counter.castShadow = true;
    group.add(counter);
  }
  const pot1 = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.34, 8), mats.clayPot);
  pot1.position.set(-0.98, 0.88, 0.12);
  pot1.castShadow = true;
  group.add(pot1);
  const pot2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.28, 8), mats.clayPot);
  pot2.position.set(-0.66, 0.85, 0.22);
  group.add(pot2);

  const furRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.46, 7), mats.paleHide);
  furRoll.rotation.z = Math.PI / 2;
  furRoll.position.set(0.62, 0.84, 0.12);
  group.add(furRoll);

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.42), mats.woodDark);
  crate.position.set(1.02, 0.88, 0.16);
  group.add(crate);

  // Tall fluttering trade banner pole
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.75, 6), mats.woodDark);
  flagPole.position.set(-1.68, 1.5, 0.96);
  flagPole.castShadow = true;
  group.add(flagPole);

  const bannerPivot = new THREE.Group();
  bannerPivot.position.set(-1.68, 2.58, 0.96);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.42, 2, 1), mats.awningGold);
  banner.position.set(0.36, -0.05, 0);
  bannerPivot.add(banner);
  group.add(bannerPivot);

  // Glowing stamina brazier lantern at front center
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.amberGlow);
  lantern.position.set(0, 1.55, 0.95);
  group.add(lantern);

  return {
    group,
    update: (t, _dt, snap) => {
      const ready = Boolean(snap?.hasMarketClaim);
      bannerPivot.rotation.y = Math.sin(t * 2.8) * 0.28;
      lantern.rotation.y = t * (ready ? 2.4 : 0.9);
      const pulse = ready ? 1.18 + Math.sin(t * 5.2) * 0.18 : 0.85;
      lantern.scale.setScalar(pulse);
    }
  };
}

function buildWarehouse(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  addTerracePad(group, 4.4, 3.8, mats, true);

  // Heavy reinforced basalt vault structure
  const vaultBody = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.38, 2.05), mats.basalt);
  vaultBody.position.set(0, 0.85, -0.2);
  vaultBody.castShadow = true;
  vaultBody.receiveShadow = true;
  group.add(vaultBody);

  // Corner basalt buttresses for fortified safe-storage silhouette
  for (const [bx, bz] of [
    [-1.32, -1.24],
    [1.32, -1.24],
    [-1.32, 0.84],
    [1.32, 0.84]
  ]) {
    const buttress = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.46, 5), mats.basaltDark);
    buttress.position.set(bx, 0.88, bz);
    buttress.castShadow = true;
    group.add(buttress);
  }

  // Steep pitched timber & thatch roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.05, 1.15, 4), mats.thatch);
  roof.position.set(0, 2.08, -0.2);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.12, 1.0, 0.96);
  roof.castShadow = true;
  group.add(roof);

  // Heavy bronze-banded double vault door
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.02, 0.14), mats.woodDark);
  doorFrame.position.set(0, 0.67, 0.84);
  group.add(doorFrame);

  for (const yOff of [0.46, 0.88]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.09, 0.18), mats.bronze);
    band.position.set(0, yOff, 0.86);
    group.add(band);
  }
  const lockEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.bronze);
  lockEmblem.position.set(0, 0.68, 0.96);
  lockEmblem.scale.set(1.0, 1.15, 0.55);
  group.add(lockEmblem);

  // Exterior stacked supply crates & barrels
  const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.48), mats.wood);
  crateA.position.set(-1.32, 0.38, 1.24);
  crateA.castShadow = true;
  group.add(crateA);
  const barrelA = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.52, 8), mats.woodDark);
  barrelA.position.set(1.26, 0.42, 1.2);
  barrelA.castShadow = true;
  group.add(barrelA);
  const barrelBand = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.08, 8), mats.bronze);
  barrelBand.position.set(1.26, 0.46, 1.2);
  group.add(barrelBand);

  return {
    group,
    update: (t) => {
      // Subtle metallic glint oscillation on vault lock emblem
      lockEmblem.rotation.z = Math.sin(t * 1.1) * 0.05;
    }
  };
}

function buildBarricade(mats: SharedMaterials): {
  group: THREE.Group;
  update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
} {
  const group = new THREE.Group();
  const wallSpan = 39.0; // Durchgehender Schutzwall über die gesamte Dorfbreite (x = -19.5 .. +19.5)
  const halfSpan = wallSpan * 0.5;
  const gateHalfW = 2.05;

  // Durchgehendes Basalt-Fundamentband unter dem gesamten Wall
  const foundation = new THREE.Mesh(
    new THREE.BoxGeometry(wallSpan + 1.2, 0.28, 2.35),
    mats.dirtPad
  );
  foundation.position.set(0, 0.14, 0.05);
  foundation.receiveShadow = true;
  group.add(foundation);

  // Zwei durchgehende Hauptwall-Flügel links und rechts vom zentralen Dorftor
  const wingLen = halfSpan - gateHalfW;
  const wingCenterOffset = gateHalfW + wingLen * 0.5;
  for (const side of [-1, 1]) {
    const wallCore = new THREE.Mesh(new THREE.BoxGeometry(wingLen, 1.02, 1.24), mats.basalt);
    wallCore.position.set(side * wingCenterOffset, 0.68, 0.0);
    wallCore.castShadow = true;
    wallCore.receiveShadow = true;
    group.add(wallCore);

    // Wehrgang / obere Basalt-Brüstung
    const walkway = new THREE.Mesh(new THREE.BoxGeometry(wingLen, 0.18, 1.44), mats.basaltDark);
    walkway.position.set(side * wingCenterOffset, 1.24, 0.0);
    walkway.castShadow = true;
    walkway.receiveShadow = true;
    group.add(walkway);

    // Äußere Zinnenkante zur Wildnis hin
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(wingLen, 0.28, 0.24), mats.stoneLight);
    parapet.position.set(side * wingCenterOffset, 1.44, 0.56);
    parapet.castShadow = true;
    group.add(parapet);
  }

  // Zentrales befestigtes Torhaus (Mitte des Schutzwalls bei x = 0)
  const gateLintel = new THREE.Mesh(new THREE.BoxGeometry(gateHalfW * 2 + 0.9, 0.54, 1.56), mats.basaltDark);
  gateLintel.position.set(0, 2.26, 0.0);
  gateLintel.castShadow = true;
  gateLintel.receiveShadow = true;
  group.add(gateLintel);

  const gateCrest = new THREE.Mesh(new THREE.BoxGeometry(gateHalfW * 2 + 0.4, 0.22, 1.66), mats.bronze);
  gateCrest.position.set(0, 2.58, 0.0);
  gateCrest.castShadow = true;
  group.add(gateCrest);

  // Schwere Torflügel mit Bronze-Bändern
  const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(gateHalfW * 1.82, 1.88, 0.24), mats.woodDark);
  gateDoor.position.set(0, 1.08, 0.14);
  gateDoor.castShadow = true;
  group.add(gateDoor);

  for (const bandY of [0.68, 1.44]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(gateHalfW * 1.76, 0.11, 0.3), mats.bronze);
    band.position.set(0, bandY, 0.14);
    group.add(band);
  }

  // Bastions-Türme entlang des gesamten Schutzwalls (inkl. Tortürme und Eckbastionen)
  const bastionXs = [-19.2, -13.4, -7.6, -2.2, 2.2, 7.6, 13.4, 19.2];
  const braziers: THREE.Mesh[] = [];
  for (let i = 0; i < bastionXs.length; i++) {
    const bx = bastionXs[i];
    const isGateTower = Math.abs(bx) < 3.0;
    const isCornerTower = Math.abs(bx) > 18.0;
    const h = isGateTower ? 2.75 : isCornerTower ? 2.35 : 2.02;
    const rTop = isGateTower ? 0.56 : 0.44;
    const rBot = isGateTower ? 0.68 : 0.54;

    const bastion = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 6), mats.basaltDark);
    bastion.position.set(bx, h * 0.5 + 0.12, 0.06);
    bastion.castShadow = true;
    bastion.receiveShadow = true;
    group.add(bastion);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop + 0.08, rTop + 0.04, 0.16, 6),
      mats.bronze
    );
    collar.position.set(bx, h + 0.12, 0.06);
    group.add(collar);

    const flame = new THREE.Mesh(
      new THREE.OctahedronGeometry(isGateTower ? 0.23 : 0.18, 0),
      mats.amberGlow
    );
    flame.position.set(bx, h + 0.36, 0.06);
    group.add(flame);
    braziers.push(flame);
  }

  // Instanced zugespitzte Hartholz-Palisaden entlang beider Wallflügel (Zero-GC InstancedMesh)
  const stakePositions: Array<{ x: number; h: number }> = [];
  for (let sx = -18.5; sx <= 18.5; sx += 0.46) {
    if (Math.abs(sx) < gateHalfW + 0.45) continue;
    const nearBastion = bastionXs.some((bx) => Math.abs(sx - bx) < 0.62);
    if (nearBastion) continue;
    const alt = Math.abs(Math.round(sx * 2)) % 2;
    stakePositions.push({ x: sx, h: 1.32 + alt * 0.24 });
  }
  const stakeGeo = new THREE.CylinderGeometry(0.035, 0.1, 1.0, 5);
  const stakeInst = new THREE.InstancedMesh(stakeGeo, mats.woodDark, stakePositions.length);
  stakeInst.castShadow = true;
  stakeInst.receiveShadow = true;
  for (let i = 0; i < stakePositions.length; i++) {
    const sp = stakePositions[i];
    _dummy.position.set(sp.x, 1.18 + sp.h * 0.35, 0.22);
    _dummy.rotation.set(0.16, (i % 5) * 0.3, 0);
    _dummy.scale.set(1, sp.h, 1);
    _dummy.updateMatrix();
    stakeInst.setMatrixAt(i, _dummy.matrix);
  }
  stakeInst.instanceMatrix.needsUpdate = true;
  stakeInst.computeBoundingSphere();
  group.add(stakeInst);

  // Instanced nach vorn gerichtete Knochen-Abwehrstacheln entlang der gesamten Front
  const spikeXs: number[] = [];
  for (let kx = -18.2; kx <= 18.2; kx += 0.92) {
    if (Math.abs(kx) < gateHalfW + 0.25) continue;
    spikeXs.push(kx);
  }
  const spikeGeo = new THREE.ConeGeometry(0.095, 0.82, 5);
  const spikeInst = new THREE.InstancedMesh(spikeGeo, mats.bone, spikeXs.length);
  spikeInst.castShadow = true;
  for (let i = 0; i < spikeXs.length; i++) {
    _dummy.position.set(spikeXs[i], 0.68, 0.88);
    _dummy.rotation.set(0.84, 0, ((i % 3) - 1) * 0.08);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    spikeInst.setMatrixAt(i, _dummy.matrix);
  }
  spikeInst.instanceMatrix.needsUpdate = true;
  spikeInst.computeBoundingSphere();
  group.add(spikeInst);

  return {
    group,
    update: (t) => {
      for (let i = 0; i < braziers.length; i++) {
        braziers[i].rotation.y = t * 1.8 + i * 0.9;
        braziers[i].scale.setScalar(0.94 + Math.sin(t * 4.2 + i * 0.8) * 0.12);
      }
    }
  };
}

/** So weit (Grundmaß) stehen Felsen und tote Bäume vom Dorf weg, damit die großen 3D-Gebäude Platz haben. */
const RAND_WEITER = 3;

function buildVolcanicEnvironment(
  scene: THREE.Object3D,
  mats: SharedMaterials,
  maxAniso: number,
  tuftCount: number
): { lavaPools: THREE.Mesh[]; villagers: VillagerAgent[] } {
  // Extended volcanic ground plane (extends far into horizon fog so no edges ever show)
  // Die Landschaft wird als Ganzes um DORF_WEITE vergrößert, deshalb hier im Grundmaß
  const spots: GroundSpot[] = BUILDING_IDS.map((id) => ({ id, ...BASE_LAYOUTS[id], radius: (BASE_LAYOUTS[id].radius * gebaeudeGroesse(id)) / DORF_WEITE }));
  const { map, bumpMap } = createGroundTexture(spots, maxAniso);
  const innerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(68, 68),
    new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 0.16,
      roughness: 0.94,
      metalness: 0.04
    })
  );
  innerGround.rotation.x = -Math.PI / 2;
  innerGround.receiveShadow = true;
  scene.add(innerGround);
  scene.add(buildVillageScenery(spots, tuftCount > 0));
  // Grasbüschel; ohne Grafikkarte weggelassen
  if (tuftCount > 0) scene.add(buildGrassTufts(spots, tuftCount));

  // Infinite outer volcanic apron seamlessly blending into fog
  const outerApron = new THREE.Mesh(
    new THREE.RingGeometry(33.2, 115, 32),
    new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.96, metalness: 0.02 })
  );
  outerApron.rotation.x = -Math.PI / 2;
  outerApron.position.y = -0.02;
  scene.add(outerApron);

  // Glowing volcanic lava fissures & magma pools ringing the outer rim (matches reference art)
  const lavaPools: THREE.Mesh[] = [];
  const fissureSpecs: [number, number, number, number, number][] = [
    [-19.5, -17.5, 4.8, 0.95, 0.45],
    [19.2, -16.8, 4.4, 0.88, -0.55],
    [-20.2, 1.8, 4.0, 0.78, 1.15],
    [20.4, 2.4, 3.8, 0.75, -1.2],
    [-16.8, 24.6, 5.2, 1.08, 0.25],
    [2.2, 25.2, 5.6, 1.18, -0.15],
    [17.4, 24.4, 4.8, 1.0, -0.38],
    [-8.4, -19.4, 4.6, 0.85, 0.18],
    [8.8, -19.2, 4.4, 0.88, -0.22]
  ];
  for (const [fx, fz, fw, fd, rot] of fissureSpecs) {
    const fissure = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd), mats.lava);
    fissure.rotation.x = -Math.PI / 2;
    fissure.rotation.z = rot;
    fissure.position.set(fx, 0.03, fz);
    scene.add(fissure);
    lavaPools.push(fissure);
  }

  // Felsen und tote Bäume am Rand dürfen in kein Gebäude ragen
  const wallZ = BASE_LAYOUTS.barricade.z;
  const beruehrtGebaeude = (x: number, z: number, r: number) =>
    spots.some((s) => Math.hypot(x - s.x, z - s.z) < s.radius + r) || (Math.abs(x) < 20 && Math.abs(z - wallZ) < 1.6 + r);

  // Instanced jagged obsidian cliff rocks around perimeter
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x413935, roughness: 0.92, metalness: 0.06 });
  const rockCount = 72;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  let seed = 4201;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const distX = RAND_WEITER + 20.4 + rand() * 6.0;
    const distZ = RAND_WEITER + 21.0 + rand() * 5.0;
    const rx = Math.cos(angle) * distX;
    const rz = Math.sin(angle) * distZ;
    const sx = 1.1 + rand() * 2.2;
    const sy = 0.8 + rand() * 2.1;
    const sz = 1.1 + rand() * 2.0;
    _dummy.position.set(rx, sy * 0.38, rz);
    _dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    _dummy.scale.set(sx, sy, sz);
    // Platz für den Vulkan und die Gebäude: dort stehende Randfelsen ausblenden
    if (Math.hypot(rx - VOLCANO.x, rz - VOLCANO.z) < VOLCANO.radius + 2.5 || beruehrtGebaeude(rx, rz, Math.max(sx, sz))) _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(i, _dummy.matrix);
    _colorA.setRGB(0.24 + rand() * 0.14, 0.21 + rand() * 0.12, 0.19 + rand() * 0.11);
    rockInst.setColorAt(i, _colorA);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  scene.add(rockInst);

  // Decorative wooden fence segments & stacked firewood near central paths
  const fenceLocations: [number, number, number][] = [
    [-4.2, -2.4, 0.35],
    [4.8, 1.8, -0.45],
    [12.2, 8.2, 0.52]
  ];
  for (const [fx, fz, rot] of fenceLocations) {
    const fg = new THREE.Group();
    fg.position.set(fx, 0, fz);
    fg.rotation.y = rot;
    for (const px of [-0.7, 0, 0.7]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.75, 5), mats.woodDark);
      post.position.set(px, 0.37, 0);
      post.castShadow = true;
      fg.add(post);
    }
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.07), mats.wood);
    bar1.position.y = 0.56;
    fg.add(bar1);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.07), mats.wood);
    bar2.position.y = 0.3;
    fg.add(bar2);
    scene.add(fg);
  }

  // Instanced charred volcanic dead trees framing the valley rim
  const treeCount = 26;
  const trunkGeo = new THREE.CylinderGeometry(0.06, 0.16, 1.85, 5);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.woodDark, treeCount);
  trunkInst.castShadow = true;
  for (let i = 0; i < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2 + 0.25;
    const rx = Math.cos(a) * (RAND_WEITER + 19.0 + rand() * 5.8);
    const rz = Math.sin(a) * (RAND_WEITER + 19.8 + rand() * 5.2);
    const sc = 0.8 + rand() * 0.8;
    _dummy.position.set(rx, 0.85 * sc, rz);
    _dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    _dummy.scale.set(sc, sc, sc);
    if (beruehrtGebaeude(rx, rz, 0.5)) _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(i, _dummy.matrix);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  scene.add(trunkInst);

  // Animated tribal villagers strolling between the central bonfire & workplaces
  const routes: [THREE.Vector2, THREE.Vector2][] = [
    [new THREE.Vector2(-2.2, 2.2), new THREE.Vector2(5.2, -4.8)],
    [new THREE.Vector2(2.4, 1.8), new THREE.Vector2(-6.8, -1.4)],
    [new THREE.Vector2(-2.8, 0.8), new THREE.Vector2(-6.6, 5.4)],
    [new THREE.Vector2(3.0, 0.4), new THREE.Vector2(6.8, 4.8)],
    [new THREE.Vector2(0.6, 3.0), new THREE.Vector2(-4.4, 9.2)],
    [new THREE.Vector2(-1.2, -3.2), new THREE.Vector2(-4.8, -6.2)],
    [new THREE.Vector2(1.8, -3.0), new THREE.Vector2(6.8, -1.2)],
    [new THREE.Vector2(0.0, 3.4), new THREE.Vector2(4.2, 9.6)]
  ];

  const villagers: VillagerAgent[] = [];
  for (let i = 0; i < routes.length; i++) {
    const fig = createTribalFigure(mats, i % 2 === 0 ? mats.tunicA : mats.tunicB, false);
    fig.group.scale.setScalar(0.86);
    scene.add(fig.group);
    villagers.push({
      group: fig.group,
      leftLeg: fig.leftLeg,
      rightLeg: fig.rightLeg,
      from: routes[i][0],
      to: routes[i][1],
      progress: (i * 0.27) % 1,
      speed: 0.11 + (i % 3) * 0.025,
      dir: i % 2 === 0 ? 1 : -1,
      phase: i * 1.4
    });
  }

  return { lavaPools, villagers };
}

/** Flamme für eine kleine Feuerstelle im Modell; Größe 1 = 1,7 hoch, deshalb stark verkleinert benutzen. */
function createPitFlame(outer: THREE.Material, inner: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const o = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.7, 7), outer);
  o.position.y = 0.7;
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.05, 6), inner);
  c.position.y = 0.45;
  g.add(o, c);
  return g;
}

/** Gebäude als 3D-Modell; in den Feuerstellen (Heldenhöhle, Wohnhaus, Jagdhütte, Marktplatz) brennen kleine Flammen. */
function buildSiteModel(mats: SharedMaterials, site: SiteModelInstance) {
  const group = new THREE.Group().add(site.object);
  // Dunkler als die Grundfarben, wie beim Signalfeuer
  const outer = mats.flameOuter.clone();
  const inner = mats.flameInner.clone();
  outer.emissiveIntensity = 1.2;
  inner.emissiveIntensity = 1.5;
  const flames = site.firePits.map((p) => {
    const f = createPitFlame(outer, inner);
    f.position.set(p.x, p.y, p.z);
    f.scale.setScalar(site.flameScale);
    group.add(f);
    return f;
  });
  return {
    group,
    update: (t: number) => {
      flames.forEach((f, i) => {
        const ph = i * 1.7;
        const fl = 0.88 + Math.sin(t * 9.5 + ph) * 0.1 + Math.sin(t * 15.3 + ph * 2) * 0.06;
        f.scale.y = site.flameScale * fl;
        f.rotation.y = t * 1.2 + ph;
      });
    }
  };
}

class Village3DController implements Village3DAPI {
  private mountEl: HTMLElement | null = null;
  private labelLayerEl: HTMLElement | null = null;
  private onSelectBuilding: ((id: BuildingId) => void) | null = null;
  private selectedId: BuildingId | null = null;
  /** Wo die Knopfleiste gerade steht (`null` = keine offen) */
  private actionBarBox: { x: number; y: number; w: number; h: number } | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private checkContext: () => void = () => {};
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private isSoftGl = false;
  private visible = true;
  private initialized = false;
  private rafHandle = 0;
  private uploadQueue: THREE.Texture[] = [];
  private lastTime = 0;
  private elapsed = 0;

  private rigs = new Map<BuildingId, BuildingRig>();
  private labelEls = new Map<BuildingId, HTMLButtonElement>();
  private hitMeshes: THREE.Mesh[] = [];
  private hoveredId: BuildingId | null = null;

  private lavaPools: THREE.Mesh[] = [];
  private villagers: VillagerAgent[] = [];
  private bonfireLight: THREE.PointLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private fog: THREE.FogExp2 | null = null;
  private sharedMats: SharedMaterials | null = null;
  private tierMatsCache = new Map<number, SharedMaterials>();
  private maxAniso = 4;
  private activeSettlementSkinId = 'default';
  private bonfireSkinGroup: THREE.Group | null = null;
  private bonfireSkinPivot: THREE.Group | null = null;
  private bonfireSkinBuiltId = '';
  private bonfireSkinParticles: Array<{
    mesh: THREE.Mesh;
    baseX: number;
    baseY: number;
    baseZ: number;
    speed: number;
    phase: number;
    rise: number;
  }> = [];
  private bonfireSkinMainMat: THREE.MeshStandardMaterial | null = null;
  private bonfireSkinBackMat: THREE.MeshBasicMaterial | null = null;
  private bonfireSkinShadowMat: THREE.MeshBasicMaterial | null = null;
  private settlementSkinTextures = new Map<string, THREE.Texture>();
  private skinTextureLoader = new THREE.TextureLoader();

  // 3D Bonfire rising ember particles
  private emberInst: THREE.InstancedMesh | null = null;
  /** Höhe und Breite, aus der die Glut aufsteigt (beim 3D-Modell die Feuerschale); `model` = Modell steht da */
  private emberOrigin = { x: 0, z: 0, y: 2.0, spread: 1.1, model: false };
  private emberMotes: EmberMote[] = [];

  // Camera pan & zoom state (direction strictly locked!)
  private panX = 0;
  private panZ = 0.6;
  private targetPanX = 0;
  private targetPanZ = 0.6;
  private zoomDist = 22.8;
  private targetZoomDist = 22.8;

  // Pointer drag / pinch state
  private activePointers = new Map<number, { x: number; y: number }>();
  private dragging = false;
  private dragMoved = false;
  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginPanX = 0;
  private dragOriginPanZ = 0;
  private pinchStartDist = 0;
  private pinchStartZoom = 22.8;

  private rawSnapshot: VillageSnapshot | null = null;
  private lastSnapshot: VillageSnapshot = {
    ember: 100,
    overheat: false,
    autoFeedActive: true,
    weatherPhase: 'calm',
    weatherType: 'cold',
    popTotal: 10,
    buildings: []
  };
  private snapMap = new Map<BuildingId, BuildingSnapshot>();

  public init(
    mountEl: HTMLElement,
    labelLayerEl: HTMLElement,
    callbacks: { onSelectBuilding: (id: BuildingId) => void }
  ): void {
    if (this.initialized) return;
    this.mountEl = mountEl;
    this.labelLayerEl = labelLayerEl;
    this.onSelectBuilding = callbacks.onSelectBuilding;
    this.isSoftGl = detectSoftwareWebGL();

    const width = Math.max(1, mountEl.clientWidth || 380);
    const height = Math.max(1, mountEl.clientHeight || 620);

    const renderer = this.createRenderer();
    renderer.setSize(width, height, false);
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x16110e);
    this.fog = new THREE.FogExp2(0x18120e, 0.0155);
    scene.fog = this.fog;
    this.scene = scene;

    // Mandatory PMREM RoomEnvironment for rich PBR specular response on all devices
    scene.environment = roomEnvironment(renderer);
    scene.environmentIntensity = 0.62;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.5, 160);
    camera.layers.enable(0);
    this.camera = camera;

    // Warm-cool 3-point volcanic twilight lighting
    const hemi = new THREE.HemisphereLight(0x8ca8e0, 0x4a2c1a, 0.74);
    scene.add(hemi);
    this.hemiLight = hemi;

    const key = new THREE.DirectionalLight(0xffb873, 1.9);
    key.position.set(19, 19, 11);
    key.castShadow = !this.isSoftGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 4;
    key.shadow.camera.far = 95;
    key.shadow.camera.left = -28;
    key.shadow.camera.right = 28;
    key.shadow.camera.top = 28;
    key.shadow.camera.bottom = -28;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.025;
    scene.add(key);
    this.keyLight = key;

    const rim = new THREE.DirectionalLight(0x6f9ff0, 0.62);
    rim.position.set(-15, 12, -16);
    scene.add(rim);

    // Central Signalfeuer flickering warm PointLight
    const fireLight = new THREE.PointLight(0xff7a22, 16, 26, 1.55);
    fireLight.position.set(0, 3.2, 0);
    scene.add(fireLight);
    this.bonfireLight = fireLight;

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.maxAniso = maxAniso;
    const mats = createSharedMaterials(maxAniso);
    this.sharedMats = mats;
    this.tierMatsCache.clear();
    this.tierMatsCache.set(0, mats);

    // Build terrain, lava fissures, perimeter cliffs, dead trees, and strolling villagers
    const landscape = new THREE.Group();
    landscape.scale.setScalar(DORF_WEITE);
    scene.add(landscape);
    const env = buildVolcanicEnvironment(landscape, mats, maxAniso, this.isSoftGl ? 0 : 1400);
    this.lavaPools = env.lavaPools;
    this.villagers = env.villagers;

    // Build all 15 animated composite 3D buildings
    this.buildAllBuildings(scene, mats);

    // 3D rising bonfire embers via InstancedMesh
    this.initEmberParticles(scene);

    // Adjust initial zoom for narrow portrait vs wider viewport
    const initialZoom = width < 440 ? 28.2 : 24.6;
    this.zoomDist = initialZoom;
    this.targetZoomDist = initialZoom;
    this.applyCameraTransform();

    this.bindInputEvents(renderer.domElement);
    this.checkContext = guardView({
      name: 'Dorf',
      mount: mountEl,
      scene,
      renderer: () => this.renderer,
      visible: () => this.visible,
      create: () => this.createRenderer(),
      adopt: (fresh) => {
        this.renderer = fresh;
        this.uploadQueue = texturesToUpload(scene);
        this.resize();
      },
      report: reportContext
    });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(mountEl);

    this.initialized = true;
    if (villageTestModeRequested()) mountVillageTestPanel(() => this.syncState(this.rawSnapshot ?? this.lastSnapshot));
    this.lastTime = performance.now();
    this.syncState(this.rawSnapshot ?? this.lastSnapshot);
    this.scheduleNextFrame();
  }

  private createRenderer(): THREE.WebGLRenderer {
    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftGl,
      powerPreference: 'high-performance',
      alpha: false
    });
    renderer.setPixelRatio(this.isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    registerPerfRenderer('Dorf', renderer);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !this.isSoftGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    return renderer;
  }

  private getTierMaterials(epicTier: number): SharedMaterials {
    const base = this.sharedMats!;
    let cached = this.tierMatsCache.get(epicTier);
    if (!cached) {
      cached = createTierMaterialVariant(base, epicTier);
      this.tierMatsCache.set(epicTier, cached);
    }
    return cached;
  }

  private buildBuildingVariantForTier(
    id: BuildingId,
    epicTier: number
  ): {
    group: THREE.Group;
    epicTiers: THREE.Group[];
    builtUpdate: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
    epicUpdate: (t: number, activeTier: number) => void;
  } {
    const mats = this.getTierMaterials(epicTier);
    const lay = BUILDING_LAYOUTS[id];
    const builders: Record<
      BuildingId,
      () => {
        group: THREE.Group;
        update: (t: number, dt: number, snap: BuildingSnapshot | undefined, g: VillageSnapshot) => void;
      }
    > = {
      bonfire: () => buildBonfire(mats, epicTier),
      hut: () => buildHutCluster(mats),
      quarry: () => buildQuarry(mats),
      lumber: () => buildLumber(mats),
      hunter: () => buildHunter(mats),
      slinger: () => buildSlinger(mats),
      clubman: () => buildClubman(mats),
      dinorider: () => buildDinorider(mats),
      hero_cave: () => buildHeroCave(mats),
      workshop: () => buildWorkshop(mats),
      scout: () => buildScout(mats),
      infirmary: () => buildInfirmary(mats),
      graveyard: () => buildGraveyard(mats),
      marketplace: () => buildMarketplace(mats),
      warehouse: () => buildWarehouse(mats),
      stable: () => buildStable(mats),
      tavern: () => buildTavern(mats),
      barricade: () => buildBarricade(mats)
    };

    // Gebäude mit 3D-Modell (villageModels.ts): der Stufe, sonst die alten Formen als Notlauf
    const site = isSiteModelId(id) ? cloneSiteModel(id, epicTier) : null;
    const built = site ? buildSiteModel(mats, site) : builders[id]();
    if (site) built.group.userData.siteTier = site.tier;
    // Das Signalfeuer-Modell bringt seine Details selbst mit, die Zusatzringe der Ausbaustufen passen nicht dazu
    const hasModel = site !== null || (id === 'bonfire' && cloneBonfireModel(epicTier) !== null);
    const epicUpgrade = hasModel ? { tiers: [] as THREE.Group[], update: () => {} } : buildEpicUpgradeRig(id, lay, mats);
    for (let ti = 0; ti < epicUpgrade.tiers.length; ti++) {
      const tg = epicUpgrade.tiers[ti];
      tg.visible = epicTier >= ti + 1;
      built.group.add(tg);
    }
    return {
      group: built.group,
      epicTiers: epicUpgrade.tiers,
      builtUpdate: built.update,
      epicUpdate: epicUpgrade.update
    };
  }

  private buildAllBuildings(scene: THREE.Scene, mats: SharedMaterials): void {
    for (const id of BUILDING_IDS) {
      const lay = BUILDING_LAYOUTS[id];
      const root = new THREE.Group();
      root.position.set(lay.x, 0, lay.z);

      if (id === 'barricade') {
        // Durchgehender Kontaktschatten unter dem gesamten Südwall
        const wallShadow = new THREE.Mesh(new THREE.PlaneGeometry(40.2, 3.1), mats.shadowDisc);
        wallShadow.rotation.x = -Math.PI / 2;
        wallShadow.position.set(0, 0.025, 0.1);
        root.add(wallShadow);
      } else {
        addContactShadow(root, lay.radius, mats);
      }

      const variant = this.buildBuildingVariantForTier(id, 0);
      root.add(variant.group);

      let unbuilt: THREE.Group;
      let lockedPad: THREE.Group | null = null;
      if (id === 'barricade') {
        // Unbebauter Bauplatz über die gesamte untere Dorfbreite (erst ab SF 3 aktiv)
        unbuilt = new THREE.Group();
        const strip = new THREE.Mesh(new THREE.BoxGeometry(39.0, 0.14, 1.65), mats.dirtPad);
        strip.position.set(0, 0.07, 0.05);
        strip.receiveShadow = true;
        unbuilt.add(strip);
        const postGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.75, 5);
        for (let px = -19.0; px <= 19.0; px += 3.8) {
          const post = new THREE.Mesh(postGeo, mats.woodDark);
          post.position.set(px, 0.38, 0.05);
          post.castShadow = true;
          unbuilt.add(post);
        }
        const rope = new THREE.Mesh(new THREE.BoxGeometry(38.4, 0.06, 0.06), mats.thatch);
        rope.position.set(0, 0.56, 0.05);
        unbuilt.add(rope);

        // Kompakter gesperrter Slot vor SF 3 (kein riesiger Wall-Bauplatz vor Freischaltung)
        lockedPad = createUnbuiltPlot(2.1, mats);
        lockedPad.visible = false;
        root.add(lockedPad);
      } else {
        unbuilt = createUnbuiltPlot(lay.radius, mats);
      }
      unbuilt.visible = false;
      root.add(unbuilt);
      root.userData.lockedPad = lockedPad;

      const scaffold = createScaffoldOverlay(id === 'barricade' ? 3.2 : lay.radius, mats);
      if (id === 'barricade') {
        // Zusätzliche Baugerüst-Balken links und rechts über den Wall
        const sideBeamGeo = new THREE.BoxGeometry(36.0, 0.1, 0.12);
        const topRail = new THREE.Mesh(sideBeamGeo, mats.woodDark);
        topRail.position.set(0, 1.45, 0.92);
        scaffold.group.add(topRail);
      }
      root.add(scaffold.group);

      // Dedicated raycast hit mesh on Layer 1 so raycasts never touch visual submeshes
      const hitMesh = new THREE.Mesh(
        id === 'barricade'
          ? new THREE.BoxGeometry(39.2, lay.hitHeight, 2.8)
          : new THREE.CylinderGeometry(lay.radius * 0.92, lay.radius * 1.0, lay.hitHeight, 8),
        mats.hitMat
      );
      hitMesh.position.y = lay.hitHeight * 0.5;
      hitMesh.layers.set(1);
      hitMesh.userData.buildingId = id;
      root.add(hitMesh);
      this.hitMeshes.push(hitMesh);

      scene.add(root);

      const rig: BuildingRig = {
        id,
        root,
        builtGroup: variant.group,
        unbuiltGroup: unbuilt,
        scaffoldGroup: scaffold.group,
        epicTiers: variant.epicTiers,
        currentEpicTier: 0,
        evolvePop: 0,
        tapPop: 0,
        builtUpdate: variant.builtUpdate,
        epicUpdate: variant.epicUpdate,
        hitMesh,
        labelAnchor: new THREE.Vector3(lay.x, lay.labelOffsetY, lay.z + lay.labelOffsetZ),
        baseScale: 1,
        hoverAmount: 0,
        animate: (t, dt, snap, g) => {
          if (snap && snap.level > 0) {
            rig.builtUpdate(t, dt, snap, g);
            if (rig.currentEpicTier > 0) {
              rig.epicUpdate(t, rig.currentEpicTier);
            }
          }
          if (scaffold.group.visible) {
            scaffold.hammerPivot.rotation.z = -0.3 + Math.sin(t * 7.2) * 0.55;
          }
        }
      };

      this.rigs.set(id, rig);
    }
  }

  private initEmberParticles(scene: THREE.Scene): void {
    const count = 42;
    const geo = new THREE.OctahedronGeometry(0.06, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffa642 });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.frustumCulled = false;
    scene.add(inst);
    this.emberInst = inst;

    for (let i = 0; i < count; i++) {
      this.emberMotes.push({
        x: (Math.random() - 0.5) * 1.4,
        y: 2.0 + Math.random() * 4.5,
        z: (Math.random() - 0.5) * 1.4,
        vx: (Math.random() - 0.5) * 0.5,
        vy: 0.9 + Math.random() * 1.4,
        vz: (Math.random() - 0.5) * 0.5,
        age: Math.random() * 2.5,
        life: 1.8 + Math.random() * 1.8,
        size: 0.65 + Math.random() * 0.85
      });
    }
  }

  public syncState(raw: VillageSnapshot): void {
    this.rawSnapshot = raw;
    const snapshot = applyVillageOverride(raw, villageOverride);
    this.lastSnapshot = snapshot;
    this.snapMap.clear();
    for (const b of snapshot.buildings) {
      this.snapMap.set(b.id, b);
    }

    if (!this.initialized || !this.labelLayerEl) return;

    const nextSkinId = normalizeSettlementSkinId(snapshot.activeSettlementSkin);
    const activeSkinDef = getSettlementSkinById(nextSkinId);
    const hasCustomBonfireSkin = nextSkinId !== 'default' && Boolean(activeSkinDef.imageUrl);
    if (nextSkinId !== this.activeSettlementSkinId) {
      this.applyBonfireSkin(nextSkinId);
    }

    const EPIC_ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

    // Visual Evolution Logic: Check building level and swap the 3D model for a more epic variant at multiples of 5 (Lv 5, 10, 15, 20, 25)
    for (const b of snapshot.buildings) {
      const rig = this.rigs.get(b.id);
      if (!rig) continue;
      const isVisibleInUi = b.isVisible !== false;
      const isBuilt = b.level > 0;
      const epicTier = isBuilt ? Math.min(5, Math.floor(b.level / 5)) : 0;

      if (isBuilt && rig.currentEpicTier !== epicTier && this.sharedMats) {
        // Swap out the old 3D model group for the new epic tier 3D model variant
        rig.root.remove(rig.builtGroup);
        const swapped = this.buildBuildingVariantForTier(b.id, epicTier);
        rig.root.add(swapped.group);
        rig.builtGroup = swapped.group;
        rig.epicTiers = swapped.epicTiers;
        rig.builtUpdate = swapped.builtUpdate;
        rig.epicUpdate = swapped.epicUpdate;
        rig.currentEpicTier = epicTier;
        rig.evolvePop = 1.0;
      }
      if (b.id === 'bonfire') this.fitBonfireToModel(rig);
      if (b.id === 'bonfire' && isBuilt) this.ensureBonfireTier(epicTier);
      if (isSiteModelId(b.id)) {
        this.fitSiteToModel(b.id, rig);
        if (isBuilt) this.ensureSiteTier(b.id, epicTier);
        // Alte Ausbaustufen freigeben, sobald die neue wirklich steht
        if (isBuilt && rig.builtGroup.userData.siteTier === epicTier) dropOtherSiteTiers(b.id, epicTier);
      }

      const replaceWithCustomSkin = b.id === 'bonfire' && hasCustomBonfireSkin && isBuilt;
      const lockedPadGroup = (rig.root.userData.lockedPad as THREE.Group | null) || null;
      const useCompactLockedPad = Boolean(lockedPadGroup && !isBuilt && b.isLocked);
      rig.root.visible = isVisibleInUi;
      rig.hitMesh.visible = isVisibleInUi;
      rig.builtGroup.visible = isVisibleInUi && isBuilt && !replaceWithCustomSkin;
      rig.unbuiltGroup.visible = isVisibleInUi && !isBuilt && !useCompactLockedPad;
      if (lockedPadGroup) {
        lockedPadGroup.visible = isVisibleInUi && useCompactLockedPad;
      }
      rig.scaffoldGroup.visible = isVisibleInUi && b.isBuilding;
      if (b.id === 'bonfire' && this.bonfireSkinGroup) {
        this.bonfireSkinGroup.visible = isVisibleInUi && replaceWithCustomSkin;
      }
      for (let ti = 0; ti < rig.epicTiers.length; ti++) {
        rig.epicTiers[ti].visible = isBuilt && !replaceWithCustomSkin && epicTier >= ti + 1;
      }
      rig.baseScale = isBuilt
        ? 0.82 + Math.min(0.16, Math.max(0, b.level - 1) * 0.004 + epicTier * 0.014)
        : 0.84;

      let btn = this.labelEls.get(b.id);
      if (!isVisibleInUi) {
        if (this.hoveredId === b.id) this.hoveredId = null;
        if (btn) {
          btn.style.display = 'none';
          btn.style.opacity = '0';
          btn.style.pointerEvents = 'none';
          btn.setAttribute('aria-hidden', 'true');
        }
        continue;
      }

      // Create or update floating HTML label plate without destroying DOM node
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.building = b.id;
        btn.className = 'b-node b-node-3d';
        this.labelLayerEl.appendChild(btn);
        this.labelEls.set(b.id, btn);
      }
      btn.style.display = '';
      btn.removeAttribute('aria-hidden');

      const classes = [
        'b-node',
        'b-node-3d',
        `epic-tier-${epicTier}`,
        b.isMain ? 'is-bonfire' : '',
        b.isHeroCave ? 'is-hero-cave' : '',
        b.level === 0 ? 'unbuilt' : '',
        b.isLocked ? 'locked-node' : ''
      ]
        .filter(Boolean)
        .join(' ');
      if (btn.className !== classes) btn.className = classes;
      const unlockHint = b.isLocked && b.unlockHint ? b.unlockHint : '';
      if (unlockHint) {
        btn.title = unlockHint;
        btn.dataset.unlockHint = unlockHint;
      } else {
        btn.removeAttribute('title');
        delete btn.dataset.unlockHint;
      }
      btn.setAttribute(
        'aria-label',
        unlockHint ? `${b.name} (${unlockHint})` : `${b.name}, Stufe ${b.level} (${getBuildingEpicTierDisplayMeta(epicTier).title})`
      );

      const lockBadge = b.isLocked
        ? `<span class="b-lock-badge" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span>`
        : '';

      const epicBadge =
        epicTier > 0
          ? `<span class="b-epic-badge tier-${epicTier}" title="${getBuildingEpicTierDisplayMeta(epicTier).title} (ab Stufe ${epicTier * 5})">★${EPIC_ROMAN[epicTier]}</span>`
          : '';

      const progBar =
        b.progressPct !== null
          ? `<div class="b-mini-progress"><div class="b-mini-progress-fill" style="width:${b.progressPct.toFixed(1)}%"></div></div>`
          : '';

      const nextHtml = `<div class="b-caption">${lockBadge}${epicBadge}<span class="b-name">${b.shortName}</span><span class="b-meta ${b.metaClass}">${b.metaText}</span>${progBar}</div>`;
      if (btn.innerHTML !== nextHtml) {
        btn.innerHTML = nextHtml;
      }
    }

    this.updateLabelPositions();
  }

  /** Lädt das Signalfeuer-Modell der Stufe nach; bis dahin (und bei Fehler) steht das alte aus Formen oder die nächste geladene Stufe da. */
  private ensureBonfireTier(tier: number): void {
    if (!villageModelsEnabled() || bonfireTierLoaded(tier)) return;
    void loadBonfireTier(tier).then((m) => {
      const rig = this.rigs.get('bonfire');
      if (m && this.initialized && rig && rig.currentEpicTier === tier) this.rebuildWithModel('bonfire');
    });
  }

  private ensureSiteTier(id: SiteModelId, tier: number): void {
    if (!villageModelsEnabled() || siteTierLoaded(id, tier)) return;
    void loadSiteTier(id, tier).then((m) => {
      const rig = this.rigs.get(id);
      if (m && this.initialized && rig && rig.currentEpicTier === tier) this.rebuildWithModel(id);
    });
  }

  /** Klickfläche und Beschriftung an das breitere Modell anpassen. */
  private fitSiteToModel(id: SiteModelId, rig: BuildingRig): void {
    const lay = BUILDING_LAYOUTS[id];
    const inst = cloneSiteModel(id, rig.currentEpicTier);
    const k = inst ? Math.max(1, (inst.width * 0.46) / (lay.radius * 0.96)) : 1;
    rig.hitMesh.scale.set(k, 1, k);
    rig.labelAnchor.z = lay.z + (inst ? Math.max(lay.labelOffsetZ, inst.width * 0.5 * 0.85 * gebaeudeGroesse(id)) : lay.labelOffsetZ);
  }

  /** Tauscht ein Gebäude gegen die gerade passende Fassung (Modell oder Formen), gleiche Stelle wie der Stufenwechsel. */
  private rebuildWithModel(id: BuildingId): void {
    const rig = this.rigs.get(id);
    if (!rig || !this.sharedMats) return;
    rig.root.remove(rig.builtGroup);
    const swapped = this.buildBuildingVariantForTier(id, rig.currentEpicTier);
    rig.root.add(swapped.group);
    rig.builtGroup = swapped.group;
    rig.epicTiers = swapped.epicTiers;
    rig.builtUpdate = swapped.builtUpdate;
    rig.epicUpdate = swapped.epicUpdate;
    if (id === 'bonfire') this.fitBonfireToModel(rig);
    this.syncState(this.rawSnapshot ?? this.lastSnapshot);
  }

  /** Klickfläche und Licht an das gezeigte Signalfeuer anpassen (Festung ist größer als der Turm). */
  private fitBonfireToModel(rig: BuildingRig): void {
    const lay = BUILDING_LAYOUTS.bonfire;
    const inst = cloneBonfireModel(rig.currentEpicTier);
    if (inst) {
      const k = (inst.width * 0.46) / (lay.radius * 0.96);
      const hk = (inst.height * 0.95) / lay.hitHeight;
      rig.hitMesh.scale.set(k, hk, k);
      rig.hitMesh.position.y = (lay.hitHeight * hk) / 2;
      if (this.bonfireLight) this.bonfireLight.position.set(inst.bowlX, inst.bowlY + 0.9, inst.bowlZ);
      this.emberOrigin = { x: inst.bowlX, z: inst.bowlZ, y: inst.bowlY, spread: 1.1 * inst.flameScale, model: true };
      // Beschriftung vor die breitere Festung legen statt mitten hinein
      rig.labelAnchor.z = lay.z + Math.max(lay.labelOffsetZ, inst.width * 0.5 * 0.92);
    } else {
      this.emberOrigin = { x: 0, z: 0, y: 2.0, spread: 1.1, model: false };
      rig.labelAnchor.z = lay.z + lay.labelOffsetZ;
      rig.hitMesh.scale.set(1, 1, 1);
      rig.hitMesh.position.y = lay.hitHeight * 0.5;
      if (this.bonfireLight) this.bonfireLight.position.set(0, 3.2, 0);
    }
  }

  private getOrLoadSettlementSkinTexture(imageUrl: string): THREE.Texture {
    let tex = this.settlementSkinTextures.get(imageUrl);
    if (!tex) {
      tex = imageUrl.endsWith(OBSIDIAN_MARK) ? loadObsidianTexture(imageUrl) : this.skinTextureLoader.load(imageUrl);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.maxAniso;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      this.settlementSkinTextures.set(imageUrl, tex);
    }
    return tex;
  }

  private applyBonfireSkin(skinId: string): void {
    this.activeSettlementSkinId = normalizeSettlementSkinId(skinId);
    const bonfireRig = this.rigs.get('bonfire');
    if (!bonfireRig || !this.sharedMats) return;

    const skinDef = getSettlementSkinById(this.activeSettlementSkinId);
    if (!skinDef.imageUrl || this.activeSettlementSkinId === 'default') {
      if (this.bonfireSkinGroup) {
        this.bonfireSkinGroup.visible = false;
      }
      return;
    }

    const tex = this.getOrLoadSettlementSkinTexture(skinDef.imageUrl);
    // Jeder Skin hat eigene Maße und Effekte, deshalb beim Wechsel neu bauen
    if (this.bonfireSkinGroup && this.bonfireSkinBuiltId !== this.activeSettlementSkinId) {
      bonfireRig.root.remove(this.bonfireSkinGroup);
      this.bonfireSkinGroup = null;
    }
    if (!this.bonfireSkinGroup) {
      this.bonfireSkinBuiltId = this.activeSettlementSkinId;
      // Grounded 2.5D Signalfeuer replacement mounted strictly inside bonfireRig.root (Layer 0 only).
      // Bottom-foundation pivot stays locked to (0, 0, 0); hitMesh (Layer 1), zoom math & all other buildings remain untouched.
      const g = new THREE.Group();
      const mats = this.sharedMats;

      // Ein Gemälde mit eigener Grundfläche (Raute) liegt mit deren Mitte auf dem Feuerplatz statt auf der Unterkante zu stehen
      const painted = skinEffects(this.activeSettlementSkinId);
      const planeHeight = painted ? PAINTED_VILLAGE_HEIGHT : 5.55;
      // Anteil der Bildhöhe (von oben), der im Ursprung der Fläche liegt
      const originV = painted ? (PAINTED_GROUND_Y - painted.crop.y) / painted.crop.height : 0.93;
      const planeShift = planeHeight * (originV - 0.5);
      const planeWidth = planeHeight * Math.max(0.45, skinDef.aspectRatio);
      const camPitch = Math.atan2(FIXED_CAM_DIR.y, FIXED_CAM_DIR.z);

      // 1. Soft dark elliptical contact shadow hugging the lower fortress island & water moat
      const outerShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(planeWidth * 1.24, planeWidth * 0.82),
        mats.shadowDisc
      );
      outerShadow.rotation.x = -Math.PI / 2;
      outerShadow.position.set(0, 0.028, 0.14);
      outerShadow.renderOrder = 0;
      g.add(outerShadow);

      const coreShadowMat = mats.shadowDisc.clone();
      coreShadowMat.opacity = 0.88;
      const coreShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(planeWidth * 0.88, planeWidth * 0.58),
        coreShadowMat
      );
      coreShadow.rotation.x = -Math.PI / 2;
      coreShadow.position.set(0, 0.032, 0.08);
      coreShadow.renderOrder = 1;
      g.add(coreShadow);

      if (painted) {
        coreShadow.visible = false; // die Grundfläche ist im Bild schon gemalt
        outerShadow.position.set(0, 0.028, 0);
      }

      // 2. Subtle directional silhouette cast shadow falling softly opposite Key Light (+14, +24, +15)
      const shadowGeo = new THREE.PlaneGeometry(planeWidth * 1.02, planeHeight * 0.82);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: tex,
        color: 0x050403,
        transparent: true,
        opacity: 0.3,
        depthWrite: false
      });
      const castShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      castShadowMesh.rotation.x = -Math.PI / 2;
      castShadowMesh.rotation.z = 0.24;
      castShadowMesh.position.set(-0.52, 0.035, -0.82);
      castShadowMesh.renderOrder = 1;
      castShadowMesh.visible = !painted; // ein schräger Schatten ließe die Festung schweben
      g.add(castShadowMesh);
      this.bonfireSkinShadowMat = shadowMat;

      // 3. Bottom-anchored 2.5D pivot group (exact foundation origin at local (0, 0, 0) — never drifts on zoom/pan)
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.04, painted ? 0 : 0.12);
      g.add(pivot);
      this.bonfireSkinPivot = pivot;

      // Subtle dark silhouette edge-depth rim behind the sprite for carved 2.5D thickness
      const backGeo = new THREE.PlaneGeometry(planeWidth * 1.016, planeHeight * 1.014);
      backGeo.translate(0, planeShift, 0);
      const backMat = new THREE.MeshBasicMaterial({
        map: tex,
        color: 0x15100d,
        transparent: true,
        opacity: 0.54,
        alphaTest: 0.08,
        depthWrite: true
      });
      const backMesh = new THREE.Mesh(backGeo, backMat);
      backMesh.rotation.x = -camPitch;
      backMesh.position.set(-0.04, -0.02, -0.1);
      backMesh.renderOrder = 2;
      backMesh.visible = !painted;
      pivot.add(backMesh);
      this.bonfireSkinBackMat = backMat;

      // Primary distortion-free 2.5D fortress sprite perpendicular to FIXED_CAM_DIR
      const mainGeo = new THREE.PlaneGeometry(planeWidth, planeHeight);
      mainGeo.translate(0, planeShift, 0);
      const mainMat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.1,
        depthWrite: true,
        roughness: 0.74,
        metalness: 0.03,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: tex,
        emissiveIntensity: 0.62
      });
      const mainMesh = new THREE.Mesh(mainGeo, mainMat);
      mainMesh.rotation.x = -camPitch;
      mainMesh.position.set(0, 0, 0);
      mainMesh.renderOrder = 3;
      pivot.add(mainMesh);
      this.bonfireSkinMainMat = mainMat;

      if (painted) {
        const { crop } = painted;
        const effects = createPaintedEffects(painted.effects, crop.x + crop.width / 2, PAINTED_GROUND_Y, planeHeight / crop.height);
        mainMesh.add(effects.group);
        showPaintedColors(mainMat);
        pivot.userData.paintedEffects = effects;
      }

      // 4. Calm tiny ambient 2.5D particles (warm torch embers & pale waterfall mist motes)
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
      const particleSpecs: Array<{
        x: number;
        y: number;
        z: number;
        speed: number;
        phase: number;
        rise: number;
        isMist: boolean;
      }> = [
        { x: 0.58, y: 2.7, z: -0.95, speed: 0.42, phase: 0.0, rise: 0.85, isMist: false },
        { x: -1.12, y: 1.05, z: 0.48, speed: 0.36, phase: 1.7, rise: 0.75, isMist: false },
        { x: 1.08, y: 1.12, z: 0.38, speed: 0.38, phase: 3.2, rise: 0.72, isMist: false },
        { x: -0.08, y: 1.45, z: -0.25, speed: 0.32, phase: 0.9, rise: 0.65, isMist: true },
        { x: 0.22, y: 0.92, z: 0.12, speed: 0.28, phase: 2.4, rise: 0.58, isMist: true },
        { x: -0.34, y: 2.05, z: -0.62, speed: 0.34, phase: 4.1, rise: 0.62, isMist: true }
      ];
      this.bonfireSkinParticles = [];
      for (const ps of painted ? [] : particleSpecs) {
        const mesh = new THREE.Mesh(sparkGeo, ps.isMist ? mistMat : emberMat);
        mesh.position.set(ps.x, ps.y, ps.z);
        mesh.renderOrder = 4;
        g.add(mesh);
        this.bonfireSkinParticles.push({
          mesh,
          baseX: ps.x,
          baseY: ps.y,
          baseZ: ps.z,
          speed: ps.speed,
          phase: ps.phase,
          rise: ps.rise
        });
      }

      // Strictly Layer 0 so raycasting against bonfireRig.hitMesh (Layer 1) never changes
      g.traverse((obj) => obj.layers.set(0));
      bonfireRig.root.add(g);
      this.bonfireSkinGroup = g;
    } else {
      if (this.bonfireSkinMainMat && this.bonfireSkinMainMat.map !== tex) {
        this.bonfireSkinMainMat.map = tex;
        this.bonfireSkinMainMat.emissiveMap = tex;
        this.bonfireSkinMainMat.needsUpdate = true;
      }
      if (this.bonfireSkinBackMat && this.bonfireSkinBackMat.map !== tex) {
        this.bonfireSkinBackMat.map = tex;
        this.bonfireSkinBackMat.needsUpdate = true;
      }
      if (this.bonfireSkinShadowMat && this.bonfireSkinShadowMat.map !== tex) {
        this.bonfireSkinShadowMat.map = tex;
        this.bonfireSkinShadowMat.needsUpdate = true;
      }
    }

    this.bonfireSkinGroup.visible = true;
  }

  public setVisible(visible: boolean): void {
    const wasVisible = this.visible;
    this.visible = visible;
    if (visible && !wasVisible && this.initialized) {
      this.resize();
      this.lastTime = performance.now();
      this.uploadQueue = this.scene ? texturesToUpload(this.scene) : [];
      this.checkContext();
      this.scheduleNextFrame();
    } else if (!visible && wasVisible && this.scene) {
      this.uploadQueue = [];
      releaseSceneTextures(this.scene);
    }
  }

  public centerOn(id?: BuildingId): void {
    if (id && BUILDING_LAYOUTS[id]) {
      this.targetPanX = THREE.MathUtils.clamp(BUILDING_LAYOUTS[id].x, PAN_BOUNDS.minX, PAN_BOUNDS.maxX);
      this.targetPanZ = THREE.MathUtils.clamp(BUILDING_LAYOUTS[id].z + 0.5, PAN_BOUNDS.minZ, PAN_BOUNDS.maxZ);
    } else {
      this.targetPanX = 0;
      this.targetPanZ = 0.6;
    }
  }

  public isDragging(): boolean {
    return this.dragMoved;
  }

  public resize(): void {
    if (!this.renderer || !this.camera || !this.mountEl) return;
    const width = Math.max(1, this.mountEl.clientWidth);
    const height = Math.max(1, this.mountEl.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.updateLabelPositions();
  }

  private bindInputEvents(canvas: HTMLCanvasElement): void {
    const stageEl = this.mountEl?.parentElement || canvas;

    const isHudTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(
        target.closest('.village-status-strip') ||
          target.closest('.village-center-btn') ||
          target.closest('.village-admin-bar')
      );
    };

    stageEl.addEventListener('pointerdown', (e) => {
      if (isHudTarget(e.target)) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this.pinchStartZoom = this.targetZoomDist;
        this.dragging = false;
        this.dragMoved = true;
        return;
      }

      if (this.activePointers.size === 1) {
        this.dragging = true;
        this.dragMoved = false;
        this.dragPointerId = e.pointerId;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.dragOriginPanX = this.targetPanX;
        this.dragOriginPanZ = this.targetPanZ;
      }
    });

    stageEl.addEventListener('pointermove', (e) => {
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Two-finger pinch zoom (strictly along fixed camera viewing direction)
      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchStartDist > 10) {
          const ratio = this.pinchStartDist / Math.max(10, dist);
          this.targetZoomDist = THREE.MathUtils.clamp(
            this.pinchStartZoom * ratio,
            ZOOM_BOUNDS.min,
            ZOOM_BOUNDS.max
          );
        }
        return;
      }

      if (this.dragging && e.pointerId === this.dragPointerId) {
        const dx = e.clientX - this.dragStartX;
        const dy = e.clientY - this.dragStartY;
        if (!this.dragMoved && isDrag(dx, dy, e.pointerType)) {
          this.dragMoved = true;
          this.mountEl?.classList.add('is-dragging');
          try {
            stageEl.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }
        if (this.dragMoved && this.mountEl) {
          // Convert pixel drag into accurate ground-plane world pan matching camera FOV & distance
          const viewH = Math.max(240, this.mountEl.clientHeight);
          const worldPerPx = (2 * this.zoomDist * Math.tan(THREE.MathUtils.degToRad(18))) / viewH;
          const worldPerPxZ = worldPerPx * 1.32;
          this.targetPanX = THREE.MathUtils.clamp(
            this.dragOriginPanX - dx * worldPerPx,
            PAN_BOUNDS.minX,
            PAN_BOUNDS.maxX
          );
          this.targetPanZ = THREE.MathUtils.clamp(
            this.dragOriginPanZ - dy * worldPerPxZ,
            PAN_BOUNDS.minZ,
            PAN_BOUNDS.maxZ
          );
        }
        return;
      }

      // Desktop hover raycast for subtle highlight + cursor
      if (e.pointerType === 'mouse' && !this.dragging && !isHudTarget(e.target)) {
        const hit = this.pickBuilding(e.clientX, e.clientY);
        this.hoveredId = hit;
        (this.renderer?.domElement ?? canvas).style.cursor = hit ? 'pointer' : 'grab';
      }
    });

    const endPointer = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (e.pointerId === this.dragPointerId) {
        const wasMoved = this.dragMoved;
        this.dragging = false;
        this.dragPointerId = null;
        this.mountEl?.classList.remove('is-dragging');
        try {
          if (stageEl.hasPointerCapture(e.pointerId)) stageEl.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }

        // Ein Tipp auf einen Knopf gilt nur dem Knopf, nicht auch dem Gebäude dahinter
        const clickedButton = e.target instanceof Element && Boolean(e.target.closest('[data-building], .bldg-actions, .village-notify-bar, button'));
        if (!wasMoved && !clickedButton && !isHudTarget(e.target)) {
          const hit = this.pickBuilding(e.clientX, e.clientY);
          if (hit && this.onSelectBuilding) {
            this.onSelectBuilding(hit);
          }
        } else if (wasMoved) {
          window.setTimeout(() => {
            this.dragMoved = false;
          }, 0);
        }
      }
      if (this.activePointers.size === 0) {
        this.dragging = false;
      }
    };

    stageEl.addEventListener('pointerup', endPointer);
    stageEl.addEventListener('pointercancel', endPointer);
    stageEl.addEventListener('pointerleave', () => {
      this.hoveredId = null;
    });

    // Mouse wheel subtle zoom along the exact fixed viewing direction
    stageEl.addEventListener(
      'wheel',
      (e) => {
        if (isHudTarget(e.target)) return;
        e.preventDefault();
        const delta = Math.sign(e.deltaY) * 1.6;
        this.targetZoomDist = THREE.MathUtils.clamp(
          this.targetZoomDist + delta,
          ZOOM_BOUNDS.min,
          ZOOM_BOUNDS.max
        );
      },
      { passive: false }
    );
  }

  private pickBuilding(clientX: number, clientY: number): BuildingId | null {
    if (!this.camera || !this.renderer) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    _raycaster.setFromCamera(_pointer, this.camera);
    _raycaster.layers.set(1);
    const hits = _raycaster.intersectObjects(this.hitMeshes, false);
    const ids: BuildingId[] = [];
    for (const hit of hits) {
      const id = hit.object.userData.buildingId as BuildingId | undefined;
      if (!id) continue;
      const bSnap = this.snapMap.get(id);
      if (bSnap && bSnap.isVisible === false) continue;
      const rig = this.rigs.get(id);
      if (rig && !rig.root.visible) continue;
      ids.push(id);
    }
    return pickTapped(ids);
  }

  private applyCameraTransform(): void {
    if (!this.camera) return;
    this.camera.position.set(
      this.panX + FIXED_CAM_DIR.x * this.zoomDist,
      FIXED_CAM_DIR.y * this.zoomDist,
      this.panZ + FIXED_CAM_DIR.z * this.zoomDist
    );
    this.camera.lookAt(this.panX, 0, this.panZ);
  }

  setSelected(id: BuildingId | null): void {
    this.selectedId = id;
    const rig = id ? this.rigs.get(id) : null;
    if (rig) rig.tapPop = 1;
    this.updateLabelPositions();
  }

  /** Platz, den der Chat unten im Dorfbild belegt. */
  private bottomReserve(): number {
    const stage = this.mountEl!.getBoundingClientRect();
    const chat = document.querySelector('.mp-chat-preview-lines')?.getBoundingClientRect();
    return chat && chat.height > 0 && chat.top < stage.bottom ? Math.max(8, stage.bottom - chat.top + 8) : 8;
  }

  /** Heftet die Knopfleiste an das angetippte Gebäude. */
  private updateActionBar(width: number, height: number, reserveBottom: number): void {
    const id = this.selectedId;
    const rig = id ? this.rigs.get(id) : null;
    const bar = id ? document.getElementById('bldgActions') : null;
    this.actionBarBox = null;
    if (!id || !rig || !bar || !this.camera) return;
    _vec3.copy(rig.labelAnchor).project(this.camera);
    const labelH = this.labelEls.get(id)?.offsetHeight ?? 0;
    const sy = (-_vec3.y * 0.5 + 0.5) * height;
    const pos = placeActionBar({
      sx: (_vec3.x * 0.5 + 0.5) * width,
      sy: placeLabel({ sy, labelH, floor: height - reserveBottom }) ?? sy,
      labelH,
      barW: bar.offsetWidth,
      barH: bar.offsetHeight,
      stageW: width,
      stageH: height,
      reserveBottom
    });
    bar.style.visibility = pos && _vec3.z < 1 ? 'visible' : 'hidden';
    if (pos) {
      bar.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
      this.actionBarBox = { x: pos.x, y: pos.y, w: bar.offsetWidth, h: bar.offsetHeight };
    }
  }

  private updateLabelPositions(): void {
    if (!this.camera || !this.mountEl) return;
    const width = this.mountEl.clientWidth;
    const height = this.mountEl.clientHeight;
    if (width <= 0 || height <= 0) return;

    this.camera.updateMatrixWorld();
    const reserveBottom = this.bottomReserve();

    for (const [id, rig] of this.rigs) {
      const btn = this.labelEls.get(id);
      if (!btn) continue;
      const bSnap = this.snapMap.get(id);
      if (!rig.root.visible || (bSnap && bSnap.isVisible === false)) {
        btn.style.display = 'none';
        btn.style.opacity = '0';
        btn.style.pointerEvents = 'none';
        continue;
      }
      btn.style.display = '';

      _vec3.copy(rig.labelAnchor).project(this.camera);
      const sx = (_vec3.x * 0.5 + 0.5) * width;
      const anchorY = (-_vec3.y * 0.5 + 0.5) * height;
      const onScreen = _vec3.z < 1 && sx > -70 && sx < width + 70 && anchorY > 36 && anchorY < height + 30;
      const floor = height - reserveBottom;
      // Weit über der Leiste muss kein Schild gemessen werden (läuft in jedem Bild)
      const sy = !onScreen ? null : anchorY < floor - 100 ? anchorY : placeLabel({ sy: anchorY, labelH: btn.offsetHeight, floor });

      // Schilder anderer Gebäude unter der offenen Knopfleiste ausblenden, sonst tippt man daneben
      const bar = this.actionBarBox;
      const underBar = sy !== null && bar !== null && id !== this.selectedId && labelUnderBar(bar, { sx, sy, w: btn.offsetWidth, h: btn.offsetHeight });

      if (sy === null || underBar) {
        btn.style.opacity = '0';
        btn.style.pointerEvents = 'none';
      } else {
        btn.style.opacity = '1';
        btn.style.pointerEvents = 'auto';
        btn.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -35%)`;
        btn.style.zIndex = String(Math.round(sy));
      }
    }
    this.updateActionBar(width, height, reserveBottom);
  }

  private scheduleNextFrame(): void {
    if (!this.visible || !this.renderer) return;
    if (this.isSoftGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const tick = () => this.renderFrame();
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl.flush();
          const poll = () => {
            if (!this.visible) {
              gl.deleteSync(sync);
              return;
            }
            const status = gl.clientWaitSync(sync, 0, 0);
            if (status === gl.TIMEOUT_EXPIRED) {
              window.setTimeout(poll, 16);
              return;
            }
            gl.deleteSync(sync);
            window.setTimeout(() => {
              if (this.visible) this.rafHandle = requestAnimationFrame(tick);
            }, 80);
          };
          poll();
          return;
        }
      }
      window.setTimeout(() => {
        if (this.visible) this.rafHandle = requestAnimationFrame(tick);
      }, 95);
    } else {
      this.rafHandle = requestAnimationFrame(() => this.renderFrame());
    }
  }

  private renderFrame(): void {
    if (!this.visible || !this.renderer || !this.scene || !this.camera) return;
    // Nach dem Zurückwechseln: erst alle Bilder nacheinander hochladen, dann zeichnen
    if (this.uploadQueue.length && !uploadNext(this.renderer, this.uploadQueue)) {
      this.scheduleNextFrame();
      return;
    }

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;
    const t = this.elapsed;

    // Smooth camera pan & zoom damping (fixed viewing direction preserved)
    this.panX = THREE.MathUtils.damp(this.panX, this.targetPanX, 9.5, dt);
    this.panZ = THREE.MathUtils.damp(this.panZ, this.targetPanZ, 9.5, dt);
    this.zoomDist = THREE.MathUtils.damp(this.zoomDist, this.targetZoomDist, 9.0, dt);
    this.applyCameraTransform();

    // Update dynamic weather atmosphere & bonfire PointLight
    const snap = this.lastSnapshot;
    const emberNorm = Math.max(0.08, snap.ember / 100);
    const overheatActive = snap.overheat && snap.autoFeedActive;

    if (this.bonfireLight) {
      const baseInt = (overheatActive ? 26 : 15) * emberNorm * (snap.autoFeedActive ? 1 : 0.35);
      this.bonfireLight.intensity = baseInt * (0.9 + Math.sin(t * 10.7) * 0.1 + Math.sin(t * 16.3) * 0.06);
      this.bonfireLight.distance = overheatActive ? 25 : 19;
    }

    // Weather-driven fog & hemisphere light tinting
    const isStorm = snap.weatherPhase === 'storm';
    const isColdStorm = isStorm && snap.weatherType === 'cold';
    const isAshStorm = isStorm && snap.weatherType !== 'cold';

    if (this.fog && this.scene.background instanceof THREE.Color) {
      _colorA.setHex(isColdStorm ? 0x15202b : isAshStorm ? 0x241913 : 0x18120e);
      this.fog.color.lerp(_colorA, Math.min(1, dt * 2.2));
      this.scene.background.copy(this.fog.color);
      const targetDensity = isAshStorm ? 0.022 : isColdStorm ? 0.0185 : 0.0145;
      this.fog.density = THREE.MathUtils.damp(this.fog.density, targetDensity, 2.5, dt);
    }

    if (this.hemiLight && this.keyLight) {
      _colorB.setHex(isColdStorm ? 0x7cb8e8 : isAshStorm ? 0xc28a62 : 0x8ca8e0);
      this.hemiLight.color.lerp(_colorB, Math.min(1, dt * 2.2));
      this.keyLight.intensity = THREE.MathUtils.damp(this.keyLight.intensity, isAshStorm ? 1.4 : 1.9, 2.5, dt);
    }

    // Animate visible buildings + hover polish + 3D model swap pop pulse
    for (const [id, rig] of this.rigs) {
      if (!rig.root.visible) continue;
      const bSnap = this.snapMap.get(id);
      rig.animate(t, dt, bSnap, snap);
      const targetHover = this.hoveredId === id ? 1 : 0;
      rig.hoverAmount = THREE.MathUtils.damp(rig.hoverAmount, targetHover, 12, dt);
      if (rig.evolvePop > 0.001) {
        rig.evolvePop = THREE.MathUtils.damp(rig.evolvePop, 0, 7.5, dt);
      } else {
        rig.evolvePop = 0;
      }
      rig.tapPop = rig.tapPop > 0.001 ? THREE.MathUtils.damp(rig.tapPop, 0, 7, dt) : 0;
      const popPulse = Math.sin(rig.evolvePop * Math.PI) * 0.16 + Math.sin(rig.tapPop * Math.PI) * 0.09;
      const s = gebaeudeGroesse(id) * rig.baseScale * (1 + rig.hoverAmount * 0.038 + popPulse);
      rig.root.scale.setScalar(s);
    }

    // Animate strolling tribal villagers (scales with constructed village buildings)
    let builtCount = 0;
    for (const b of snap.buildings) {
      if (b.level > 0) builtCount++;
    }
    for (let i = 0; i < this.villagers.length; i++) {
      const v = this.villagers[i];
      const showVillager = i < 2 || i < builtCount;
      v.group.visible = showVillager;
      if (!showVillager) continue;
      v.progress += v.speed * dt * v.dir;
      if (v.progress >= 1) {
        v.progress = 1;
        v.dir = -1;
      } else if (v.progress <= 0) {
        v.progress = 0;
        v.dir = 1;
      }
      const x = THREE.MathUtils.lerp(v.from.x, v.to.x, v.progress);
      const z = THREE.MathUtils.lerp(v.from.y, v.to.y, v.progress);
      const dx = (v.to.x - v.from.x) * v.dir;
      const dz = (v.to.y - v.from.y) * v.dir;
      const walk = t * 9.0 + v.phase;
      v.group.position.set(x, Math.abs(Math.sin(walk)) * 0.05, z);
      v.group.rotation.y = Math.atan2(dx, dz);
      v.leftLeg.rotation.x = Math.sin(walk) * 0.45;
      v.rightLeg.rotation.x = -Math.sin(walk) * 0.45;
    }

    // Animate 3D bonfire rising ember sparks
    if (this.emberInst) {
      this.emberInst.visible = !(this.emberOrigin.model && !snap.autoFeedActive);
      const speedMul = overheatActive ? 1.55 : snap.autoFeedActive ? 1.0 : 0.4;
      for (let i = 0; i < this.emberMotes.length; i++) {
        const m = this.emberMotes[i];
        m.age += dt * speedMul;
        if (m.age >= m.life) {
          m.age = 0;
          m.x = this.emberOrigin.x + (Math.random() - 0.5) * this.emberOrigin.spread;
          m.y = this.emberOrigin.y + Math.random() * 0.35;
          m.z = this.emberOrigin.z + (Math.random() - 0.5) * this.emberOrigin.spread;
        } else {
          m.x += (m.vx + Math.sin(t * 2.5 + i) * 0.32) * dt;
          m.y += m.vy * speedMul * dt;
          m.z += (m.vz + Math.cos(t * 2.1 + i) * 0.28) * dt;
        }
        const fade = Math.max(0, 1 - m.age / m.life);
        const s = m.size * fade * (overheatActive ? 1.25 : 0.9) * emberNorm;
        _dummy.position.set(m.x, m.y, m.z);
        _dummy.rotation.set(t + i, t * 1.3, 0);
        _dummy.scale.setScalar(Math.max(0.001, s));
        _dummy.updateMatrix();
        this.emberInst.setMatrixAt(i, _dummy.matrix);
      }
      this.emberInst.instanceMatrix.needsUpdate = true;
    }

    // Calm 2.5D idle motion & ambient particles for custom Signalfeuer skin (strictly bottom-anchored, zero GC)
    if (this.bonfireSkinGroup && this.bonfireSkinGroup.visible) {
      const painted = this.bonfireSkinPivot?.userData.paintedEffects;
      if (this.bonfireSkinPivot && painted && this.camera) {
        painted.update(t);
        // Näher zur Kamera rücken und passend verkleinern: sieht gleich aus, der untere Teil verschwindet nicht im Boden
        const toCamera = this.bonfireSkinGroup.getWorldPosition(new THREE.Vector3()).negate().add(this.camera.position);
        const k = Math.min(0.5, PAINTED_VILLAGE_LIFT / Math.max(1, toCamera.length()));
        this.bonfireSkinPivot.position.copy(toCamera.multiplyScalar(k));
        this.bonfireSkinPivot.scale.setScalar(1 - k);
      } else if (this.bonfireSkinPivot) {
        const breathe = Math.sin(t * 1.35) * 0.007;
        this.bonfireSkinPivot.scale.set(1 - breathe * 0.35, 1 + breathe, 1);
        this.bonfireSkinPivot.rotation.z = Math.sin(t * 0.85) * 0.0055;
      }
      for (let i = 0; i < this.bonfireSkinParticles.length; i++) {
        const p = this.bonfireSkinParticles[i];
        const cycle = (t * p.speed + p.phase) % 1;
        const fade = Math.sin(cycle * Math.PI);
        p.mesh.position.set(
          p.baseX + Math.sin(t * 1.9 + p.phase) * 0.12,
          p.baseY + cycle * p.rise,
          p.baseZ + Math.cos(t * 1.6 + p.phase) * 0.08
        );
        p.mesh.rotation.y = t * 1.4 + p.phase;
        p.mesh.scale.setScalar(Math.max(0.01, 0.55 + fade * 0.75));
      }
    }

    // Subtle lava fissure pulse
    for (let i = 0; i < this.lavaPools.length; i++) {
      this.lavaPools[i].position.y = 0.025 + Math.sin(t * 1.8 + i) * 0.008;
    }

    this.renderer.render(this.scene, this.camera);
    this.updateLabelPositions();
    this.scheduleNextFrame();
  }
}

const village3d = new Village3DController();
window.Village3D = village3d;
window.dispatchEvent(new CustomEvent('village3d-ready'));
