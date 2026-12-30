/**
 * 3D-Figuren der Begleiter (nur Darstellung).
 * Säbelzahntiger und Raptor haben echte Modelle. Wolf, Bär, Mammut und Wildschwein sind VORLÄUFIGE Figuren
 * aus einfachen Formen (`PLACEHOLDER_COMPANIONS` in companionRules.ts); sie werden ersetzt, sobald es Modelle gibt: dann genügt ein Eintrag in `MODELS`.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { CompanionId, CompanionSkin } from '../shared/companionRules';

const DEFAULT_POSE = 0.12;
/** `height` = Schulterhöhe im Bild, alle Figuren stehen auf y = 0 und schauen nach +Z. */
const MODELS: Partial<Record<CompanionId, { url: string; clip: string; height: number; /** Ruhige Stelle der Laufbewegung (0 bis 1). */ pose?: number }>> = {
  sabertooth: { url: '/assets/models/sabertooth.glb', clip: 'Run', height: 1.15, pose: 0.5 },
  raptor: { url: '/assets/models/raptor.glb', clip: 'Run', height: 1.4 },
};

export interface CompanionFigure {
  group: THREE.Group;
  update(t: number, dt: number): void;
  dispose(): void;
}

/** Felle: `ash` = Aschefell, `ember` = Glutfell. */
const SKIN_TINT: Record<CompanionSkin, { color: number; mix: number; glow: number } | null> = {
  natural: null,
  ash: { color: 0x9a9aa6, mix: 0.7, glow: 0.14 },
  ember: { color: 0xa83a12, mix: 0.5, glow: 0.14 },
};

interface Shape {
  fur: number;
  belly: number;
  dark: number;
  len: number;
  width: number;
  bodyY: number;
  bodyH: number;
  leg: number;
  head: number;
  neckY: number;
  snout: number;
}

const SHAPES: Record<'wolf' | 'bear' | 'mammoth' | 'boar', Shape> = {
  wolf: { fur: 0x7c7f86, belly: 0xb9b6ad, dark: 0x3b3d43, len: 0.62, width: 0.25, bodyY: 0.72, bodyH: 0.28, leg: 0.065, head: 0.2, neckY: 0.3, snout: 0.26 },
  bear: { fur: 0x6b4226, belly: 0x80553a, dark: 0x33201a, len: 0.74, width: 0.45, bodyY: 0.8, bodyH: 0.48, leg: 0.15, head: 0.3, neckY: 0.2, snout: 0.2 },
  mammoth: { fur: 0x6e4a30, belly: 0x54361f, dark: 0x2e2019, len: 0.86, width: 0.56, bodyY: 1.16, bodyH: 0.62, leg: 0.17, head: 0.42, neckY: 0.42, snout: 0 },
  boar: { fur: 0x5c4637, belly: 0x7a604c, dark: 0x2a211d, len: 0.6, width: 0.31, bodyY: 0.6, bodyH: 0.34, leg: 0.07, head: 0.25, neckY: 0.02, snout: 0.3 },
};

