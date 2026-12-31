/**
 * Landschaft ums Dorf (Grafik-Etappe 2, 13.12.2026): Palmfarne, Farne, Felsbrocken, Dino-Knochen
 * und ein rauchender Vulkan im Norden. Alles aus einfachen Formen, ohne Modelle und Bilddateien.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { shrinkModelTextures } from './services/gpuMemory';
import { distanceToPath, groundPaths, type GroundSpot } from './villageGround';

export const VOLCANO = { x: -7.6, z: -21.4, radius: 5, height: 4.6 };

export interface SceneryPlace {
  x: number;
  z: number;
  scale: number;
  rot: number;
  shade: number;
}

function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** Wo was steht. Gleicher Startwert = gleiche Landschaft. */
export function scatterScenery(spots: GroundSpot[]): { trees: SceneryPlace[]; ferns: SceneryPlace[]; boulders: SceneryPlace[] } {
  const rand = seeded(2203);
  const paths = groundPaths(spots);
  const fill = (count: number, range: number, ok: (x: number, z: number) => boolean, min: number, max: number) => {
    const out: SceneryPlace[] = [];
    while (out.length < count) {
      const x = (rand() - 0.5) * range;
      const z = (rand() - 0.5) * range;
      const place = { x, z, scale: min + rand() * (max - min), rot: rand() * Math.PI * 2, shade: rand() };
      if (ok(x, z)) out.push(place);
    }
    return out;
  };
  const outsideVolcano = (x: number, z: number) => Math.hypot(x - VOLCANO.x, z - VOLCANO.z) > VOLCANO.radius + 0.5;
  const ground = (x: number, z: number) =>
    outsideVolcano(x, z) &&
    Math.hypot(x, z) > 6 &&
    !(z > 19 && z < 24 && Math.abs(x) < 20) &&
    spots.every((s) => Math.hypot(x - s.x, z - s.z) > s.radius * 1.6) &&
    paths.every((p) => distanceToPath(x, z, p) > 1.2);
  return {
    trees: fill(70, 56, (x, z) => outsideVolcano(x, z) && (Math.abs(x) >= 17.5 || z <= -16.5 || z >= 25) && !(z > 19 && z < 24 && Math.abs(x) < 20.5), 0.75, 1.35),
    ferns: fill(150, 46, ground, 0.5, 1.1),
    boulders: fill(48, 46, ground, 0.18, 0.55),
  };
}

/** Ein Wedel: gebogenes, spitz zulaufendes Blatt entlang +x. */
function addFrond(verts: number[], normals: number[], angle: number, length: number, lift: number, droop: number, width: number): void {
  const at = (u: number, side: number): [number, number, number] => {
    const w = width * Math.sin(Math.PI * Math.min(0.92, u * 0.85 + 0.12)) * side;
    const r = u * length;
    const y = lift * u - droop * u * u;
    return [Math.cos(angle) * r - Math.sin(angle) * w, y, Math.sin(angle) * r + Math.cos(angle) * w];
  };
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    const a = i / steps;
    const b = (i + 1) / steps;
    for (const p of [at(a, -1), at(a, 1), at(b, -1), at(b, -1), at(a, 1), at(b, 1)]) {
      verts.push(...p);
      normals.push(0, 1, 0);
    }
  }
}

function frondGeometry(count: number, length: number, lift: number, droop: number, width: number): THREE.BufferGeometry {
  const verts: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i < count; i++) {
    addFrond(verts, normals, (i / count) * Math.PI * 2 + (i % 2) * 0.25, length * (i % 2 ? 0.82 : 1), lift, droop, width);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

function instanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  places: SceneryPlace[],
  place: (p: SceneryPlace, dummy: THREE.Object3D) => void,
  tint: (p: SceneryPlace, color: THREE.Color) => THREE.Color
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, places.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  places.forEach((p, i) => {
    place(p, dummy);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, tint(p, color));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Rippenbogen und Schädel eines längst erlegten Riesen. */
function buildSkeleton(mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const size = 0.75 - Math.abs(i - 2) * 0.1;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(size, 0.075, 6, 14, Math.PI), mat);
    rib.position.set(i * 0.42 - 0.84, 0, 0);
    rib.rotation.y = Math.PI / 2;
    rib.castShadow = true;
    g.add(rib);
  }
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 2.4, 6), mat);
  spine.rotation.z = Math.PI / 2;
  spine.position.y = 0.08;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), mat);
  skull.scale.set(1.5, 0.8, 0.9);
  skull.position.set(1.65, 0.2, 0);
  const eye = new THREE.MeshBasicMaterial({ color: 0x1a120d });
  for (const z of [-0.2, 0.2]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eye);
    socket.position.set(1.72, 0.34, z);
    g.add(socket);
  }
  skull.castShadow = true;
  g.add(spine, skull);
  return g;
}

