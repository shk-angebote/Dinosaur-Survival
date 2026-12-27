/**
 * Dinonester: einnehmbar wie der Vulkan (allein oder Rally), aber ohne Besetzungszeit und ohne Boni. Reine Funktionen.
 */
import type { NestDTO } from '../shared/apiTypes.ts';
import { NEST_SPOTS } from '../shared/nestSpots.ts';
import { garrisonPowerOf, garrisonTroopsOf, type VolcanoContribution } from '../shared/volcanoGarrison.ts';
import { volcanoGuardianPower } from '../shared/volcanoGuardians.ts';
import type { Reservation } from './economyGather.ts';
import { assaultVolcano, refillVolcano, type AssaultOptions } from './volcanoAssault.ts';

/** Stärke der Wächter. VOLCANO_EASY=true ist nur zum Testen und wirkt nicht im Live-Betrieb. */
export const currentGuardianPower = (place: 'nest' | 'volcano'): number =>
  volcanoGuardianPower(place, process.env.NODE_ENV !== 'production' && process.env.VOLCANO_EASY === 'true');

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
  const power = currentGuardianPower('nest');
  for (const s of NEST_SPOTS) {
    out[s.id] = { ...guardians(power), updatedAt: 0, ...saved?.[s.id], id: s.id, name: s.name, x: s.x, y: s.y };
    // Ohne Besatzung gilt die heutige Stärke, in alten Spielständen stehen dort 250
    if (!out[s.id].holderUid) out[s.id].garrisonPower = power;
  }
  return out;
}

/** Neue oder beendete Schlacht: die Wächter übernehmen, alle Truppen gehen heim. */
export function resetNests(nests: Nests, nowMs: number): void {
  for (const n of Object.values(nests)) Object.assign(n, guardians(currentGuardianPower('nest')), { updatedAt: nowMs });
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
