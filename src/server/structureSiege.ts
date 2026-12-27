/**
 * Kampf um ein Allianz-Bauwerk (docs/pvp.md, Teil „Bauwerke“). Reine Funktionen, gebucht wird hier nichts.
 * Die Besatzung verteidigt mit der Summe ihrer Kampfkraft (ohne Barrikade). Gewinnt der Angreifer, sinken die HP des Bauwerks.
 */
import { pvpDeadShare } from '../shared/pvpRules.ts';
import { SIEGE_DAMAGE_PER_POWER } from '../shared/structureSiege.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { powerOf, type PvpForce } from './pvpCombat.ts';
import { lossRates } from './volcanoAssault.ts';

type Troops = { slinger: number; clubman: number; dinorider: number };

export interface SiegeResult {
  won: boolean;
  attackerPower: number;
  defenderPower: number;
  attackerLossRate: number;
  defenderLossRate: number;
  attackerLost: Troops;
  /** Teil von attackerLost, der gefallen ist (Strafe fürs Angreifen). */
  attackerFallen: Troops;
  /** Verluste der gesamten Besatzung vor Forschung und Helden der einzelnen Trupps; sie sind verwundet, nicht tot. */
  defenderLost: Troops;
  defenderLostTotal: number;
  hpDamage: number;
  hpAfter: number;
  destroyed: boolean;
}

const losses = (troops: Troops, rate: number): Troops => {
  const out: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const t of TROOP_TYPES) out[t] = Math.min(troops[t], Math.round(troops[t] * Math.max(0, Math.min(0.9, rate))));
  return out;
};

export function resolveSiege(o: {
  attacker: PvpForce;
  /** Summe der Kampfkraft der Besatzung (0 bei leerer Besatzung). */
  defenderPower: number;
  defenderTroops: Troops;
  hp: number;
  rand: () => number;
}): SiegeResult {
  const attackerPower = Math.max(10, Math.round(powerOf(o.attacker)));
  const defenderPower = Math.max(80, Math.round(o.defenderPower));
  // ±10 % Schlachtglück, wie bei Siedlungen und am Vulkan
  const won = attackerPower * (0.9 + o.rand() * 0.2) >= defenderPower * (0.9 + o.rand() * 0.2);
  const rates = lossRates(won, attackerPower, defenderPower);
  const attackerLost = losses(o.attacker.troops, rates.attacker * o.attacker.lossFactor);
  const defenderLost = losses(o.defenderTroops, rates.defender);
  const deadShare = pvpDeadShare(attackerPower, defenderPower);
  const attackerFallen: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const t of TROOP_TYPES) attackerFallen[t] = Math.ceil(attackerLost[t] * deadShare);
  const hp = Math.max(0, Math.floor(o.hp));
  const hpDamage = won ? Math.min(hp, Math.max(1, Math.round(attackerPower * (1 - rates.attacker) * SIEGE_DAMAGE_PER_POWER))) : 0;
  const hpAfter = hp - hpDamage;
  return {
    won,
    attackerPower,
    defenderPower,
    attackerLossRate: rates.attacker,
    defenderLossRate: rates.defender,
    attackerLost,
    attackerFallen,
    defenderLost,
    defenderLostTotal: TROOP_TYPES.reduce((a, t) => a + defenderLost[t], 0),
    hpDamage,
    hpAfter,
    destroyed: won && hpAfter <= 0,
  };
}
