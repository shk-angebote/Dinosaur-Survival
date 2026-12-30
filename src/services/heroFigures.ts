/**
 * 3D-Figuren der Helden fürs Profil (nur Darstellung). Kaya hat ein echtes Modell. Alle anderen sind VORLÄUFIGE
 * Figuren aus einfachen Formen, nach ihren gemalten Bildern gebaut. Kommt ein Modell dazu, genügt ein Eintrag in
 * `HERO_MODEL_FILES` (heroModelViewer.ts), dann wird es statt der vorläufigen Figur gezeigt.
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { HERO_IDLE_CLIP, HERO_MODEL_FILES, loadHeroTemplate } from './heroModelViewer';

/** Alle Figuren stehen auf y = 0 und schauen nach +Z. Ein Mensch ist knapp 2 Einheiten groß. */
export interface HeroFigure {
  group: THREE.Group;
  update(t: number, dt: number): void;
  dispose(): void;
}

type Weapon = 'staff' | 'axe' | 'hammer' | 'bow' | 'spear' | 'axeShield' | 'stoneAxe' | 'club' | 'sling';
interface Look {
  /** Breite von Schultern und Armen. */
  build: number;
  skin: number;
  hair: number;
  hairStyle: 'long' | 'dreads' | 'braids' | 'short' | 'mane';
  beard?: 'long' | 'short';
  coat: number;
  pants: number;
  fur: number;
  cloak?: number;
  hood?: boolean;
  bareArms?: boolean;
  shoulders: 'fur' | 'stone' | 'spikes' | 'skull';
  weapon: Weapon;
  paint?: number;
  extra?: 'horns' | 'goggles' | 'amber';
}

const LOOKS: Record<string, Look> = {
  aurelia: { build: 0.86, skin: 0xe8b996, hair: 0xb4481e, hairStyle: 'long', coat: 0x6a2f23, pants: 0x3a2a24, fur: 0xe9dfcd, cloak: 0x7c1f26, hood: true, shoulders: 'fur', weapon: 'staff' },
  brak: { build: 1.24, skin: 0xb97c57, hair: 0x2a201b, hairStyle: 'braids', beard: 'long', coat: 0x4a3426, pants: 0x3a2c22, fur: 0x8b7458, bareArms: true, shoulders: 'spikes', weapon: 'axe', paint: 0x9c2b1c },
  krag: { build: 1.26, skin: 0x9c6443, hair: 0x241a16, hairStyle: 'dreads', beard: 'short', coat: 0x553825, pants: 0x35271f, fur: 0x6d5238, bareArms: true, shoulders: 'stone', weapon: 'hammer', paint: 0x35c7c0 },
  mira: { build: 0.86, skin: 0xefc3a0, hair: 0xc25a22, hairStyle: 'braids', coat: 0x7a5231, pants: 0x4a4038, fur: 0xeadfca, cloak: 0x5d4129, shoulders: 'fur', weapon: 'bow', extra: 'goggles' },
  rexar: { build: 1.12, skin: 0xb67a55, hair: 0x33231a, hairStyle: 'short', beard: 'short', coat: 0x5c4430, pants: 0x43372e, fur: 0xd9cdb8, bareArms: true, shoulders: 'stone', weapon: 'spear', extra: 'amber' },
  sera: { build: 0.92, skin: 0xc9906c, hair: 0x1f1916, hairStyle: 'long', coat: 0x5d432e, pants: 0x3b2f27, fur: 0xcfc0a6, cloak: 0x4b3526, shoulders: 'fur', weapon: 'axeShield' },
  torv: { build: 1.12, skin: 0xe2ac86, hair: 0xd29a4a, hairStyle: 'short', beard: 'long', coat: 0x8a5c33, pants: 0x4c4037, fur: 0xe6dcc6, cloak: 0x6b4a2e, shoulders: 'fur', weapon: 'stoneAxe' },
  valkor: { build: 1.28, skin: 0xc28a68, hair: 0x33291f, hairStyle: 'short', beard: 'short', coat: 0x4f4034, pants: 0x3c332b, fur: 0x4b4541, cloak: 0x2f2a27, bareArms: true, shoulders: 'spikes', weapon: 'club', extra: 'horns' },
  zara: { build: 0.9, skin: 0xc98a60, hair: 0x9e1f22, hairStyle: 'mane', coat: 0x6b4426, pants: 0x4b3323, fur: 0xa88a60, bareArms: true, shoulders: 'skull', weapon: 'sling', paint: 0x7d1a14 },
};

