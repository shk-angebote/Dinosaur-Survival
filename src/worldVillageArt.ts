/**
 * Standard-Siedlung auf der Weltkarte: das gemalte Dorf, darüber bewegte Flammen und Rauch (wie beim Dinonest).
 * Nur Darstellung. Alle Punkte sind Bildpunkte der Vorlage (1500 x 1500).
 */
import type { PaintedEffects } from './paintedEffects';
import type { PaintedArtSpec } from './worldNestArt';

export const VILLAGE_ART_URL = '/assets/images/settlement_default.webp';

export const VILLAGE_EFFECTS: PaintedEffects = {
  // dritter Wert: Größe der Flamme (1 = Fackel)
  flames: [
    [858, 562, 1.1], [708, 298, 0.7], [815, 574, 0.55], [940, 531, 0.55], [703, 852, 0.55],
    [932, 978, 0.7], [781, 1126, 0.75], [810, 1078, 0.45], [667, 1090, 0.45]
  ],
  smoke: [[712, 262], [1148, 540], [1288, 712]],
  glows: [[858, 550], [708, 295], [932, 970], [781, 1120], [703, 850]],
  flows: []
};

/** Breite des Dorfs in Einheiten der Siedlung (die 3D-Siedlung davor war etwa 3 breit); HIER ANPASSEN */
export const VILLAGE_ART_WIDTH = 5.4;

export const VILLAGE_ART_SPEC: PaintedArtSpec = {
  imageSize: 1500,
  // Mitte der Insel
  anchorX: 750,
  anchorY: 1000,
  unit: VILLAGE_ART_WIDTH / 1400,
  lift: 1.6,
  effects: VILLAGE_EFFECTS
};
