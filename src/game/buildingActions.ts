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
};

export function buildingActions(b: {
  id: string;
  level: number;
  hasWorkers?: boolean;
  troopType?: string;
}): BuildingAction[] {
  const actions: BuildingAction[] = [
    { view: 'details', label: 'Details', icon: 'details' },
    { view: 'upgrade', label: b.level > 0 ? 'Aufwerten' : 'Bauen', icon: 'upgrade' },
  ];
  if (b.level <= 0) return actions;
  if (b.hasWorkers) actions.push({ view: 'workers', label: 'Bewohner', icon: 'villager' });
  if (b.troopType) actions.push({ view: 'train', label: 'Ausbilden', icon: 'power' });
  if (FUNCTIONS[b.id]) actions.push(FUNCTIONS[b.id]);
  return actions;
}
