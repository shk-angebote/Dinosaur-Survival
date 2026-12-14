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
 * Spinosaurus für die kleinen Vorschaufenster (Kampf und Karten). Er zeigt dasselbe
 * eigene Modell wie die Weltkarte, nur auf die Fenstergröße verkleinert.
 */
const PREVIEW_SIZE = 2.7;

export type NormalizedSpinosaurusTemplate = OwnDinoTemplate;

export function loadSpinosaurusModelTemplate(): Promise<NormalizedSpinosaurusTemplate | null> {
  return loadOwnDinoTemplate('spinosaurus');
}

export function getCachedSpinosaurusModelTemplate(): NormalizedSpinosaurusTemplate | null {
  return getCachedOwnDinoTemplate('spinosaurus');
}

export function createSpinosaurusModelInstance(template: NormalizedSpinosaurusTemplate): {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
} {
  const instance = createOwnDinoInstance(template);
  instance.group.scale.setScalar(PREVIEW_SIZE / OWN_DINO_MODELS.spinosaurus.size);
  return instance;
}

export function releaseSpinosaurusModelInstance(mixer: THREE.AnimationMixer | null): void {
  releaseOwnDinoInstance(mixer);
}
