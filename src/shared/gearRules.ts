/**
 * Ausrüstungs-Regeln (M5 Teil 3c-1): Seltenheiten, Namen, Würfeln einer Kiste, Zerlege-Wert.
 * Reine Funktionen. Die Quelle der Zahlen war gameRuntime.js (GEAR_RARITIES, GEAR_NAMES, rollRandomGearItem).
 */

export type GearRole = 'melee' | 'tank' | 'ranged';
export type GearSlot = 'waffe' | 'ruestung' | 'helm' | 'amulett';
export type GearRarity = 'grey' | 'green' | 'blue' | 'purple' | 'gold';

export const GEAR_ROLES: readonly GearRole[] = ['melee', 'tank', 'ranged'];
export const GEAR_SLOT_KEYS: readonly GearSlot[] = ['waffe', 'ruestung', 'helm', 'amulett'];
export const GEAR_CHEST_UNLOCK_BONFIRE_LEVEL = 10;
export const MAX_CHESTS_PER_OPEN = 10;
export const MAX_GEAR_ITEMS = 500;

export const GEAR_RARITY_TABLE: readonly { key: GearRarity; label: string; weight: number; bonus: number; xpValue: number }[] = [
  { key: 'grey', label: 'Gewöhnlich', weight: 45, bonus: 100, xpValue: 15 },
  { key: 'green', label: 'Ungewöhnlich', weight: 30, bonus: 220, xpValue: 35 },
  { key: 'blue', label: 'Selten', weight: 15, bonus: 420, xpValue: 70 },
  { key: 'purple', label: 'Episch', weight: 8, bonus: 750, xpValue: 140 },
  { key: 'gold', label: 'Mythisch', weight: 2, bonus: 1300, xpValue: 280 },
];

export const GEAR_NAMES: Record<GearRole, Record<GearSlot, string>> = {
  melee: { waffe: 'Obsidian-Keule', ruestung: 'Knochenwams', helm: 'Schädelhaube', amulett: 'Reißzahn-Kette' },
  tank: { waffe: 'Hornstoß-Lanze', ruestung: 'Schildkrötenpanzer', helm: 'Triceratops-Krone', amulett: 'Felsbrocken-Totem' },
  ranged: { waffe: 'Binden-Schleuder', ruestung: 'Flugsaurier-Haut', helm: 'Späher-Kapuze', amulett: 'Bernstein-Linse' },
};

export interface GearItemDTO {
  id: string;
  slot: GearSlot;
  role: GearRole;
  rarity: GearRarity;
  name: string;
}

export const gearDismantleXp = (rarity: string): number => GEAR_RARITY_TABLE.find((r) => r.key === rarity)?.xpValue ?? 0;
export const isGearRarity = (v: unknown): v is GearRarity => GEAR_RARITY_TABLE.some((r) => r.key === v);
export const isGearRole = (v: unknown): v is GearRole => GEAR_ROLES.includes(v as GearRole);
export const isGearSlot = (v: unknown): v is GearSlot => GEAR_SLOT_KEYS.includes(v as GearSlot);

export function gearName(role: GearRole, slot: GearSlot, rarity: GearRarity): string {
  const label = GEAR_RARITY_TABLE.find((r) => r.key === rarity)?.label ?? '';
  return `${GEAR_NAMES[role][slot]} (${label})`;
}

/** Würfelt einen Gegenstand. `rnd` liefert Zahlen in [0,1). */
export function rollGearItem(id: string, rnd: () => number): GearItemDTO {
  const role = GEAR_ROLES[Math.floor(rnd() * GEAR_ROLES.length)];
  const slot = GEAR_SLOT_KEYS[Math.floor(rnd() * GEAR_SLOT_KEYS.length)];
  const roll = rnd() * 100;
  let acc = 0;
  let picked = GEAR_RARITY_TABLE[0];
  for (const r of GEAR_RARITY_TABLE) {
    acc += r.weight;
    if (roll <= acc) {
      picked = r;
      break;
    }
  }
  return { id, slot, role, rarity: picked.key, name: gearName(role, slot, picked.key) };
}
