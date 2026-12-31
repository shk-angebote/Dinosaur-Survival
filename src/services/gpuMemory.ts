/**
 * Grafikspeicher freigeben. iPhones beenden eine Seite, die zu viel davon belegt: Das Spiel lädt dann neu und
 * steht wieder beim Startbild.
 */
import type * as THREE from 'three';

/** Beendet eine 3D-Fläche ganz. `dispose()` allein lässt sie samt Speicher bestehen, bis der Browser irgendwann aufräumt. */
export function closeRenderer(renderer: THREE.WebGLRenderer): void {
  renderer.dispose();
  renderer.forceContextLoss();
  renderer.domElement?.remove();
}

/**
 * Nimmt die Bilder einer gerade unsichtbaren Ansicht aus dem Grafikspeicher. Die Ansicht lädt sie beim nächsten
 * Zeichnen von selbst wieder hoch. Berechnete Bilder (Umgebungslicht, Schatten) bleiben, sie kämen nicht zurück.
 */
export function releaseSceneTextures(scene: THREE.Object3D): number {
  const seen = sceneTextures(scene, false);
  for (const texture of seen) texture.dispose();
  return seen.size;
}

function sceneTextures(scene: THREE.Object3D, onlyVisible: boolean): Set<THREE.Texture> {
  const seen = new Set<THREE.Texture>();
  const collect = (obj: THREE.Object3D) => {
    const material = (obj as THREE.Mesh).material;
    if (!material) return;
    for (const mat of Array.isArray(material) ? material : [material]) {
      for (const value of Object.values(mat) as (THREE.Texture | null | undefined)[]) {
        if (value?.isTexture && !value.isRenderTargetTexture) seen.add(value);
      }
    }
  };
  if (onlyVisible) scene.traverseVisible(collect);
  else scene.traverse(collect);
  return seen;
}

/** Bilder, die eine Ansicht nach dem Einblenden wieder braucht, für `uploadNext`. Noch ladende Bilder fehlen darin. */
export function texturesToUpload(scene: THREE.Object3D): THREE.Texture[] {
  return [...sceneTextures(scene, true)].filter((texture) => {
    const image = texture.image as { width?: number; complete?: boolean } | null;
    return Boolean(image?.width) && image?.complete !== false;
  });
}

/**
 * Lädt die nächsten Bilder in den Grafikspeicher. Alle auf einmal beim ersten Zeichnen ergeben eine Speicherspitze.
 * Liefert true, wenn alles oben ist.
 */
export function uploadNext(renderer: Pick<THREE.WebGLRenderer, 'initTexture'>, queue: THREE.Texture[], count = 4): boolean {
  for (const texture of queue.splice(0, count)) renderer.initTexture(texture);
  return queue.length === 0;
}

/** Halbiert ein Hilfsbild (Bodenrelief): Im Spiel nicht zu sehen, braucht aber nur ein Viertel des Speichers. */
export function halveCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const half = document.createElement('canvas');
  half.width = source.width / 2;
  half.height = source.height / 2;
  half.getContext('2d')!.drawImage(source, 0, 0, half.width, half.height);
  source.width = source.height = 0;
  return half;
}

/** Größte Kantenlänge der Bilder eines Modells auf Handys. HIER ANPASSEN: kleiner spart Speicher, wirkt aber weicher. */
export const PHONE_COLOR_SIZE = 512;
export const PHONE_DETAIL_SIZE = 512;

const DETAIL_SLOTS = new Set(['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap']);

/** Handy oder Tablet? iPads geben sich als Mac aus, haben aber einen Bildschirm für mehrere Finger. */
export function isPhoneLike(nav: { userAgent: string; maxTouchPoints?: number } | undefined = globalThis.navigator): boolean {
  if (!nav) return false;
  return /Android|iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && (nav.maxTouchPoints ?? 0) > 1);
}

function modelTextures(root: THREE.Object3D): Map<THREE.Texture, 'color' | 'detail'> {
  const found = new Map<THREE.Texture, 'color' | 'detail'>();
  root.traverse((obj) => {
    const material = (obj as THREE.Mesh).material;
    if (!material) return;
    for (const mat of Array.isArray(material) ? material : [material]) {
      for (const [slot, value] of Object.entries(mat) as [string, THREE.Texture | null][]) {
        if (!value?.isTexture) continue;
        if (!DETAIL_SLOTS.has(slot)) found.set(value, 'color');
        else if (!found.has(value)) found.set(value, 'detail');
      }
    }
  });
  return found;
}

const closeImage = (image: unknown) => (image as ImageBitmap | null)?.close?.();

/**
 * Verkleinert die Bilder eines frisch geladenen Modells auf Handys und gibt die großen sofort frei. Jedes Bild liegt
 * zweimal im Speicher (Arbeits- und Grafikspeicher), halbe Kantenlänge spart also zweimal drei Viertel.
 * Vor dem ersten Zeichnen aufrufen. Klappt das Verkleinern nicht, bleibt das große Bild.
 */
export async function shrinkModelTextures(root: THREE.Object3D, phone = isPhoneLike()): Promise<void> {
  if (!phone || typeof createImageBitmap !== 'function') return;
  // Ein Bild kann in mehreren Texturen stecken: nur einmal verkleinern, erst danach schließen
  const byImage = new Map<ImageBitmap, { size: number; textures: THREE.Texture[] }>();
  for (const [texture, kind] of modelTextures(root)) {
    const image = texture.image as ImageBitmap | null;
    if (!image?.width) continue;
    const size = kind === 'color' ? PHONE_COLOR_SIZE : PHONE_DETAIL_SIZE;
    const entry = byImage.get(image) ?? { size, textures: [] };
    entry.size = Math.max(entry.size, size);
    entry.textures.push(texture);
    byImage.set(image, entry);
  }
  for (const [image, { size, textures }] of byImage) {
    const k = size / Math.max(image.width, image.height);
    if (k >= 1) continue;
    try {
      const small = await createImageBitmap(image, {
        resizeWidth: Math.round(image.width * k),
        resizeHeight: Math.round(image.height * k),
        resizeQuality: 'high',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none'
      });
      if (small.width >= image.width) {
        small.close(); // sehr alte Browser überlesen die Größe
        continue;
      }
      for (const texture of textures) {
        texture.image = small;
        texture.needsUpdate = true;
      }
      closeImage(image);
    } catch {
      // großes Bild behalten
    }
  }
}

/** Gibt ein Modell ganz frei, das nirgends mehr gezeigt wird: Formen, Bilder im Grafik- und im Arbeitsspeicher. */
export function disposeModel(root: THREE.Object3D): void {
  root.traverse((obj) => (obj as THREE.Mesh).geometry?.dispose());
  for (const texture of modelTextures(root).keys()) {
    texture.dispose();
    closeImage(texture.image);
  }
}
