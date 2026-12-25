/**
 * Dinonester: einnehmbar wie der Vulkan (allein oder Rally), aber ohne Besetzungszeit und ohne Boni. Reine Funktionen.
 */
import type { NestDTO } from '../shared/apiTypes.ts';
import { NEST_SPOTS } from '../shared/nestSpots.ts';
import { garrisonPowerOf, garrisonTroopsOf, type VolcanoContribution } from '../shared/volcanoGarrison.ts';
import type { Reservation } from './economyGather.ts';
import { assaultVolcano, refillVolcano, type AssaultOptions } from './volcanoAssault.ts';

export const NEST_GUARDIAN_POWER = 250;

export type Nests = Record<string, NestDTO>;

/** Leere Befestigung mit Wächtern dieser Stärke. */
export const guardians = (power: number) => ({
  holderUid: null,
  holderTribeName: null,
  holderSide: null,
  holderSince: null,
  contributions: [] as VolcanoContribution[],
  garrisonPower: power,
  garrisonCapacity: 0,
  garrisonTroops: { slinger: 0, clubman: 0, dinorider: 0 },
});

export function createNests(saved?: Partial<Nests>): Nests {
  const out: Nests = {};
  for (const s of NEST_SPOTS) out[s.id] = { ...guardians(NEST_GUARDIAN_POWER), updatedAt: 0, ...saved?.[s.id], id: s.id, name: s.name, x: s.x, y: s.y };
  return out;
}

/** Neue oder beendete Schlacht: die Wächter übernehmen, alle Truppen gehen heim. */
export function resetNests(nests: Nests, nowMs: number): void {
  for (const n of Object.values(nests)) Object.assign(n, guardians(NEST_GUARDIAN_POWER), { updatedAt: nowMs });
}

export function applyNest(n: NestDTO, list: VolcanoContribution[]): void {
  n.contributions = list;
  n.garrisonTroops = garrisonTroopsOf(list);
  n.garrisonPower = Math.max(80, garrisonPowerOf(list, n.holderUid, null));
}

export const assaultNest = (n: NestDTO, attackers: VolcanoContribution[], o: AssaultOptions) =>
  assaultVolcano(n, attackers, o, { apply: applyNest, capture: (nest, side) => { nest.holderSide = side.key; } });

export const refillNest = (n: NestDTO, arrivals: VolcanoContribution[]) => refillVolcano(n, arrivals, applyNest);

export function nestReservation(nests: Nests, uid: string): Reservation {
  const troops = { slinger: 0, clubman: 0, dinorider: 0 };
  const heroIds: string[] = [];
  for (const n of Object.values(nests)) {
    const own = n.contributions.find((c) => c.uid === uid);
    if (!own) continue;
    heroIds.push(...own.heroIds);
    troops.slinger += own.troops.slinger;
    troops.clubman += own.troops.clubman;
    troops.dinorider += own.troops.dinorider;
  }
  return { heroIds, troops };
}
