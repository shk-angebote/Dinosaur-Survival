/**
 * Dinonest auf der Weltkarte: das gemalte Bild als flache Grafik, darüber bewegte Lava,
 * Flammen und Rauch. Nur Darstellung, keine Spielregeln.
 * Alle Punkte sind Bildpunkte der Vorlage (1600 x 1600).
 */
import * as THREE from 'three';
import { type PaintedEffects, createPaintedEffects } from './paintedEffects';

export const NEST_ART_URL = '/assets/images/dinonest.webp';

const IMAGE_SIZE = 1600;
const ANCHOR_X = 800; // Bodenmitte der Raute: liegt auf dem Nestplatz
const ANCHOR_Y = 1000;
const DIAMOND_PX = 1400;
const DIAMOND_WORLD = 52; // Breite des Nests auf der Karte (Kacheln); HIER ANPASSEN
const UNIT = DIAMOND_WORLD / DIAMOND_PX;
// So weit rückt das Bild zur Kamera, damit der untere Teil nicht im Boden verschwindet
const DEPTH_LIFT = 16;

export const NEST_EFFECTS: PaintedEffects = {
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

export interface NestArt {
  group: THREE.Group;
  update(time: number, camera: THREE.Camera): void;
}

/** Maße eines gemalten Bildes auf der Karte. */
export interface PaintedArtSpec {
  imageSize: number;
  /** Bildpunkt, der auf dem Platz am Boden liegt */
  anchorX: number;
  anchorY: number;
  /** Länge eines Bildpunkts */
  unit: number;
  /** So weit rückt das Bild zur Kamera, damit der untere Teil nicht im Boden verschwindet */
  lift: number;
  effects: PaintedEffects;
}

/** Baut eine Funktion, die gemalte Grafiken erzeugt; Texturen und Flächen werden geteilt. */
export function createPaintedArtFactory(
  art: THREE.Texture,
  cameraDir: THREE.Vector3,
  spec: PaintedArtSpec
): (x: number, z: number, seed: number) => NestArt {
  art.colorSpace = THREE.SRGBColorSpace;
  art.anisotropy = 4;
  const size = spec.imageSize * spec.unit;
  const artGeo = new THREE.PlaneGeometry(size, size);
  const artMat = new THREE.MeshBasicMaterial({ map: art, transparent: true, alphaTest: 0.08, toneMapped: false });
  const pitch = Math.atan2(cameraDir.y, cameraDir.z);

  return (x, z, seed) => {
    const group = new THREE.Group();
    group.rotation.x = -pitch;
    const anchor = new THREE.Vector3(x, 0, z);
    group.position.copy(anchor);

    const image = new THREE.Mesh(artGeo, artMat);
    image.position.set((spec.imageSize / 2 - spec.anchorX) * spec.unit, (spec.anchorY - spec.imageSize / 2) * spec.unit, 0);
    image.renderOrder = 2;
    group.add(image);

    const effects = createPaintedEffects(spec.effects, spec.anchorX, spec.anchorY, spec.unit);
    group.add(effects.group);

    const toCamera = new THREE.Vector3();
    const update = (time: number, camera: THREE.Camera) => {
      // Der Träger (z. B. eine Siedlung) kann verschoben und mit dem Zoom skaliert sein
      const parent = group.parent;
      const scale = parent ? parent.scale.x : 1;
      toCamera.copy(anchor).multiplyScalar(scale);
      if (parent) toCamera.add(parent.position);
      toCamera.subVectors(camera.position, toCamera);
      // Näher zur Kamera rücken und passend verkleinern: sieht gleich aus, liegt aber über dem Boden
      const k = Math.min(0.6, (spec.lift * scale) / Math.max(1, toCamera.length()));
      group.position.copy(anchor).addScaledVector(toCamera, k / scale);
      group.scale.setScalar(1 - k);

      effects.update(time + seed * 7.3);
    };

    return { group, update };
  };
}

export function createNestArtFactory(art: THREE.Texture, cameraDir: THREE.Vector3): (x: number, z: number, seed: number) => NestArt {
  return createPaintedArtFactory(art, cameraDir, {
    imageSize: IMAGE_SIZE,
    anchorX: ANCHOR_X,
    anchorY: ANCHOR_Y,
    unit: UNIT,
    lift: DEPTH_LIFT,
    effects: NEST_EFFECTS
  });
}