/** Kegel mit dunklem Gestein, glühendem Krater, Lavarinnen und Rauch. */
function buildVolcano(): THREE.Group {
  const g = new THREE.Group();
  g.position.set(VOLCANO.x, 0, VOLCANO.z);
  const rand = seeded(71);
  const { radius: R, height: H } = VOLCANO;

  const cone = new THREE.CylinderGeometry(R * 0.2, R, H, 22, 7, true);
  const pos = cone.getAttribute('position');
  const colors: number[] = [];
  const color = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const up = y / H + 0.5;
    // Zerklüftete Flanken; gleiche Ecken (Naht) bekommen dieselbe Verschiebung
    const bump = 1 + Math.sin(Math.atan2(z, x) * 7 + up * 9) * 0.07 + Math.sin(Math.atan2(z, x) * 3) * 0.08 * (1 - up);
    pos.setXYZ(i, x * bump, y, z * bump);
    color.setRGB(0.24 + up * 0.08, 0.18 + up * 0.02, 0.16 + up * 0.01, THREE.SRGBColorSpace).multiplyScalar(0.85 + rand() * 0.3);
    colors.push(color.r, color.g, color.b);
  }
  cone.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  cone.computeVertexNormals();
  const rock = new THREE.Mesh(cone, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
  rock.position.y = H / 2;
  g.add(rock);

  const lava = new THREE.MeshBasicMaterial({ color: 0xff7a1a, fog: false });
  const crater = new THREE.Mesh(new THREE.CircleGeometry(R * 0.2, 22), lava);
  crater.rotation.x = -Math.PI / 2;
  crater.position.y = H - 0.12;
  g.add(crater);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R * 0.21, 0.09, 6, 22), lava);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = H;
  g.add(lip);
  // Lavarinnen auf der Vorderseite (zur Kamera, +z)
  for (const [angle, reach] of [[1.25, 0.75], [1.85, 0.5], [0.7, 0.35]]) {
    const points = Array.from({ length: 6 }, (_, i) => {
      const down = (i / 5) * reach;
      const r = R * (0.2 + 0.8 * down) * 1.1;
      const a = angle + (i ? (rand() - 0.5) * 0.22 : 0);
      return new THREE.Vector3(Math.cos(a) * r, H * (1 - down), Math.sin(a) * r);
    });
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.065, 5), lava));
  }

  // Rauch: Wolken steigen auf, wachsen und verblassen
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xc4b8ae, transparent: true, depthWrite: false });
    const puff = new THREE.Mesh(puffGeo, mat);
    puff.position.y = H;
    puff.frustumCulled = false;
    puff.onBeforeRender = () => {
      const u = (performance.now() / 14000 + i / 7) % 1;
      puff.position.set(Math.sin(u * 5 + i) * 0.4 + u * 4.5, H + 0.3 + u * 2.2, Math.cos(u * 4 + i) * 0.4);
      puff.scale.setScalar(0.5 + u * 1.1);
      mat.opacity = 0.7 * Math.sin(Math.PI * u);
    };
    g.add(puff);
  }
  return g;
}

