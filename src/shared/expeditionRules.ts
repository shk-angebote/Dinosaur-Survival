/**
 * Expeditions-Regeln (M5 Etappe 2a). Einzige Quelle für Browser und Server.
 * Reine Funktionen: Zufall wird als Funktion übergeben, damit Tests deterministisch sind.
 */
import { ASH_ITEM, expeditionAsh } from './volcanicAsh.ts';
import type { ResourceKey } from './apiTypes.ts';

export interface ExpeditionRule {
  id: string;
  reqScoutLevel: number;
  scoutsNeeded: number;
  /** Grunddauer in Sekunden. */
  duration: number;
  baseRisk: number;
  speciesIds: string[];
  loot: Record<ResourceKey, [number, number]>;
}

export const EXPEDITION_RULES: Record<string, ExpeditionRule> = {
  amber_river: {
    id: 'amber_river', reqScoutLevel: 1, scoutsNeeded: 1, duration: 90, baseRisk: 0.12,
    speciesIds: ['compsognathus', 'velociraptor'],
    loot: { meat: [18, 30], wood: [45, 75], stone: [25, 45], fur: [8, 16] },
  },
  raptor_nest: {
    id: 'raptor_nest', reqScoutLevel: 2, scoutsNeeded: 2, duration: 360, baseRisk: 0.26,
    speciesIds: ['velociraptor', 'dilophosaurus'],
    loot: { meat: [75, 115], wood: [30, 55], stone: [25, 45], fur: [45, 72] },
  },
  mammoth_grave: {
    id: 'mammoth_grave', reqScoutLevel: 3, scoutsNeeded: 3, duration: 1500, baseRisk: 0.4,
    speciesIds: ['stegosaurus', 'triceratops'],
    loot: { meat: [140, 210], wood: [80, 130], stone: [110, 175], fur: [120, 185] },
  },
  obsidian_crater: {
    id: 'obsidian_crater', reqScoutLevel: 4, scoutsNeeded: 4, duration: 5400, baseRisk: 0.52,
    speciesIds: ['ankylosaurus', 'spinosaurus', 'tyrannosaurus'],
    loot: { meat: [210, 310], wood: [240, 360], stone: [290, 440], fur: [180, 270] },
  },
};

/** Obergrenzen für Boni, die der Browser meldet (Helden, Vulkan). */
export const MAX_HERO_MARCH_BONUS = 0.5;
export const MAX_VOLCANO_MARCH_BONUS = 0.5;

export function getMaxExpeditions(scoutLevel: number): number {
  if (scoutLevel <= 0) return 0;
  if (scoutLevel <= 2) return 1;
  if (scoutLevel <= 5) return 2;
  return 3;
}

/** Dauer in Sekunden. Boni als Bruchteil (0.06 = 6 %). */
export function calcExpeditionDuration(
  def: ExpeditionRule,
  o: { trackers: number; heroMarch: number; volcanoSpeed: number; vipMarchPct: number; hasNets: boolean }
): number {
  let dur = def.duration / (1 + o.trackers * 0.06 + o.heroMarch + o.volcanoSpeed + o.vipMarchPct / 100);
  if (o.hasNets) dur *= 0.8;
  return Math.max(15, Math.round(dur));
}

/** Schwierigkeit der Expeditionen (13.12.2026: dreifaches Risiko). */
export const EXPEDITION_RISK_MULTIPLIER = 3;

/** Erwartete Zahl verletzter Späher; über 1 heißt: einer sicher, mit dem Rest ein weiterer. */
export function calcExpeditionRisk(def: ExpeditionRule, hasNets: boolean): number {
  let risk = def.baseRisk;
  if (hasNets) risk *= 0.5;
  return Math.max(0.03, risk) * EXPEDITION_RISK_MULTIPLIER;
}

/** Erholung verletzter Späher (13.12.2026: 10 Minuten statt 90 Sekunden). */
export const EXPEDITION_RECOVERY_MS = 10 * 60_000;

export function rollExpeditionInjured(def: ExpeditionRule, hasNets: boolean, rnd: () => number): number {
  const risk = calcExpeditionRisk(def, hasNets);
  const sure = Math.floor(risk);
  return Math.min(def.scoutsNeeded, sure + (rnd() < risk - sure ? 1 : 0));
}

export interface ExpeditionOutcome {
  loot: Record<ResourceKey, number>;
  injured: number;
  /** Zusatzbeute als Gegenstände (ohne Heldenerfahrung). */
  items: Record<string, number>;
  heroXp: number;
  speciesId: string | null;
}

export function rollExpeditionOutcome(def: ExpeditionRule, hasNets: boolean, rnd: () => number, lootBonus = 0): ExpeditionOutcome {
  const loot = {} as Record<ResourceKey, number>;
  for (const key of ['meat', 'wood', 'stone', 'fur'] as ResourceKey[]) {
    const [min, max] = def.loot[key];
    loot[key] = Math.round(Math.round(min + rnd() * (max - min)) * (1 + lootBonus));
  }
  const injured = rollExpeditionInjured(def, hasNets, rnd);
  const bones = Math.max(1, def.reqScoutLevel);
  const items: Record<string, number> = {
    bones,
    gearChest: def.reqScoutLevel >= 3 ? 2 : 1,
    pvePaint: 2 + def.reqScoutLevel,
  };
  if (def.reqScoutLevel >= 2) items.pvpPaint = def.reqScoutLevel;
  if (def.reqScoutLevel >= 3) items.goldenBones = 1;
  const speciesId = def.speciesIds.length > 0 ? def.speciesIds[Math.floor(rnd() * def.speciesIds.length)] : null;
  const ash = expeditionAsh(def.id, rnd);
  if (ash > 0) items[ASH_ITEM] = ash;
  return { loot, injured, items, heroXp: 80 * bones, speciesId };
}
