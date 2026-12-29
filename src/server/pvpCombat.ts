/**
 * Kampf um eine Spieler-Siedlung: Stärke aus dem Server-Buch, Ausgang, Verluste und Beute. Reine Funktionen,
 * gebucht wird noch nichts (docs/pvp.md, Etappe 2).
 */
import type { EconomyLedgerDTO, PvpForceDTO } from '../shared/apiTypes.ts';
import { bestSquadHeroIds, volcanoSquadParts } from '../shared/combatPower.ts';
import { skillSidePct } from '../shared/heroSkills.ts';
import { pvpBarricade, pvpCarry, pvpDeadShare, pvpLoot, type PvpResources } from '../shared/pvpRules.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { homeTroops, squadLossFactor, troopBonusPct } from './economyCombat.ts';
import { awayHeroes, awayTroops, type Reservation } from './economyGather.ts';
import { companionAttackPct, companionLethality, companionLossFactor, type CompanionMarchDTO } from '../shared/companionRules.ts';
import { guardCompanion } from './economyCompanions.ts';
import { lossRates } from './volcanoAssault.ts';

type Troops = { slinger: number; clubman: number; dinorider: number };

export type PvpForce = PvpForceDTO;

/** `side`: beim Kampf um Siedlungen und Allianz-Bauwerke, dort zählen die Angriffs- und Verteidigungs-Fähigkeiten der Helden. */
export function pvpForce(ledger: EconomyLedgerDTO, troops: Troops, heroIds: string[], side?: 'attack' | 'defense', companion?: CompanionMarchDTO): PvpForce {
  const completed = ledger.inputs?.completedTechs ?? [];
  const parts = volcanoSquadParts(heroIds, troops, ledger.heroes ?? {}, ledger.gear, completed, ledger.troops?.tiers);
  return {
    heroIds,
    troops,
    heroBase: parts.heroBase,
    troopBase: parts.troopBase,
    bonusPct: parts.pvpPct + troopBonusPct(ledger) + (side ? skillSidePct(heroIds, ledger.heroes, side) : 0) + (side === 'defense' ? companion?.bonus.defense ?? 0 : companionAttackPct(companion?.bonus, 'players')),
    lossFactor: squadLossFactor(ledger, heroIds, 'pvp') * companionLossFactor(companion?.bonus),
    ...(companion ? { companion } : {}),
  };
}

/** Wer zu Hause ist, verteidigt: freie Truppen, die 3 besten freien Helden und die Dorfwache aus dem Stall, auch bei abwesendem Spieler. */
export function pvpDefender(ledger: EconomyLedgerDTO, reserved: Reservation, nowMs = Date.now(), guardSkill = true): PvpForce {
  const home = homeTroops(ledger);
  const gone = awayTroops(ledger, reserved);
  const troops: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
  // awayTroops zählt auch vorgemerkte Verluste, die der Browser noch nicht abgeholt hat
  for (const t of TROOP_TYPES) troops[t] = Math.max(0, home[t] - gone[t]);
  return pvpForce(ledger, troops, bestSquadHeroIds(ledger.heroes ?? {}, ledger.gear, awayHeroes(ledger, reserved)), 'defense', guardCompanion(ledger, nowMs, guardSkill));
}

export interface PvpResult {
  won: boolean;
  attackerPower: number;
  defenderPower: number;
  attackerLossRate: number;
  defenderLossRate: number;
  attackerLost: Troops;
  /** Teil von attackerLost, der gefallen ist. */
  attackerFallen: Troops;
  defenderLost: Troops;
  loot: PvpResources;
}

export const powerOf = (f: PvpForce) => (f.heroBase + f.troopBase) * (1 + f.bonusPct / 100);

/** Verteidigungsstärke einschließlich Barrikade, ohne Schlachtglück. */
export function pvpDefencePower(defender: PvpForce, barricadeLevel: number): number {
  const barricade = pvpBarricade(barricadeLevel);
  return Math.max(80, Math.round((powerOf(defender) + barricade.flat) * (1 + barricade.pct / 100)));
}

function losses(troops: Troops, rate: number): Troops {
  const out: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const t of TROOP_TYPES) out[t] = Math.min(troops[t], Math.round(troops[t] * Math.max(0, Math.min(0.9, rate))));
  return out;
}

export function resolvePvp(o: {
  attacker: PvpForce;
  defender: PvpForce;
  barricadeLevel: number;
  warehouseLevel: number;
  resources: PvpResources;
  rand: () => number;
}): PvpResult {
  const attackerPower = Math.max(10, Math.round(powerOf(o.attacker)));
  const defenderPower = pvpDefencePower(o.defender, o.barricadeLevel);
  // ±10 % Schlachtglück, wie am Vulkan
  const won = attackerPower * (0.9 + o.rand() * 0.2) >= defenderPower * (0.9 + o.rand() * 0.2);
  const rates = lossRates(won, attackerPower, defenderPower);
  const attackerLost = losses(o.attacker.troops, rates.attacker * o.attacker.lossFactor * companionLethality(o.defender.companion?.bonus));
  // Ein schwacher Angreifer kann dem Verteidiger kaum schaden: Verluste wachsen mit dem Kräfteverhältnis (gegen Dauer-Nadelstiche)
  const impact = Math.min(1, attackerPower / Math.max(1, defenderPower));
  const sheltered = 1 - pvpBarricade(o.barricadeLevel).lossCutPct / 100;
  const defenderLost = losses(o.defender.troops, rates.defender * o.defender.lossFactor * companionLethality(o.attacker.companion?.bonus) * impact * sheltered);
  const deadShare = pvpDeadShare(attackerPower, defenderPower);
  const attackerFallen: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const t of TROOP_TYPES) attackerFallen[t] = Math.ceil(attackerLost[t] * deadShare);
  const survivors: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const t of TROOP_TYPES) survivors[t] = o.attacker.troops[t] - attackerLost[t];
  const loot = won
    ? pvpLoot(o.resources, o.warehouseLevel, pvpCarry(survivors, o.attacker.heroIds.length), o.barricadeLevel)
    : { meat: 0, wood: 0, stone: 0, fur: 0 };
  return {
    won,
    attackerPower,
    defenderPower,
    attackerLossRate: rates.attacker,
    defenderLossRate: rates.defender,
    attackerLost,
    attackerFallen,
    defenderLost,
    loot,
  };
}
