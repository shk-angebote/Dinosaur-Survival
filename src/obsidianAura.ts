/** Ring um eine Siedlung mit Obsidianvulkan: zeigt genau den Umkreis, in dem der Vorteil gilt. Nur Darstellung. */
import * as THREE from 'three';
import { OBSIDIAN_AURA } from './shared/skinRules';

let parts: { disc: THREE.CircleGeometry; edge: THREE.RingGeometry; dashes: THREE.BufferGeometry[]; fill: THREE.Material; glow: THREE.MeshBasicMaterial; rune: THREE.Material } | null = null;

/** Formen und Farben gibt es nur einmal, auch bei vielen Ringen. */
function shared() {
  if (parts) return parts;
  const r = OBSIDIAN_AURA.radius;
  const mat = (color: number, opacity: number) =>
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const step = (Math.PI * 2) / 24;
  parts = {
    disc: new THREE.CircleGeometry(r, 72),
    edge: new THREE.RingGeometry(r - 0.55, r, 96),
    dashes: Array.from({ length: 24 }, (_, i) => new THREE.RingGeometry(r - 1.5, r - 0.9, 4, 1, i * step, step * 0.5)),
    fill: mat(0x8a2be2, 0.3),
    glow: mat(0xff7a2a, 0.85),
    rune: mat(0xc99bff, 0.8),
  };
  return parts;
}

export function buildObsidianAura(): THREE.Group {
  const p = shared();
  const g = new THREE.Group();
  const flat = new THREE.Group();
  flat.rotation.x = -Math.PI / 2;
  const runes = new THREE.Group();
  for (const d of p.dashes) runes.add(new THREE.Mesh(d, p.rune));
  flat.add(new THREE.Mesh(p.disc, p.fill), new THREE.Mesh(p.edge, p.glow), runes);
  g.add(flat);
  // Über dem welligen Boden und den Gebietsfarben (worldZonesOverlay.ts), unter den Siedlungen
  g.position.y = 0.55;
  g.traverse((o) => {
    o.renderOrder = 2;
  });
  g.userData.runes = runes;
  return g;
}

export function animateObsidianAura(g: THREE.Group, t: number): void {
  (g.userData.runes as THREE.Group).rotation.z = t * 0.05;
  shared().glow.opacity = 0.7 + Math.sin(t * 1.8) * 0.2;
}

/** Der Obsidianvulkan benutzt vorläufig das Bild der Lava-Zitadelle, beim Laden dunkelviolett umgefärbt. */
export const OBSIDIAN_MARK = '#obsidian';

export function loadObsidianTexture(url: string): THREE.Texture {
  const canvas = document.createElement('canvas');
  const texture = new THREE.CanvasTexture(canvas);
  drawObsidian(canvas, url, () => {
    texture.needsUpdate = true;
  });
  return texture;
}

export function drawObsidian(canvas: HTMLCanvasElement, url: string, onReady?: () => void): void {
  // Halbe Größe reicht und schont den Speicher auf dem Handy
  canvas.width = 760;
  canvas.height = 675;
  const image = new Image();
  image.onload = () => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    recolorObsidian(data.data);
    ctx.putImageData(data, 0, 0);
    onReady?.();
  };
  image.src = url.replace(OBSIDIAN_MARK, '');
}

/** Stein wird dunkles Violett, Lava und Flammen bleiben glühend. Durchsichtige Stellen bleiben durchsichtig. */
export function recolorObsidian(p: Uint8ClampedArray): void {
  const part = (v: number) => Math.min(1, Math.max(0, v));
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const r = p[i], g = p[i + 1], b = p[i + 2];
    const hot = part((r - b - 70) / 80) * part((r - 130) / 70);
    const light = ((r * 0.35 + g * 0.5 + b * 0.15) / 255) ** 1.1;
    p[i] = (light * 150 + 8) * (1 - hot) + r * hot;
    p[i + 1] = (light * 118 + 6) * (1 - hot) + g * 0.75 * hot;
    p[i + 2] = (light * 215 + 16) * (1 - hot) + (b * 0.7 + 30) * hot;
  }
}
