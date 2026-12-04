import * as THREE from 'three';
import type { SettlementSkinId } from '../shared/settlementSkins';

export interface SettlementSkinParticleOptions {
  /** Approximate horizontal radius of the settlement model in local units */
  radius: number;
  /** Approximate total height of the settlement model in local units */
  height: number;
  /** 'full' for Village3D centerpiece, 'compact' for WorldMap3D settlements */
  density?: 'full' | 'compact';
  /** Three.js render layer (defaults to 0 so Layer 1 raycast hit meshes remain untouched) */
  layer?: number;
}

export interface SettlementSkinParticleSystem {
  readonly skinId: SettlementSkinId;
  readonly group: THREE.Group;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

// Pre-allocated scratch helpers (zero per-frame GC)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface PrimaryParticle {
  angle: number;
  radialFrac: number;
  offsetX: number;
  offsetZ: number;
  baseY: number;
  travelY: number;
  age: number;
  life: number;
  size: number;
  swirlSpeed: number;
  swirlAmp: number;
  phase: number;
}

interface SecondaryParticle {
  angle: number;
  radialFrac: number;
  offsetX: number;
  offsetZ: number;
  baseY: number;
  travelY: number;
  age: number;
  life: number;
  size: number;
  driftX: number;
  driftZ: number;
  phase: number;
}

