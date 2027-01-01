/**
 * Bewegte Lava, Flammen und Rauch über einer gemalten Grafik (Dinonest, Siedlungsskin).
 * Alle Punkte sind Bildpunkte der Vorlage (1600 x 1600). Nur Darstellung.
 */
import * as THREE from 'three';

type Point = [number, number];

export interface PaintedEffects {
  /** dritter Wert: Größe der Flamme (1 = Fackel) */
  flames: Array<[number, number, number?]>;
  smoke: Point[];
  glows: Point[];
  flows: Point[][];
}

/** Ausschnitt der Vorlage, der als Bild im Spiel liegt. */
export interface PaintedCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Wo das Gemälde den Boden berührt, als Anteil der Bildhöhe von oben: Mitte der Grundfläche und Drehpunkt knapp unter der vorderen Spitze. */
export const PAINTED_GROUND = { center: 0.64, pivot: 0.93 };

/** So weit muss der Drehpunkt nach vorn, damit die Mitte der Grundfläche auf der Feldmitte liegt (`pitch` = Blickwinkel der Kamera). */
export function paintedGroundShift(planeHeight: number, pitch: number): number {
  return ((PAINTED_GROUND.pivot - PAINTED_GROUND.center) * planeHeight) / Math.sin(pitch);
}

export const LAVA_CITADEL_CROP: PaintedCrop = { x: 40, y: 170, width: 1520, height: 1350 };

export const LAVA_CITADEL_EFFECTS: PaintedEffects = {
  flames: [
    [710, 305, 2.1], [822, 405], [557, 505], [1138, 625], [192, 815], [1421, 815], [378, 1038],
    [503, 1105], [800, 1145], [1103, 1105], [1235, 1038], [757, 750], [932, 668], [937, 815], [425, 868], [820, 955]
  ],
  smoke: [[322, 712], [1250, 732]],
  glows: [
    [710, 300], [800, 690], [645, 830], [880, 945], [1062, 935], [355, 870],
    [1215, 860], [830, 1040], [485, 1180], [1160, 1185]
  ],
  flows: [
    [[678, 455], [665, 520], [645, 575], [640, 615]],
    [[700, 645], [665, 710], [645, 790], [640, 845]],
    [[640, 865], [565, 872], [505, 900], [445, 925]],
    [[868, 880], [890, 945], [910, 1000], [965, 1020]],
    [[1165, 935], [1145, 985], [1100, 1012], [1050, 1050]]
  ]
};

/** Effekte für einen Siedlungsskin; null, wenn das Bild keine hat. */
export function skinEffects(skinId: string): { effects: PaintedEffects; crop: PaintedCrop } | null {
  return skinId === 'lava_citadel' || skinId === 'obsidian_volcano' ? { effects: LAVA_CITADEL_EFFECTS, crop: LAVA_CITADEL_CROP } : null;
}

/** Gemälde in seinen eigenen Farben zeigen: Licht und Tonwertkurve der Szene würden es ausbleichen. */
export function showPaintedColors(material: THREE.MeshStandardMaterial): void {
  material.color.set(0x000000);
  material.emissiveIntensity = 1;
  material.toneMapped = false;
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

let shared: { quad: THREE.PlaneGeometry; fire: THREE.Texture; glow: THREE.Texture; smoke: THREE.Texture } | null = null;

/**
 * Effekte in der Ebene des Bildes. (anchorX, anchorY) ist der Bildpunkt, der im Ursprung der Gruppe liegt,
 * unit die Länge eines Bildpunkts.
 */
export function createPaintedEffects(
  effects: PaintedEffects,
  anchorX: number,
  anchorY: number,
  unit: number
): { group: THREE.Group; update(time: number): void } {
  shared ??= {
    quad: new THREE.PlaneGeometry(1, 1),
    fire: radialTexture('rgba(255,235,150,1)', 'rgba(255,90,0,0)'),
    glow: radialTexture('rgba(255,130,20,0.9)', 'rgba(255,60,0,0)'),
    smoke: radialTexture('rgba(90,84,80,0.85)', 'rgba(90,84,80,0)')
  };
  const { quad, fire, glow, smoke } = shared;
  const group = new THREE.Group();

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
    mesh.position.set((px - anchorX) * unit, (anchorY - py) * unit, 0.05);
    mesh.scale.set(w * unit, h * unit, 1);
    (mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
  };

  const glows = effects.glows.map(() => sprite(glow, true, 3));
  // Lichtflecken, die die Lavawege hinunterlaufen
  const flows = effects.flows.flatMap((path) => {
    const curve = new THREE.CatmullRomCurve3(path.map(([px, py]) => new THREE.Vector3(px, py, 0)));
    return [0, 1, 2, 3].map((i) => ({ curve, offset: i / 4, mesh: sprite(fire, true, 4) }));
  });
  const flames = effects.flames.map(() => sprite(fire, true, 5));
  const puffs = effects.smoke.flatMap(([px, py]) =>
    [0, 1, 2, 3, 4].map((i) => ({ px, py, offset: i / 5, mesh: sprite(smoke, false, 6) }))
  );

  const update = (t: number) => {
    glows.forEach((mesh, i) => {
      const [px, py] = effects.glows[i];
      place(mesh, px, py, 210, 150, 0.22 + 0.16 * Math.sin(t * 1.7 + i * 2.1));
    });
    for (const f of flows) {
      const u = (t * 0.16 + f.offset) % 1;
      const p = f.curve.getPoint(u);
      place(f.mesh, p.x, p.y, 70, 70, 0.75 * Math.sin(Math.PI * u));
    }
    flames.forEach((mesh, i) => {
      const [px, py, size = 1] = effects.flames[i];
      const flicker = 0.8 + 0.2 * Math.sin(t * 11 + i * 4.7) + 0.12 * Math.sin(t * 23 + i);
      place(mesh, px + 4 * Math.sin(t * 7 + i), py - 22 * size * flicker, 62 * size, 105 * size * flicker, 0.9);
    });
    for (const s of puffs) {
      const u = (t * 0.14 + s.offset) % 1;
      const size = 60 + 150 * u;
      place(s.mesh, s.px + 55 * u * u + 8 * Math.sin(t + s.offset * 9), s.py - 230 * u, size, size, 0.8 * Math.sin(Math.PI * u));
    }
  };
  update(0);
  return { group, update };
}
