/**
 * Gesamte Kampfkraft eines Spielers ("KK" oben im Spiel), gerechnet aus dem Server-Buch.
 * Dieselbe Formel wie getPlayerCombatPowerBreakdown in gameRuntime.js, damit beide Zahlen gleich sind.
 */
import type { EconomyLedgerDTO } from './apiTypes.ts';
import { gearItemPower, heroPower } from './combatPower.ts';
import { GEAR_SLOT_KEYS } from './gearRules.ts';
import { HERO_ROSTER } from './heroRules.ts';
import { TROOP_RULES, TROOP_TIER_RULES, TROOP_TYPES } from './troopRules.ts';
import { getVipRule } from './vipRules.ts';

export interface PlayerPower {
  buildings: number;
  heroes: number;
  heroGear: number;
  troops: number;
  research: number;
  total: number;
}

/** Verteidigungswert der Barrikade (auch in villageBuildings.js benutzt). */
export const barricadeDefensePower = (level: number): number => (level > 0 ? 120 + (level - 1) * 95 : 0);

const BUILDING_POWER_IDS = [
  'bonfire', 'lumber', 'quarry', 'hunter', 'hut', 'slinger', 'clubman', 'dinorider',
  'hero_cave', 'workshop', 'scout', 'infirmary', 'graveyard', 'marketplace', 'warehouse', 'barricade',
];

export function playerPower(ledger: EconomyLedgerDTO): PlayerPower {
  let buildings = 0;
  for (const id of BUILDING_POWER_IDS) {
    const level = Math.max(0, Math.floor(Number(ledger.buildings?.[id]?.level) || 0));
    if (level <= 0) continue;
    buildings += id === 'barricade' ? barricadeDefensePower(level) : level * (id === 'bonfire' ? 180 : 65);
  }

  let heroes = 0;
  let heroGear = 0;
  for (const id of Object.keys(HERO_ROSTER)) {
    const h = ledger.heroes?.[id];
    if (!h || !h.unlocked) continue;
    let gear = 0;
    for (const slot of GEAR_SLOT_KEYS) {
      const itemId = h.equipped?.[slot];
      if (itemId) gear += gearItemPower(ledger.gear?.[itemId]);
    }
    heroGear += gear;
    heroes += Math.max(0, heroPower(id, h, ledger.gear) - gear);
  }

  const vipMult = 1 + (getVipRule(ledger.vip?.points ?? 0).troopPowerPct || 0) / 100;
  let troops = 0;
  for (const type of TROOP_TYPES) {
    let sum = 0;
    for (let tier = 1; tier <= 8; tier++) {
      const count = Math.max(0, Math.floor(Number(ledger.troops?.tiers?.[type]?.[tier]) || 0));
      sum += count * Math.max(1, Math.round(TROOP_RULES[type].powerPerUnit * TROOP_TIER_RULES[tier].powerMult));
    }
    troops += Math.round(sum * vipMult);
  }

  const research = (ledger.research?.completed?.length ?? ledger.inputs?.completedTechs?.length ?? 0) * 140;
  const total = Math.max(100, Math.round(buildings + heroes + heroGear + troops + research));
  return { buildings, heroes, heroGear, troops, research, total };
}