function createSeededRandom(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function createWaterfallParticles(
  skinId: 'waterfall1' | 'waterfall3',
  opts: SettlementSkinParticleOptions
): SettlementSkinParticleSystem {
  const isCompact = opts.density === 'compact';
  const isGrand = skinId === 'waterfall3';
  const radius = Math.max(0.8, opts.radius);
  const height = Math.max(1.2, opts.height);
  const layer = opts.layer ?? 0;

  const group = new THREE.Group();
  group.name = `SettlementParticles_${skinId}`;
  group.layers.set(layer);

  const rand = createSeededRandom(isGrand ? 40319 : 10973);

  // Layer 1: Cascading water spray droplets along the waterfall face
  const dropCount = isCompact ? 12 : isGrand ? 34 : 28;
  const dropGeo = new THREE.IcosahedronGeometry(isCompact ? 0.055 : 0.085, 0);
  const dropMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const dropInst = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
  dropInst.frustumCulled = false;
  dropInst.layers.set(layer);
  group.add(dropInst);

  // Layer 2: Soft rising waterfall mist & plunge-pool spray clouds
  const mistCount = isCompact ? 8 : isGrand ? 22 : 18;
  const mistGeo = new THREE.IcosahedronGeometry(isCompact ? 0.16 : 0.34, 1);
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xdff8ff,
    transparent: true,
    opacity: isCompact ? 0.24 : 0.28,
    depthWrite: false,
  });
  const mistInst = new THREE.InstancedMesh(mistGeo, mistMat, mistCount);
  mistInst.frustumCulled = false;
  mistInst.layers.set(layer);
  group.add(mistInst);

  // Waterfall cascade sits predominantly on the front-right slope of waterfallone / waterfallthree
  const cascadeCenterX = radius * 0.18;
  const cascadeCenterZ = radius * 0.24;
  const cascadeSpread = radius * (isGrand ? 0.44 : 0.38);

  const drops: PrimaryParticle[] = [];
  for (let i = 0; i < dropCount; i++) {
    const tone = rand();
    _color.setHex(tone < 0.45 ? 0xe0f7ff : tone < 0.8 ? 0x7dd3fc : 0xbae6fd);
    dropInst.setColorAt(i, _color);

    const a = rand() * Math.PI * 2;
    const spreadR = Math.sqrt(rand()) * cascadeSpread;
    drops.push({
      angle: a,
      radialFrac: spreadR,
      offsetX: cascadeCenterX + Math.cos(a) * spreadR,
      offsetZ: cascadeCenterZ + Math.sin(a) * spreadR,
      baseY: height * (isGrand ? 0.34 + rand() * 0.26 : 0.32 + rand() * 0.3),
      travelY: height * (isGrand ? 0.28 + rand() * 0.2 : 0.26 + rand() * 0.22),
      age: rand() * 1.4,
      life: 0.85 + rand() * 0.75,
      size: 0.65 + rand() * 0.75,
      swirlSpeed: 2.0 + rand() * 1.6,
      swirlAmp: radius * (0.04 + rand() * 0.04),
      phase: rand() * Math.PI * 2,
    });
  }
  if (dropInst.instanceColor) dropInst.instanceColor.needsUpdate = true;

  const mists: SecondaryParticle[] = [];
  for (let i = 0; i < mistCount; i++) {
    const a = rand() * Math.PI * 2;
    const spreadR = (0.12 + rand() * 0.48) * radius;
    mists.push({
      angle: a,
      radialFrac: spreadR,
      offsetX: cascadeCenterX * 0.8 + Math.cos(a) * spreadR,
      offsetZ: cascadeCenterZ * 0.8 + Math.sin(a) * spreadR,
      baseY: height * (0.06 + rand() * 0.14),
      travelY: height * (0.18 + rand() * 0.22),
      age: rand() * 3.0,
      life: 2.2 + rand() * 1.8,
      size: 0.7 + rand() * 0.85,
      driftX: (rand() - 0.35) * radius * 0.22,
      driftZ: (rand() - 0.3) * radius * 0.22,
      phase: rand() * Math.PI * 2,
    });
  }

  let disposed = false;

  const update = (elapsed: number, dt: number): void => {
    if (disposed || !group.visible) return;

    for (let i = 0; i < drops.length; i++) {
      const p = drops[i];
      p.age += dt;
      if (p.age >= p.life) {
        p.age %= p.life;
      }
      const u = p.age / p.life;
      // Accelerating waterfall drop with subtle outward splash flare near the plunge base
      const fall = u * u;
      const splashFlare = Math.max(0, u - 0.65) * 1.6;
      const px = p.offsetX + Math.cos(p.angle) * splashFlare * radius * 0.18 + Math.sin(elapsed * p.swirlSpeed + p.phase) * p.swirlAmp;
      const py = Math.max(0.06, p.baseY - fall * p.travelY);
      const pz = p.offsetZ + Math.sin(p.angle) * splashFlare * radius * 0.18 + Math.cos(elapsed * p.swirlSpeed + p.phase) * p.swirlAmp;
      const fade = Math.sin(u * Math.PI);
      const sc = Math.max(0.001, p.size * (0.35 + fade * 0.85));

      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(elapsed + p.phase, elapsed * 0.7, 0);
      _dummy.scale.set(sc * 0.78, sc * (1.25 + u * 0.45), sc * 0.78);
      _dummy.updateMatrix();
      dropInst.setMatrixAt(i, _dummy.matrix);
    }
    dropInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < mists.length; i++) {
      const m = mists[i];
      m.age += dt;
      if (m.age >= m.life) {
        m.age %= m.life;
      }
      const u = m.age / m.life;
      const fade = Math.sin(u * Math.PI);
      const px = m.offsetX + m.driftX * u + Math.sin(elapsed * 0.9 + m.phase) * radius * 0.05;
      const py = m.baseY + u * m.travelY;
      const pz = m.offsetZ + m.driftZ * u + Math.cos(elapsed * 0.8 + m.phase) * radius * 0.05;
      const sc = Math.max(0.001, m.size * (0.4 + u * 0.85) * fade);

      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(0, elapsed * 0.35 + m.phase, 0);
      _dummy.scale.set(sc * 1.3, sc * 0.68, sc * 1.3);
      _dummy.updateMatrix();
      mistInst.setMatrixAt(i, _dummy.matrix);
    }
    mistInst.instanceMatrix.needsUpdate = true;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    group.parent?.remove(group);
    dropGeo.dispose();
    dropMat.dispose();
    mistGeo.dispose();
    mistMat.dispose();
    drops.length = 0;
    mists.length = 0;
  };

  return { skinId, group, update, dispose };
}

