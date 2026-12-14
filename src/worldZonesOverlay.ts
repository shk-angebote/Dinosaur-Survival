/**
 * Gebiete auf der 3D-Weltkarte: eingefärbter Kampfbereich, Gebietsgrenzen und Nebel
 * über den gesperrten Gebieten (docs/MASTERPLAN.md, 12.1). Nur Anzeige, die Sperre prüft der Server.
 */
import * as THREE from 'three';
import { createGroundGeometry } from './worldLandscape';
import { ZONE_HALF_SIZE, fogHalfSize, type ZoneId } from './shared/worldZones';

const MAP = 1200;
const CANVAS = 1024;
const px = (tiles: number) => (tiles / MAP) * CANVAS;

function canvasTexture(draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CANVAS;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Quadrat um die Kartenmitte, `half` in Kartenfeldern. */
function square(ctx: CanvasRenderingContext2D, half: number): void {
  const from = CANVAS / 2 - px(half);
  ctx.rect(from, from, px(half) * 2, px(half) * 2);
}

/** Kampfbereich rötlich, Vulkan-Bereich dunkler, dazu die drei Grenzen. Liegt auf dem Boden. */
function groundTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx) => {
    ctx.fillStyle = 'rgba(200, 60, 30, 0.07)';
    ctx.beginPath();
    square(ctx, ZONE_HALF_SIZE.battle);
    square(ctx, ZONE_HALF_SIZE.volcano);
    ctx.fill('evenodd');
    ctx.fillStyle = 'rgba(120, 15, 10, 0.12)';
    ctx.beginPath();
    square(ctx, ZONE_HALF_SIZE.volcano);
    ctx.fill();
    const lines: [number, string][] = [
      [ZONE_HALF_SIZE.second, 'rgba(251, 191, 36, 0.95)'],
      [ZONE_HALF_SIZE.battle, 'rgba(249, 115, 22, 0.95)'],
      [ZONE_HALF_SIZE.volcano, 'rgba(239, 68, 68, 0.95)']
    ];
    ctx.lineWidth = 3;
    for (const [half, color] of lines) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      square(ctx, half);
      ctx.stroke();
    }
  });
}

/** Nebelschwaden mit weichem Rand; `half` = Größe der gesperrten Fläche. */
function fogTexture(half: number): THREE.CanvasTexture {
  return canvasTexture((ctx) => {
    ctx.save();
    ctx.beginPath();
    square(ctx, half);
    ctx.clip();
    ctx.fillStyle = 'rgba(150, 156, 166, 0.78)';
    ctx.fillRect(0, 0, CANVAS, CANVAS);
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) {
      const x = rand() * CANVAS;
      const y = rand() * CANVAS;
      const r = 14 + rand() * 46;
      const tone = rand() > 0.5 ? '226, 230, 236' : '105, 112, 124';
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${tone}, 0.3)`);
      g.addColorStop(1, `rgba(${tone}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(240, 243, 248, 0.95)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    square(ctx, half);
    ctx.stroke();
  });
}

export function createZoneOverlay(): { group: THREE.Group; update: (openZones: ZoneId[]) => void } {
  const group = new THREE.Group();

  const ground = new THREE.Mesh(
    createGroundGeometry(),
    new THREE.MeshBasicMaterial({ map: groundTexture(), transparent: true, depthWrite: false })
  );
  ground.position.y = 0.45;
  ground.renderOrder = 1;
  group.add(ground);

  // Ohne Tiefentest: Der Nebel deckt genau die gesperrte Fläche ab, auch Berge und Figuren darin
  const fogMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false });
  const fog = new THREE.Mesh(new THREE.PlaneGeometry(MAP, MAP).rotateX(-Math.PI / 2), fogMat);
  fog.renderOrder = 20;
  fog.visible = false;
  group.add(fog);

  let shownHalf = 0;
  return {
    group,
    update(openZones) {
      const half = fogHalfSize(openZones);
      if (half === shownHalf) return;
      shownHalf = half;
      fogMat.map?.dispose();
      fogMat.map = half ? fogTexture(half) : null;
      fogMat.needsUpdate = true;
      fog.visible = half > 0;
    }
  };
}
