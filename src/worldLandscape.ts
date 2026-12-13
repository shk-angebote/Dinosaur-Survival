/**
 * Seen, Bäche, Berge und Vulkanrauch der Weltkarte (Grafik Weltkarte 2, 14.12.2026). Nur Aussehen:
 * Seen liegen auf ohnehin gesperrten Feldern, Berge außerhalb der Karte. Bäche sind flach und
 * ändern an den Regeln nichts.
 */
import * as THREE from 'three';

export interface Lake {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/** Ein See vor jeder der vier Höhlen. HIER ANPASSEN. */
export const LAKES: Lake[] = [
  { x: 600, y: 198, rx: 40, ry: 22 },
  { x: 170, y: 630, rx: 40, ry: 24 },
  { x: 600, y: 1058, rx: 40, ry: 22 },
  { x: 1030, y: 630, rx: 40, ry: 24 },
];

/** Breite der Bäche in Feldern */
export const STREAM_WIDTH = 6;

/** Unregelmäßiger Uferrand in Kartenfeldern. */
export function lakeOutline(lake: Lake, grow = 0): [number, number][] {
  return Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    const wobble = 1 + 0.13 * Math.sin(a * 3 + lake.x) + 0.07 * Math.sin(a * 5 + lake.y);
    return [lake.x + Math.cos(a) * (lake.rx + grow) * wobble, lake.y + Math.sin(a) * (lake.ry + grow) * wobble];
  });
}

function meander(from: [number, number], to: [number, number]): [number, number][] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  return Array.from({ length: 41 }, (_, i) => {
    const u = i / 40;
    const side = Math.sin(u * Math.PI * 3) * 16 * Math.sin(u * Math.PI);
    return [from[0] + dx * u - (dy / len) * side, from[1] + dy * u + (dx / len) * side];
  });
}

export const STREAMS: [number, number][][] = [
  meander([636, 196], [735, 0]),
  meander([136, 640], [0, 725]),
  meander([564, 1062], [468, 1200]),
  meander([1064, 620], [1200, 520]),
];

export function isWater(x: number, y: number, streams = true): boolean {
  for (const l of LAKES) {
    const dx = x - l.x;
    const dy = y - l.y;
    const a = Math.atan2(dy / l.ry, dx / l.rx);
    const wobble = 1 + 0.13 * Math.sin(a * 3 + l.x) + 0.07 * Math.sin(a * 5 + l.y);
    if (Math.hypot(dx / l.rx, dy / l.ry) <= wobble) return true;
  }
  return streams && STREAMS.some((s) => s.some(([sx, sy]) => Math.hypot(x - sx, y - sy) <= STREAM_WIDTH));
}

export interface Mountain {
  x: number;
  y: number;
  radius: number;
  height: number;
}

/** Bergkette rund um die Karte, vollständig außerhalb der bespielbaren Fläche. */
export function mountainRing(count: number): Mountain[] {
  let seed = 7717;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  return Array.from({ length: count }, (_, i) => {
    const radius = 22 + rand() * 24;
    const out = radius + 2 + rand() * 46;
    const along = ((i % (count / 4)) + rand() * 0.6) * (1300 / (count / 4)) - 50;
    const side = Math.floor(i / (count / 4));
    const x = side === 0 || side === 1 ? along : side === 2 ? -out : 1200 + out;
    const y = side === 0 ? -out : side === 1 ? 1200 + out : along;
    return { x, y, radius, height: 16 + rand() * 38 };
  });
}

/** Ufer und Wasser in das Bodenbild malen (px = Bildpunkte je Kartenfeld). */
export function paintWater(ctx: CanvasRenderingContext2D, px: number): void {
  const path = (points: [number, number][]) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x * px, y * px) : ctx.moveTo(x * px, y * px)));
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, color] of [[STREAM_WIDTH * 2, 'rgba(120, 104, 68, 0.7)'], [STREAM_WIDTH, '#2c6076'], [2.4, '#4b8a9c']] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * px;
    for (const s of STREAMS) {
      path(s);
      ctx.stroke();
    }
  }
  for (const lake of LAKES) {
    ctx.fillStyle = '#8a784e';
    path(lakeOutline(lake, 6));
    ctx.fill();
    ctx.fillStyle = '#4f8f98';
    path(lakeOutline(lake));
    ctx.fill();
    ctx.fillStyle = '#1f4c66';
    path(lakeOutline(lake, -7));
    ctx.fill();
  }
  ctx.restore();
}