function buildPlaceholder(id: keyof typeof SHAPES, skin: CompanionSkin): CompanionFigure {
  const s = SHAPES[id];
  const group = new THREE.Group();
  const trash: { dispose(): void }[] = [];
  const tint = SKIN_TINT[skin];
  const mat = (hex: number, tinted = true) => {
    const color = new THREE.Color(hex);
    if (tint && tinted) color.lerp(new THREE.Color(tint.color), tint.mix);
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true });
    if (tint?.glow && tinted) {
      m.emissive.setHex(tint.color);
      m.emissiveIntensity = tint.glow;
    }
    trash.push(m);
    return m;
  };
  const [fur, belly, dark] = [mat(s.fur), mat(s.belly), mat(s.dark)];
  const bone = mat(0xeadfc6, false);
  const eye = mat(skin === 'ember' ? 0xffc14a : 0x16110e, false);
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, scale: [number, number, number] = [1, 1, 1]) => {
    trash.push(geo);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const ball = () => new THREE.IcosahedronGeometry(1, 2);

  const body = new THREE.Group();
  group.add(body);
  add(body, ball(), fur, 0, s.bodyY, 0, [s.width, s.bodyH, s.len]);
  add(body, ball(), belly, 0, s.bodyY - s.bodyH * 0.35, 0, [s.width * 0.82, s.bodyH * 0.72, s.len * 0.8]);
  // Schulterpartie
  const hump = id === 'mammoth' ? 0.34 : id === 'bear' ? 0.26 : id === 'boar' ? 0.2 : 0.08;
  add(body, ball(), fur, 0, s.bodyY + hump * 0.55, s.len * 0.42, [s.width * 1.02, s.bodyH * 0.92 + hump * 0.3, s.len * 0.46]);

  const legLen = s.bodyY - s.bodyH * 0.35;
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const px = x * s.width * 0.62;
      const pz = z * s.len * 0.62;
      add(group, new THREE.CylinderGeometry(s.leg * 1.35, s.leg, legLen, 8), fur, px, legLen / 2, pz);
      add(group, ball(), id === 'mammoth' ? bone : dark, px, s.leg * 0.45, pz + s.leg * 0.45, [s.leg * 1.15, s.leg * 0.55, s.leg * 1.4]);
    }
  }

  const head = new THREE.Group();
  head.position.set(0, s.bodyY + s.neckY, s.len * 0.98);
  body.add(head);
  add(head, ball(), fur, 0, 0, 0, [s.head * 0.9, s.head * (id === 'mammoth' ? 1.25 : 0.92), s.head]);
  for (const x of [-1, 1]) add(head, ball(), eye, x * s.head * 0.55, s.head * 0.22, s.head * 0.74, [s.head * 0.13, s.head * 0.15, s.head * 0.12]);
  if (s.snout) {
    add(head, new THREE.CylinderGeometry(s.head * (id === 'boar' ? 0.4 : 0.3), s.head * 0.62, s.snout, 8), id === 'wolf' ? belly : fur, 0, -s.head * 0.2, s.head * 0.8).rotation.x = Math.PI / 2;
    add(head, ball(), dark, 0, -s.head * 0.12, s.head * 0.8 + s.snout * 0.52, [s.head * (id === 'boar' ? 0.36 : 0.2), s.head * (id === 'boar' ? 0.32 : 0.16), s.head * 0.1]);
  }

  let tail: THREE.Object3D | null = null;
  if (id === 'wolf') {
    for (const x of [-1, 1]) add(head, new THREE.ConeGeometry(0.075, 0.2, 5), dark, x * 0.12, 0.22, -0.02);
    add(body, ball(), dark, 0, s.bodyY + 0.16, 0.36, [0.24, 0.24, 0.3]);
    tail = new THREE.Group();
    tail.position.set(0, s.bodyY + 0.08, -s.len * 0.9);
    add(tail, ball(), fur, 0, -0.08, -0.24, [0.1, 0.1, 0.3]);
    add(tail, ball(), dark, 0, -0.13, -0.48, [0.07, 0.07, 0.12]);
    body.add(tail);
  } else if (id === 'bear') {
    for (const x of [-1, 1]) add(head, ball(), dark, x * 0.2, 0.24, -0.04, [0.09, 0.09, 0.05]);
    add(body, ball(), fur, 0, s.bodyY + 0.1, -s.len * 0.98, [0.09, 0.09, 0.09]);
  } else if (id === 'boar') {
    for (const x of [-1, 1]) {
      add(head, new THREE.ConeGeometry(0.075, 0.18, 4), dark, x * 0.16, 0.2, -0.06).rotation.z = -x * 0.4;
      add(head, new THREE.ConeGeometry(0.032, 0.2, 6), bone, x * 0.14, -0.06, 0.34).rotation.z = -x * 0.35;
    }
    for (let i = 0; i < 7; i++) add(body, new THREE.ConeGeometry(0.05, 0.22, 4), dark, 0, s.bodyY + s.bodyH + 0.1 - i * 0.018, 0.42 - i * 0.14).rotation.x = -0.45;
    tail = new THREE.Group();
    tail.position.set(0, s.bodyY + 0.1, -s.len * 0.96);
    add(tail, new THREE.CylinderGeometry(0.014, 0.02, 0.22, 5), dark, 0, -0.1, -0.02);
    body.add(tail);
  } else {
    for (const x of [-1, 1]) {
      add(head, ball(), dark, x * 0.42, 0.02, -0.06, [0.09, 0.26, 0.2]);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x * 0.2, -0.34, 0.3), new THREE.Vector3(x * 0.34, -0.66, 0.55), new THREE.Vector3(x * 0.32, -0.62, 0.92), new THREE.Vector3(x * 0.16, -0.36, 1.08)]);
      add(head, new THREE.TubeGeometry(curve, 14, 0.052, 7), bone, 0, 0, 0);
    }
    const trunk = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.16, 0.34), new THREE.Vector3(0, -0.5, 0.52), new THREE.Vector3(0, -0.92, 0.5), new THREE.Vector3(0, -1.12, 0.66)]);
    add(head, new THREE.TubeGeometry(trunk, 14, 0.1, 8), fur, 0, 0, 0);
    // Zotteliges Fell unter dem Bauch
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      add(body, new THREE.ConeGeometry(0.13, 0.46, 5), belly, side * s.width * 0.72, s.bodyY - 0.5, -0.6 + Math.floor(i / 2) * 0.25).rotation.x = Math.PI;
    }
    add(head, ball(), dark, 0, 0.46, -0.05, [0.25, 0.18, 0.26]);
  }

  return {
    group,
    update(t) {
      body.position.y = Math.sin(t * 1.9) * 0.012;
      head.rotation.y = Math.sin(t * 0.55) * 0.28;
      head.rotation.x = Math.sin(t * 0.9 + 1) * 0.06;
      if (tail) tail.rotation.y = Math.sin(t * (id === 'wolf' ? 3.2 : 5)) * 0.35;
    },
    dispose() {
      for (const x of trash) x.dispose();
    },
  };
}

