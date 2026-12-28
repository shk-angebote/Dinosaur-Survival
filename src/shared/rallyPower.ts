/**
 * Kampfkraft eines Rallye-Trupps. Server (rallyTroops.ts) und Rallye-Fenster (rallyView.ts) rechnen beide hier,
 * damit das Fenster dieselbe Zahl zeigt, mit der gekämpft wird. Die ganze Rallye: `rallyCombatPower` in rallyHeroes.ts.
 */
import type { TroopTiersDTO } from './apiTypes.ts';
import { isCaveId } from './caveSpots.ts';
import { averageTierMult, volcanoSquadParts, type TierCounts } from './combatPower.ts';
import { computeRallyTroopPower, type RallyTargetDTO, type RallyTroopsDTO } from './rallyEngine.ts';
import type { HeroStateDTO } from './heroRules.ts';
import { combatFactors } from './researchTree.ts';
import { TROOP_RULES, TROOP_TIER_RULES, type TroopType } from './troopRules.ts';

/** Vulkan, Dinonest und Dino-Höhle: eigene Kampfrechnung mit PvP-Fähigkeiten, ohne Vorteil gegen eine Dinoart. */
export const isFortress = (target: Pick<RallyTargetDTO, 'type'>): boolean => target.type === 'volcano';

/** Zitadelle und Dinonester: Nur hier zählt der Kriegsrat der Allianz, in den Dino-Höhlen nicht. */
export const isVolcanoGoal = (target: Pick<RallyTargetDTO, 'type' | 'targetId'>): boolean => isFortress(target) && !isCaveId(target.targetId);

const perKey = (of: (type: TroopType) => number): RallyTroopsDTO => ({ slinger: of('slinger'), rider: of('dinorider'), clubber: of('clubman') });

/** Kraft je Soldat im Durchschnitt über alle Stufen im Dorf, mit Forschung, ohne VIP. */
export function averageUnitPower(tiers: Partial<TroopTiersDTO> | undefined, completed: readonly string[] | undefined): RallyTroopsDTO {
  const factors = combatFactors(completed);
  return perKey((type) => {
    let count = 0;
    let sum = 0;
    for (let tier = 1; tier <= 8; tier++) {
      const n = Math.max(0, Math.floor(Number(tiers?.[type]?.[tier]) || 0));
      count += n;
      sum += n * Math.round(TROOP_RULES[type].powerPerUnit * (TROOP_TIER_RULES[tier]?.powerMult ?? 1));
    }
    return Math.round((count > 0 ? sum / count : TROOP_RULES[type].powerPerUnit) * factors[type]);
  });
}

/** Kraft je Soldat an Vulkan, Nest und Höhle: Durchschnitt der Stufen im Dorf, mit Forschung, ohne VIP. */
export function fortressUnitPower(completed: readonly string[] | undefined, tiers: TierCounts | undefined): RallyTroopsDTO {
  const factors = combatFactors(completed);
  return perKey((type) => TROOP_RULES[type].powerPerUnit * averageTierMult(tiers, type) * factors[type]);
}

/** Kraft eines Trupps mit Helden und VIP, ohne den Zuschlag für die Stufen ihrer Fähigkeiten. */
export function rallySquadPower(
  target: RallyTargetDTO,
  troops: RallyTroopsDTO,
  squad: {
    unitPower: RallyTroopsDTO; heroBase: number; vipPct: number; completed: readonly string[]; tiers: TierCounts | undefined;
    heroIds: string[]; heroes: Record<string, HeroStateDTO>;
  },
): number {
  const vip = 1 + squad.vipPct / 100;
  const troopPower = isFortress(target)
    ? Math.round(volcanoSquadParts(squad.heroIds, { slinger: troops.slinger, clubman: troops.clubber, dinorider: troops.rider }, squad.heroes, undefined, squad.completed, squad.tiers).troopBase * vip)
    : computeRallyTroopPower(troops, { unitPower: squad.unitPower, bonusPct: squad.vipPct, target });
  return troopPower + Math.round(squad.heroBase * vip);
}
