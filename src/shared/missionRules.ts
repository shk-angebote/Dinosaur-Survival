/**
 * Einsteiger-Missionen ("Nächstes Ziel").
 *
 * Reine Rechnung ohne Speicherung: aus dem aktuellen Spielstand wird das erste noch nicht erledigte Ziel
 * der Kette ermittelt. Alte Spielstände springen so automatisch an die richtige Stelle.
 * Die Kette folgt den Freischalt-Stufen des Großen Signalfeuers (siehe BUILDING_UNLOCK_BONFIRE_LEVEL
 * in villageBuildings.js): SF 2 Werkstatt, SF 3 Heldenhöhle, SF 4 Dinoreiter/Späher/Wildnis,
 * SF 5 Schleuderer, SF 6 Allianz.
 */

export interface MissionInput {
  /** Stufe je Gebäude-Kennung (fehlt = 0). */
  buildingLevels: Record<string, number>;
  /** Alle Soldaten zusammen. */
  troopsTotal: number;
  /** Fertige plus laufende Forschungen. */
  researchStartedOrDone: number;
  /** Bisher gespielte Dino-Jagden. */
  huntsDone: number;
  /** Mitglied einer Allianz? */
  inAlliance: boolean;
}

export type MissionTarget =
  | { kind: 'building'; buildingId: string }
  | { kind: 'research' }
  | { kind: 'train'; troopType: 'slinger' | 'clubman' | 'dinorider' }
  | { kind: 'worldmap' }
  | { kind: 'alliance' };

export interface MissionDef {
  id: string;
  /** Deutscher Anzeigetext (wird im Browser übersetzt). */
  text: string;
  target: MissionTarget;
  done: (i: MissionInput) => boolean;
}

const lvl = (i: MissionInput, id: string) => Math.max(0, Math.floor(Number(i.buildingLevels?.[id]) || 0));
const built = (id: string, text: string): MissionDef => ({
  id: `build_${id}`,
  text,
  target: { kind: 'building', buildingId: id },
  done: (i) => lvl(i, id) >= 1,
});
const bonfire = (level: number): MissionDef => ({
  id: `bonfire_${level}`,
  text: `Verbessere das Große Signalfeuer auf Stufe ${level}`,
  target: { kind: 'building', buildingId: 'bonfire' },
  done: (i) => lvl(i, 'bonfire') >= level,
});

export const MISSIONS: readonly MissionDef[] = [
  { ...bonfire(1), text: 'Errichte das Große Signalfeuer' },
  built('hut', 'Baue eine Wohnhütte für mehr Bewohner'),
  built('hunter', 'Baue eine Jagdhütte für Fleisch'),
  built('lumber', 'Baue ein Holzfäller-Camp für Holz'),
  built('quarry', 'Baue einen Steinbruch für Stein'),
  bonfire(2),
  built('workshop', 'Baue die Werkstatt, um zu forschen'),
  { id: 'research_1', text: 'Starte deine erste Forschung', target: { kind: 'research' }, done: (i) => i.researchStartedOrDone >= 1 },
  bonfire(3),
  built('hero_cave', 'Baue die Heldenhöhle, um Helden zu gewinnen'),
  bonfire(4),
  built('dinorider', 'Baue das Dinoreiter-Gehege'),
  { id: 'train_10', text: 'Bilde 10 Soldaten aus', target: { kind: 'train', troopType: 'dinorider' }, done: (i) => i.troopsTotal >= 10 },
  { id: 'first_hunt', text: 'Jage deinen ersten Dino in der Wildnis', target: { kind: 'worldmap' }, done: (i) => i.huntsDone >= 1 },
  bonfire(5),
  built('slinger', 'Baue das Steinschleuderer-Lager'),
  bonfire(6),
  { id: 'join_alliance', text: 'Tritt einer Allianz bei oder gründe eine', target: { kind: 'alliance' }, done: (i) => i.inAlliance },
];

export interface CurrentMission {
  index: number;
  total: number;
  id: string;
  text: string;
  target: MissionTarget;
}

/** Erstes noch nicht erledigtes Ziel, oder null, wenn die ganze Kette geschafft ist. */
export function currentMission(input: MissionInput): CurrentMission | null {
  const idx = MISSIONS.findIndex((m) => !m.done(input));
  if (idx < 0) return null;
  const m = MISSIONS[idx];
  return { index: idx, total: MISSIONS.length, id: m.id, text: m.text, target: m.target };
}
