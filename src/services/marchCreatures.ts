/**
 * Besondere Marschfiguren auf der Weltkarte (nur Darstellung, eigene Modelle):
 * - Dinoschwärme: drei rote Drachen (art/red_dragon/red_dragon.blend)
 * - Feuerfürst: gepanzerter Reiter auf Magmadrache, für seine Regierungszeit (art/fire_lord/fire_lord.blend)
 * - Säbelzahn-Kriegsrudel: drei gepanzerte Säbelzahntiger (Meshy-Modell mit Laufbewegung)
 * - Weihnachtsraptor mit Mütze, Schal, Lichterkette und Geschenk (art/xmas_raptor/xmas_raptor.blend)
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cloneRigged, releaseRig } from './sharedSkeleton';

interface Spot {
  x: number;
  y: number;
  z: number;
  size: number;
}

export interface MarchCreatureSpec {
  url: string;
  /** Name der Bewegung in der Datei */
  clip: string;
  /** Größe auf der Karte vor dem Zoom; HIER ANPASSEN */
  scale: number;
  shadowRadius: number;
  /** +Z ist die Marschrichtung */
  spots: Spot[];
}

export const MARCH_CREATURES = {
  red_dragon_swarm: {
    url: '/assets/models/red_dragon.glb',
    clip: 'Fly',
    scale: 0.3,
    shadowRadius: 0.55,
    // Anführer vorn, zwei Begleiter dahinter
    spots: [
      { x: 0, y: 1.6, z: 0.9, size: 1 },
      { x: -1.6, y: 1.4, z: -0.8, size: 0.84 },
      { x: 1.6, y: 1.8, z: -1.0, size: 0.84 }
    ]
  },
  sabertooth_pack: {
    url: '/assets/models/sabertooth.glb',
    clip: 'Run',
    scale: 2,
    shadowRadius: 1,
    // Leittier vorn, zwei Begleiter dahinter
    spots: [
      { x: 0, y: 0, z: 1.4, size: 1 },
      { x: -1.8, y: 0, z: -1.3, size: 0.86 },
      { x: 1.8, y: 0, z: -1.5, size: 0.86 }
    ]
  },
  xmas_raptor: {
    url: '/assets/models/xmas_raptor.glb',
    clip: 'Run',
    scale: 1.2,
    shadowRadius: 1.1,
    spots: [{ x: 0, y: 0, z: 0, size: 1 }]
  },
  fire_lord: {
    url: '/assets/models/fire_lord.glb',
    clip: 'Run',
    scale: 0.56,
    shadowRadius: 0.95,
    spots: [{ x: 0, y: 0, z: 0, size: 1 }]
  },
  // Vorläufig: der Boss-T-Rex als Marschskin des Herrschers
  ruler_march: {
    url: '/assets/models/trex_boss.glb',
    clip: 'Run',
    scale: 0.62,
    shadowRadius: 1.2,
    spots: [{ x: 0, y: 0, z: 0, size: 1 }]
  }
} satisfies Record<string, MarchCreatureSpec>;

export type MarchCreatureId = keyof typeof MARCH_CREATURES;

export function isMarchCreatureId(value: unknown): value is MarchCreatureId {
  return typeof value === 'string' && Object.hasOwn(MARCH_CREATURES, value);
}

export interface MarchCreatureTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export interface MarchCreature {
  group: THREE.Group;
  bodies: THREE.Object3D[];
  update(dt: number): void;
  release(): void;
}

const cache = new Map<MarchCreatureId, MarchCreatureTemplate>();
const loading = new Map<MarchCreatureId, Promise<MarchCreatureTemplate | null>>();

/** Liefert null, wenn die Datei fehlt oder kaputt ist; der Trupp läuft dann als Raptorenrudel. */
export function loadMarchCreature(id: MarchCreatureId): Promise<MarchCreatureTemplate | null> {
  let promise = loading.get(id);
  if (!promise) {
    promise = new GLTFLoader()
      .loadAsync(MARCH_CREATURES[id].url)
      .then((gltf) => {
        const template = { scene: gltf.scene, animations: gltf.animations };
        cache.set(id, template);
        return template;
      })
      .catch(() => null);
    loading.set(id, promise);
  }
  return promise;
}

export function getCachedMarchCreature(id: MarchCreatureId): MarchCreatureTemplate | null {
  return cache.get(id) ?? null;
}

export function buildMarchCreature(
  spec: MarchCreatureSpec,
  template: MarchCreatureTemplate,
  shadowMat: THREE.Material
): MarchCreature {
  const group = new THREE.Group();
  const shadowGeo = new THREE.CircleGeometry(spec.shadowRadius, 16);
  const clip = THREE.AnimationClip.findByName(template.animations, spec.clip);
  const mixers: THREE.AnimationMixer[] = [];

  const bodies = spec.spots.map((spot, i) => {
    const body = cloneRigged(template.scene);
    body.scale.setScalar(spec.scale * spot.size);
    body.position.set(spot.x, spot.y, spot.z);
    // Flügel und Beine ragen über die Startmaße hinaus, sonst verschwinden Figuren am Bildrand zu früh
    body.traverse((obj) => {
      obj.frustumCulled = false;
    });
    group.add(body);

    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(spot.x, 0.05, spot.z);
    shadow.scale.setScalar(spot.size);
    group.add(shadow);

    if (clip) {
      const mixer = new THREE.AnimationMixer(body);
      const action = mixer.clipAction(clip);
      action.time = (i / spec.spots.length) * clip.duration;
      action.play();
      mixers.push(mixer);
    }
    return body;
  });

  return {
    group,
    bodies,
    update(dt) {
      for (const mixer of mixers) mixer.update(dt);
    },
    release() {
      for (const mixer of mixers) {
        mixer.stopAllAction();
        mixer.uncacheRoot(mixer.getRoot());
      }
      bodies.forEach(releaseRig);
      shadowGeo.dispose(); // Modell und Schattenfarbe sind geteilt und bleiben
    }
  };
}
