/**
 * Allianzforschung mit Forschungszeit (wie im Schamanenzelt).
 *
 * Ablauf: Die Allianz sammelt XP für ein Feld. Ist die Leiste voll, startet ein Anführer (R5) oder
 * Vize (R4) die Forschung: die XP werden abgezogen, ein Timer läuft. Erst wenn er abgelaufen ist,
 * steigt die Stufe. Pro Allianz läuft nur eine Forschung gleichzeitig.
 * Alles hier sind reine Funktionen, Server und Tests benutzen dieselben Regeln.
 */
import {
  ALLIANCE_SKILLS,
  ALLIANCE_SKILL_MAP,
  ALLIANCE_XP_COST_FACTOR,
  getSkillXpRequiredForNextLevel,
  isSkillPrerequisiteMet,
} from './allianceConfig';

export { ALLIANCE_XP_COST_FACTOR };

export type AllianceSkillMap = Record<string, { level: number; xp: number }>;

export interface AllianceActiveResearch {
  skillId: string;
  /** Stufe, die am Ende erreicht wird. */
  targetLevel: number;
  startedAt: number;
  endsAt: number;
}

const HOUR_MS = 3_600_000;

/** Grunddauer in Stunden je Tier; die Dauer wächst mit jeder Stufe um weitere 80 %. */
const BASE_HOURS_BY_TIER: Record<number, number> = { 1: 1, 2: 4, 3: 10, 4: 20 };

/** Dauer der Forschung von `currentLevel` auf `currentLevel + 1`. */
export function allianceResearchDurationMs(skillId: string, currentLevel: number): number {
  const def = ALLIANCE_SKILL_MAP[skillId];
  if (!def) return HOUR_MS;
  const base = BASE_HOURS_BY_TIER[def.tier] ?? 1;
  const hours = base * (1 + 0.8 * Math.max(0, currentLevel));
  return Math.round(hours * HOUR_MS);
}

/** Summe aller XP, die für den ganzen Baum nötig sind. */
export function totalAllianceResearchXp(): number {
  let total = 0;
  for (const s of ALLIANCE_SKILLS) {
    for (let l = 0; l < s.maxLevel; l++) total += getSkillXpRequiredForNextLevel(s.id, l);
  }
  return total;
}

export type StartResearchResult =
  | { ok: true; skills: AllianceSkillMap; activeResearch: AllianceActiveResearch }
  | { ok: false; code: 'unknown' | 'busy' | 'prerequisite' | 'max_level' | 'not_enough_xp'; error: string };

export function startAllianceResearch(
  alliance: { skills: AllianceSkillMap; activeResearch?: AllianceActiveResearch | null },
  skillId: string,
  now: number
): StartResearchResult {
  const def = ALLIANCE_SKILL_MAP[skillId];
  if (!def) return { ok: false, code: 'unknown', error: 'Unbekannter Allianz-Skill.' };
  if (alliance.activeResearch) {
    return { ok: false, code: 'busy', error: 'Es läuft schon eine Allianzforschung.' };
  }
  const pre = isSkillPrerequisiteMet(skillId, alliance.skills);
  if (!pre.met) {
    return {
      ok: false,
      code: 'prerequisite',
      error: `Voraussetzung fehlt: ${pre.requiredSkillName} Stufe ${pre.requiredLevel} benötigt.`,
    };
  }
  const cur = alliance.skills[skillId] || { level: 0, xp: 0 };
  if (cur.level >= def.maxLevel) {
    return { ok: false, code: 'max_level', error: `${def.name} ist bereits vollständig ausgebaut.` };
  }
  const reqXp = getSkillXpRequiredForNextLevel(skillId, cur.level);
  if (cur.xp < reqXp) {
    return {
      ok: false,
      code: 'not_enough_xp',
      error: `Noch nicht genug Allianz-XP (${cur.xp}/${reqXp}). Mitglieder können Rohstoffe spenden.`,
    };
  }
  return {
    ok: true,
    skills: { ...alliance.skills, [skillId]: { level: cur.level, xp: cur.xp - reqXp } },
    activeResearch: {
      skillId,
      targetLevel: cur.level + 1,
      startedAt: now,
      endsAt: now + allianceResearchDurationMs(skillId, cur.level),
    },
  };
}

/** Schließt eine abgelaufene Forschung ab (Stufe +1). Ein Eintrag mit unbekanntem Skill wird verworfen. */
export function finishDueAllianceResearch(
  skills: AllianceSkillMap,
  active: AllianceActiveResearch | null | undefined,
  now: number
): { skills: AllianceSkillMap; activeResearch: AllianceActiveResearch | null; finished: boolean } {
  if (!active) return { skills, activeResearch: null, finished: false };
  const def = ALLIANCE_SKILL_MAP[active.skillId];
  if (!def) return { skills, activeResearch: null, finished: false };
  if (now < active.endsAt) return { skills, activeResearch: active, finished: false };
  const cur = skills[active.skillId] || { level: 0, xp: 0 };
  const level = Math.min(def.maxLevel, Math.max(cur.level, active.targetLevel));
  return {
    skills: { ...skills, [active.skillId]: { level, xp: cur.xp } },
    activeResearch: null,
    finished: true,
  };
}

/** In ein Feld, das gerade erforscht wird, darf nicht gespendet werden. */
export function canDonateToAllianceSkill(
  active: AllianceActiveResearch | null | undefined,
  skillId: string
): boolean {
  return !(active && active.skillId === skillId);
}

/** Wie viele Spenden-Pakete auf einmal gehen: 1–100, aber nicht mehr, als bis zur vollen Leiste nötig sind. */
export function donationPackCount(wanted: unknown, missingXp: number, xpPerPack: number): number {
  const w = Math.min(100, Math.max(1, Math.floor(Number(wanted) || 1)));
  const useful = Math.ceil(Math.max(0, missingXp) / Math.max(1, xpPerPack));
  return Math.max(1, Math.min(w, useful));
}