export const HERO_FIGURE_IDS: readonly string[] = [...Object.keys(LOOKS), ...Object.keys(HERO_MODEL_FILES)];

type V3 = [number, number, number];

export function buildHeroPlaceholder(id: string): HeroFigure | null {
  const look = LOOKS[id];
  if (!look) return null;
  const trash: { dispose(): void }[] = [];
  const mat = (hex: number, glow = 0) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: glow ? 0.5 : 0.88, flatShading: true, side: THREE.DoubleSide });
    if (glow) {
      m.emissive.setHex(hex);
      m.emissiveIntensity = glow;
    }
    trash.push(m);
    return m;
  };
  const skin = mat(look.skin);
  const hair = mat(look.hair);
  const coat = mat(look.coat);
  const pants = mat(look.pants);
  const fur = mat(look.fur);
  const leather = mat(0x3a2618);
  const wood = mat(0x5a3d28);
  const stone = mat(0x55565b);
  const bone = mat(0xe6dabd);
  const metal = mat(0x8c8f96);
  const lava = mat(0xff6a1f, 1.1);
  const paint = look.paint === undefined ? null : mat(look.paint, look.paint === 0x35c7c0 ? 0.5 : 0);
  const dark = mat(0x1a1310);

  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, at: V3, scale: V3 = [1, 1, 1], turn: V3 = [0, 0, 0]) => {
    trash.push(geo);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(...at);
    mesh.scale.set(...scale);
    mesh.rotation.set(...turn);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const ball = (detail = 2) => new THREE.IcosahedronGeometry(1, detail);
  const rod = (top: number, bottom: number, len: number, sides = 9) => new THREE.CylinderGeometry(top, bottom, len, sides);
  const cone = (r: number, h: number, sides = 6) => new THREE.ConeGeometry(r, h, sides);
  /** Zotteliger Fellkranz: Kegel im Kreis, nach unten und außen gekippt. */
  const furRing = (parent: THREE.Object3D, y: number, rx: number, rz: number, count: number, size: number, m: THREE.Material = fur) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const tuft = add(parent, cone(size, size * 2.4, 5), m, [Math.sin(a) * rx, y, Math.cos(a) * rz]);
      tuft.rotation.set(Math.PI - Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
    }
  };

  const b = look.build;
  const group = new THREE.Group();

  // Beine und Stiefel
  for (const x of [-1, 1]) {
    const px = x * 0.15 * b;
    add(group, rod(0.12 * b, 0.095 * b, 0.5), pants, [px, 0.62, 0], [1, 1, 1], [0, 0, x * 0.06]);
    add(group, rod(0.1 * b, 0.09 * b, 0.36), leather, [px + x * 0.02, 0.24, 0]);
    add(group, ball(1), leather, [px + x * 0.025, 0.07, 0.07], [0.1 * b, 0.075, 0.18]);
    const cuff = new THREE.Group();
    cuff.position.set(px + x * 0.01, 0, 0);
    group.add(cuff);
    furRing(cuff, 0.4, 0.1 * b, 0.1 * b, 8, 0.05);
  }

  // Oberkörper: atmet und trägt Kopf, Arme und Umhang
  const torso = new THREE.Group();
  torso.position.y = 0.86;
  group.add(torso);
  add(torso, rod(0.2 * b, 0.3 * b, 0.42, 10), coat, [0, -0.12, 0], [1, 1, 0.78]);
  furRing(torso, -0.34, 0.28 * b, 0.22 * b, 14, 0.055);
  add(torso, rod(0.27 * b, 0.21 * b, 0.46, 10), look.bareArms && look.weapon !== 'sling' && look.weapon !== 'spear' ? skin : coat, [0, 0.29, 0], [1, 1, 0.7]);
  add(torso, ball(), look.bareArms ? skin : coat, [0, 0.46, 0], [0.31 * b, 0.13, 0.2 * b]);
  // Gürtel mit Schnalle, dazu ein Lederschurz
  add(torso, rod(0.225 * b, 0.235 * b, 0.09, 12), leather, [0, 0.07, 0], [1, 1, 0.8]);
  add(torso, ball(1), look.weapon === 'axe' || look.weapon === 'club' ? bone : metal, [0, 0.07, 0.185 * b], [0.065, 0.06, 0.035]);
  add(torso, new THREE.BoxGeometry(0.17 * b, 0.42, 0.025), leather, [0, -0.17, 0.225 * b], [1, 1, 1], [-0.12, 0, 0]);
  // Schräger Riemen und Zahnkette
  add(torso, new THREE.BoxGeometry(0.05, 0.56, 0.03), leather, [0, 0.3, 0.185 * b], [1, 1, 1], [0, 0, 0.75]);
  for (let i = -3; i <= 3; i++) {
    const m = look.extra === 'amber' ? lava : bone;
    const at: V3 = [i * 0.045, 0.47 - (9 - i * i) * 0.008, 0.185 * b + 0.01];
    if (look.extra === 'amber') add(torso, ball(1), m, at, [0.03, 0.036, 0.024]);
    else add(torso, cone(0.017, 0.075, 5), m, at, [1, 1, 1], [Math.PI, 0, 0]);
  }

  // Umhang
  let cloak: THREE.Object3D | null = null;
  if (look.cloak !== undefined) {
    cloak = new THREE.Group();
    cloak.position.set(0, 0.52, -0.06);
    torso.add(cloak);
    const sheet = new THREE.CylinderGeometry(0.27 * b, 0.52 * b, 1.12, 14, 3, true, Math.PI * 0.55, Math.PI * 0.9);
    add(cloak, sheet, mat(look.cloak), [0, -0.54, 0], [1, 1, 0.72]);
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * (0.55 + (0.9 * i) / 12);
      add(cloak, cone(0.06, 0.13, 5), fur, [Math.sin(a) * 0.52 * b, -1.09, Math.cos(a) * 0.52 * b * 0.72], [1, 1, 1], [Math.PI, 0, 0]);
    }
  }
  if (look.shoulders === 'fur' || look.weapon === 'club') furRing(torso, 0.5, 0.27 * b, 0.17 * b, 18, 0.075);

  // Kopf
  const head = new THREE.Group();
  head.position.set(0, 0.76, 0.02);
  torso.add(head);
  add(torso, rod(0.075 * b, 0.1 * b, 0.16), skin, [0, 0.58, 0]);
  add(head, ball(), skin, [0, 0, 0], [0.145, 0.175, 0.15]);
  add(head, ball(1), skin, [0, -0.105, 0.045], [0.1, 0.07, 0.09]);
  add(head, cone(0.028, 0.075, 5), skin, [0, -0.015, 0.155], [1, 1, 1], [-0.25, 0, 0]);
  for (const x of [-1, 1]) {
    add(head, ball(1), mat(0xf4ead8), [x * 0.056, 0.03, 0.128], [0.03, 0.02, 0.016]);
    add(head, ball(1), dark, [x * 0.054, 0.03, 0.141], [0.014, 0.016, 0.01]);
    add(head, new THREE.BoxGeometry(0.066, 0.019, 0.022), hair, [x * 0.057, 0.067, 0.139], [1, 1, 1], [0, 0, x * 0.2]);
    if (paint) add(head, new THREE.BoxGeometry(0.02, 0.085, 0.012), paint, [x * 0.074, -0.03, 0.128], [1, 1, 1], [0.15, x * 0.5, 0]);
  }
  if (!look.beard) add(head, new THREE.BoxGeometry(0.056, 0.012, 0.012), mat(0x9a4a3a), [0, -0.085, 0.132]);

  // Haare
  const swing: THREE.Object3D[] = [];
  add(head, ball(), hair, [0, 0.06, -0.035], [0.163, 0.155, 0.16]);
  const strand = (x: number, y: number, z: number, len: number, width: number, lean: number, back = 0.2) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.rotation.set(back, 0, lean);
    head.add(pivot);
    add(pivot, rod(width, width * 0.45, len, 6), hair, [0, -len / 2, 0]);
    swing.push(pivot);
    return pivot;
  };
  if (look.hairStyle === 'long') {
    for (let i = -3; i <= 3; i++) strand(i * 0.045, 0.02, -0.11 - (3 - Math.abs(i)) * 0.012, 0.44, 0.05, i * 0.05);
    for (const x of [-1, 1]) strand(x * 0.135, 0.06, 0.05, 0.38, 0.04, x * 0.1, -0.12);
  } else if (look.hairStyle === 'dreads' || look.hairStyle === 'mane') {
    const mane = look.hairStyle === 'mane';
    for (let i = 0; i < (mane ? 17 : 13); i++) {
      const a = Math.PI * (0.42 + (1.16 * i) / (mane ? 16 : 12));
      strand(Math.sin(a) * 0.13, 0.08, Math.cos(a) * 0.12, mane ? 0.5 : 0.32, mane ? 0.042 : 0.032, Math.sin(a) * (mane ? 0.55 : 0.38), -Math.cos(a) * 0.3);
    }
    if (mane) for (let i = 0; i < 6; i++) add(head, cone(0.06, 0.24, 5), hair, [(i - 2.5) * 0.045, 0.2, -0.03], [1, 1, 1], [-0.35, 0, -(i - 2.5) * 0.2]);
  } else if (look.hairStyle === 'braids') {
    for (const x of [-1, 1]) {
      for (let i = 0; i < 6; i++) add(head, ball(1), i === 5 ? leather : hair, [x * (0.145 + i * 0.008), -0.05 - i * 0.062, 0.06 + i * 0.012], [0.036, 0.042, 0.036]);
    }
    for (let i = -2; i <= 2; i++) strand(i * 0.05, 0.02, -0.12, 0.26, 0.045, i * 0.05);
  }
  if (look.beard) {
    const long = look.beard === 'long';
    add(head, ball(1), hair, [0, -0.115, 0.075], [0.115, 0.08, 0.085]);
    add(head, cone(0.09, long ? 0.34 : 0.17, 7), hair, [0, long ? -0.27 : -0.19, 0.085], [1, 1, 0.65], [Math.PI, 0, 0]);
    add(head, new THREE.BoxGeometry(0.1, 0.022, 0.025), hair, [0, -0.062, 0.142]);
  }
  if (look.hood) {
    const cap = new THREE.SphereGeometry(0.215, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.62);
    add(head, cap, mat(look.cloak ?? look.coat), [0, 0.02, -0.05], [1, 1.1, 1], [-0.42, 0, 0]);
    for (let i = 0; i < 13; i++) {
      const a = -Math.PI * 0.72 + (Math.PI * 1.44 * i) / 12;
      add(head, ball(1), fur, [Math.sin(a) * 0.19, 0.03 + Math.cos(a) * 0.2, 0.065], [0.045, 0.045, 0.04]);
    }
  }
  if (look.extra === 'horns') {
    add(head, ball(1), bone, [0, 0.13, 0.02], [0.18, 0.12, 0.185]);
    for (const x of [-1, 1]) {
      add(head, ball(1), dark, [x * 0.062, 0.14, 0.18], [0.034, 0.03, 0.02]);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x * 0.14, 0.15, 0), new THREE.Vector3(x * 0.3, 0.17, 0.02), new THREE.Vector3(x * 0.37, 0.32, 0.03), new THREE.Vector3(x * 0.31, 0.45, 0.04)]);
      add(head, new THREE.TubeGeometry(curve, 10, 0.036, 6), bone, [0, 0, 0]);
      add(head, cone(0.036, 0.1, 6), bone, [x * 0.29, 0.49, 0.045], [1, 1, 1], [0, 0, x * 0.5]);
    }
  } else if (look.extra === 'goggles') {
    add(head, new THREE.TorusGeometry(0.16, 0.018, 6, 18), leather, [0, 0.115, -0.01], [1, 1, 1], [Math.PI / 2 - 0.15, 0, 0]);
    for (const x of [-1, 1]) {
      add(head, new THREE.TorusGeometry(0.04, 0.012, 6, 12), metal, [x * 0.052, 0.128, 0.145]);
      add(head, ball(1), mat(0xffb347, 0.5), [x * 0.052, 0.128, 0.142], [0.035, 0.035, 0.014]);
    }
  } else if (!look.hood) {
    add(head, new THREE.TorusGeometry(0.158, 0.016, 6, 18), leather, [0, 0.09, -0.012], [1, 1, 1], [Math.PI / 2 - 0.12, 0, 0]);
  }

  // Schulterstücke
  if (look.shoulders === 'stone') {
    for (let i = 0; i < 5; i++) add(torso, new THREE.DodecahedronGeometry(0.1, 0), stone, [-0.36 * b + i * 0.03, 0.5 + (i % 2) * 0.09, -0.08 + i * 0.045], [1, 0.9, 1], [i, i * 2, 0]);
    add(torso, ball(1), lava, [-0.36 * b, 0.53, 0.02], [0.075, 0.06, 0.08]);
  } else if (look.shoulders === 'spikes') {
    for (const x of [-1, 1]) {
      add(torso, ball(1), leather, [x * 0.35 * b, 0.48, 0], [0.14, 0.09, 0.14]);
      for (let i = -1; i <= 1; i++) add(torso, cone(0.034, 0.2, 6), bone, [x * (0.37 * b), 0.6, i * 0.075], [1, 1, 1], [i * 0.35, 0, -x * 0.45]);
    }
  } else if (look.shoulders === 'skull') {
    add(torso, ball(1), bone, [-0.33 * b, 0.51, 0.02], [0.14, 0.11, 0.17]);
    add(torso, ball(1), dark, [-0.4 * b, 0.53, 0.1], [0.032, 0.034, 0.032]);
    for (let i = 0; i < 4; i++) add(torso, cone(0.026, 0.17, 5), bone, [-0.35 * b, 0.64, -0.1 + i * 0.07], [1, 1, 1], [0, 0, 0.35]);
  }

  // Arme: Schultergelenk, Ellbogen, Hand. `side` -1 = rechte Hand des Helden (im Bild links).
  const arm = (side: 1 | -1, lift: number, out: number, bend: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.3 * b, 0.45, 0);
    shoulder.rotation.set(-lift, 0, side * out);
    torso.add(shoulder);
    const sleeve = look.bareArms ? skin : coat;
    add(shoulder, ball(1), sleeve, [0, -0.02, 0], [0.105 * b, 0.115 * b, 0.105 * b]);
    add(shoulder, rod(0.088 * b, 0.07 * b, 0.3), sleeve, [0, -0.17, 0]);
    if (paint && look.weapon === 'hammer') add(shoulder, new THREE.TorusGeometry(0.085 * b, 0.012, 5, 12), paint, [0, -0.18, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    const elbow = new THREE.Group();
    elbow.position.y = -0.32;
    elbow.rotation.x = -bend;
    shoulder.add(elbow);
    add(elbow, rod(0.075 * b, 0.066 * b, 0.27), leather, [0, -0.13, 0]);
    furRing(elbow, -0.03, 0.07 * b, 0.07 * b, 8, 0.035);
    const hand = new THREE.Group();
    hand.position.y = -0.31;
    elbow.add(hand);
    add(hand, ball(1), skin, [0, 0, 0], [0.058 * b, 0.066 * b, 0.062 * b]);
    return { shoulder, hand };
  };

  /** Waffe in Weltrichtung ausrichten: hebt die Drehung von Schulter und Ellbogen auf. */
  const hold = (hand: THREE.Object3D, turn: V3) => {
    const w = new THREE.Group();
    hand.add(w);
    group.updateMatrixWorld(true);
    const parent = hand.getWorldQuaternion(new THREE.Quaternion());
    w.quaternion.copy(parent.invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn))));
    return w;
  };

  let glow: THREE.Object3D | null = null;
  const moving: THREE.Object3D[] = [];
  switch (look.weapon) {
    case 'staff': {
      const right = arm(-1, 0.55, -0.28, 0.75);
      const left = arm(1, 0.05, 0.2, 0.25);
      moving.push(left.shoulder);
      const w = hold(right.hand, [0, 0, 0.03]);
      add(w, rod(0.026, 0.034, 1.9, 7), wood, [0, 0.02, 0]);
      for (let i = 0; i < 4; i++) add(w, rod(0.012, 0.024, 0.26, 5), wood, [Math.sin(i * 1.57) * 0.07, 1.04, Math.cos(i * 1.57) * 0.07], [1, 1, 1], [Math.cos(i * 1.57) * 0.25, 0, -Math.sin(i * 1.57) * 0.25]);
      glow = add(w, new THREE.OctahedronGeometry(0.095, 0), lava, [0, 1.15, 0], [0.8, 1.5, 0.8]);
      break;
    }
    case 'spear': {
      const right = arm(-1, 0.5, -0.32, 0.7);
      moving.push(arm(1, 0.05, 0.3, 0.35).shoulder);
      const w = hold(right.hand, [0, 0, 0.04]);
      add(w, rod(0.025, 0.028, 2, 7), wood, [0, 0.04, 0]);
      add(w, cone(0.085, 0.42, 4), stone, [0, 1.24, 0], [1, 1, 0.4]);
      for (const y of [0.55, 0.62, 0.98]) add(w, rod(0.04, 0.04, 0.05, 7), leather, [0, y, 0]);
      for (const x of [-1, 1]) add(w, cone(0.03, 0.17, 5), bone, [x * 0.075, 0.98, 0], [1, 1, 1], [0, 0, -x * 0.9]);
      break;
    }
    case 'axe': {
      const right = arm(-1, 0.75, -0.2, 1.75);
      moving.push(arm(1, 0.1, 0.32, 0.5).shoulder);
      const w = hold(right.hand, [-0.35, 0, 0.32]);
      add(w, rod(0.028, 0.032, 1.25, 7), wood, [0, 0.2, 0]);
      for (const x of [-1, 1]) {
        add(w, new THREE.CylinderGeometry(0.3, 0.3, 0.05, 12, 1, false, -0.75, 1.5), stone, [x * 0.05, 0.72, 0], [1, 1, 1], [Math.PI / 2, x * Math.PI / 2, 0]);
        add(w, new THREE.TorusGeometry(0.3, 0.016, 5, 12, 1.5), lava, [x * 0.05, 0.72, 0], [1, 1, 1], [0, 0, x > 0 ? -0.75 : Math.PI - 0.75]);
      }
      break;
    }
    case 'stoneAxe': {
      const right = arm(-1, 0.8, -0.16, 1.8);
      moving.push(arm(1, 0.1, 0.42, 0.95).shoulder);
      const w = hold(right.hand, [-0.4, 0, -0.42]);
      add(w, rod(0.034, 0.04, 1.2, 7), wood, [0, 0.2, 0]);
      add(w, new THREE.DodecahedronGeometry(0.15, 0), metal, [0.07, 0.76, 0], [1.6, 1.05, 0.6]);
      for (const y of [0.64, 0.86]) add(w, rod(0.055, 0.055, 0.05, 7), leather, [0, y, 0]);
      add(w, ball(1), bone, [0, -0.42, 0], [0.055, 0.055, 0.055]);
      break;
    }
    case 'hammer': {
      const right = arm(-1, 0.75, -0.12, 1.55);
      arm(1, 0.6, 0.1, 1.05);
      const w = hold(right.hand, [-0.3, 0, 0.42]);
      add(w, rod(0.036, 0.04, 1.3, 7), wood, [0, 0.18, 0]);
      add(w, new THREE.BoxGeometry(0.46, 0.25, 0.25), stone, [0, 0.82, 0], [1, 1, 1], [0, 0.2, 0]);
      for (const x of [-1, 1]) add(w, new THREE.BoxGeometry(0.03, 0.27, 0.27), lava, [x * 0.12, 0.82, x * -0.024], [1, 1, 1], [0, 0.2, 0]);
      break;
    }
    case 'club': {
      const right = arm(-1, 0.35, 0.34, 0.75);
      moving.push(arm(1, 0.05, 0.42, 0.4).shoulder);
      const w = hold(right.hand, [0.3, 0, 2.6]);
      add(w, rod(0.034, 0.036, 0.5, 7), wood, [0, 0.12, 0]);
      add(w, new THREE.BoxGeometry(0.19, 0.62, 0.19), stone, [0, 0.62, 0]);
      for (let i = 0; i < 6; i++) add(w, cone(0.032, 0.13, 5), bone, [(i % 2 ? 1 : -1) * 0.13, 0.42 + Math.floor(i / 2) * 0.2, 0], [1, 1, 1], [0, 0, (i % 2 ? -1 : 1) * Math.PI / 2]);
      break;
    }
    case 'bow': {
      const left = arm(1, 0.55, 0.3, 0.55);
      moving.push(arm(-1, 0.1, 0.26, 0.55).shoulder);
      const w = hold(left.hand, [0, -0.5, 0.12]);
      const curve = new THREE.CatmullRomCurve3([[0.13, 0.68], [0.02, 0.6], [0.07, 0.3], [0, 0], [0.07, -0.3], [0.02, -0.6], [0.13, -0.68]].map(([x, y]) => new THREE.Vector3(-x!, y!, 0)));
      add(w, new THREE.TubeGeometry(curve, 26, 0.022, 6), bone, [0, 0, 0]);
      add(w, rod(0.004, 0.004, 1.3, 4), fur, [-0.09, 0, 0]);
      add(w, rod(0.034, 0.034, 0.16, 7), leather, [0, 0, 0]);
      // Köcher auf dem Rücken
      const quiver = new THREE.Group();
      quiver.position.set(-0.16, 0.42, -0.2);
      quiver.rotation.z = 0.45;
      torso.add(quiver);
      add(quiver, rod(0.075, 0.06, 0.46, 8), leather, [0, 0, 0]);
      for (let i = 0; i < 4; i++) add(quiver, cone(0.03, 0.12, 4), fur, [-0.03 + (i % 2) * 0.06, 0.32, -0.03 + Math.floor(i / 2) * 0.06]);
      break;
    }
    case 'axeShield': {
      const right = arm(-1, 0.3, 0.24, 0.6);
      const left = arm(1, 0.5, 0.22, 0.95);
      moving.push(right.shoulder);
      const w = hold(right.hand, [1.1, 0, 0.25]);
      add(w, rod(0.024, 0.027, 0.72, 7), wood, [0, 0.12, 0]);
      add(w, new THREE.CylinderGeometry(0.17, 0.17, 0.035, 10, 1, false, -0.8, 1.6), metal, [0.02, 0.42, 0], [1, 1, 1], [Math.PI / 2, Math.PI / 2, 0]);
      const s = hold(left.hand, [0, 0.35, 0]);
      add(s, rod(0.34, 0.34, 0.05, 20), wood, [0, 0.02, 0.09], [1, 1, 1], [Math.PI / 2, 0, 0]);
      add(s, new THREE.TorusGeometry(0.34, 0.026, 6, 22), metal, [0, 0.02, 0.1]);
      add(s, ball(1), metal, [0, 0.02, 0.12], [0.09, 0.09, 0.05]);
      for (let i = 0; i < 6; i++) add(s, ball(1), bone, [Math.sin(i * 1.047) * 0.24, 0.02 + Math.cos(i * 1.047) * 0.24, 0.12], [0.026, 0.026, 0.02]);
      break;
    }
    case 'sling': {
      const right = arm(-1, 0.45, 0.3, 1);
      const left = arm(1, 0.55, 0.22, 1.15);
      moving.push(left.shoulder);
      const w = hold(right.hand, [0, 0, 0]);
      const cord = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.09, -0.22, 0.03), new THREE.Vector3(-0.02, -0.4, 0.03), new THREE.Vector3(0.07, -0.2, 0.02), new THREE.Vector3(0, 0, 0)]);
      add(w, new THREE.TubeGeometry(cord, 22, 0.012, 5), lava, [0, 0, 0]);
      glow = add(w, new THREE.DodecahedronGeometry(0.085, 0), lava, [-0.02, -0.44, 0.03]);
      break;
    }
  }

  const rest = moving.map((m) => m.rotation.x);
  const swingRest = swing.map((s) => s.rotation.x);
  return {
    group,
    update(t) {
      const breath = Math.sin(t * 1.7);
      torso.scale.set(1 + breath * 0.006, 1 + breath * 0.008, 1 + breath * 0.014);
      torso.rotation.y = Math.sin(t * 0.5) * 0.05;
      head.rotation.y = Math.sin(t * 0.43 + 1) * 0.2;
      head.rotation.x = Math.sin(t * 0.8) * 0.03;
      if (cloak) cloak.rotation.x = 0.05 + Math.sin(t * 1.1) * 0.035;
      moving.forEach((m, i) => (m.rotation.x = rest[i]! + Math.sin(t * 1.3 + i) * 0.045));
      swing.forEach((s, i) => (s.rotation.x = swingRest[i]! + Math.sin(t * 1.5 + i * 0.7) * 0.03));
      if (glow) glow.rotation.y = t * 0.8;
    },
    dispose() {
      for (const x of trash) x.dispose();
    },
  };
}

/** Echtes Modell: auf Profilgröße gebracht, mit ruhiger Bewegung. */
async function buildHeroModel(id: string): Promise<HeroFigure | null> {
  const tpl = await loadHeroTemplate(id);
  if (!tpl) return null;
  const body = cloneSkinned(tpl.scene);
  const box = new THREE.Box3().setFromObject(body);
  const scale = 2.15 / Math.max(0.01, box.max.y - box.min.y);
  body.scale.setScalar(scale);
  body.position.set((-(box.min.x + box.max.x) / 2) * scale, -box.min.y * scale, (-(box.min.z + box.max.z) / 2) * scale);
  body.traverse((o) => {
    o.frustumCulled = false;
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  const group = new THREE.Group();
  group.add(body);
  const mixer = new THREE.AnimationMixer(body);
  const clip = tpl.clips.find((c) => c.name === HERO_IDLE_CLIP) ?? tpl.clips[0];
  if (clip) mixer.clipAction(clip).play();
  return {
    group,
    update: (_t, dt) => void mixer.update(dt),
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(body);
    },
  };
}

export async function createHeroFigure(id: string): Promise<HeroFigure | null> {
  return id in HERO_MODEL_FILES ? buildHeroModel(id) : buildHeroPlaceholder(id);
}
