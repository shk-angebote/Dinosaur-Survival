/**
 * 3D-Modelle für das Dorf (Grafik-Phase 3). Bisher: das Signalfeuer in 6 Ausbaustufen.
 * Jedes Modell wird erst nachgeladen, wenn die Stufe gebraucht wird. Fehlt es (oder ist der Schalter aus),
 * baut das Dorf das alte Signalfeuer aus einfachen Formen, die bleiben als Notlauf erhalten.
 *
 * Schalter (wird im Browser gemerkt): Adresse mit `?dorf=alt` = alte Formen, `?dorf=3d` = Modelle. Ohne Angabe: Modelle.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeModel, shrinkModelTextures } from './services/gpuMemory';

export interface BonfireTierModel {
  file: string;
  /** Vergrößerung des Modells im Dorf (das Modell selbst ist rund 1,9 breit) */
  scale: number;
  /** Höhe des Modells vor der Vergrößerung */
  height: number;
  /** Anteil der Höhe, auf dem die Feuerschale liegt */
  bowlFrac: number;
  /** Mitte der großen Schale neben der Modellmitte (x, z im Modellmaß) */
  bowlOffset: [number, number];
  /** Kleine Feuerschalen im Modell (Punkte x/y/z im Modellmaß, vor der Vergrößerung); leer = keine */
  smallBowls: Array<[number, number, number]>;
}

/** Ausbaustufe 0 bis 5 (Stufe ÷ 5, abgerundet): Wachturm, dann Ausbau bis zur Festung. */
export const BONFIRE_TIER_MODELS: BonfireTierModel[] = [
  { file: 'assets/models/village/bonfire_t0.glb', scale: 3.1, height: 1.683, bowlFrac: 0.855, bowlOffset: [0, -0.026], smallBowls: [[-0.4, 0.06, 0.69], [0.544, 0.045, 0.616], [0.28, 0.26, 0.44], [-0.27, 0.26, 0.47]] },
  { file: 'assets/models/village/bonfire_t1.glb', scale: 3.3, height: 1.677, bowlFrac: 0.855, bowlOffset: [0, 0.008], smallBowls: [[-0.68, 0.04, -0.384], [-0.62, 0.045, 0.54], [0.36, 0.11, 0.67]] },
  { file: 'assets/models/village/bonfire_t2.glb', scale: 3.5, height: 1.691, bowlFrac: 0.855, bowlOffset: [-0.045, -0.12],
    smallBowls: [[-0.456, 0.63, -0.5], [0.42, 0.63, -0.504], [-0.456, 0.63, 0.344], [0.384, 0.625, 0.336], [0.286, 0.26, 0.45], [-0.3, 0.26, 0.46], [-0.43, 0.04, 0.66], [0.53, 0.05, 0.61]] },
  { file: 'assets/models/village/bonfire_t3.glb', scale: 3.9, height: 1.425, bowlFrac: 0.86, bowlOffset: [0, -0.065], smallBowls: [[-0.62, 0.462, -0.544], [0.62, 0.463, -0.544], [-0.62, 0.456, 0.42], [0.62, 0.46, 0.42], [-0.33, 0.216, 0.46], [0.33, 0.214, 0.46]] },
  { file: 'assets/models/village/bonfire_t4.glb', scale: 4.1, height: 1.494, bowlFrac: 0.86, bowlOffset: [-0.01, -0.13],
    smallBowls: [[0.17, 0.518, -0.82], [0.71, 0.399, -0.48], [-0.79, 0.513, -0.13], [-0.626, 0.39, 0.44], [0.56, 0.395, 0.51]] },
  { file: 'assets/models/village/bonfire_t5.glb', scale: 4.3, height: 1.46, bowlFrac: 0.86, bowlOffset: [0, -0.036],
    smallBowls: [[-0.34, 0.314, -0.8], [0.344, 0.312, -0.8], [-0.73, 0.3, -0.39], [0.73, 0.306, -0.4], [-0.73, 0.305, 0.336], [0.73, 0.3, 0.336], [-0.34, 0.322, 0.686], [0.344, 0.32, 0.686]] }
];

/** Flammengröße beim kleinsten Modell; größere Modelle bekommen eine größere Flamme. */
export const BONFIRE_FLAME_BASE = 0.48;
const BASE_SCALE = BONFIRE_TIER_MODELS[0].scale;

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

/** Welche geladene Stufe zeigt man? Die gewünschte, sonst die nächstliegende geladene, sonst keine. */
export function pickLoadedTier(wanted: number, loaded: ReadonlySet<number>): number | null {
  const w = Math.max(0, Math.min(BONFIRE_TIER_MODELS.length - 1, Math.floor(wanted)));
  if (loaded.has(w)) return w;
  let best: number | null = null;
  for (const t of loaded) {
    if (best === null || Math.abs(t - w) < Math.abs(best - w) || (Math.abs(t - w) === Math.abs(best - w) && t < best)) best = t;
  }
  return best;
}

const templates = new Map<number, THREE.Object3D>();
const loading = new Map<number, Promise<THREE.Object3D | null>>();

