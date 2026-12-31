/**
 * Aufbau der Forschungsbäume (Siedlung, Schlacht, Wirtschaft) und ihre Wirkungen.
 * Jede Stufe ist eine eigene Forschung ("eco_wood_3"), damit Speichern und Server unverändert bleiben.
 * Beschreibung der Werte: docs/forschung.md. Anzeigetexte: i18nResearch.ts.
 */

export type ResearchTreeId = 'settlement' | 'battle' | 'economy';

export type ResearchEffect =
  | 'meat' | 'wood' | 'stone' | 'fur' | 'gatherSpeed' | 'carry' | 'researchSpeed'
  | 'trainSpeed' | 'trainCost' | 'batch' | 'healSpeed' | 'beds' | 'march' | 'rally'
  | 'slingerPower' | 'clubmanPower' | 'riderPower' | 'heroPower' | 'lossCut' | 'marchSpeed'
  | 'buildSpeed' | 'revive' | 'dinoLoot' | 'expeditionLoot';

export interface ResearchLine {
  key: string;
  tree: ResearchTreeId;
  icon: 'meat' | 'wood' | 'stone' | 'pelt' | 'bag' | 'map' | 'research' | 'villager' | 'power' | 'heal' | 'shield' | 'alliance';
  /** Forschungen, die vor Stufe 1 nötig sind. */
  gate: string[];
  effect: ResearchEffect;
  perLevel: number;
}

export interface GreatResearch {
  key: string;
  tree: ResearchTreeId;
  icon: ResearchLine['icon'];
  gate: string[];
  effects: Partial<Record<ResearchEffect, number>>;
}

export const RESEARCH_LEVELS = 5;

export const RESEARCH_LINES: ResearchLine[] = [
  { key: 'eco_meat', tree: 'economy', icon: 'meat', gate: ['flint'], effect: 'meat', perLevel: 0.04 },
  { key: 'eco_wood', tree: 'economy', icon: 'wood', gate: ['axes'], effect: 'wood', perLevel: 0.04 },
  { key: 'eco_stone', tree: 'economy', icon: 'stone', gate: ['wedges'], effect: 'stone', perLevel: 0.04 },
  { key: 'eco_fur', tree: 'economy', icon: 'pelt', gate: ['traps'], effect: 'fur', perLevel: 0.04 },
  { key: 'eco_gather', tree: 'economy', icon: 'map', gate: ['smoking'], effect: 'gatherSpeed', perLevel: 0.05 },
  { key: 'eco_carry', tree: 'economy', icon: 'bag', gate: ['tanning'], effect: 'carry', perLevel: 0.06 },
  { key: 'eco_study', tree: 'economy', icon: 'research', gate: [], effect: 'researchSpeed', perLevel: 0.08 },
  { key: 'set_train_speed', tree: 'settlement', icon: 'power', gate: [], effect: 'trainSpeed', perLevel: 0.08 },
  { key: 'set_train_cost', tree: 'settlement', icon: 'stone', gate: [], effect: 'trainCost', perLevel: 0.04 },
  { key: 'set_batch', tree: 'settlement', icon: 'villager', gate: [], effect: 'batch', perLevel: 0.08 },
  { key: 'set_heal_speed', tree: 'settlement', icon: 'heal', gate: [], effect: 'healSpeed', perLevel: 0.08 },
  { key: 'set_beds', tree: 'settlement', icon: 'shield', gate: [], effect: 'beds', perLevel: 0.1 },
  { key: 'set_march', tree: 'settlement', icon: 'map', gate: [], effect: 'march', perLevel: 0.05 },
  // Rallye: perLevel sind zusätzliche Plätze (zusammen mit „Kriegstrommeln“ +750.000), siehe marchSize.ts
  { key: 'set_rally', tree: 'settlement', icon: 'alliance', gate: [], effect: 'rally', perLevel: 50_000 },
  { key: 'set_warband', tree: 'settlement', icon: 'map', gate: ['set_march_5'], effect: 'march', perLevel: 0.06 },
  { key: 'set_drums', tree: 'settlement', icon: 'alliance', gate: ['set_rally_5'], effect: 'rally', perLevel: 100_000 },
  { key: 'set_build', tree: 'settlement', icon: 'wood', gate: [], effect: 'buildSpeed', perLevel: 0.05 },
  { key: 'set_totem', tree: 'settlement', icon: 'heal', gate: [], effect: 'revive', perLevel: 0.1 },
  { key: 'eco_scouts', tree: 'economy', icon: 'bag', gate: [], effect: 'expeditionLoot', perLevel: 0.06 },
  { key: 'war_tracker', tree: 'battle', icon: 'meat', gate: [], effect: 'dinoLoot', perLevel: 0.05 },
  { key: 'war_slinger', tree: 'battle', icon: 'power', gate: [], effect: 'slingerPower', perLevel: 0.04 },
  { key: 'war_clubman', tree: 'battle', icon: 'power', gate: [], effect: 'clubmanPower', perLevel: 0.04 },
  { key: 'war_rider', tree: 'battle', icon: 'power', gate: [], effect: 'riderPower', perLevel: 0.04 },
  { key: 'war_heroes', tree: 'battle', icon: 'villager', gate: [], effect: 'heroPower', perLevel: 0.05 },
  { key: 'war_losses', tree: 'battle', icon: 'shield', gate: [], effect: 'lossCut', perLevel: 0.04 },
  { key: 'war_march', tree: 'battle', icon: 'map', gate: [], effect: 'marchSpeed', perLevel: 0.06 },
];

