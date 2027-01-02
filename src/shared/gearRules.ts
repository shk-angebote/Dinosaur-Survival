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
  /** + Stufe 0–100 aus Ausrüstungsteilen und Amethysten (fehlt bei Verzeichnissen aus 3c-1/3c-2, dann wird sie einmalig aus dem Bericht ergänzt). */
  plus?: number;
  /** Level 0–20 aus Dodo-Runen. */
  mastery?: number;
  /** Alt (vor 0.40.0): gemeinsame Stufe 1–100. Wird beim Laden zur + Stufe, siehe `gearStages`. */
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
/** Höchste + Stufe (Ausrüstungsteile und Amethysten). */
export const GEAR_MAX_PLUS = 100;
/** Höchstes Level (Dodo-Runen). */
export const GEAR_MAX_MASTERY = 20;
/** So viel Prozent mehr Kampfkraft bringt jede + Stufe auf den Grundwert. HIER ANPASSEN. */
export const GEAR_PLUS_PCT = 12;
/** So viel Prozent mehr Kampfkraft bringt jedes Level auf das ganze Teil (Level 11: +110 %). HIER ANPASSEN. */
export const GEAR_MASTERY_PCT = 10;

const clampInt = (v: unknown, max: number): number => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0; };

/** + Stufe und Level eines Teils. Teile aus der Zeit vor 0.40.0 behalten ihre Zahl als + Stufe und beginnen bei Level 0. */
export function gearStages(item: { plus?: unknown; mastery?: unknown; level?: unknown } | null | undefined): { plus: number; mastery: number } {
  if (!item) return { plus: 0, mastery: 0 };
  if (item.plus !== undefined) return { plus: clampInt(item.plus, GEAR_MAX_PLUS), mastery: clampInt(item.mastery, GEAR_MAX_MASTERY) };
  const old = clampInt(item.level, GEAR_MAX_PLUS);
  return { plus: old > 1 ? old : 0, mastery: 0 };
}

/** Verstärkungs-Boni: Ab dieser + Stufe ist das Teil so viel Prozent stärker. Die Werte zählen zusammen (ab +80: +72,5 %). HIER ANPASSEN. */
export const GEAR_MILESTONES: readonly { level: number; pct: number }[] = [
  { level: 20, pct: 20 },
  { level: 40, pct: 7.5 },
  { level: 60, pct: 30 },
  { level: 80, pct: 15 },
];

export interface GearPower { plus: number; mastery: number; base: number; plusPct: number; milestonePct: number; masteryPct: number; power: number }

/** Kampfkraft eines Teils und woraus sie besteht: Grundwert der Seltenheit, mal + Stufen, mal Verstärkungs-Boni, mal Level. */
export function gearPower(rarity: string, plus = 0, mastery = 0): GearPower {
  const p = clampInt(plus, GEAR_MAX_PLUS);
  const m = clampInt(mastery, GEAR_MAX_MASTERY);
  const base = GEAR_RARITY_TABLE.find((r) => r.key === rarity)?.bonus ?? 100;
  const plusPct = p * GEAR_PLUS_PCT;
  const milestonePct = GEAR_MILESTONES.reduce((sum, s) => sum + (p >= s.level ? s.pct : 0), 0);
  const masteryPct = m * GEAR_MASTERY_PCT;
  return { plus: p, mastery: m, base, plusPct, milestonePct, masteryPct, power: Math.round(base * (1 + plusPct / 100) * (1 + milestonePct / 100) * (1 + masteryPct / 100)) };
}
export const AMETHYST_SMALL_XP = 10;
export const AMETHYST_LARGE_XP = 100;
export const MAX_FODDER_PER_ACTION = 500;

/** Punkte von dieser + Stufe zur nächsten. */
export const gearEnhanceXpRequired = (plus: number): number => 10 + Math.max(0, Math.floor(plus || 0)) * 15;

/** Dodo-Runen von diesem Level zum nächsten (10 bis 200, zusammen 2.100). HIER ANPASSEN. */
export const gearMasteryDodoRequired = (mastery: number): number => (Math.max(0, Math.floor(mastery || 0)) + 1) * 10;

/** Erfahrung, die ein geopfertes Teil beim Verstärken liefert. */
export const gearFodderXp = (rarity: string, investedXp: number): number => (GEAR_RARITY_TABLE.find((r) => r.key === rarity)?.xpValue ?? 15) + Math.max(0, investedXp || 0);

/**
 * Schnellauswahl beim Aufwerten: einfache Teile zuerst, nie mythische oder solche mit Dodo-Runen darin, und nur so viele,
 * wie bis +100 gebraucht werden und der Server auf einmal annimmt.
 */
export function pickFodder(target: GearItemDTO & { investedEnhanceXp?: number }, bag: readonly (GearItemDTO & { investedEnhanceXp?: number })[]): string[] {
  const xpOf = (g: GearItemDTO & { investedEnhanceXp?: number }): number => gearFodderXp(g.rarity, Number(g.investedXp ?? g.investedEnhanceXp ?? 0));
  const candidates = bag
    .filter((g) => g && String(g.id) !== String(target.id) && g.rarity !== 'gold' && gearStages(g).mastery === 0)
    .sort((a, b) => xpOf(a) - xpOf(b));
  const { plus } = gearStages(target);
  const have = Math.max(0, Math.floor(Number(target.enhanceXp) || 0));
  const ids: string[] = [];
  let added = 0;
  for (const g of candidates) {
    if (ids.length >= MAX_FODDER_PER_ACTION || simulateEnhance(plus, have, added).plus >= GEAR_MAX_PLUS) break;
    ids.push(String(g.id));
    added += xpOf(g);
  }
  return ids;
}

/** Rechnet Aufstiege der + Stufe durch. */
export function simulateEnhance(plus: number, xp: number, addedXp: number): { plus: number; xp: number } {
  let p = plus;
  let x = Math.max(0, xp) + addedXp;
  while (p < GEAR_MAX_PLUS && x >= gearEnhanceXpRequired(p)) {
    x -= gearEnhanceXpRequired(p);
    p += 1;
  }
  return { plus: p, xp: x };
}

export interface GearReforgeRefund {
  canReforge: boolean;
  refundLarge: number;
  refundSmall: number;
  refundDodo: number;
}

export function gearReforgeRefund(plus: number, mastery: number, enhanceXp: number, investedXp: number, investedDodo: number): GearReforgeRefund {
  if (plus <= 0 && mastery <= 0 && enhanceXp <= 0) return { canReforge: false, refundLarge: 0, refundSmall: 0, refundDodo: 0 };
  let totalXp = investedXp;
  if (totalXp <= 0) {
    for (let l = 0; l < plus; l++) totalXp += gearEnhanceXpRequired(l);
    totalXp += enhanceXp;
  }
  const refundXp = Math.floor(totalXp * 0.5);
  const refundLarge = Math.floor(refundXp / 100);
  const refundSmall = Math.max(totalXp > 0 && refundLarge === 0 ? 1 : 0, Math.floor((refundXp % 100) / 10));
  const refundDodo = investedDodo > 0 ? Math.max(1, Math.floor(investedDodo * 0.5)) : 0;
  return { canReforge: true, refundLarge, refundSmall, refundDodo };
}
