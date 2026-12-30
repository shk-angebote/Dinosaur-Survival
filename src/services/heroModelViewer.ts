/**
 * 3D-Ansicht eines Helden im Heldenfenster (docs/kaya.md). Reiner Browser-Code ohne React, weil das Heldenfenster
 * als HTML-Text gebaut wird. Das Modell wird erst geladen, wenn das Fenster dieses Helden geöffnet wird.
 * Ohne WebGL (oder bei einem Fehler) bleibt das 2D-Porträt sichtbar.
 *
 * Zustand: eine einzige Szene, ihr Canvas wird bei jedem neuen Zeichnen des Fensters in das neue Hülsen-Element umgehängt.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export const HERO_MODEL_FILES: Record<string, string> = { kaya: 'assets/models/heroes/kaya.glb' };
export const HERO_IDLE_CLIP = 'Reiten';
export const HERO_FIGHT_CLIP = 'Kampf';

interface Viewer {
  heroId: string;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pivot: THREE.Group;
  mixer: THREE.AnimationMixer;
  idle: THREE.AnimationAction | null;
  fight: THREE.AnimationAction | null;
  envTex: THREE.Texture | null;
  soft: boolean;
  timer: number;
  host: HTMLElement | null;
  last: number;
}

let viewer: Viewer | null = null;
let loading: string | null = null;
const templates = new Map<string, { scene: THREE.Object3D; clips: THREE.AnimationClip[] }>();

/**
 * Einmalige Prüfung, was das Gerät kann. Die Prüffläche wird sofort freigegeben: Browser erlauben nur wenige
 * 3D-Flächen gleichzeitig und schalten sonst die älteste ab, also das Dorf.
 */
let probed: { ok: boolean; soft: boolean } | undefined;
function probe(): { ok: boolean; soft: boolean } {
  if (probed) return probed;
  probed = { ok: false, soft: true };
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase() : '';
      probed = { ok: true, soft: /swiftshader|llvmpipe|software|mesa/.test(name) };
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // ohne 3D bleibt es beim gemalten Bild
  }
  return probed;
}
export const isSoftwareWebGL = (): boolean => probe().soft;
export const hasWebGL = (): boolean => probe().ok;

export async function loadHeroTemplate(heroId: string) {
  const cached = templates.get(heroId);
  if (cached) return cached;
  const file = HERO_MODEL_FILES[heroId];
  if (!file) return null;
  const loader = new GLTFLoader();
  for (const prefix of ['./', '/']) {
    try {
      const gltf = await loader.loadAsync(prefix + file);
      const t = { scene: gltf.scene, clips: gltf.animations };
      templates.set(heroId, t);
      return t;
    } catch {
      // nächsten Pfad versuchen
    }
  }
  return null;
}

function tick(v: Viewer) {
  if (viewer !== v) return;
  const now = performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - v.last) / 1000));
  v.last = now;
  try {
    v.mixer.update(dt);
    v.pivot.rotation.y += dt * 0.5;
    v.renderer.render(v.scene, v.camera);
  } catch {
    disposeViewer();
    return;
  }
  v.timer = v.soft ? window.setTimeout(() => tick(v), 75) : requestAnimationFrame(() => tick(v));
}

function disposeViewer() {
  const v = viewer;
  if (!v) return;
  viewer = null;
  cancelAnimationFrame(v.timer);
  clearTimeout(v.timer);
  v.mixer.stopAllAction();
  v.envTex?.dispose();
  v.renderer.dispose();
  v.renderer.forceContextLoss();
  v.renderer.domElement.remove();
  v.host?.classList.remove('is-ready');
}

