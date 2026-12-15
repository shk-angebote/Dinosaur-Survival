/**
 * Auren von Helden (docs/kaya.md). Kaya die Säbelzahnreiterin: „Rudelführerin“ (erste PvP-Fähigkeit) stärkt die
 * Heldenkraft aller Helden im Kampf um +5 % und +3 % je weitere Fähigkeitsstufe (höchstens 20 %).
 * Gilt nur in PvP-Kämpfen (Vulkan, Dinonester, Angriffe), nicht gegen Dinos und Bosse. Mehrere Kayas stapeln nicht.
 */
import { JOINER_SKILL_SLOTS } from './volcanoGarrison.ts';
import type { HeroStateDTO } from './heroRules.ts';
import type { RallyParticipantDTO } from './rallyEngine.ts';

export const PACK_LEADER_HERO = 'kaya';
export const PACK_LEADER_BASE_PCT = 5;
export const PACK_LEADER_PCT_PER_LEVEL = 3;
export const PACK_LEADER_MAX_PCT = 20;

export function packLeaderPct(skillLevel: number): number {
  const lv = Math.max(1, Math.floor(Number(skillLevel) || 1));
  return Math.min(PACK_LEADER_MAX_PCT, PACK_LEADER_BASE_PCT + PACK_LEADER_PCT_PER_LEVEL * (lv - 1));
}

/** Aura, die ein Trupp mit diesen Helden auf seine Heldenkraft bekommt (0 ohne freigeschaltete Kaya). */
export function auraPctOf(heroIds: readonly string[], heroes: Record<string, HeroStateDTO>): number {
  if (!heroIds.includes(PACK_LEADER_HERO)) return 0;
  const h = heroes[PACK_LEADER_HERO];
  return h && h.unlocked ? packLeaderPct(h.skills.pvp[0] ?? 1) : 0;
}

/** Aura der ganzen Rallye: die des Starters, oder die beste eines gezählten Mitstreiters mit Kaya als Starthelden. */
export function rallyAuraPct(list: readonly RallyParticipantDTO[], leaderId: string): number {
  const leader = list.find((p) => p.playerId === leaderId)?.auraPct ?? 0;
  const joiners = list
    .filter((p) => p.playerId !== leaderId && (p.leadAuraPct ?? 0) > 0)
    .sort((a, b) => (b.leadHeroPower ?? 0) - (a.leadHeroPower ?? 0))
    .slice(0, JOINER_SKILL_SLOTS)
    .map((p) => p.leadAuraPct ?? 0);
  return Math.max(leader, ...joiners);
}

/** Zusätzliche Kampfkraft der Rallye durch die Aura: Prozentsatz auf die Heldenkraft aller Teilnehmer. */
export function rallyAuraBonus(list: readonly RallyParticipantDTO[], leaderId: string): number {
  const pct = rallyAuraPct(list, leaderId);
  if (pct <= 0) return 0;
  return Math.round(list.reduce((a, p) => a + Math.max(0, Number(p.heroBase) || 0), 0) * (pct / 100));
}
