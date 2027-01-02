/**
 * Ausrüstungs-Verzeichnis im Server-Buch (M5 Teil 3c-1). Reine Funktionen.
 * Der Server kennt jeden Gegenstand (Tasche und angelegt) mit seinen festen Eigenschaften.
 * Verstärkung und Anlegen bleiben bis 3c-2/3c-3 im Browser.
 */
import { GEAR_RARITY_TABLE, MAX_GEAR_ITEMS, gearName, gearStages, isGearRarity, isGearRole, isGearSlot, type GearItemDTO } from '../shared/gearRules.ts';

export type GearRegistry = Record<string, GearItemDTO>;

export function sanitizeGearItem(raw: unknown): GearItemDTO | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r) return null;
  const id = typeof r.id === 'string' ? r.id.slice(0, 64) : '';
  if (!id || !isGearSlot(r.slot) || !isGearRole(r.role) || !isGearRarity(r.rarity)) return null;
  const out: GearItemDTO = { id, slot: r.slot, role: r.role, rarity: r.rarity, name: gearName(r.role, r.slot, r.rarity) };
  const num = (v: unknown, max: number) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0; };
  // Alte Bücher kennen nur `level` (1–100): gearStages macht daraus einmalig die + Stufe.
  if (r.plus !== undefined || r.level !== undefined) {
    Object.assign(out, gearStages(r));
    out.enhanceXp = num(r.enhanceXp, 1_000_000);
    out.investedXp = num(r.investedXp ?? r.investedEnhanceXp, 100_000_000);
    out.investedDodo = num(r.investedDodo ?? r.investedDodoEssence, 1_000_000);
  }
  return out;
}

export function sanitizeGearRegistry(raw: unknown): GearRegistry {
  const out: GearRegistry = {};
  const src = raw && typeof raw === 'object' ? Object.values(raw as Record<string, unknown>) : [];
  for (const v of src) {
    const it = sanitizeGearItem(v);
    if (it && !out[it.id] && Object.keys(out).length < MAX_GEAR_ITEMS) out[it.id] = it;
  }
  return out;
}

/** Bericht des Browsers: alle Gegenstände aus Tasche und von Helden angelegt. Nur für die einmalige Übernahme. */
export function extractGearReport(blob: unknown): GearRegistry | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : null;
  if (!o || !Array.isArray(o.equipmentBag)) return undefined;
  const list: unknown[] = [...(o.equipmentBag as unknown[])];
  const heroes = o.heroes && typeof o.heroes === 'object' ? Object.values(o.heroes as Record<string, unknown>) : [];
  for (const h of heroes) {
    const eq = h && typeof h === 'object' ? (h as Record<string, unknown>).equipped : null;
    if (eq && typeof eq === 'object') list.push(...Object.values(eq as Record<string, unknown>));
  }
  const reg: Record<string, unknown> = {};
  list.forEach((it, i) => { reg[String(i)] = it; });
  return sanitizeGearRegistry(reg);
}

/** Ergänzt fehlende Stufen: aus dem Bericht (einmalig) oder mit Startwerten. */
export function adoptGearStats(reg: GearRegistry, report: GearRegistry | undefined): void {
  for (const it of Object.values(reg)) {
    if (it.plus !== undefined) continue;
    const rep = report?.[it.id];
    it.plus = rep?.plus ?? 0;
    it.mastery = rep?.mastery ?? 0;
    it.enhanceXp = rep?.enhanceXp ?? 0;
    it.investedXp = rep?.investedXp ?? 0;
    it.investedDodo = rep?.investedDodo ?? 0;
  }
}

export const rarityXp = (rarity: string): number => GEAR_RARITY_TABLE.find((r) => r.key === rarity)?.xpValue ?? 0;
