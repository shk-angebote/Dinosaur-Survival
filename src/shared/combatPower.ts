/**
 * Kampfkraft-Regeln (Aufgabe 10, Etappe A): Heldenkraft, Jagd- und Erkundungs-Trupp.
 * Reine Funktionen. Der Server rechnet damit aus seinem Buch, der Browser die Vorschau (worldHuntAndCombat.js).
 */
import { combatFactors } from './researchTree.ts';
import { HERO_ROLE, HERO_ROSTER, type HeroRarity, type HeroStateDTO } from './heroRules.ts';
import { GEAR_MAX_LEVEL, GEAR_RARITY_TABLE, GEAR_SLOT_KEYS, type GearItemDTO } from './gearRules.ts';
import { TROOP_RULES, TROOP_TIER_RULES, TROOP_TYPES, type TroopType } from './troopRules.ts';
import { auraPctOf } from './heroAura.ts';
import { strikeFactor, troopSkillFactor } from './heroSkills.ts';

export type HeroRoleLabel = 'Nahkampf' | 'Tank' | 'Fernkampf';
export const HERO_ROLE_LABEL: Record<'melee' | 'tank' | 'ranged', HeroRoleLabel> = { melee: 'Nahkampf', tank: 'Tank', ranged: 'Fernkampf' };
export const HERO_BASE_POWER: Record<HeroRarity, number> = { rare: 140, epic: 260, legendary: 460 };
export const SKILL_POWER_PER_EXTRA_LEVEL = 120;
export const MAX_SQUAD_HEROES = 3;

export type TroopCounts = Record<TroopType, number>;
/** Soldaten je Art und Stufe, wie im Server-Buch (`ledger.troops.tiers`) und im Spielstand (`state.troopTiers`). */
export type TierCounts = Partial<Record<TroopType, Partial<Record<number, number>>>>;

export const heroRoleLabel = (heroId: string): HeroRoleLabel | null => {
  const r = HERO_ROLE[heroId];
  return r ? HERO_ROLE_LABEL[r] : null;
};

/** Beitrag eines Ausrüstungsteils: Basiswert der Seltenheit × (1 + (Stufe − 1) × 0,12). */
export function gearItemPower(item: GearItemDTO | undefined): number {
  if (!item) return 0;
  const base = GEAR_RARITY_TABLE.find((r) => r.key === item.rarity)?.bonus ?? 100;
  const lv = Math.max(1, Math.min(GEAR_MAX_LEVEL, Math.floor(item.level ?? 1)));
  return Math.round(base * (1 + (lv - 1) * 0.12));
}

export function heroEffectiveStars(h: Pick<HeroStateDTO, 'unlocked' | 'stars' | 'starTier'>): number {
  if (!h.unlocked) return 0;
  const full = Math.max(1, Math.min(5, Math.floor(Number(h.stars || 1))));
  if (full >= 5) return 5;
  return full + Math.max(0, Math.min(4, Math.floor(Number(h.starTier || 0)))) / 5;
}

export function heroPower(heroId: string, h: HeroStateDTO | undefined, gear: Record<string, GearItemDTO> | undefined): number {
  const rarity = HERO_ROSTER[heroId];
  if (!rarity || !h || !h.unlocked) return 0;
  const eff = Math.max(1, heroEffectiveStars(h));
  const base = Math.round(HERO_BASE_POWER[rarity] * (1 + (h.level - 1) * 0.14) * (1 + (eff - 1) * 0.35));
  let gearPower = 0;
  if (h.equipped) for (const s of GEAR_SLOT_KEYS) { const id = h.equipped[s]; if (id) gearPower += gearItemPower(gear?.[id]); }
  const total = [...h.skills.pvp, ...h.skills.pve].reduce((a, l) => a + (Number(l) || 1), 0);
  return base + gearPower + Math.max(0, total - 6) * SKILL_POWER_PER_EXTRA_LEVEL;
}

/** Kraft eines Helden. Die Vorschau gibt ihre eigene mit, weil der Browser die Ausrüstung anders speichert. */
type PowerOf = (heroId: string) => number;

export interface SquadPower {
  total: number;
  heroBase: number;
  troopBase: number;
  pveBonusPct: number;
  counterBonusPct: number;
  vipPowerPct: number;
}

/**
 * Durchschnittlicher Kraftfaktor der Soldatenstufen dieser Art, von 1 (Stufe 1) bis 5,6 (Stufe 8).
 * Der Spieler schickt Soldatenarten und keine Stufen los, deshalb zählt der Durchschnitt aller Soldaten im Dorf.
 */
export function averageTierMult(tiers: TierCounts | undefined, type: TroopType): number {
  let count = 0;
  let sum = 0;
  for (const [tier, raw] of Object.entries(tiers?.[type] ?? {})) {
    const n = Math.max(0, Math.floor(Number(raw) || 0));
    count += n;
    sum += n * (TROOP_TIER_RULES[Number(tier)]?.powerMult ?? 1);
  }
  return count > 0 ? sum / count : 1;
}

/** Truppenkraft mit den Soldatenstufen und den Boni des Schlachtbaums. */
function researchedTroopPower(troops: Partial<TroopCounts>, factors: Record<keyof TroopCounts, number>, tiers: TierCounts | undefined): number {
  let sum = 0;
  for (const t of TROOP_TYPES) sum += Math.max(0, Math.floor(troops[t] || 0)) * TROOP_RULES[t].powerPerUnit * averageTierMult(tiers, t) * factors[t];
  return Math.round(sum);
}