export const RESEARCH_GREAT: GreatResearch[] = [
  {
    key: 'eco_harvest',
    tree: 'economy',
    icon: 'meat',
    gate: ['eco_meat_5', 'eco_wood_5', 'eco_stone_5', 'eco_fur_5'],
    effects: { meat: 0.2, wood: 0.2, stone: 0.2, fur: 0.2 },
  },
  {
    key: 'eco_caravan',
    tree: 'economy',
    icon: 'bag',
    gate: ['eco_gather_5', 'eco_carry_5'],
    effects: { gatherSpeed: 0.25, carry: 0.25 },
  },
  { key: 'set_host', tree: 'settlement', icon: 'map', gate: ['set_march_5', 'set_rally_5'], effects: { march: 0.25 } },
  { key: 'set_springs', tree: 'settlement', icon: 'heal', gate: ['set_heal_speed_5', 'set_beds_5'], effects: { healSpeed: 0.25, beds: 0.25 } },
  { key: 'war_alpha', tree: 'battle', icon: 'power', gate: ['war_slinger_5', 'war_clubman_5', 'war_rider_5'], effects: { slingerPower: 0.15, clubmanPower: 0.15, riderPower: 0.15 } },
  { key: 'war_veterans', tree: 'battle', icon: 'shield', gate: ['war_heroes_5', 'war_losses_5'], effects: { lossCut: 0.1, heroPower: 0.15 } },
];

/** Die sieben ursprünglichen Forschungen; sie liegen im Wirtschaftsbaum. */
export const BASE_RESEARCH_IDS = ['smoking', 'tanning', 'flint', 'axes', 'wedges', 'traps', 'nets'];

export function researchTreeOf(id: string): ResearchTreeId | null {
  if (BASE_RESEARCH_IDS.includes(id)) return 'economy';
  const line = RESEARCH_LINES.find((l) => id.startsWith(`${l.key}_`));
  return line?.tree ?? RESEARCH_GREAT.find((g) => g.key === id)?.tree ?? null;
}

/** Erreichte Stufe einer Stufenforschung. */
export function researchLevel(hasTech: (id: string) => boolean, key: string): number {
  let level = 0;
  while (level < RESEARCH_LEVELS && hasTech(`${key}_${level + 1}`)) level++;
  return level;
}

/** Summe aller Boni aus den Forschungsbäumen als Anteil (0.12 = +12 %). */
export function researchBonus(hasTech: (id: string) => boolean): Record<ResearchEffect, number> {
  const out: Record<ResearchEffect, number> = {
    meat: 0, wood: 0, stone: 0, fur: 0, gatherSpeed: 0, carry: 0, researchSpeed: 0,
    trainSpeed: 0, trainCost: 0, batch: 0, healSpeed: 0, beds: 0, march: 0, rally: 0,
    slingerPower: 0, clubmanPower: 0, riderPower: 0, heroPower: 0, lossCut: 0, marchSpeed: 0,
    buildSpeed: 0, revive: 0, dinoLoot: 0, expeditionLoot: 0,
  };
  for (const line of RESEARCH_LINES) out[line.effect] += line.perLevel * researchLevel(hasTech, line.key);
  for (const great of RESEARCH_GREAT) {
    if (!hasTech(great.key)) continue;
    for (const [effect, value] of Object.entries(great.effects)) out[effect as ResearchEffect] += value;
  }
  // Rundungsreste der Gleitkommarechnung entfernen
  for (const effect of Object.keys(out) as ResearchEffect[]) out[effect] = Math.round(out[effect] * 1000) / 1000;
  return out;
}

/** Faktoren aus dem Schlachtbaum: Kraft je Truppenart und für Helden (1.2 = +20 %). */
export function combatFactors(completed: readonly string[] = []) {
  const b = researchBonus((id) => completed.includes(id));
  return { slinger: 1 + b.slingerPower, clubman: 1 + b.clubmanPower, dinorider: 1 + b.riderPower, hero: 1 + b.heroPower };
}

/** Anteil der Verluste, der nach der Forschung übrig bleibt (0.7 = 30 % weniger). */
export function lossFactor(completed: readonly string[] = []): number {
  return Math.round((1 - researchBonus((id) => completed.includes(id)).lossCut) * 1000) / 1000;
}
