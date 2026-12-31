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
  const seen = new Set<THREE.Texture>();
  scene.traverse((obj) => {
    const material = (obj as THREE.Mesh).material;
    if (!material) return;
    for (const mat of Array.isArray(material) ? material : [material]) {
      for (const value of Object.values(mat) as (THREE.Texture | null | undefined)[]) {
        if (value?.isTexture && !value.isRenderTargetTexture) seen.add(value);
      }
    }
  });
  for (const texture of seen) texture.dispose();
  return seen.size;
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
