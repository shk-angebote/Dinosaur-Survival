/**
 * Dinonest auf der Weltkarte: das gemalte Bild als flache Grafik, darüber bewegte Lava,
 * Flammen und Rauch. Nur Darstellung, keine Spielregeln.
 * Alle Punkte sind Bildpunkte der Vorlage (1600 x 1600).
 */
import * as THREE from 'three';

export const NEST_ART_URL = '/assets/images/dinonest.webp';

const IMAGE_SIZE = 1600;
const ANCHOR_X = 800; // Bodenmitte der Raute: liegt auf dem Nestplatz
const ANCHOR_Y = 1000;
const DIAMOND_PX = 1400;
const DIAMOND_WORLD = 52; // Breite des Nests auf der Karte (Kacheln); HIER ANPASSEN
const UNIT = DIAMOND_WORLD / DIAMOND_PX;
// So weit rückt das Bild zur Kamera, damit der untere Teil nicht im Boden verschwindet
const DEPTH_LIFT = 16;

type Point = [number, number];

export const NEST_EFFECTS: { flames: Point[]; smoke: Point[]; glows: Point[]; flows: Point[][] } = {
  flames: [
    [193, 772], [1420, 772], [1142, 572], [375, 990], [500, 1062], [800, 1130],
    [1095, 1062], [1233, 990], [535, 928], [822, 930], [843, 745], [976, 690]
  ],
  smoke: [[330, 712], [1246, 712]],
  glows: [
    [800, 585], [800, 1075], [405, 885], [1205, 885], [590, 860], [745, 400],
    [1045, 640], [900, 1005], [420, 1190], [1200, 1185]
  ],
  flows: [
    [[760, 620], [700, 640], [685, 700], [665, 735], [600, 750], [588, 800], [580, 880]],
    [[580, 890], [640, 960], [610, 1020], [545, 1070], [470, 1150], [410, 1195]],
    [[1010, 610], [1030, 660], [1090, 680]],
    [[1065, 820], [1072, 880], [1040, 960], [990, 1010], [1080, 1090], [1190, 1180]]
  ]
};

/** Bildpunkt -> Koordinate auf der aufrecht zur Kamera stehenden Fläche. */
export function nestPoint(px: number, py: number): { x: number; y: number } {
  return { x: (px - ANCHOR_X) * UNIT, y: (ANCHOR_Y - py) * UNIT };
}

function radialTexture(inner: string, outer: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export interface NestArt {
  group: THREE.Group;
  update(time: number, camera: THREE.Camera): void;
}

/** Baut eine Funktion, die Nester erzeugt; Texturen und Flächen werden geteilt. */
export function createNestArtFactory(art: THREE.Texture, cameraDir: THREE.Vector3): (x: number, z: number, seed: number) => NestArt {
  art.colorSpace = THREE.SRGBColorSpace;
  art.anisotropy = 4;
  const quad = new THREE.PlaneGeometry(1, 1);
  const artGeo = new THREE.PlaneGeometry(IMAGE_SIZE * UNIT, IMAGE_SIZE * UNIT);
  const artMat = new THREE.MeshBasicMaterial({ map: art, transparent: true, alphaTest: 0.08, toneMapped: false });
  const fireTex = radialTexture('rgba(255,235,150,1)', 'rgba(255,90,0,0)');
  const glowTex = radialTexture('rgba(255,130,20,0.9)', 'rgba(255,60,0,0)');
  const smokeTex = radialTexture('rgba(90,84,80,0.85)', 'rgba(90,84,80,0)');
  const pitch = Math.atan2(cameraDir.y, cameraDir.z);

  return (x, z, seed) => {
    const group = new THREE.Group();
    group.rotation.x = -pitch;
    const anchor = new THREE.Vector3(x, 0, z);
    group.position.copy(anchor);

    const image = new THREE.Mesh(artGeo, artMat);
    const centre = nestPoint(IMAGE_SIZE / 2, IMAGE_SIZE / 2);
    image.position.set(centre.x, centre.y, 0);
    image.renderOrder = 2;
    group.add(image);

    const sprite = (map: THREE.Texture, additive: boolean, order: number) => {
      const mesh = new THREE.Mesh(
        quad,
        new THREE.MeshBasicMaterial({
          map,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
        })
      );
      mesh.renderOrder = order;
      group.add(mesh);
      return mesh;
    };
    const place = (mesh: THREE.Mesh, px: number, py: number, w: number, h: number, opacity: number) => {
      const p = nestPoint(px, py);
      mesh.position.set(p.x, p.y, 0.05);
      mesh.scale.set(w * UNIT, h * UNIT, 1);
      (mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
    };

    const glows = NEST_EFFECTS.glows.map(() => sprite(glowTex, true, 3));
    // Lichtflecken, die die Lavawege hinunterlaufen
    const flows = NEST_EFFECTS.flows.flatMap((path) => {
      const curve = new THREE.CatmullRomCurve3(path.map(([px, py]) => new THREE.Vector3(px, py, 0)));
      return [0, 1, 2, 3].map((i) => ({ curve, offset: i / 4, mesh: sprite(fireTex, true, 4) }));
    });
    const flames = NEST_EFFECTS.flames.map(() => sprite(fireTex, true, 5));
    const puffs = NEST_EFFECTS.smoke.flatMap(([px, py]) =>
      [0, 1, 2, 3, 4].map((i) => ({ px, py, offset: i / 5, mesh: sprite(smokeTex, false, 6) }))
    );

    const toCamera = new THREE.Vector3();
    const update = (time: number, camera: THREE.Camera) => {
      // Näher zur Kamera rücken und passend verkleinern: sieht gleich aus, liegt aber über dem Boden
      toCamera.copy(camera.position).sub(anchor);
      const k = Math.min(0.6, DEPTH_LIFT / Math.max(1, toCamera.length()));
      group.position.copy(anchor).addScaledVector(toCamera, k);
      group.scale.setScalar(1 - k);

      const t = time + seed * 7.3;
      glows.forEach((mesh, i) => {
        const [px, py] = NEST_EFFECTS.glows[i];
        place(mesh, px, py, 210, 150, 0.22 + 0.16 * Math.sin(t * 1.7 + i * 2.1));
      });
      for (const f of flows) {
        const u = (t * 0.16 + f.offset) % 1;
        const p = f.curve.getPoint(u);
        place(f.mesh, p.x, p.y, 70, 70, 0.75 * Math.sin(Math.PI * u));
      }
      flames.forEach((mesh, i) => {
        const [px, py] = NEST_EFFECTS.flames[i];
        const flicker = 0.8 + 0.2 * Math.sin(t * 11 + i * 4.7) + 0.12 * Math.sin(t * 23 + i);
        place(mesh, px + 4 * Math.sin(t * 7 + i), py - 22 * flicker, 62, 105 * flicker, 0.9);
      });
      for (const s of puffs) {
        const u = (t * 0.14 + s.offset) % 1;
        const size = 60 + 150 * u;
        place(s.mesh, s.px + 55 * u * u + 8 * Math.sin(t + s.offset * 9), s.py - 230 * u, size, size, 0.8 * Math.sin(Math.PI * u));
      }
    };

    return { group, update };
  };
}