interface Template {
  scene: THREE.Object3D;
  clip: THREE.AnimationClip | null;
  scale: number;
  lift: number;
}
const templates = new Map<CompanionId, Promise<Template | null>>();

function loadTemplate(id: CompanionId): Promise<Template | null> {
  const spec = MODELS[id];
  if (!spec) return Promise.resolve(null);
  let promise = templates.get(id);
  if (!promise) {
    promise = new GLTFLoader()
      .loadAsync(spec.url)
      .then((gltf) => {
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const scale = spec.height / Math.max(0.01, box.max.y - box.min.y);
        const clip = THREE.AnimationClip.findByName(gltf.animations, spec.clip) ?? gltf.animations[0] ?? null;
        // Bodenhöhe an der gezeigten Haltung messen: in der Laufbewegung reichen die Pfoten tiefer als in der Ruhehaltung
        const posed = SkeletonUtils.clone(gltf.scene);
        if (clip) {
          const mixer = new THREE.AnimationMixer(posed);
          mixer.clipAction(clip).play();
          mixer.setTime(clip.duration * (spec.pose ?? DEFAULT_POSE));
        }
        posed.updateMatrixWorld(true);
        const ground = new THREE.Box3().setFromObject(posed, true).min.y;
        return { scene: gltf.scene, clip, scale, lift: -ground * scale };
      })
      .catch(() => {
        templates.delete(id); // nächster Versuch lädt neu
        return null;
      });
    templates.set(id, promise);
  }
  return promise;
}

/** Figur eines Begleiters. Fehlt die Modelldatei, bleibt die Gruppe leer und es kommt `null`. */
export async function createCompanionFigure(id: CompanionId, skin: CompanionSkin = 'natural'): Promise<CompanionFigure | null> {
  if (id in SHAPES) return buildPlaceholder(id as keyof typeof SHAPES, skin);
  const tpl = await loadTemplate(id);
  if (!tpl) return null;
  const group = new THREE.Group();
  const body = SkeletonUtils.clone(tpl.scene);
  body.scale.setScalar(tpl.scale);
  body.position.y = tpl.lift;
  group.add(body);
  const own: THREE.Material[] = [];
  const tint = SKIN_TINT[skin];
  body.traverse((obj) => {
    obj.frustumCulled = false;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    if (!tint) return;
    const dye = (m: THREE.Material) => {
      const copy = m.clone() as THREE.MeshStandardMaterial;
      copy.color?.lerp(new THREE.Color(tint.color), tint.mix);
      if (tint.glow && copy.emissive) {
        copy.emissive.setHex(tint.color);
        copy.emissiveIntensity = tint.glow;
      }
      own.push(copy);
      return copy;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(dye) : dye(mesh.material);
  });
  // Es gibt nur eine Laufbewegung: ganz langsam abgespielt wirkt sie wie ruhiges Atmen und Tänzeln
  const mixer = tpl.clip ? new THREE.AnimationMixer(body) : null;
  if (mixer && tpl.clip) mixer.clipAction(tpl.clip).play();
  let phase = 0;
  return {
    group,
    update(_t, dt) {
      if (!mixer) return;
      phase += dt;
      mixer.setTime((tpl.clip!.duration * ((MODELS[id]!.pose ?? DEFAULT_POSE) + 0.05 * Math.sin(phase * 1.3))) % tpl.clip!.duration);
    },
    dispose() {
      mixer?.stopAllAction();
      if (mixer) mixer.uncacheRoot(body);
      for (const m of own) m.dispose();
    },
  };
}
