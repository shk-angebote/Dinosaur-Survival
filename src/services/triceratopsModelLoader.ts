import * as THREE from 'three';
import {
  OWN_DINO_MODELS,
  createOwnDinoInstance,
  getCachedOwnDinoTemplate,
  loadOwnDinoTemplate,
  releaseOwnDinoInstance,
  type OwnDinoTemplate
} from './ownDinoModelLoader';

/**
 * Triceratops für die kleinen Vorschaufenster (Kampf und Karten). Er zeigt dasselbe
 * eigene Modell wie die Weltkarte, nur auf die Fenstergröße verkleinert.
 */
const PREVIEW_SIZE = 2.7;

export type NormalizedTriceratopsTemplate = OwnDinoTemplate;

export function loadTriceratopsModelTemplate(): Promise<NormalizedTriceratopsTemplate | null> {
  return loadOwnDinoTemplate('triceratops');
}

export function getCachedTriceratopsModelTemplate(): NormalizedTriceratopsTemplate | null {
  return getCachedOwnDinoTemplate('triceratops');
}

export function createTriceratopsModelInstance(template: NormalizedTriceratopsTemplate): {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
} {
  const instance = createOwnDinoInstance(template);
  instance.group.scale.setScalar(PREVIEW_SIZE / OWN_DINO_MODELS.triceratops.size);
  return instance;
}

export function releaseTriceratopsModelInstance(mixer: THREE.AnimationMixer | null): void {
  releaseOwnDinoInstance(mixer);
}