function createLavaParticles(opts: SettlementSkinParticleOptions): SettlementSkinParticleSystem {
  const isCompact = opts.density === 'compact';
  const radius = Math.max(0.8, opts.radius);
  const height = Math.max(1.2, opts.height);
  const layer = opts.layer ?? 0;

  const group = new THREE.Group();
  group.name = 'SettlementParticles_lavatown';
  group.layers.set(layer);

  const rand = createSeededRandom(73819);

  // Layer 1: Glowing rising embers & molten sparks from lava moat + central volcanic hearth
  const sparkCount = isCompact ? 14 : 36;
  const sparkGeo = new THREE.OctahedronGeometry(isCompact ? 0.058 : 0.095, 0);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
  sparkInst.frustumCulled = false;
  sparkInst.layers.set(layer);
  group.add(sparkInst);

  // Layer 2: Warm shimmering heat-haze / ash wisps rising above lava channels
  const hazeCount = isCompact ? 6 : 16;
  const hazeGeo = new THREE.IcosahedronGeometry(isCompact ? 0.16 : 0.32, 1);
  const hazeMat = new THREE.MeshBasicMaterial({
    color: 0xff6b24,
    transparent: true,
    opacity: isCompact ? 0.2 : 0.22,
    depthWrite: false,
  });
  const hazeInst = new THREE.InstancedMesh(hazeGeo, hazeMat, hazeCount);
  hazeInst.frustumCulled = false;
  hazeInst.layers.set(layer);
  group.add(hazeInst);

  const sparks: PrimaryParticle[] = [];
  for (let i = 0; i < sparkCount; i++) {
    const tone = rand();
    _color.setHex(tone < 0.35 ? 0xffd147 : tone < 0.72 ? 0xff7b1c : 0xff4500);
    sparkInst.setColorAt(i, _color);

    const a = rand() * Math.PI * 2;
    // 60% spawn along the outer lava moat ring, 40% from the central hearth
    const fromMoat = rand() < 0.6;
    const radial = fromMoat ? radius * (0.48 + rand() * 0.34) : radius * (rand() * 0.24);
    sparks.push({
      angle: a,
      radialFrac: radial,
      offsetX: Math.cos(a) * radial,
      offsetZ: Math.sin(a) * radial,
      baseY: height * (fromMoat ? 0.1 + rand() * 0.12 : 0.26 + rand() * 0.16),
      travelY: height * (0.65 + rand() * 0.55),
      age: rand() * 2.2,
      life: 1.5 + rand() * 1.4,
      size: 0.6 + rand() * 0.85,
      swirlSpeed: 1.8 + rand() * 1.6,
      swirlAmp: radius * (0.06 + rand() * 0.08),
      phase: rand() * Math.PI * 2,
    });
  }
  if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;

  const hazes: SecondaryParticle[] = [];
  for (let i = 0; i < hazeCount; i++) {
    const a = rand() * Math.PI * 2;
    const radial = radius * (0.18 + rand() * 0.56);
    hazes.push({
      angle: a,
      radialFrac: radial,
      offsetX: Math.cos(a) * radial,
      offsetZ: Math.sin(a) * radial,
      baseY: height * (0.12 + rand() * 0.18),
      travelY: height * (0.42 + rand() * 0.32),
      age: rand() * 3.0,
      life: 2.2 + rand() * 1.6,
      size: 0.65 + rand() * 0.75,
      driftX: (rand() - 0.5) * radius * 0.16,
      driftZ: (rand() - 0.5) * radius * 0.16,
      phase: rand() * Math.PI * 2,
    });
  }

  let disposed = false;

  const update = (elapsed: number, dt: number): void => {
    if (disposed || !group.visible) return;

    for (let i = 0; i < sparks.length; i++) {
      const p = sparks[i];
      p.age += dt;
      if (p.age >= p.life) {
        p.age %= p.life;
      }
      const u = p.age / p.life;
      const px = p.offsetX + Math.sin(elapsed * p.swirlSpeed + p.phase) * p.swirlAmp * (0.4 + u);
      const py = p.baseY + u * p.travelY;
      const pz = p.offsetZ + Math.cos(elapsed * (p.swirlSpeed * 0.85) + p.phase) * p.swirlAmp * (0.4 + u);
      const fade = Math.sin(u * Math.PI) * (1 - u * 0.35);
      const sc = Math.max(0.001, p.size * fade);

      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(elapsed * 2.1 + p.phase, elapsed * 1.6, p.phase);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      sparkInst.setMatrixAt(i, _dummy.matrix);
    }
    sparkInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < hazes.length; i++) {
      const h = hazes[i];
      h.age += dt;
      if (h.age >= h.life) {
        h.age %= h.life;
      }
      const u = h.age / h.life;
      const fade = Math.sin(u * Math.PI);
      const px = h.offsetX + h.driftX * u + Math.sin(elapsed * 1.2 + h.phase) * radius * 0.04;
      const py = h.baseY + u * h.travelY;
      const pz = h.offsetZ + h.driftZ * u + Math.cos(elapsed * 1.1 + h.phase) * radius * 0.04;
      const sc = Math.max(0.001, h.size * (0.45 + u * 0.75) * fade);

      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(0, elapsed * 0.5 + h.phase, 0);
      _dummy.scale.set(sc * 1.15, sc * 0.8, sc * 1.15);
      _dummy.updateMatrix();
      hazeInst.setMatrixAt(i, _dummy.matrix);
    }
    hazeInst.instanceMatrix.needsUpdate = true;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    group.parent?.remove(group);
    sparkGeo.dispose();
    sparkMat.dispose();
    hazeGeo.dispose();
    hazeMat.dispose();
    sparks.length = 0;
    hazes.length = 0;
  };

  return { skinId: 'lavatown', group, update, dispose };
}

