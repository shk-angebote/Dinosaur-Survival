/**
 * Glutbrocken auf der 3D-Weltkarte: dunkler Fels mit glühenden Rissen. Kommt er zum ersten Mal ins Bild, fällt er aus
 * Richtung des Vulkans vom Himmel. Ist schon ein Trupp unterwegs, liegt er erkaltet da.
 */
import * as THREE from 'three';

const FALL_MS = 850;
const IMPACT_MS = 700;
const UP = new THREE.Vector3(0, 1, 0);
/** Der Fels steckt ein Stück im Boden. */
const REST_Y = 0.42;
const TRAIL_LENGTH = 7;

/** Weg bis zum Boden (1 = Start, 0 = unten, immer schneller), danach der Einschlagring (0 bis 1). */
export function fireChunkFall(ageMs: number): { path: number; impact: number | null } {
  const p = Math.min(1, Math.max(0, ageMs / FALL_MS));
  const after = (ageMs - FALL_MS) / IMPACT_MS;
  return { path: 1 - p * p, impact: after >= 0 && after < 1 ? after : null };
}

/** Merkt sich, wann welcher Brocken fällt. `still`: Das Gerät will keine Bewegung, dann liegen alle gleich da. */
export function createFallTracker(still: boolean) {
  const startedAt = new Map<string, number>();
  let lastStart = NaN;
  let queued = 0;
  return {
    /** Zeit seit Beginn des Falls (negativ: gleich geht es los), null = noch nie im Bild, Infinity = liegt schon. */
    age(id: string, taken: boolean, inView: boolean, now: number): number | null {
      if (!startedAt.has(id)) {
        if (!taken && !inView) return null;
        if (now !== lastStart) queued = 0;
        lastStart = now;
        startedAt.set(id, taken || still ? -Infinity : now + 250 + ((queued++ * 160) % 3200));
      }
      return now - startedAt.get(id)!;
    },
  };
}

export interface FireChunkSpot {
  id: string;
  x: number;
  z: number;
  taken: boolean;
}

/** Kennung samt Ort: In einer anderen Welt (Ansehen-Modus) heißen die Brocken gleich, liegen aber woanders. */
const keyOf = (s: FireChunkSpot): string => `${s.id}|${s.x}|${s.z}`;

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Glühende Risse auf Schwarz, von der Mitte nach außen. Feste Zufallszahlen, damit das Muster immer gleich aussieht. */
function drawCracks(ctx: CanvasRenderingContext2D): void {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cracks: number[][][] = [];
  const crack = (x: number, y: number, angle: number, steps: number, branches: boolean) => {
    const points = [[x, y]];
    for (let i = 0; i < steps; i++) {
      angle += (rand() - 0.5) * 0.9;
      points.push([(x += Math.cos(angle) * 21), (y += Math.sin(angle) * 21)]);
      if (branches && i % 2 === 1) crack(x, y, angle + (rand() < 0.5 ? -1 : 1), 3, false);
    }
    cracks.push(points);
  };
  for (let i = 0; i < 6; i++) crack(118, 134, i * 1.05 + rand() * 0.5, 6, true);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 256, 256);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, color] of [[15, 'rgba(185, 28, 28, 0.55)'], [8, '#f97316'], [3, '#fde68a']] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    for (const points of cracks) {
      ctx.beginPath();
      points.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.stroke();
    }
  }
}

/** Unregelmäßiger Fels. Das Muster liegt von oben darauf, an den Seiten laufen die Risse senkrecht hinunter. */
function rockGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const position = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    geometry.attributes.uv.setXY(i, 0.5 + v.x * 0.5, 0.5 + v.z * 0.5);
    v.multiplyScalar(1 + 0.17 * Math.sin(v.x * 4.1 + 1.3) * Math.cos(v.z * 3.7) + 0.1 * Math.sin(v.y * 6.3 + v.x * 2.2));
    position.setXYZ(i, v.x, v.y * 0.8, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Formen und Farben, die sich alle Brocken teilen. */
function createArt() {
  // Normal überlagert statt aufgehellt: Auf dem hellen Gras würde Orange sonst zu Weiß.
  const glowing = (map: THREE.Texture, opacity: number) =>
    new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const glowTexture = canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 63);
    g.addColorStop(0, 'rgba(255, 150, 40, 1)');
    g.addColorStop(0.5, 'rgba(249, 100, 22, 0.6)');
    g.addColorStop(1, 'rgba(234, 70, 12, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const trailTexture = canvasTexture(4, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(185, 28, 28, 0)');
    g.addColorStop(0.45, 'rgba(234, 70, 12, 0.35)');
    g.addColorStop(0.8, 'rgba(251, 130, 30, 0.85)');
    g.addColorStop(1, 'rgba(253, 200, 80, 1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 128);
  });
  return {
    rock: rockGeometry(),
    plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    trail: new THREE.ConeGeometry(0.95, TRAIL_LENGTH, 12, 1, true),
    ring: new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2),
    hit: new THREE.CylinderGeometry(1.7, 1.8, 2.4, 8),
    hot: new THREE.MeshStandardMaterial({
      color: 0x2b211c, roughness: 0.95, metalness: 0.02, emissive: 0xffffff, emissiveMap: canvasTexture(256, 256, drawCracks),
    }),
    cold: new THREE.MeshStandardMaterial({ color: 0x4d443e, roughness: 0.98, metalness: 0.02 }),
    glow: glowing(glowTexture, 0.7),
    trailFire: glowing(trailTexture, 0.9),
  };
}

type Art = ReturnType<typeof createArt>;

