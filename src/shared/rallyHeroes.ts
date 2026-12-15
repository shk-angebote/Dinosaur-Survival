/**
 * Helden in Rallys (docs/vulkan.md): Vom Starter zählen alle Fähigkeiten seiner Helden, von den 4 Mitstreitern
 * mit den stärksten Startheldern je die erste Fähigkeit des Startheldes. PvP gegen Vulkan, PvE gegen Bosse.
 */
import type { GearItemDTO } from './gearRules.ts';
import { heroPower } from './combatPower.ts';
import { auraPctOf } from './heroAura.ts';
import { HERO_ROSTER, type HeroStateDTO } from './heroRules.ts';
import type { RallyParticipantDTO } from './rallyEngine.ts';
import { combatFactors } from './researchTree.ts';
import { JOINER_SKILL_SLOTS } from './volcanoGarrison.ts';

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
): RallyHeroInfo {
  const pct = (lv: number) => Math.max(0, lv - 1) * SKILL_PCT_PER_LEVEL[kind];
  const out: RallyHeroInfo = { heroBase: 0, skillPct: 0, leadSkillPct: 0, leadHeroPower: 0, auraPct: 0, leadAuraPct: 0 };
  heroIds.forEach((id, i) => {
    const h = heroes[id];
    if (!h || !h.unlocked || !HERO_ROSTER[id]) return;
    const power = heroPower(id, h, gear);
    out.heroBase += power;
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