/** Die ganze Landschaft. `detailed` = false (ohne Grafikkarte): nur Vulkan und Knochen. */
export function buildVillageScenery(spots: GroundSpot[], detailed: boolean): THREE.Group {
  const group = new THREE.Group();
  group.add(buildVolcano());

  const bone = new THREE.MeshStandardMaterial({ color: 0xd9ccae, roughness: 0.85 });
  for (const [x, z, rot, s] of [[-18.5, 6, 0.5, 1.3], [18.8, -13, -2.4, 1.1], [5, -17.6, 2.9, 1.2], [11, 26.5, 0.2, 1]]) {
    const skeleton = buildSkeleton(bone);
    skeleton.position.set(x, 0, z);
    skeleton.rotation.y = rot;
    skeleton.scale.setScalar(s);
    group.add(skeleton);
  }
  if (!detailed) return group;

  const { trees, ferns, boulders } = scatterScenery(spots);
  const leaf = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  // Palmfarne: Stamm und Krone
  const trunk = new THREE.CylinderGeometry(0.16, 0.3, 2.4, 6);
  const trunkMesh = instanced(
      trunk,
      new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }),
      trees,
      (p, d) => {
        d.position.set(p.x, 1.2 * p.scale, p.z);
        d.rotation.set(0, p.rot, 0);
        d.scale.setScalar(p.scale);
      },
      (p, c) => c.setHSL(0.07, 0.4, 0.2 + p.shade * 0.08, THREE.SRGBColorSpace)
    );
  const crownMesh = instanced(
      frondGeometry(9, 2.1, 1.3, 1.9, 0.34),
      leaf,
      trees,
      (p, d) => {
        d.position.set(p.x, 2.35 * p.scale, p.z);
        d.rotation.set(0, p.rot, 0);
        d.scale.setScalar(p.scale);
      },
      (p, c) => c.setHSL(0.24 + p.shade * 0.08, 0.45, 0.24 + p.shade * 0.1, THREE.SRGBColorSpace)
    );
  group.add(
    trunkMesh,
    crownMesh,
    instanced(
      frondGeometry(8, 0.95, 0.9, 0.75, 0.15),
      leaf,
      ferns,
      (p, d) => {
        d.position.set(p.x, 0.04, p.z);
        d.rotation.set(0, p.rot, 0);
        d.scale.setScalar(p.scale);
      },
      (p, c) => c.setHSL(0.2 + p.shade * 0.1, 0.48, 0.27 + p.shade * 0.12, THREE.SRGBColorSpace)
    ),
    instanced(
      new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }),
      boulders,
      (p, d) => {
        d.position.set(p.x, p.scale * 0.35, p.z);
        d.rotation.set(p.shade, p.rot, p.shade * 0.5);
        d.scale.set(p.scale * 1.3, p.scale * 0.8, p.scale);
      },
      // ein Teil ist bemoost
      (p, c) => (p.shade > 0.65 ? c.setHSL(0.22, 0.3, 0.28, THREE.SRGBColorSpace) : c.setHSL(0.07, 0.12, 0.25 + p.shade * 0.18, THREE.SRGBColorSpace))
    )
  );
  void upgradeTreesToModel(group, [trunkMesh, crownMesh], trees);
  return group;
}

/** Palmen-Modell (Datei public/assets/models/scenery/palme.glb), Höhe der Palme in Spielmetern. */
const PALM_HEIGHT = 3.6;

/**
 * Ersetzt die einfachen Palmen durch das Modell, sobald es geladen ist. Schlägt das Laden fehl
 * (Datei fehlt, kein Netz), bleiben die einfachen Palmen stehen.
 */
async function upgradeTreesToModel(group: THREE.Group, simple: THREE.Object3D[], trees: SceneryPlace[]): Promise<void> {
  const loader = new GLTFLoader();
  let gltf: Awaited<ReturnType<GLTFLoader['loadAsync']>> | null = null;
  for (const prefix of ['./', '/']) {
    try {
      gltf = await loader.loadAsync(prefix + 'assets/models/scenery/palme.glb');
      break;
    } catch {
      // nächsten Pfad versuchen
    }
  }
  if (gltf) await shrinkModelTextures(gltf.scene);
  if (!gltf || !group.parent) return;
  try {
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new THREE.Vector3());
    if (!(size.y > 0)) return;
    const k = PALM_HEIGHT / size.y;
    const center = box.getCenter(new THREE.Vector3());
    // Fuß der Palme auf Höhe 0, Stamm in die Mitte
    const fit = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));
    const meshes: THREE.InstancedMesh[] = [];
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    gltf.scene.traverse((o) => {
      const src = o as THREE.Mesh;
      if (!src.isMesh) return;
      const old = src.material as THREE.MeshStandardMaterial;
      const geo = src.geometry.clone();
      geo.applyMatrix4(src.matrixWorld);
      geo.applyMatrix4(fit);
      const mat = new THREE.MeshStandardMaterial({ map: old.map, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
      // Blätter: das Modell ist über eine Leuchtkarte aufgehellt, hier dosiert übernommen
      if (old.emissiveMap) {
        mat.emissive.set(0xffffff);
        mat.emissiveMap = old.emissiveMap;
        mat.emissiveIntensity = 0.75;
      }
      const inst = new THREE.InstancedMesh(geo, mat, trees.length);
      trees.forEach((p, i) => {
        dummy.position.set(p.x, 0, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, color.setScalar(0.82 + p.shade * 0.18));
      });
      inst.castShadow = true;
      inst.receiveShadow = true;
      meshes.push(inst);
    });
    if (!meshes.length) return;
    group.add(...meshes);
    for (const m of simple) {
      group.remove(m);
      (m as THREE.Mesh).geometry.dispose();
    }
  } catch {
    // einfache Palmen bleiben
  }
}
