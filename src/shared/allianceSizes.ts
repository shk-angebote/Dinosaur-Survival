/** Größe der Allianz-Gebietsfelder (Kacheln pro Kante). Einzige Quelle für Server, Karte und Anzeige. */
export type AllianceStructureKind = 'hq' | 'hq2' | 'totem';

export const ALLIANCE_TOTEM_FIELD_SIZE = 25;
export const ALLIANCE_HQ_FIELD_SIZE = 35;

export function allianceFieldSize(kind: AllianceStructureKind): number {
  return kind === 'totem' ? ALLIANCE_TOTEM_FIELD_SIZE : ALLIANCE_HQ_FIELD_SIZE;
}

/** Wie weit das Feld vom Mittelpunkt aus reicht. */
export function allianceFieldHalf(kind: AllianceStructureKind): number {
  return (allianceFieldSize(kind) - 1) / 2;
}
