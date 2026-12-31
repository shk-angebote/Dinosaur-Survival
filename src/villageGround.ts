/**
 * Dorfboden: Wege, Gras und Asche (Grafik-Etappe 1, 13.12.2026). Alles wird im Browser gemalt,
 * ohne Bilddateien. Gleicher Startwert = bei jedem Start derselbe Boden. Farben HIER ANPASSEN.
 */
import * as THREE from 'three';
import { halveCanvas } from './services/gpuMemory';

export interface GroundSpot {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface GroundPath {
  from: { x: number; z: number };
  ctrl: { x: number; z: number };
  to: { x: number; z: number };
}

export interface GrassTuft {
  x: number;
  z: number;
  scale: number;
  rot: number;
  shade: number;
}

const HALF = 34; // Boden reicht von -34 bis 34

function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** Dorfwege: Rundweg ums Signalfeuer, vier Zugänge zum Feuer und ein kurzer Abzweig je Gebäude. */
export function groundPaths(spots: GroundSpot[]): GroundPath[] {
  const rand = seeded(977);
  const ring = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const r = 7 + rand() * 0.9;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  });
  const bend = (from: { x: number; z: number }, to: { x: number; z: number }, wobble: number): GroundPath => ({
    from,
    ctrl: { x: (from.x + to.x) / 2 + (rand() - 0.5) * wobble, z: (from.z + to.z) / 2 + (rand() - 0.5) * wobble },
    to,
  });
  const center = { x: 0, z: 0 };
  return [
    ...ring.map((node, i) => bend(node, ring[(i + 1) % ring.length], 1.4)),
    ...[1, 4, 7, 10].map((i) => bend(center, ring[i], 2.6)),
    ...spots
      .filter((s) => s.id !== 'bonfire')
      .map((s) => {
        const nearest = ring.reduce((best, n) => (Math.hypot(n.x - s.x, n.z - s.z) < Math.hypot(best.x - s.x, best.z - s.z) ? n : best));
        return bend(nearest, { x: s.x, z: s.z }, 2.4);
      }),
  ];
}

export function distanceToPath(x: number, z: number, p: GroundPath): number {
  let best = Infinity;
  for (let i = 0; i <= 48; i++) {
    const u = i / 48;
    const v = 1 - u;
    const px = v * v * p.from.x + 2 * v * u * p.ctrl.x + u * u * p.to.x;
    const pz = v * v * p.from.z + 2 * v * u * p.ctrl.z + u * u * p.to.z;
    best = Math.min(best, Math.hypot(x - px, z - pz));
  }
  return best;
}

/** Plätze für Grasbüschel: nicht auf Wegen, unter Gebäuden oder im Aschekreis. */
export function scatterGrassTufts(count: number, spots: GroundSpot[], paths: GroundPath[]): GrassTuft[] {
  const rand = seeded(5081);
  const out: GrassTuft[] = [];
  while (out.length < count) {
    // Gruppen wirken natürlicher als einzeln verteilte Halme
    const cx = (rand() - 0.5) * 52;
    const cz = (rand() - 0.5) * 52;
    for (let k = 0; k < 7 && out.length < count; k++) {
      const x = cx + (rand() - 0.5) * 2.4;
      const z = cz + (rand() - 0.5) * 2.4;
      const tuft = { x, z, scale: 0.7 + rand() * 0.8, rot: rand() * Math.PI, shade: rand() };
      if (Math.hypot(x, z) <= 5.2) continue;
      if (spots.some((s) => Math.hypot(x - s.x, z - s.z) <= s.radius * 1.4)) continue;
      if (paths.some((p) => distanceToPath(x, z, p) <= 1.05)) continue;
      out.push(tuft);
    }
  }
  return out;
}

