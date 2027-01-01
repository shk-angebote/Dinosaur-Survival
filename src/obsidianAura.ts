/**
 * Lavawelle um eine angetippte Siedlung mit Obsidianvulkan. Sie läuft vom Dorf bis an den Rand des Vierecks,
 * in dem der Vorteil gilt; der Rand bleibt danach stehen. Nur Darstellung.
 */
import * as THREE from 'three';
import { OBSIDIAN_AURA } from './shared/skinRules';

/** Sekunden: Welle erreicht den Rand / nächste Welle startet. */
const WAVE = { reach: 1.5, every: 4.5 };

/** Stand der Welle: `front` 0 = Dorf, 1 = Rand (darüber läuft sie aus), `area` = bis hierhin ist das Viereck zu sehen. */
export function auraWave(seconds: number): { front: number; area: number } {
  const t = Math.max(0, seconds);
  return { front: (t % WAVE.every) / WAVE.reach, area: Math.min(1, t / WAVE.reach) };
}

const VERTEX = `
uniform float uFront; uniform float uRadius; varying vec2 vPos;
void main() {
  vPos = position.xy;
  float d = max(abs(vPos.x), abs(vPos.y)) / uRadius;
  float crest = exp(-pow((d - uFront + 0.05) / 0.07, 2.0)) * (1.0 - smoothstep(0.9, 1.0, d));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, position.z + crest * 1.1, 1.0);
}`;

const FRAGMENT = `
uniform float uFront; uniform float uArea; uniform float uRadius; uniform float uTime; varying vec2 vPos;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float d = max(abs(vPos.x), abs(vPos.y)) / uRadius;
  float n = noise(vPos * 0.9 - uTime * 0.25) * 0.65 + noise(vPos * 2.3 + uTime * 0.4) * 0.35;
  float behind = uFront - d + (n - 0.5) * 0.09;
  float lava = smoothstep(0.0, 0.03, behind) * exp(-max(behind, 0.0) * 3.6);
  float heat = clamp(lava * (0.4 + n * 0.95), 0.0, 1.0);
  vec3 color = mix(vec3(0.16, 0.03, 0.05), vec3(0.95, 0.22, 0.02), smoothstep(0.12, 0.5, heat));
  color = mix(color, vec3(1.0, 0.78, 0.25), smoothstep(0.55, 0.95, heat));
  float wave = smoothstep(0.03, 0.3, lava) * 0.94;
  float ground = step(d, uArea) * 0.24;
  float edge = smoothstep(0.955, 0.965, d) * smoothstep(0.97, 1.0, uArea) * (0.8 + 0.15 * sin(uTime * 2.0));
  color = mix(vec3(0.34, 0.07, 0.12), color, smoothstep(0.1, 0.5, wave));
  color = mix(color, vec3(1.0, 0.42, 0.08), edge);
  gl_FragColor = vec4(color, max(max(wave, ground), edge));
}`;

export type ObsidianAura = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

export function buildObsidianAura(): ObsidianAura {
  const size = OBSIDIAN_AURA.radius * 2;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size, 80, 80),
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uFront: { value: 0 }, uArea: { value: 0 }, uTime: { value: 0 }, uRadius: { value: OBSIDIAN_AURA.radius } },
      transparent: true,
      depthWrite: false,
      toneMapped: false
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  // Über dem welligen Boden und den Gebietsfarben (worldZonesOverlay.ts), unter den Siedlungen
  mesh.position.y = 0.55;
  mesh.renderOrder = 2;
  return mesh;
}

/** `seconds` = Zeit seit dem Antippen. */
export function animateObsidianAura(aura: ObsidianAura, seconds: number): void {
  const { front, area } = auraWave(seconds);
  const u = aura.material.uniforms;
  u.uFront.value = front;
  u.uArea.value = area;
  u.uTime.value = seconds;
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
