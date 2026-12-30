/** Welche Knöpfe die Leiste nach dem Antippen eines Gebäudes im Dorf zeigt (14.12.2026). */
import type { HudIconName } from './hudIcons';

export interface BuildingAction {
  /** Ansicht im Gebäudefenster */
  view: string;
  label: string;
  icon: HudIconName;
}

/** Eigene Funktion eines Gebäudes, zusätzlich zu Details, Aufwerten und Bewohnern. */
const FUNCTIONS: Record<string, BuildingAction> = {
  workshop: { view: 'tree', label: 'Forschen', icon: 'research' },
  hero_cave: { view: 'summon', label: 'Beschwören', icon: 'heroes' },
  infirmary: { view: 'heal', label: 'Heilen', icon: 'heal' },
  graveyard: { view: 'revive', label: 'Wiederbeleben', icon: 'fire' },
  marketplace: { view: 'market', label: 'Ausdauer', icon: 'meat' },
  warehouse: { view: 'vault', label: 'Tresor', icon: 'bag' },
  barricade: { view: 'defense', label: 'Schutz', icon: 'shield' },
  stable: { view: 'companions', label: 'Begleiter', icon: 'paw' },
};

export function buildingActions(b: {
  id: string;
  level: number;
  hasWorkers?: boolean;
  troopType?: string;
  /** Handel im Marktplatz ist freigeschaltet (ab Allianzen). */
  canTrade?: boolean;
}): BuildingAction[] {
  const actions: BuildingAction[] = [
    { view: 'details', label: 'Details', icon: 'details' },
    { view: 'upgrade', label: b.level > 0 ? 'Aufwerten' : 'Bauen', icon: 'upgrade' },
  ];
  if (b.level <= 0) return actions;
  if (b.hasWorkers) actions.push({ view: 'workers', label: 'Bewohner', icon: 'villager' });
  if (b.troopType) actions.push({ view: 'train', label: 'Ausbilden', icon: 'power' });
  if (FUNCTIONS[b.id]) actions.push(FUNCTIONS[b.id]);
  if (b.id === 'marketplace' && b.canTrade) actions.push({ view: 'trade', label: 'Handel', icon: 'offers' });
  return actions;
}

/**
 * Höhe eines Namensschilds im Dorfbild (Punkt `sy`, 35 % darüber, 65 % darunter). Läge es zum Teil hinter der
 * Chatleiste (ab `floor`), rückt es bis an deren Oberkante hoch, höchstens um seine eigene Höhe.
 * `null` = Das Schild läge ganz dahinter, es wird nicht gezeigt.
 */
export function placeLabel(p: { sy: number; labelH: number; floor: number }): number | null {
  const covered = p.sy + p.labelH * 0.65 - p.floor;
  if (covered <= 0) return p.sy;
  return covered <= p.labelH ? p.sy - covered : null;
}

/**
 * Wo die Knopfleiste steht: mittig unter dem Namensschild des Gebäudes (Punkt `sx`/`sy` im Dorfbild,
 * das Schild liegt mit 35 % darüber und 65 % darunter). Unten ist `reserveBottom` belegt (Chat, Bauleiste).
 * `null` = Gebäude ist aus dem Bild geschoben.
 */
export function placeActionBar(p: {
  sx: number;
  sy: number;
  labelH: number;
  barW: number;
  barH: number;
  stageW: number;
  stageH: number;
  reserveBottom: number;
}): { x: number; y: number } | null {
  if (p.sx < -70 || p.sx > p.stageW + 70 || p.sy < 36 || p.sy > p.stageH + 30) return null;
  const edge = 6;
  const gap = 4;
  const x = Math.max(edge, Math.min(p.stageW - p.barW - edge, p.sx - p.barW / 2));
  const floor = p.stageH - p.reserveBottom;
  let y = p.sy + p.labelH * 0.65 + gap;
  if (y + p.barH > floor) y = Math.min(p.sy - p.labelH * 0.35 - gap - p.barH, floor - p.barH);
  return { x: Math.round(x), y: Math.round(Math.max(edge, y)) };
}

/** Liegt ein Namensschild (Mitte `sx`, 35 % über und 65 % unter `sy`) ganz oder zum Teil unter der Knopfleiste? */
export function labelUnderBar(bar: { x: number; y: number; w: number; h: number }, label: { sx: number; sy: number; w: number; h: number }): boolean {
  const top = label.sy - label.h * 0.35;
  return label.sx + label.w / 2 > bar.x && label.sx - label.w / 2 < bar.x + bar.w && top + label.h > bar.y && top < bar.y + bar.h;
}

/**
 * Welches Gebäude ein Tipp ins Dorfbild meint, wenn mehrere hintereinander liegen (vorderstes zuerst).
 * Die Barrikade reicht über die ganze Dorfbreite und gewinnt deshalb nur, wenn sonst nichts getroffen ist.
 */
export function pickTapped<T extends string>(ids: T[]): T | null {
  return ids.find((id) => id !== 'barricade') ?? ids[0] ?? null;
}
