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
/** So viele Kisten öffnet ein Befehl höchstens. */
export const MAX_CHESTS_PER_OPEN = 100;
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
  /** Stufe 1–100 (fehlt bei Verzeichnissen aus 3c-1/3c-2, dann wird sie einmalig aus dem Bericht ergänzt). */
  level?: number;
  enhanceXp?: number;
  investedXp?: number;
  investedDodo?: number;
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

// ---------------------------------------------------------------------------
// Verstärken, Meisterschaft, Neu-Schmieden (M5 Teil 3c-3)
// ---------------------------------------------------------------------------
export const GEAR_MAX_LEVEL = 100;

/** Meilensteine: Ab dieser Stufe ist das Teil so viel Prozent stärker. Die Werte zählen zusammen (ab Stufe 80: +72,5 %). HIER ANPASSEN. */
export const GEAR_MILESTONES: readonly { level: number; pct: number }[] = [
  { level: 20, pct: 20 },
  { level: 40, pct: 7.5 },
  { level: 60, pct: 30 },
  { level: 80, pct: 15 },
];

/** Kampfkraft eines Teils und woraus sie besteht: Grundwert der Seltenheit, +12 % je Stufe, dazu die Meilensteine. */
export function gearPower(rarity: string, level?: number): { level: number; base: number; levelPct: number; milestonePct: number; power: number } {
  const lv = Math.max(1, Math.min(GEAR_MAX_LEVEL, Math.floor(level ?? 1)));
  const base = GEAR_RARITY_TABLE.find((r) => r.key === rarity)?.bonus ?? 100;
  const levelPct = (lv - 1) * 12;
  const milestonePct = GEAR_MILESTONES.reduce((sum, m) => sum + (lv >= m.level ? m.pct : 0), 0);
  return { level: lv, base, levelPct, milestonePct, power: Math.round(base * (1 + levelPct / 100) * (1 + milestonePct / 100)) };
}
export const AMETHYST_SMALL_XP = 10;
export const AMETHYST_LARGE_XP = 100;
export const MAX_FODDER_PER_ACTION = 60;

export const gearEnhanceXpRequired = (itemLevel: number): number => 10 + Math.max(0, Math.floor(itemLevel || 1) - 1) * 15;

export function gearMasteryGoldRequired(itemLevel: number): number {
  const lv = Math.max(1, Math.floor(itemLevel || 1));
  if (lv < 10) return 1;
  if (lv < 25) return 2;
  if (lv < 50) return 3;
  if (lv < 75) return 4;
  return 5;
}

export const gearMasteryDodoRequired = (itemLevel: number): number => Math.max(1, Math.ceil(Math.max(1, Math.floor(itemLevel || 1)) / 5)) * 10;

/** Erfahrung, die ein geopfertes Teil beim Verstärken liefert. */
export const gearFodderXp = (rarity: string, investedXp: number): number => (GEAR_RARITY_TABLE.find((r) => r.key === rarity)?.xpValue ?? 15) + Math.max(0, investedXp || 0);

/** Rechnet Stufenaufstiege durch. */
export function simulateEnhance(level: number, xp: number, addedXp: number): { level: number; xp: number } {
  let lv = level;
  let x = Math.max(0, xp) + addedXp;
  while (lv < GEAR_MAX_LEVEL && x >= gearEnhanceXpRequired(lv)) {
    x -= gearEnhanceXpRequired(lv);
    lv += 1;
  }
  return { level: lv, xp: x };
}

export interface GearReforgeRefund {
  canReforge: boolean;
  refundLarge: number;
  refundSmall: number;
  refundDodo: number;
}

export function gearReforgeRefund(level: number, enhanceXp: number, investedXp: number, investedDodo: number): GearReforgeRefund {
  if (level <= 1 && enhanceXp <= 0) return { canReforge: false, refundLarge: 0, refundSmall: 0, refundDodo: 0 };
  let totalXp = investedXp;
  if (totalXp <= 0) {
    for (let l = 1; l < level; l++) totalXp += gearEnhanceXpRequired(l);
    totalXp += enhanceXp;
  }
  const refundXp = Math.floor(totalXp * 0.5);
  const refundLarge = Math.floor(refundXp / 100);
  const refundSmall = Math.max(totalXp > 0 && refundLarge === 0 ? 1 : 0, Math.floor((refundXp % 100) / 10));
  const refundDodo = investedDodo > 0 ? Math.max(1, Math.floor(investedDodo * 0.5)) : 0;
  return { canReforge: true, refundLarge, refundSmall, refundDodo };
}
