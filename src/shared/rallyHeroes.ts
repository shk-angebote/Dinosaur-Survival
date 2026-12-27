/**
 * Helden in Rallys (docs/vulkan.md): Vom Starter zählen alle Fähigkeiten seiner Helden, von den 4 Mitstreitern
 * mit den stärksten Startheldern je die erste Fähigkeit des Startheldes. PvP gegen Vulkan, PvE gegen Bosse.
 */
import type { GearItemDTO } from './gearRules.ts';
import { heroPower } from './combatPower.ts';
import { auraPctOf, rallyAuraBonus } from './heroAura.ts';
import { HERO_ROSTER, type HeroStateDTO } from './heroRules.ts';
import type { RallyParticipantDTO } from './rallyEngine.ts';
import { combatFactors } from './researchTree.ts';
import { JOINER_SKILL_SLOTS } from './volcanoGarrison.ts';
import { strikeFactor } from './heroSkills.ts';

export type RallySkillKind = 'pvp' | 'pve';
/** Kampfkraft je Fähigkeitsstufe über 1, wie bisher bei Vulkan (PvP) und Jagd (PvE). */
export const SKILL_PCT_PER_LEVEL: Record<RallySkillKind, number> = { pvp: 2.5, pve: 2 };

export interface RallyHeroInfo {
  heroBase: number;
  /** Alle Fähigkeiten dieser Helden (zählt beim Starter). */
  skillPct: number;
  /** Erste Fähigkeit des Startheldes (zählt bei Mitstreitern). */
  leadSkillPct: number;
  leadHeroPower: number;
  /** Rudelführerin (Kaya): Aura des Trupps, nur gegen PvP-Ziele. */
  auraPct: number;
  /** Dieselbe Aura, aber nur wenn Kaya der Starthelden ist (zählt bei Mitstreitern). */
  leadAuraPct: number;
}

export function rallyHeroInfo(
  heroIds: readonly string[],
  heroes: Record<string, HeroStateDTO>,
  gear: Record<string, GearItemDTO> | undefined,
  completed: readonly string[],
  kind: RallySkillKind,
  /** Der Browser hält die Ausrüstung direkt am Helden und gibt die fertige Kraft mit. */
  powerOf: (heroId: string) => number = (id) => heroPower(id, heroes[id], gear),
  /** Dinoart des Bosses, gegen die manche Helden stärker sind. */
  speciesId?: string,
): RallyHeroInfo {
  const pct = (lv: number) => Math.max(0, lv - 1) * SKILL_PCT_PER_LEVEL[kind];
  const out: RallyHeroInfo = { heroBase: 0, skillPct: 0, leadSkillPct: 0, leadHeroPower: 0, auraPct: 0, leadAuraPct: 0 };
  heroIds.forEach((id, i) => {
    const h = heroes[id];
    if (!h || !h.unlocked || !HERO_ROSTER[id]) return;
    const power = powerOf(id);
    out.heroBase += power * strikeFactor(id, heroes, kind, speciesId);
    for (const lv of h.skills[kind]) out.skillPct += pct(lv);
    if (i === 0) {
      out.leadSkillPct = pct(h.skills[kind][0] ?? 1);
      out.leadHeroPower = power;
    }
  });
  out.heroBase = Math.round(out.heroBase * combatFactors(completed).hero);
  if (kind === 'pvp') {
    out.auraPct = auraPctOf(heroIds, heroes);
    out.leadAuraPct = heroIds[0] ? auraPctOf([heroIds[0]], heroes) : 0;
  }
  return out;
}

export function countedRallyJoiners(list: readonly RallyParticipantDTO[], leaderId: string): RallyParticipantDTO[] {
  return list
    .filter((p) => p.playerId !== leaderId && (p.leadSkillPct ?? 0) > 0)
    .sort((a, b) => (b.leadHeroPower ?? 0) - (a.leadHeroPower ?? 0))
    .slice(0, JOINER_SKILL_SLOTS);
}

export function rallySkillPct(list: readonly RallyParticipantDTO[], leaderId: string): number {
  const leader = list.find((p) => p.playerId === leaderId)?.skillPct ?? 0;
  return leader + countedRallyJoiners(list, leaderId).reduce((a, p) => a + (p.leadSkillPct ?? 0), 0);
}

/**
 * Kampfkraft der ganzen Rallye mit den Fähigkeiten der Helden, wie sie im Kampf zählt.
 * `fortress` (Vulkan, Nest, Höhle) entspricht `garrisonPowerOf`: Dort zählen Fähigkeiten und VIP zusammen, und jede
 * Aura stärkt nur die eigenen Helden. Der Zuschlag des Vulkanherrschers fehlt, weil die Rallye ihn nicht kennt.
 */
export function rallyCombatPower(list: readonly RallyParticipantDTO[], leaderId: string, fortress: boolean): number {
  const skills = rallySkillPct(list, leaderId);
  if (!fortress) return Math.round((list.reduce((a, p) => a + p.power, 0) + rallyAuraBonus(list, leaderId)) * (1 + skills / 100));
  return Math.round(list.reduce((a, p) => {
    const vip = 100 + (p.vipPct ?? 0);
    const aura = ((p.heroBase ?? 0) * vip * (p.auraPct ?? 0)) / 10_000;
    return a + (p.power + aura) * (1 + skills / vip);
  }, 0));
}