export function bonfireTierLoaded(tier: number): boolean {
  return templates.has(tier);
}

async function loadModelFile(file: string): Promise<THREE.Object3D | null> {
  const loader = new GLTFLoader();
  for (const prefix of ['./', '/']) {
    try {
      const gltf = await loader.loadAsync(prefix + file);
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat.map) mat.map.anisotropy = 4;
      });
      await shrinkModelTextures(gltf.scene);
      return gltf.scene;
    } catch {
      // nächsten Pfad versuchen
    }
  }
  return null;
}

export function loadBonfireTier(tier: number): Promise<THREE.Object3D | null> {
  const def = BONFIRE_TIER_MODELS[tier];
  if (!def) return Promise.resolve(null);
  const have = templates.get(tier);
  if (have) return Promise.resolve(have);
  let p = loading.get(tier);
  if (!p) {
    p = loadModelFile(def.file).then((obj) => {
      if (obj) templates.set(tier, obj);
      else loading.delete(tier); // später noch einmal versuchen dürfen
      return obj;
    });
    loading.set(tier, p);
  }
  return p;
}

export interface BonfireModelInstance {
  object: THREE.Object3D;
  /** tatsächlich gezeigte Stufe (kann niedriger sein, solange die gewünschte noch lädt) */
  tier: number;
  /** Höhe der Feuerschale im Dorf */
  bowlY: number;
  /** Versatz der großen Schale im Dorfmaß */
  bowlX: number;
  bowlZ: number;
  width: number;
  height: number;
  flameScale: number;
  /** Kleine Feuerschalen im Dorfmaß (schon vergrößert) */
  smallBowls: Array<{ x: number; y: number; z: number }>;
  /** Größe der kleinen Flammen */
  smallFlameScale: number;
}

/** Eine Kopie für das Gebäude (Formen und Bilder werden geteilt). `null`, solange nichts geladen oder der Schalter aus ist. */
export function cloneBonfireModel(wantedTier: number): BonfireModelInstance | null {
  if (!villageModelsEnabled()) return null;
  const tier = pickLoadedTier(wantedTier, new Set(templates.keys()));
  if (tier === null) return null;
  const def = BONFIRE_TIER_MODELS[tier];
  const object = templates.get(tier)!.clone(true);
  object.scale.setScalar(def.scale);
  const height = def.height * def.scale;
  return {
    object,
    tier,
    bowlY: height * def.bowlFrac,
    bowlX: def.bowlOffset[0] * def.scale,
    bowlZ: def.bowlOffset[1] * def.scale,
    width: 1.9 * def.scale,
    height,
    flameScale: BONFIRE_FLAME_BASE * (def.scale / BASE_SCALE),
    smallBowls: def.smallBowls.map(([x, y, z]) => ({ x: x * def.scale, y: y * def.scale, z: z * def.scale })),
    smallFlameScale: 0.25 * (def.scale / 3.5)
  };
}

/* ------------------------------------------------------------------ */
/* Wohnhaus und Arbeitsplätze (Jagdhütte, Holzfäller, Steinbruch): gleiche Idee wie beim Signalfeuer; Heldenhöhle, Wohnhaus, Jagdhütte, Marktplatz, Friedhof und Späherturm haben Feuerstellen */

export type SiteModelId = 'graveyard' | 'hero_cave' | 'hunter' | 'hut' | 'infirmary' | 'lumber' | 'marketplace' | 'quarry' | 'scout' | 'warehouse';

export interface SiteTierModel {
  file: string;
  scale: number;
  /** Feuerstellen im Hof (Punkte x/y/z im Modellmaß, vor der Vergrößerung) */
  firePits: Array<[number, number, number]>;
}

/** Feuerstellen der Wohnhäuser je Ausbaustufe (aus der Draufsicht der Modelle ausgemessen). */
const HUT_FIRE_PITS: Array<Array<[number, number, number]>> = [
  [[-0.457, 0.113, 0.13], [0.071, 0.115, 0.405]],
  [[-0.512, 0.122, 0.173], [0.04, 0.115, 0.405]],
  [[-0.464, 0.119, 0.183], [0.09, 0.115, 0.395]],
  [[-0.508, 0.119, 0.172]],
  [[-0.348, 0.143, 0.33], [0.302, 0.143, 0.326]],
  [[-0.32, 0.163, 0.41], [0.31, 0.167, 0.41]]
];

/** Feuerstellen der Jagdhütten je Ausbaustufe (die zweite Stufe hat keine). */
const HUNTER_FIRE_PITS: Array<Array<[number, number, number]>> = [
  [[-0.622, 0.235, -0.368]],
  [],
  [[-0.252, 0.226, 0.542]],
  [[-0.28, 0.063, 0.474]],
  [[0.07, 0.242, 0.132], [-0.266, 0.107, 0.514]],
  [[0.112, 0.226, 0.162], [-0.256, 0.093, 0.558]]
];

