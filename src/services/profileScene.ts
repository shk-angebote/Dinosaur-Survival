/**
 * 3D-Bühne des Profils: der Held vorn, schräg dahinter sein Begleiter. Reiner Browser-Code ohne React; wird erst beim
 * Öffnen eines Profils geladen und gibt beim Schließen alles frei (Handys haben nur wenige 3D-Flächen gleichzeitig).
 */
import * as THREE from 'three';
import type { CompanionId, CompanionSkin } from '../shared/companionRules';
import { createCompanionFigure } from './companionModels';
import { createHeroFigure } from './heroFigures';
import { hasWebGL, isSoftwareWebGL } from './heroModelViewer';

export interface ProfileCast {
  heroId: string | null;
  companion: { id: CompanionId; skin: CompanionSkin } | null;
}
/** Größe und Abstand hinter dem Helden, damit jedes Tier gut zu sehen ist. */
const PET_PLACE: Record<CompanionId, { scale: number; x: number; z: number }> = {
  boar: { scale: 1.45, x: 0.86, z: -0.75 },
  wolf: { scale: 1.45, x: 0.84, z: -0.8 },
  raptor: { scale: 1.3, x: 0.8, z: -1 },
  bear: { scale: 1.4, x: 0.8, z: -1.1 },
  mammoth: { scale: 1.2, x: 0.75, z: -1.5 },
  sabertooth: { scale: 1.4, x: 0.8, z: -1 },
};

/** Zeichnet in `host`. `false` = kein 3D möglich, dann bleibt das gemalte Bild stehen. */
export function mountProfileScene(host: HTMLElement, cast: ProfileCast, onReady: (ok: boolean) => void): () => void {
  if (!hasWebGL()) {
    onReady(false);
    return () => {};
  }
  const soft = isSoftwareWebGL();
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !soft, alpha: true });
  } catch {
    onReady(false);
    return () => {};
  }
  renderer.setPixelRatio(soft ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = !soft;
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff0dc, 0x4a2a1c, 1.7));
  const key = new THREE.DirectionalLight(0xffe6c8, 2.6);
  key.position.set(2.5, 4.5, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -3;
  key.shadow.camera.right = key.shadow.camera.top = 3;
  key.shadow.bias = -0.002;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7a33, 2.2);
  rim.position.set(-3.5, 3, -3.5);
  scene.add(rim);

  // Felsplatte unter beiden
  const rockGeo = new THREE.CylinderGeometry(1.95, 2.15, 0.3, 11);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 1, flatShading: true });
  const rock = new THREE.Mesh(rockGeo, rockMat);
  rock.position.set(0.15, -0.15, -0.55);
  rock.receiveShadow = true;
  scene.add(rock);

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 40);
  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Schmale Bühne: weiter weg, damit Held und Tier nebeneinander passen
    const distance = Math.max(5.6, 5.9 / Math.max(0.5, camera.aspect));
    camera.position.set(0, 1.45, distance);
    camera.lookAt(0, 1.06, 0);
    camera.updateProjectionMatrix();
  };
  resize();
  const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
  watcher?.observe(host);

  const figures: { update(t: number, dt: number): void; dispose(): void }[] = [];
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let gone = false;
  let timer = 0;
  let last = performance.now();
  let time = 0;
  const frame = () => {
    if (gone) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (!still) time += dt;
    for (const f of figures) f.update(time, still ? 0 : dt);
    renderer.render(scene, camera);
    timer = soft ? window.setTimeout(frame, 90) : requestAnimationFrame(frame);
  };
  const dispose = () => {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(timer);
    clearTimeout(timer);
    watcher?.disconnect();
    for (const f of figures) f.dispose();
    rockGeo.dispose();
    rockMat.dispose();
    key.shadow.map?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };

  const { heroId, companion } = cast;
  void Promise.all([heroId ? createHeroFigure(heroId) : null, companion ? createCompanionFigure(companion.id, companion.skin) : null])
    .then(([hero, pet]) => {
      if (gone) {
        hero?.dispose();
        pet?.dispose();
        return;
      }
      if (hero) {
        hero.group.position.set(pet ? -0.36 : 0, 0, 0.35);
        hero.group.rotation.y = 0.14;
        scene.add(hero.group);
        figures.push(hero);
      }
      if (pet && companion) {
        const place = PET_PLACE[companion.id];
        pet.group.position.set(hero ? place.x : 0, 0, hero ? place.z : 0);
        pet.group.scale.setScalar(place.scale);
        pet.group.rotation.y = hero ? -0.42 : -0.5;
        scene.add(pet.group);
        figures.push(pet);
      }
      // Fehlt der Held (Datei nicht ladbar), zeigt das Fenster sein gemaltes Bild
      if (heroId && !hero) {
        dispose();
        onReady(false);
        return;
      }
      host.appendChild(renderer.domElement);
      frame();
      onReady(true);
    })
    .catch(() => {
      dispose();
      onReady(false);
    });
  return dispose;
}