/** Die Bestandteile der Vulkan-Kampfkraft: Grundkraft und Fähigkeiten getrennt. `tiers`: die Soldatenstufen im Dorf. */
export function volcanoSquadParts(
  heroIds: string[],
  troops: Partial<TroopCounts>,
  heroes: Record<string, HeroStateDTO>,
  gear: Record<string, GearItemDTO> | undefined,
  completed: readonly string[] = [],
  tiers?: TierCounts,
  powerOf: PowerOf = (id) => heroPower(id, heroes[id], gear)
): { heroBase: number; troopBase: number; pvpPct: number; leadSkillPct: number; leadHeroPower: number } {
  const skillPct = (lv: number) => Math.max(0, lv - 1) * 2.5;
  let heroBase = 0;
  let pvpPct = 0;
  let leadSkillPct = 0;
  let leadHeroPower = 0;
  heroIds.forEach((id, i) => {
    const h = heroes[id];
    if (!h || !h.unlocked || !HERO_ROSTER[id]) return;
    const power = powerOf(id);
    heroBase += power * strikeFactor(id, heroes, 'pvp');
    for (const lv of h.skills?.pvp ?? []) pvpPct += skillPct(lv);
    if (i === 0) {
      leadSkillPct = skillPct(h.skills?.pvp[0] ?? 1);
      leadHeroPower = power;
    }
  });
  const f = combatFactors(completed);
  for (const t of TROOP_TYPES) f[t] *= troopSkillFactor(heroIds, heroes, t);
  const aura = auraPctOf(heroIds, heroes);
  return { heroBase: Math.round(heroBase * f.hero * (1 + aura / 100)), troopBase: researchedTroopPower(troops, f, tiers), pvpPct, leadSkillPct, leadHeroPower };
}

/** Trupp im Kampf gegen Spieler: PvP-Fähigkeiten, am Vulkan +15 % für den Herrscher. */
export function volcanoSquadPower(
  heroIds: string[],
  troops: Partial<TroopCounts>,
  heroes: Record<string, HeroStateDTO>,
  gear: Record<string, GearItemDTO> | undefined,
  vipPowerPct: number,
  isRuler: boolean,
  completed: readonly string[] = [],
  tiers?: TierCounts
): number {
  const p = volcanoSquadParts(heroIds, troops, heroes, gear, completed, tiers);
  return Math.round((p.heroBase + p.troopBase) * ((1 + (p.pvpPct + vipPowerPct) / 100) * (isRuler ? 1.15 : 1)));
}

/** Zusatz in Prozent, wenn ein Held die Gegen-Rolle der Dinoart hat. Gegen den T-Rex zählt ein Trupp aus allen drei Rollen am meisten. */
export function huntCounterPct(roles: Iterable<string>, species: { id: string; counterRole: string } | null): number {
  if (!species) return 0;
  const present = new Set(roles);
  if (species.id === 'tyrannosaurus' && present.size === 3) return 6;
  return present.has(species.counterRole) ? 4 : 0;
}

/** Jagd-/Erkundungs-Trupp (PvE). `tiers`: die Soldatenstufen im Dorf. */
export function huntSquadPower(
  heroIds: string[],
  troops: Partial<TroopCounts>,
  species: { id: string; counterRole: string } | null,
  heroes: Record<string, HeroStateDTO>,
  gear: Record<string, GearItemDTO> | undefined,
  vipPowerPct: number,
  completed: readonly string[] = [],
  tiers?: TierCounts,
  powerOf: PowerOf = (id) => heroPower(id, heroes[id], gear)
): SquadPower {
  let heroBase = 0;
  let pveBonusPct = 0;
  const roles = new Set<string>();
  for (const id of heroIds) {
    const h = heroes[id];
    const role = heroRoleLabel(id);
    if (!h || !h.unlocked || !role) continue;
    heroBase += powerOf(id) * strikeFactor(id, heroes, 'pve', species?.id);
    roles.add(role);
    for (const lv of h.skills?.pve ?? []) pveBonusPct += Math.max(0, lv - 1) * 2;
  }
  const counterBonusPct = huntCounterPct(roles, species);
  const f = combatFactors(completed);
  heroBase = Math.round(heroBase * f.hero);
  const troopBase = researchedTroopPower(troops, f, tiers);
  const mult = 1 + (pveBonusPct + counterBonusPct + vipPowerPct) / 100;
  return { total: Math.round((heroBase + troopBase) * mult), heroBase, troopBase, pveBonusPct, counterBonusPct, vipPowerPct };
}

/** Beste Helden für den Erkundungs-Trupp: nach Kraft sortiert, höchstens 3, jede Rolle einmal. */
export function bestSquadHeroIds(heroes: Record<string, HeroStateDTO>, gear: Record<string, GearItemDTO> | undefined, exclude: Set<string> = new Set()): string[] {
  const ids = Object.keys(HERO_ROSTER)
    .filter((id) => heroes[id]?.unlocked && !exclude.has(id))
    .sort((a, b) => heroPower(b, heroes[b], gear) - heroPower(a, heroes[a], gear));
  const out: string[] = [];
  const used = new Set<string>();
  for (const id of ids) {
    if (out.length >= MAX_SQUAD_HEROES) break;
    const role = heroRoleLabel(id)!;
    if (used.has(role)) continue;
    used.add(role);
    out.push(id);
  }
  return out;
}