function createGhostParticles(opts: SettlementSkinParticleOptions): SettlementSkinParticleSystem {
  const isCompact = opts.density === 'compact';
  const radius = Math.max(0.8, opts.radius);
  const height = Math.max(1.2, opts.height);
  const layer = opts.layer ?? 0;

  const group = new THREE.Group();
  group.name = 'SettlementParticles_ghosttown';
  group.layers.set(layer);

  const rand = createSeededRandom(92153);

  // Layer 1: Lazily floating spectral wisps / eerie dust motes
  const wispCount = isCompact ? 10 : 26;
  const wispGeo = new THREE.IcosahedronGeometry(isCompact ? 0.055 : 0.09, 1);
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
  });
  const wispInst = new THREE.InstancedMesh(wispGeo, wispMat, wispCount);
  wispInst.frustumCulled = false;
  wispInst.layers.set(layer);
  group.add(wispInst);

  // Layer 2: Low creeping spectral fog / dust wisps drifting across haunted docks
  const fogCount = isCompact ? 8 : 18;
  const fogGeo = new THREE.IcosahedronGeometry(isCompact ? 0.18 : 0.36, 1);
  const fogMat = new THREE.MeshBasicMaterial({
    color: 0x99d6d0,
    transparent: true,
    opacity: isCompact ? 0.18 : 0.2,
    depthWrite: false,
  });
  const fogInst = new THREE.InstancedMesh(fogGeo, fogMat, fogCount);
  fogInst.frustumCulled = false;
  fogInst.layers.set(layer);
  group.add(fogInst);

  const wisps: PrimaryParticle[] = [];
  for (let i = 0; i < wispCount; i++) {
    const tone = rand();
    _color.setHex(tone < 0.5 ? 0x6ee7d8 : tone < 0.8 ? 0xc4b5fd : 0xd1fae5);
    wispInst.setColorAt(i, _color);

    const a = rand() * Math.PI * 2;
    const radial = radius * (0.14 + rand() * 0.72);
    wisps.push({
      angle: a,
      radialFrac: radial,
      offsetX: Math.cos(a) * radial,
      offsetZ: Math.sin(a) * radial,
      baseY: height * (0.16 + rand() * 0.42),
      travelY: height * (0.3 + rand() * 0.38),
      age: rand() * 4.0,
      life: 3.2 + rand() * 2.4,
      size: 0.55 + rand() * 0.75,
      swirlSpeed: 0.45 + rand() * 0.55,
      swirlAmp: radius * (0.08 + rand() * 0.1),
      phase: rand() * Math.PI * 2,
    });
  }
  if (wispInst.instanceColor) wispInst.instanceColor.needsUpdate = true;

  const fogs: SecondaryParticle[] = [];
  for (let i = 0; i < fogCount; i++) {
    const a = rand() * Math.PI * 2;
    const radial = radius * (0.2 + rand() * 0.65);
    fogs.push({
      angle: a,
      radialFrac: radial,
      offsetX: Math.cos(a) * radial,
      offsetZ: Math.sin(a) * radial,
      baseY: height * (0.06 + rand() * 0.14),
      travelY: height * (0.14 + rand() * 0.16),
      age: rand() * 4.5,
      life: 3.6 + rand() * 2.4,
      size: 0.75 + rand() * 0.85,
      driftX: Math.cos(a + Math.PI * 0.5) * radius * 0.28,
      driftZ: Math.sin(a + Math.PI * 0.5) * radius * 0.28,
      phase: rand() * Math.PI * 2,
    });
  }

  let disposed = false;

  const update = (elapsed: number, dt: number): void => {
    if (disposed || !group.visible) return;

    for (let i = 0; i < wisps.length; i++) {
      const p = wisps[i];
      p.age += dt;
      if (p.age >= p.life) {
        p.age %= p.life;
      }
      const u = p.age / p.life;
      const orbitA = p.angle + elapsed * (p.swirlSpeed * 0.45);
      const px = Math.cos(orbitA) * p.radialFrac + Math.sin(elapsed * 0.9 + p.phase) * p.swirlAmp * 0.5;
      const py = p.baseY + u * p.travelY + Math.sin(elapsed * 1.4 + p.phase) * height * 0.05;
      const pz = Math.sin(orbitA) * p.radialFrac + Math.cos(elapsed * 0.8 + p.phase) * p.swirlAmp * 0.5;
      const pulse = 0.72 + Math.sin(elapsed * 2.6 + p.phase) * 0.28;
      const fade = Math.sin(u * Math.PI);
      const sc = Math.max(0.001, p.size * fade * pulse);

      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(elapsed * 0.4 + p.phase, elapsed * 0.6, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      wispInst.setMatrixAt(i, _dummy.matrix);
    }
    wispInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < fogs.length; i++) {
      const f = fogs[i];
      f.age += dt;
      if (f.age >= f.life) {
        f.age %= f.life;
      }
      const u = f.age / f.life;
      const fade = Math.sin(u * Math.PI);
      const px = f.offsetX + f.driftX * u;
      const py = f.baseY + u * f.travelY;
      const pz = f.offsetZ + f.driftZ * u;
      const sc = Math.max(0.001, f.size * (0.55 + u * 0.6) * fade);

      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(0, elapsed * 0.22 + f.phase, 0);
      _dummy.scale.set(sc * 1.45, sc * 0.52, sc * 1.45);
      _dummy.updateMatrix();
      fogInst.setMatrixAt(i, _dummy.matrix);
    }
    fogInst.instanceMatrix.needsUpdate = true;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    group.parent?.remove(group);
    wispGeo.dispose();
    wispMat.dispose();
    fogGeo.dispose();
    fogMat.dispose();
    wisps.length = 0;
    fogs.length = 0;
  };

  return { skinId: 'ghosttown', group, update, dispose };
}

/**
 * Creates a themed, self-contained Three.js particle system for a custom settlement skin.
 * Returns null for the built-in 'default' settlement skin (which uses the original bonfire embers).
 */
export function createSettlementSkinParticleSystem(
  skinId: SettlementSkinId,
  options: SettlementSkinParticleOptions
): SettlementSkinParticleSystem | null {
  if (skinId === 'waterfall1' || skinId === 'waterfall3') {
    return createWaterfallParticles(skinId, options);
  }
  if (skinId === 'lavatown') {
    return createLavaParticles(options);
  }
  if (skinId === 'ghosttown') {
    return createGhostParticles(options);
  }
  return null;
}
