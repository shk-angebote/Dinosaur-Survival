/**
 * Sammel-Regeln (Aufgabe 10, Etappe D). Reine Funktionen, Zufall wird übergeben.
 * Die Zahlen sind 1:1 die bisherigen aus dem Browser (worldHuntAndCombat.js: computeGatherCarryCapacity, calcWorldGatherDurationSec, Zusatzbeute).
 */
import { skillResourceBonus } from './heroSkills.ts';
import { researchBonus } from './researchTree.ts';
import { TROOP_TYPES, type TroopType } from './troopRules.ts';

export const MIN_GATHER_TRAVEL_SEC = 20;
export const MAX_GATHER_TRAVEL_SEC = 3600;
export const MAX_GATHER_HEROES = 3;

/** Wie viel ein Trupp tragen kann (Helden 55, Schleuderer 8, Keulenschwinger 11, Dinoreiter 18; mindestens 60 oder der Vorrat der Stelle, wenn der kleiner ist). */
export function gatherCarryCapacity(nodeCapacity: number, heroCount: number, troops: Partial<Record<TroopType, number>>, completedTechs: string[] = []): number {
  const s = troops.slinger || 0;
  const c = troops.clubman || 0;
  const d = troops.dinorider || 0;
  const carryBonus = researchBonus((t) => completedTechs.includes(t)).carry;
  const squadCarry = Math.round((heroCount * 55 + s * 8 + c * 11 + d * 18) * (1 + carryBonus));
  if (heroCount === 0 && s + c + d === 0) return nodeCapacity;
  return Math.max(Math.min(nodeCapacity, 60), squadCarry);
}

/** Sammelgeschwindigkeit: Grundwert + VIP + Forschung je Rohstoff + Helden + Soldaten, darauf die Fähigkeiten der Helden (0.12 = +12 %). */
export function gatherSpeedMult(resource: string, heroCount: number, soldiers: number, vipResProdPct: number, completedTechs: string[], skillBonus = 0): number {
  const has = (t: string) => completedTechs.includes(t);
  let mult = 1 + (vipResProdPct || 0) / 100;
  if (resource === 'wood' && has('axes')) mult += 0.25;
  if (resource === 'stone' && has('wedges')) mult += 0.25;
  if ((resource === 'meat' || resource === 'fur') && has('flint')) mult += 0.3;
  mult += researchBonus(has).gatherSpeed;
  mult += heroCount * 0.1;
  mult += Math.min(0.65, soldiers * 0.015);
  return mult * (1 + skillBonus);
}

/** Sammelzeit in Sekunden für `amount` aus einer Stelle mit Vorrat-Höchstwert `nodeCapacity`. */
export function gatherDurationSec(nodeCapacity: number, baseGatherSec: number, amount: number, speedMult: number): number {
  const cap = Math.max(1, nodeCapacity || 60);
  const ratio = Math.max(0.15, amount / cap);
  return Math.max(10, Math.round((baseGatherSec * ratio) / speedMult));
}

/** Zuschlag in Prozent, wenn alle Soldaten im Trupp mindestens die Stufe der Stelle haben (Stufe 1: 11 %, Stufe 8: 32 %). */
export const gatherTierBonusPct = (nodeLevel: number): number => 8 + Math.max(1, Math.min(8, Math.floor(nodeLevel) || 1)) * 3;

type Tiers = Partial<Record<TroopType, Record<number, number>>>;

/**
 * Zuschlag für Soldaten, deren Stufe zur Stelle passt (0.2 = 20 % mehr), anteilig zum Trupp.
 * Losgeschickt wird nach Art, nicht nach Stufe: Es zählt, wie viele Soldaten dieser Art der Spieler ab dieser Stufe hat.
 */
export function gatherTierBonus(nodeLevel: number, troops: Partial<Record<TroopType, number>>, tiers: Tiers | undefined): number {
  let sent = 0;
  let fit = 0;
  for (const t of TROOP_TYPES) {
    const n = Math.max(0, Number(troops[t]) || 0);
    sent += n;
    let all = 0;
    let high = 0;
    for (const [tier, count] of Object.entries(tiers?.[t] ?? {})) {
      const c = Math.max(0, Number(count) || 0);
      all += c;
      if (Number(tier) >= nodeLevel) high += c;
    }
    if (all > 0) fit += (n * high) / all;
  }
  return sent > 0 ? (gatherTierBonusPct(nodeLevel) / 100) * (fit / sent) : 0;
}

/** Der ganze Zuschlag auf die Beute einer Sammelstelle: Helden-Fähigkeiten und passende Soldatenstufe. Die Stelle verliert dadurch nicht mehr. */
export const gatherYieldBonus = (
  node: { resource: string; level: number }, heroIds: readonly string[], troops: Partial<Record<TroopType, number>>,
  heroes: Parameters<typeof skillResourceBonus>[1], tiers: Tiers | undefined
): number => skillResourceBonus(heroIds, heroes, 'gather', node.resource) + gatherTierBonus(node.level, troops, tiers);

/** Zusatzbeute einer Sammelfahrt: 45 % Knochen, ab Stufe 5 mit 18 % ein Goldener Knochen, Helden-Erfahrung Stufe × 15. */
export function rollGatherBonus(nodeLevel: number, rand: () => number): { items: Record<string, number>; xp: number } {
  const items: Record<string, number> = {};
  if (rand() < 0.45) items.bones = 1;
  if (nodeLevel >= 5 && rand() < 0.18) items.goldenBones = 1;
  return { items, xp: nodeLevel * 15 };
}