interface Chunk {
  root: THREE.Group;
  rock: THREE.Mesh;
  debris: THREE.Mesh[];
  glow: THREE.Mesh;
  trail: THREE.Mesh;
  /** Nur während des Einschlags: Der Ring verblasst, deshalb braucht er seine eigene Farbe. */
  ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null;
  hitMesh: THREE.Mesh;
  /** Vom Boden zum Startpunkt am Himmel, in Richtung des Vulkans. */
  from: THREE.Vector3;
  spot: FireChunkSpot;
}

function buildChunk(spot: FireChunkSpot, art: Art, shadowMat: THREE.Material, hitMat: THREE.Material): Chunk {
  let hash = 0;
  for (const ch of spot.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const root = new THREE.Group();
  root.position.set(spot.x, 0, spot.z);
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, scale = 1, y = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.scale.setScalar(scale);
    m.position.y = y;
    root.add(m);
    return m;
  };

  mesh(art.plane, shadowMat, 4.2, 0.04);
  const glow = mesh(art.plane, art.glow, 5.4, 0.07);
  const rock = mesh(art.rock, art.hot, 1, REST_Y);
  rock.rotation.y = hash % 7;
  const debris = [0, 1, 2].map((i) => {
    const angle = (hash % 13) + i * 2.3;
    const stone = mesh(art.rock, art.hot, 0.2 + 0.05 * i, 0.1);
    stone.position.set(Math.cos(angle) * (1.35 + 0.2 * i), 0.1, Math.sin(angle) * (1.35 + 0.2 * i));
    stone.rotation.y = angle;
    return stone;
  });

  const toVolcano = new THREE.Vector3(-spot.x, 0, -spot.z).normalize();
  const from = toVolcano.multiplyScalar(6.5).setY(13);
  const trail = mesh(art.trail, art.trailFire);
  trail.quaternion.setFromUnitVectors(UP, from.clone().normalize());

  const hitMesh = mesh(art.hit, hitMat, 1, 1.1);
  hitMesh.layers.set(1);
  hitMesh.userData.pickKind = 'fire_chunk';
  hitMesh.userData.pickId = spot.id;
  return { root, rock, debris, glow, trail, ring: null, hitMesh, from, spot };
}

/** Alle Brocken der Weltkarte. `sync` übernimmt den Stand, `update` läuft in jedem Bild. */
export function createFireChunkLayer(scene: THREE.Scene, shadowMat: THREE.Material, hitMat: THREE.Material) {
  const chunks = new Map<string, Chunk>();
  const falls = createFallTracker(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const screen = new THREE.Vector3();
  let art: Art | null = null;
  let scale = 1;

  const removeRing = (c: Chunk) => {
    if (!c.ring) return;
    c.root.remove(c.ring);
    c.ring.material.dispose();
    c.ring = null;
  };

  const show = (c: Chunk, age: number | null, taken: boolean) => {
    c.root.visible = age !== null && age >= 0;
    if (!c.root.visible) return;
    const { path, impact } = fireChunkFall(age!);
    const down = path === 0;
    c.rock.position.copy(c.from).multiplyScalar(path).setY(c.from.y * path + REST_Y);
    c.rock.rotation.x = path * 5;
    c.rock.material = taken ? art!.cold : art!.hot;
    c.trail.visible = !down;
    c.trail.position.copy(c.rock.position).addScaledVector(c.from, TRAIL_LENGTH / 2 / c.from.length());
    c.glow.visible = !taken && down;
    c.glow.scale.setScalar(5.4 * (1 + (impact === null ? 0 : (1 - impact) * 0.9)));
    for (const stone of c.debris) {
      stone.visible = down;
      stone.material = c.rock.material;
    }
    if (impact === null) {
      removeRing(c);
      return;
    }
    if (!c.ring) {
      c.ring = new THREE.Mesh(art!.ring, new THREE.MeshBasicMaterial({ color: 0xffb45c, transparent: true, depthWrite: false }));
      c.ring.position.y = 0.1;
      c.root.add(c.ring);
    }
    c.ring.scale.setScalar(0.9 + impact * 3.1);
    c.ring.material.opacity = 0.85 * (1 - impact);
  };

  return {
    hitMeshes: (): THREE.Mesh[] => [...chunks.values()].map((c) => c.hitMesh),
    sync(spots: FireChunkSpot[]): void {
      const keys = new Set(spots.map(keyOf));
      for (const [key, c] of chunks) {
        if (keys.has(key)) continue;
        removeRing(c);
        scene.remove(c.root);
        chunks.delete(key);
      }
      for (const spot of spots) {
        const known = chunks.get(keyOf(spot));
        if (known) {
          known.spot = spot;
          continue;
        }
        art ??= createArt();
        const c = buildChunk(spot, art, shadowMat, hitMat);
        c.root.visible = false;
        c.root.scale.setScalar(scale);
        scene.add(c.root);
        chunks.set(keyOf(spot), c);
      }
    },
    setScale(next: number): void {
      scale = next;
      for (const c of chunks.values()) c.root.scale.setScalar(next);
    },
    update(now: number, camera: THREE.Camera): void {
      if (!art || chunks.size === 0) return;
      const pulse = Math.sin(now * 0.0024);
      art.hot.emissiveIntensity = 1.5 + 0.4 * pulse;
      art.glow.opacity = 0.7 + 0.15 * pulse;
      for (const [key, c] of chunks) {
        screen.set(c.spot.x, 0, c.spot.z).project(camera);
        const inView = Math.abs(screen.x) < 0.92 && Math.abs(screen.y) < 0.86 && screen.z < 1;
        show(c, falls.age(key, c.spot.taken, inView, now), c.spot.taken);
      }
    },
  };
}
