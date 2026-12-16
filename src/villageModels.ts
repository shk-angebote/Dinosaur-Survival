/**
 * 3D-Modelle für das Dorf (Grafik-Phase 3, Probe mit dem Signalfeuer).
 * Das Modell wird nachgeladen. Solange es fehlt oder der Schalter aus ist, baut das Dorf die
 * alten Gebäude aus einfachen Formen, die bleiben als Notlauf erhalten.
 *
 * Schalter (wird im Browser gemerkt): Adresse mit `?dorf=alt` hängen = alte Formen,
 * `?dorf=3d` = Modelle. Ohne Angabe: Modelle.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const BONFIRE_MODEL_FILE = 'assets/models/village/bonfire_A.glb';
/** Das Modell wird im Dorf so viel größer gezeigt, wie es die Lesbarkeit aus der Spielkamera braucht. */
export const BONFIRE_MODEL_SCALE = 1.3;
/** Höhe der Feuerschale oben auf dem Turm (im Modell 3,45), dorthin kommen Flamme, Funken und Licht. */
export const BONFIRE_BOWL_Y = 3.45 * BONFIRE_MODEL_SCALE;
/** Die Flamme war für die Schale des Modells zu groß und verdeckte den Turm. */
export const BONFIRE_FLAME_SCALE = 0.6;

const SWITCH_KEY = 'ashvale.villageModels';

/** Reine Entscheidung, damit sie testbar ist: gespeicherter Wert und Adress-Angabe. */
export function resolveVillageModelsSetting(stored: string | null, query: string | null): { enabled: boolean; store: string | null } {
  if (query === 'alt') return { enabled: false, store: 'off' };
  if (query === '3d') return { enabled: true, store: 'on' };
  return { enabled: stored !== 'off', store: null };
}

export function villageModelsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  let stored: string | null = null;
  let query: string | null = null;
  try {
    stored = window.localStorage.getItem(SWITCH_KEY);
    query = new URLSearchParams(window.location.search).get('dorf');
  } catch {
    // Speicher gesperrt: Standard
  }
  const r = resolveVillageModelsSetting(stored, query);
  if (r.store) {
    try {
      window.localStorage.setItem(SWITCH_KEY, r.store);
    } catch {
      // egal
    }
  }
  return r.enabled;
}

let bonfireTemplate: THREE.Object3D | null = null;
let bonfirePromise: Promise<THREE.Object3D | null> | null = null;

export function loadBonfireModel(): Promise<THREE.Object3D | null> {
  if (bonfireTemplate) return Promise.resolve(bonfireTemplate);
  if (!bonfirePromise) {
    bonfirePromise = (async () => {
      const loader = new GLTFLoader();
      for (const prefix of ['./', '/']) {
        try {
          const gltf = await loader.loadAsync(prefix + BONFIRE_MODEL_FILE);
          gltf.scene.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            m.castShadow = true;
            m.receiveShadow = true;
            const mat = m.material as THREE.MeshStandardMaterial;
            if (mat.map) mat.map.anisotropy = 4;
          });
          bonfireTemplate = gltf.scene;
          return bonfireTemplate;
        } catch {
          // nächsten Pfad versuchen
        }
      }
      bonfirePromise = null; // später noch einmal versuchen dürfen
      return null;
    })();
  }
  return bonfirePromise;
}

/** Eine Kopie für ein Gebäude (Formen und Bilder werden geteilt). `null`, solange nicht geladen oder aus. */
export function cloneBonfireModel(): THREE.Object3D | null {
  if (!bonfireTemplate || !villageModelsEnabled()) return null;
  const copy = bonfireTemplate.clone(true);
  copy.scale.setScalar(BONFIRE_MODEL_SCALE);
  return copy;
}