function build(heroId: string, t: { scene: THREE.Object3D; clips: THREE.AnimationClip[] }): Viewer | null {
  if (!hasWebGL()) return null;
  const soft = isSoftwareWebGL();
  const renderer = new THREE.WebGLRenderer({ antialias: !soft, alpha: true });
  renderer.setPixelRatio(soft ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const el = renderer.domElement;
  el.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none;';

  const scene = new THREE.Scene();
  let envTex: THREE.Texture | null = null;
  try {
    const pm = new THREE.PMREMGenerator(renderer);
    envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.8;
    pm.dispose();
  } catch {
    // direkte Lichter genügen
  }
  scene.add(new THREE.HemisphereLight(0xfff1e0, 0x2a1410, 0.8));
  const key = new THREE.DirectionalLight(0xffe2c4, 1.6);
  key.position.set(3, 5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff6a2a, 1.0);
  rim.position.set(-4, 2, -3);
  scene.add(rim);

  // Vorlage klonen: Haut und Knochen müssen mitkopiert werden
  const model = cloneSkinned(t.scene);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const k = 1.6 / maxDim;
  model.scale.setScalar(k);
  model.position.set(-center.x * k, -center.y * k, -center.z * k);
  const pivot = new THREE.Group();
  pivot.add(model);
  pivot.rotation.y = Math.PI * 0.2;
  scene.add(pivot);

  const camera = new THREE.PerspectiveCamera(34, 172 / 226, 0.1, 50);
  camera.position.set(0, 0.25, 4.1);
  camera.lookAt(0, 0, 0);

  const mixer = new THREE.AnimationMixer(model);
  const idleClip = t.clips.find((c) => c.name === HERO_IDLE_CLIP) || t.clips[0] || null;
  const fightClip = t.clips.find((c) => c.name === HERO_FIGHT_CLIP) || null;
  const idle = idleClip ? mixer.clipAction(idleClip) : null;
  const fight = fightClip ? mixer.clipAction(fightClip) : null;
  idle?.play();
  if (fight) {
    fight.setLoop(THREE.LoopOnce, 1);
    fight.clampWhenFinished = false;
    mixer.addEventListener('finished', (e: { action?: THREE.AnimationAction }) => {
      if (e.action === fight && idle) {
        idle.reset().play();
        idle.crossFadeFrom(fight, 0.25, false);
      }
    });
  }
  return { heroId, renderer, scene, camera, pivot, mixer, idle, fight, envTex, soft, timer: 0, host: null, last: performance.now() };
}


/** Löst den Kampf-Schlag einmal aus; danach geht es mit dem Reiten weiter. */
export function playHeroFight(): boolean {
  const v = viewer;
  if (!v || !v.fight) return false;
  v.fight.reset().play();
  if (v.idle) v.fight.crossFadeFrom(v.idle, 0.2, false);
  return true;
}

function attach(v: Viewer, host: HTMLElement) {
  v.host = host;
  const w = host.clientWidth || 172;
  const h = host.clientHeight || 226;
  v.renderer.setSize(w, h, false);
  v.camera.aspect = w / Math.max(1, h);
  v.camera.updateProjectionMatrix();
  host.appendChild(v.renderer.domElement);
  host.classList.add('is-ready');
  v.renderer.render(v.scene, v.camera);
  cancelAnimationFrame(v.timer);
  clearTimeout(v.timer);
  v.last = performance.now();
  tick(v);
}

/**
 * Nach jedem Zeichnen des Heldenfensters aufrufen. Findet das Fenster ein Element mit data-hero-3d, wird das Modell
 * geladen (einmalig) und angezeigt; sonst wird die Ansicht abgebaut. Der Kampf-Knopf trägt data-hero-3d-fight.
 */
export function syncHeroModelViewer(root: HTMLElement | null): void {
  const host = root?.querySelector<HTMLElement>('[data-hero-3d]') ?? null;
  if (!root || !host) {
    disposeViewer();
    return;
  }
  const heroId = host.getAttribute('data-hero-3d') || '';
  root.querySelector('[data-hero-3d-fight]')?.addEventListener('click', () => playHeroFight());
  if (viewer && viewer.heroId === heroId) {
    attach(viewer, host);
    return;
  }
  disposeViewer();
  if (!HERO_MODEL_FILES[heroId] || loading === heroId) return;
  loading = heroId;
  void loadHeroTemplate(heroId).then((t) => {
    loading = null;
    const current = root.querySelector<HTMLElement>('[data-hero-3d]');
    if (!t || !current || current.getAttribute('data-hero-3d') !== heroId || !current.isConnected) return;
    try {
      const v = build(heroId, t);
      if (!v) return;
      viewer = v;
      attach(v, current);
    } catch {
      disposeViewer();
    }
  });
}