/** Spiegelnde Seeflächen und die Bergkette. halfWorld rechnet Kartenfelder in die 3D-Welt um. */
export function buildLandscape(halfWorld: number): THREE.Group {
  const group = new THREE.Group();
  const water = new THREE.MeshStandardMaterial({ color: 0x1d5470, roughness: 0.12, metalness: 0.45, transparent: true, opacity: 0.8 });
  for (const lake of LAKES) {
    const shape = new THREE.Shape(lakeOutline(lake, -5).map(([x, y]) => new THREE.Vector2(x - halfWorld, halfWorld - y)));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), water);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.55;
    group.add(mesh);
  }

  // Schilf und Steine am Ufer
  const spots = LAKES.flatMap((lake) => lakeOutline(lake, 3).filter((_, i) => i % 5 !== 2));
  const reeds = new THREE.InstancedMesh(new THREE.ConeGeometry(0.8, 5.5, 4), new THREE.MeshStandardMaterial({ color: 0x6d8f3a, roughness: 0.9 }), spots.length * 3);
  const stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.8, 0), new THREE.MeshStandardMaterial({ color: 0x857a6e, roughness: 0.95, flatShading: true }), spots.length);
  const piece = new THREE.Object3D();
  spots.forEach(([x, y], i) => {
    for (let k = 0; k < 3; k++) {
      const bare = i % 3 === 0;
      piece.position.set(x - halfWorld + (k - 1) * 1.6, 2.2, y - halfWorld + ((i + k) % 3) - 1);
      piece.scale.setScalar(bare ? 0 : 0.7 + ((i * 7 + k * 3) % 5) * 0.14);
      piece.updateMatrix();
      reeds.setMatrixAt(i * 3 + k, piece.matrix);
    }
    piece.position.set(x - halfWorld + 3, 0.6, y - halfWorld);
    piece.rotation.set(0, i, 0);
    piece.scale.setScalar(0.5 + (i % 4) * 0.35);
    piece.updateMatrix();
    stones.setMatrixAt(i, piece.matrix);
  });
  reeds.computeBoundingSphere();
  stones.computeBoundingSphere();
  group.add(reeds, stones);

  const ring = mountainRing(120);
  const rock = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), ring.length);
  const snow = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6), new THREE.MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.8, flatShading: true }), ring.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  ring.forEach((m, i) => {
    const x = m.x - halfWorld;
    const z = m.y - halfWorld;
    dummy.position.set(x, m.height / 2 - 2, z);
    dummy.rotation.set(0, i * 1.3, 0);
    dummy.scale.set(m.radius, m.height, m.radius);
    dummy.updateMatrix();
    rock.setMatrixAt(i, dummy.matrix);
    rock.setColorAt(i, color.setHSL(0.07, 0.14, 0.22 + (i % 5) * 0.03, THREE.SRGBColorSpace));
    // Schneekappe nur auf den hohen Gipfeln
    const cap = m.height > 42 ? 0.3 : 0;
    dummy.position.y = m.height * (1 - cap / 2) - 2 + 0.6;
    dummy.scale.set(m.radius * cap * 1.04, m.height * cap, m.radius * cap * 1.04);
    dummy.updateMatrix();
    snow.setMatrixAt(i, dummy.matrix);
  });
  rock.computeBoundingSphere();
  snow.computeBoundingSphere();
  group.add(rock, snow);
  return group;
}

/** Rauchsäule über dem Vulkan in der Kartenmitte. */
export function createVolcanoSmoke(): { group: THREE.Group; update: (t: number) => void } {
  const group = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  const puffs = Array.from({ length: 14 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0x5f5552, transparent: true, depthWrite: false }));
    group.add(s);
    return s;
  });
  return {
    group,
    update: (t) => {
      puffs.forEach((s, i) => {
        const u = (t / 11 + i / puffs.length) % 1;
        s.position.set(Math.sin(i * 2.3 + u * 5) * 12 + u * 70, 135 + u * 190, -u * 30);
        s.scale.setScalar(34 + u * 92);
        s.material.opacity = Math.min(1, u * 7) * (1 - u) * 0.85;
      });
    },
  };
}
