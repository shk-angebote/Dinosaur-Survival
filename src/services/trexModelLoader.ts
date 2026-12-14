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
 * T-Rex für die kleinen Vorschaufenster (Kampf und Karten). Er zeigt dasselbe
 * eigene Modell wie die Weltkarte, nur auf die Fenstergröße verkleinert.
 */
const PREVIEW_SIZE = 2.7;

export type NormalizedTrexTemplate = OwnDinoTemplate;

export function loadTrexModelTemplate(): Promise<NormalizedTrexTemplate | null> {
  return loadOwnDinoTemplate('tyrannosaurus');
}

export function getCachedTrexModelTemplate(): NormalizedTrexTemplate | null {
  return getCachedOwnDinoTemplate('tyrannosaurus');
}

export function createTrexModelInstance(template: NormalizedTrexTemplate): {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
} {
  const instance = createOwnDinoInstance(template);
  instance.group.scale.setScalar(PREVIEW_SIZE / OWN_DINO_MODELS.tyrannosaurus.size);
  return instance;
}

export function releaseTrexModelInstance(mixer: THREE.AnimationMixer | null): void {
  releaseOwnDinoInstance(mixer);
}
