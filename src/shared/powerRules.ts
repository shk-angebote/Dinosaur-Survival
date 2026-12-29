/**
 * Gesamte Kampfkraft eines Spielers ("KK" oben im Spiel), gerechnet aus dem Server-Buch.
 * Dieselbe Formel wie getPlayerCombatPowerBreakdown in gameRuntime.js, damit beide Zahlen gleich sind.
 */
import { STABLE_BONFIRE } from './buildingRules.ts';
import { INITIAL_SETTLEMENT_POWER, type EconomyLedgerDTO } from './apiTypes.ts';
import { gearItemPower, heroPower } from './combatPower.ts';
import { GEAR_SLOT_KEYS } from './gearRules.ts';
import { HERO_ROSTER } from './heroRules.ts';
import { TROOP_RULES, TROOP_TIER_RULES, TROOP_TYPES } from './troopRules.ts';
import { getVipRule } from './vipRules.ts';
import { FIRE_LORD_SKIN_LETHALITY_PCT } from './volcanoLord.ts';

export interface PlayerPower {
  buildings: number;
  heroes: number;
  heroGear: number;
  troops: number;
  research: number;
  total: number;
}

/** Prozent auf die Kampfkraft in jedem Kampf: VIP, Feuerfürst-Skin und Drillplatz der Allianz. */
export const troopBonusPct = (ledger: EconomyLedgerDTO): number =>
  getVipRule(ledger.vip?.points ?? 0).troopPowerPct + (ledger.fireLordSkin ? FIRE_LORD_SKIN_LETHALITY_PCT : 0) + (ledger.inputs?.alliance?.powerPct ?? 0);

/** An Zitadelle und Dinonestern kommt der Kriegsrat der Allianz dazu. */
export const volcanoBonusPct = (ledger: EconomyLedgerDTO): number => troopBonusPct(ledger) + (ledger.inputs?.alliance?.volcanoPct ?? 0);

/** Was die Barrikade zur angezeigten Kampfkraft beiträgt. Im Kampf ums Dorf zählt pvpBarricade (pvpRules.ts). */
export const barricadeDefensePower = (level: number): number => (level > 0 ? 120 + (level - 1) * 95 : 0);

const BUILDING_POWER_IDS = [
  'bonfire', 'lumber', 'quarry', 'hunter', 'hut', 'slinger', 'clubman', 'dinorider',
  'hero_cave', 'workshop', 'scout', 'infirmary', 'graveyard', 'marketplace', 'warehouse', 'barricade', 'stable',
];

export function playerPower(ledger: EconomyLedgerDTO): PlayerPower {
  let buildings = 0;
  for (const id of BUILDING_POWER_IDS) {
    const level = Math.max(0, Math.floor(Number(ledger.buildings?.[id]?.level) || 0));
    if (level <= 0) continue;
    buildings += id === 'barricade' ? barricadeDefensePower(level) : (id === 'stable' ? STABLE_BONFIRE[Math.min(STABLE_BONFIRE.length, level) - 1] : level) * (id === 'bonfire' ? 180 : 65);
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

  const bonusMult = 1 + troopBonusPct(ledger) / 100;
  let troops = 0;
  for (const type of TROOP_TYPES) {
    let sum = 0;
    for (let tier = 1; tier <= 8; tier++) {
      const count = Math.max(0, Math.floor(Number(ledger.troops?.tiers?.[type]?.[tier]) || 0));
      sum += count * Math.max(1, Math.round(TROOP_RULES[type].powerPerUnit * TROOP_TIER_RULES[tier].powerMult));
    }
    troops += Math.round(sum * bonusMult);
  }

  const research = (ledger.research?.completed?.length ?? ledger.inputs?.completedTechs?.length ?? 0) * 140;
  const total = Math.max(INITIAL_SETTLEMENT_POWER, Math.round(buildings + heroes + heroGear + troops + research));
  return { buildings, heroes, heroGear, troops, research, total };
}