/** Feuerstellen der Friedhöfe je Ausbaustufe (Feuerschale in der Mitte, später Feuer im Vorhof und am Altar). */
const GRAVEYARD_FIRE_PITS: Array<Array<[number, number, number]>> = [
  [[-0.03, 0.122, 0.14]],
  [[-0.03, 0.123, 0.14]],
  [[-0.01, 0.242, 0.155]],
  [[0.47, 0.177, 0.365], [0.095, 0.428, -0.21]],
  [[0.47, 0.211, 0.33], [0.1, 0.433, -0.27]],
  [[0.37, 0.07, 0.35]]
];

const siteList = (id: SiteModelId, pits: Array<Array<[number, number, number]>> = []): SiteTierModel[] =>
  [2.3, 2.4, 2.5, 2.6, 2.7, 2.8].map((scale, tier) => ({ file: `assets/models/village/${id}_t${tier}.glb`, scale, firePits: pits[tier] ?? [] }));

export const SITE_MODELS: Record<SiteModelId, SiteTierModel[]> = {
  graveyard: siteList('graveyard', GRAVEYARD_FIRE_PITS),
  // Ein Modell für alle Ausbaustufen; die Feuerschale steht rechts vor dem Eingang
  hero_cave: siteList('hero_cave', Array(6).fill([[0.46, 0.256, 0.22]])).map((d) => ({ ...d, file: 'assets/models/village/hero_cave.glb' })),
  hunter: siteList('hunter', HUNTER_FIRE_PITS),
  hut: siteList('hut', HUT_FIRE_PITS),
  // Krankenzelt: 6 Ausbaustufen, ohne Feuerstellen
  infirmary: siteList('infirmary'),
  lumber: siteList('lumber'),
  // Ein Modell für alle Ausbaustufen; Feuerstelle mit Bratspieß im Hof; je eine Flamme links und rechts vom Spieß
  marketplace: siteList('marketplace', Array(6).fill([[0.33, 0.2, 0.25], [0.45, 0.2, 0.25]])).map((d) => ({ ...d, file: 'assets/models/village/marketplace.glb' })),
  quarry: siteList('quarry'),
  // Ein Modell für alle Ausbaustufen; kleines Lagerfeuer im Hof
  scout: siteList('scout', Array(6).fill([[-0.255, 0.168, 0.245]])).map((d) => ({ ...d, file: 'assets/models/village/scout.glb' })),
  // Ein Modell für alle Ausbaustufen, ohne Feuer
  warehouse: siteList('warehouse').map((d) => ({ ...d, file: 'assets/models/village/warehouse.glb' }))
};

export function isSiteModelId(id: string): id is SiteModelId {
  return id in SITE_MODELS;
}

const siteTemplates = new Map<string, THREE.Object3D>();
const siteLoading = new Map<string, Promise<THREE.Object3D | null>>();

export function siteTierLoaded(id: SiteModelId, tier: number): boolean {
  return siteTemplates.has(`${id}:${tier}`);
}

export function loadSiteTier(id: SiteModelId, tier: number): Promise<THREE.Object3D | null> {
  const def = SITE_MODELS[id][tier];
  if (!def) return Promise.resolve(null);
  const key = `${id}:${tier}`;
  let p = siteLoading.get(key);
  if (!p) {
    p = loadModelFile(def.file).then((obj) => {
      if (obj) siteTemplates.set(key, obj);
      else siteLoading.delete(key); // später noch einmal versuchen dürfen
      return obj;
    });
    siteLoading.set(key, p);
  }
  return p;
}

/** Gibt alle Stufen außer `keep` frei. Nur aufrufen, wenn das Gebäude im Dorf schon die Stufe `keep` zeigt. */
export function dropOtherSiteTiers(id: SiteModelId, keep: number): void {
  for (let tier = 0; tier < SITE_MODELS[id].length; tier++) {
    const key = `${id}:${tier}`;
    const old = siteTemplates.get(key);
    if (tier === keep || !old) continue;
    siteTemplates.delete(key);
    siteLoading.delete(key);
    disposeModel(old);
  }
}

export interface SiteModelInstance {
  object: THREE.Object3D;
  /** tatsächlich gezeigte Stufe */
  tier: number;
  width: number;
  /** Feuerstellen im Dorfmaß (schon vergrößert) */
  firePits: Array<{ x: number; y: number; z: number }>;
  flameScale: number;
}

/** Kopie für das Gebäude; `null`, solange nichts geladen oder der Schalter aus ist. */
export function cloneSiteModel(id: SiteModelId, wantedTier: number): SiteModelInstance | null {
  if (!villageModelsEnabled()) return null;
  const loaded = new Set([0, 1, 2, 3, 4, 5].filter((t) => siteTierLoaded(id, t)));
  const tier = pickLoadedTier(wantedTier, loaded);
  if (tier === null) return null;
  const def = SITE_MODELS[id][tier];
  const object = siteTemplates.get(`${id}:${tier}`)!.clone(true);
  object.scale.setScalar(def.scale);
  return {
    object,
    tier,
    width: 1.9 * def.scale,
    firePits: def.firePits.map(([x, y, z]) => ({ x: x * def.scale, y: y * def.scale, z: z * def.scale })),
    flameScale: 0.15 * (def.scale / 2.5)
  };
}