export function createGroundTexture(spots: GroundSpot[], maxAniso: number): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 2048;
  const canvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  canvas.width = canvas.height = bumpCanvas.width = bumpCanvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const bump = bumpCanvas.getContext('2d')!;
  const rand = seeded(1337);
  const unit = size / (HALF * 2);
  const px = (w: number) => (w + HALF) * unit;

  /** Weicher runder Fleck. */
  const blob = (x: number, z: number, r: number, rgb: string, alpha: number, core = 0.25) => {
    const g = ctx.createRadialGradient(px(x), px(z), r * unit * core, px(x), px(z), r * unit);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px(x), px(z), r * unit, 0, Math.PI * 2);
    ctx.fill();
  };
  const dot = (c: CanvasRenderingContext2D, x: number, z: number, r: number, style: string) => {
    c.fillStyle = style;
    c.beginPath();
    c.arc(px(x), px(z), r * unit, 0, Math.PI * 2);
    c.fill();
  };

  // Grundton: warme Erde, zum Rand hin dunkler
  const base = ctx.createRadialGradient(size / 2, size / 2, 40, size / 2, size / 2, size * 0.56);
  base.addColorStop(0, '#6b4e36');
  base.addColorStop(0.45, '#54402f');
  base.addColorStop(0.75, '#3b2f25');
  base.addColorStop(1, '#1d1713');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  bump.fillStyle = '#707070';
  bump.fillRect(0, 0, size, size);

  // Große helle und dunkle Flecken brechen das Einheitsbraun auf
  for (let i = 0; i < 160; i++) {
    const light = rand() > 0.5;
    blob((rand() - 0.5) * 56, (rand() - 0.5) * 56, 1.5 + rand() * 4, light ? '150, 112, 70' : '38, 28, 22', 0.16 + rand() * 0.16);
  }

  // Körnung
  for (let i = 0; i < 16000; i++) {
    const x = (rand() - 0.5) * 66;
    const z = (rand() - 0.5) * 66;
    const s = Math.floor(30 + rand() * 90);
    dot(ctx, x, z, 0.03 + rand() * 0.11, `rgba(${s + 30}, ${s + 10}, ${s - 10}, ${0.12 + rand() * 0.2})`);
    const b = Math.floor(90 + rand() * 75);
    dot(bump, x, z, 0.04 + rand() * 0.12, `rgba(${b}, ${b}, ${b}, 0.2)`);
  }

  // Gras und Moos, zum Rand hin dichter
  const greens = ['96, 122, 52', '118, 132, 60', '72, 104, 56', '140, 128, 66'];
  for (let i = 0; i < 520; i++) {
    const x = (rand() - 0.5) * 62;
    const z = (rand() - 0.5) * 62;
    const far = Math.min(1, Math.hypot(x, z) / 18);
    if (rand() > 0.15 + far * 0.85) continue;
    const green = greens[Math.floor(rand() * greens.length)];
    const r = 0.7 + rand() * 2.1;
    blob(x, z, r, green, 0.42 + rand() * 0.3, 0.45);
    // Halme
    ctx.strokeStyle = `rgba(${green}, 0.85)`;
    ctx.lineWidth = 2;
    for (let h = 0; h < r * 26; h++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * r * 0.9;
      const hx = px(x + Math.cos(a) * d);
      const hz = px(z + Math.sin(a) * d);
      ctx.beginPath();
      ctx.moveTo(hx, hz);
      ctx.lineTo(hx + (rand() - 0.5) * 6, hz - 4 - rand() * 7);
      ctx.stroke();
    }
  }

  // Festgetretene Plätze unter den Gebäuden
  for (const s of spots) blob(s.x, s.z, s.radius * 1.5, '124, 94, 66', 0.7, 0.45);

  // Breite, helle Trampelpfade mit weichem Rand
  const paths = groundPaths(spots);
  const stroke = (p: GroundPath, width: number, style: string, c: CanvasRenderingContext2D = ctx) => {
    c.strokeStyle = style;
    c.lineWidth = width * unit;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(px(p.from.x), px(p.from.z));
    c.quadraticCurveTo(px(p.ctrl.x), px(p.ctrl.z), px(p.to.x), px(p.to.z));
    c.stroke();
  };
  for (const p of paths) stroke(p, 1.5, 'rgba(108, 78, 52, 0.32)');
  for (const p of paths) stroke(p, 1.05, 'rgba(134, 102, 72, 0.5)');
  for (const p of paths) stroke(p, 0.62, 'rgba(158, 126, 90, 0.55)');
  for (const p of paths) stroke(p, 1.0, 'rgba(150, 150, 150, 0.5)', bump);
  // Kiesel an den Rändern
  for (const p of paths) {
    for (let i = 0; i < 14; i++) {
      const u = rand();
      const v = 1 - u;
      const side = (rand() > 0.5 ? 1 : -1) * (0.3 + rand() * 0.35);
      const x = v * v * p.from.x + 2 * v * u * p.ctrl.x + u * u * p.to.x + side * (rand() - 0.2);
      const z = v * v * p.from.z + 2 * v * u * p.ctrl.z + u * u * p.to.z + side * (rand() - 0.2);
      const s = Math.floor(92 + rand() * 50);
      dot(ctx, x, z, 0.05 + rand() * 0.09, `rgb(${s}, ${s - 12}, ${s - 26})`);
      dot(bump, x, z, 0.07, '#c8c8c8');
    }
  }

  // Helle Asche und Glutreste rund um das Signalfeuer
  blob(0, 0, 5.2, '146, 130, 114', 0.62, 0.35);
  for (let i = 0; i < 220; i++) {
    const a = rand() * Math.PI * 2;
    const d = 1.6 + rand() * rand() * 4.4;
    const ember = rand() > 0.9;
    const s = Math.floor(50 + rand() * 110);
    dot(ctx, Math.cos(a) * d, Math.sin(a) * d, 0.03 + rand() * 0.08, ember ? `rgba(255, ${Math.floor(110 + rand() * 90)}, 40, 0.85)` : `rgba(${s}, ${s - 8}, ${s - 18}, 0.6)`);
  }
  // Steinring
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    const s = Math.floor(105 + rand() * 60);
    dot(ctx, Math.cos(a) * 3.1, Math.sin(a) * 3.1, 0.16 + rand() * 0.07, `rgb(${s}, ${s - 8}, ${s - 18})`);
    dot(bump, Math.cos(a) * 3.1, Math.sin(a) * 3.1, 0.2, '#d8d8d8');
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  const bumpMap = new THREE.CanvasTexture(halveCanvas(bumpCanvas));
  bumpMap.anisotropy = maxAniso;
  return { map, bumpMap };
}

/** Kleine 3D-Grasbüschel, alle in einem Zeichenaufruf. */
export function buildGrassTufts(spots: GroundSpot[], count: number): THREE.InstancedMesh {
  // Drei schmale Halme je Büschel
  const verts: number[] = [];
  for (const [dx, lean, h] of [[-0.12, -0.1, 0.34], [0, 0.02, 0.46], [0.12, 0.12, 0.3]]) {
    verts.push(dx - 0.045, 0, 0, dx + 0.045, 0, 0, dx + lean, h, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  // Normalen nach oben: Halme werden wie der Boden beleuchtet
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(verts.length / 3).fill([0, 1, 0]).flat(), 3));
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide });
  const tufts = scatterGrassTufts(count, spots, groundPaths(spots));
  const mesh = new THREE.InstancedMesh(geo, mat, tufts.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  tufts.forEach((t, i) => {
    dummy.position.set(t.x, 0.01, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.setHSL(0.17 + t.shade * 0.1, 0.42, 0.25 + t.shade * 0.13, THREE.SRGBColorSpace));
  });
  return mesh;
}
