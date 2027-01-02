/**
 * Gesamte Kampfkraft eines Spielers ("KK" oben im Spiel), gerechnet aus dem Server-Buch.
 * Dieselbe Rechnung wie getPlayerCombatPowerBreakdown in gameRuntime.js, damit beide Zahlen gleich sind.
 */
import { BUILDING_RULES, STABLE_BONFIRE, maxLevelOf } from './buildingRules.ts';
import { INITIAL_SETTLEMENT_POWER, type EconomyLedgerDTO } from './apiTypes.ts';
import { companionsPower } from './companionRules.ts';
import { gearItemPower, heroPower } from './combatPower.ts';
import { GEAR_SLOT_KEYS } from './gearRules.ts';
import { HERO_ROSTER } from './heroRules.ts';
import { RESEARCH_RULES } from './researchRules.ts';
import { BASE_RESEARCH_IDS, RESEARCH_GREAT } from './researchTree.ts';
import { TROOP_RULES, TROOP_TIER_RULES, TROOP_TYPES } from './troopRules.ts';
import { getVipRule } from './vipRules.ts';
import { FIRE_LORD_SKIN_LETHALITY_PCT } from './volcanoLord.ts';

export interface PlayerPower {
  buildings: number;
  heroes: number;
  heroGear: number;
  companions: number;
  troops: number;
  research: number;
  total: number;
}

/** Prozent auf die Kampfkraft in jedem Kampf: VIP, Feuerfürst-Skin und Drillplatz der Allianz. */
export const troopBonusPct = (ledger: EconomyLedgerDTO): number =>
  getVipRule(ledger.vip?.points ?? 0).troopPowerPct + (ledger.fireLordSkin ? FIRE_LORD_SKIN_LETHALITY_PCT : 0) + (ledger.inputs?.alliance?.powerPct ?? 0);

/** An Zitadelle und Dinonestern kommt der Kriegsrat der Allianz dazu. */
export const volcanoBonusPct = (ledger: EconomyLedgerDTO): number => troopBonusPct(ledger) + (ledger.inputs?.alliance?.volcanoPct ?? 0);

/**
 * Kampfkraft der Gebäude: `perLevel` × Stufe + `cubic` × Stufe³, mal Gewicht. Hohe Stufen zählen also viel mehr.
 * Mit `cubic: 27` bringt ein voll ausgebautes Dorf rund 8,5 Mio. (Wunsch des Auftraggebers).
 * Zählt nur für Anzeige, Ranglisten, PvP-Punkte und Beitrittsgrenzen. Im Kampf ums Dorf zählt pvpBarricade (pvpRules.ts).
 */
export const BUILDING_POWER = { perLevel: 65, cubic: 27, weight: { bonfire: 2.8, barricade: 1.5 } as Record<string, number> } as const;

export function buildingPower(id: string, rawLevel: unknown): number {
  if (!Object.hasOwn(BUILDING_RULES, id)) return 0;
  const level = Math.min(maxLevelOf(id), Math.max(0, Math.floor(Number(rawLevel) || 0)));
  if (level === 0) return 0;
  // Der Stall hat nur 5 Stufen: Es zählt die Signalfeuer-Stufe, die er dafür braucht
  const l = id === 'stable' ? STABLE_BONFIRE[level - 1] : level;
  return Math.round((BUILDING_POWER.perLevel * l + BUILDING_POWER.cubic * l ** 3) * (BUILDING_POWER.weight[id] ?? 1));
}

export const buildingsPower = (buildings: Record<string, { level?: unknown } | null | undefined> | null | undefined): number =>
  Object.entries(buildings ?? {}).reduce((sum, [id, b]) => sum + buildingPower(id, b?.level), 0);

/**
 * Anteil von Helden, Ausrüstung und Forschung an der Gesamt-KK. Voll ausgebaut: Helden rund 5 Mio., Ausrüstung rund 9 Mio. (+100 und Level 20),
 * Forschung rund 3 Mio. Nur für die Gesamt-KK: Im Kampf zählen heroPower (combatPower.ts) und die Boni der Forschung.
 */
export const HERO_SHARE = { square: 0.006, gear: 2.6 } as const;
/** Grundforschungen und Stufenforschungen: Wert × Stufe². */
export const RESEARCH_POWER = { base: 200, line: 1900, great: 76_000 } as const;

/** `own`: Kraft eines Helden ohne Ausrüstung. Starke Helden zählen viel mehr als frische. */
export const heroShare = (own: number): number => Math.round(own + HERO_SHARE.square * own * own);
export const gearShare = (gear: number): number => Math.round(gear * HERO_SHARE.gear);

export function techPower(id: string): number {
  if (!Object.hasOwn(RESEARCH_RULES, id)) return 0;
  if (RESEARCH_GREAT.some((g) => g.key === id)) return RESEARCH_POWER.great;
  return (BASE_RESEARCH_IDS.includes(id) ? RESEARCH_POWER.base : RESEARCH_POWER.line) * RESEARCH_RULES[id].tier ** 2;
}

export const researchPower = (completed: readonly string[] | null | undefined): number =>
  [...new Set(completed ?? [])].reduce((sum, id) => sum + techPower(id), 0);

export function playerPower(ledger: EconomyLedgerDTO): PlayerPower {
  const buildings = buildingsPower(ledger.buildings);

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
    heroGear += gearShare(gear);
    heroes += heroShare(Math.max(0, heroPower(id, h, ledger.gear) - gear));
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

  const research = researchPower(ledger.research?.completed ?? ledger.inputs?.completedTechs);
  const companions = companionsPower(ledger.companions);
  const total = Math.max(INITIAL_SETTLEMENT_POWER, Math.round(buildings + heroes + heroGear + companions + troops + research));
  return { buildings, heroes, heroGear, companions, troops, research, total };
}
