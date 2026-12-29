/**
 * Besatzung des Vulkans je Spieler (docs/vulkan.md): Jeder behält seine Truppen und Helden.
 * Vom Eroberer zählen alle PvP-Fähigkeiten; von den 4 Mitstreitern mit den stärksten Startheldern je eine.
 */
import type { CompanionMarchDTO } from './companionRules.ts';

export const JOINER_SKILL_SLOTS = 4;

type Troops = { slinger: number; clubman: number; dinorider: number };
const KEYS = ['slinger', 'clubman', 'dinorider'] as const;

export interface VolcanoContribution {
  uid: string;
  name: string;
  heroIds: string[];
  heroNames: string[];
  troops: Troops;
  /** Kraft der Helden und der Truppen, ohne Prozent-Boni. */
  heroBase: number;
  troopBase: number;
  /** Alle PvP-Fähigkeiten dieser Helden (zählt nur beim Eroberer). */
  pvpPct: number;
  /** Erste PvP-Fähigkeit des Startheldes (zählt bei Mitstreitern). */
  leadSkillPct: number;
  leadHeroPower: number;
  vipPct: number;
  /** Begleiter dieses Trupps, für den Kampfbericht; seine Wirkung steckt schon in `vipPct`. */
  companion?: CompanionMarchDTO;
}

/** Mitstreiter, deren Startheld-Fähigkeit mitzählt. */
export function countedJoiners(list: readonly VolcanoContribution[], captorUid: string | null): VolcanoContribution[] {
  return list
    .filter((c) => c.uid !== captorUid && c.leadSkillPct > 0)
    .sort((a, b) => b.leadHeroPower - a.leadHeroPower)
    .slice(0, JOINER_SKILL_SLOTS);
}

export function garrisonPowerOf(list: readonly VolcanoContribution[], captorUid: string | null, rulerUid: string | null): number {
  const skills =
    (list.find((c) => c.uid === captorUid)?.pvpPct ?? 0) + countedJoiners(list, captorUid).reduce((a, c) => a + c.leadSkillPct, 0);
  return Math.round(
    list.reduce((sum, c) => sum + (c.heroBase + c.troopBase) * ((1 + (skills + c.vipPct) / 100) * (c.uid === rulerUid ? 1.15 : 1)), 0),
  );
}

export function garrisonTroopsOf(list: readonly VolcanoContribution[]): Troops {
  const out: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const c of list) for (const t of KEYS) out[t] += c.troops[t];
  return out;
}

export function mergeContribution(list: readonly VolcanoContribution[], add: VolcanoContribution): VolcanoContribution[] {
  const old = list.find((c) => c.uid === add.uid);
  if (!old) return [...list, add];
  const lead = old.heroIds.length > 0 ? old : add;
  const merged: VolcanoContribution = {
    ...old,
    name: add.name,
    heroIds: [...old.heroIds, ...add.heroIds],
    heroNames: [...old.heroNames, ...add.heroNames],
    troops: garrisonTroopsOf([old, add]),
    heroBase: old.heroBase + add.heroBase,
    troopBase: old.troopBase + add.troopBase,
    pvpPct: old.pvpPct + add.pvpPct,
    leadSkillPct: lead.leadSkillPct,
    leadHeroPower: lead.leadHeroPower,
    vipPct: add.vipPct,
  };
  // Wie der Zuschlag gilt auch der Begleiter des neueren Trupps
  if (add.companion) merged.companion = add.companion;
  else delete merged.companion;
  return list.map((c) => (c === old ? merged : c));
}

/** Verluste je Spieler nach seiner eigenen Verlustquote (Forschung und seine Helden vor Ort). */
export function applyGarrisonLosses(
  list: readonly VolcanoContribution[],
  rateOf: (uid: string, heroIds: readonly string[]) => number,
  /** Mindestens ein Verwundeter, auch bei winziger Besatzung. */
  guaranteeOne = false,
): { next: VolcanoContribution[]; lost: Record<string, Troops> } {
  const lost: Record<string, Troops> = {};
  const next: VolcanoContribution[] = [];
  let forced = guaranteeOne && list.every((c) => KEYS.every((t) => Math.round(c.troops[t] * Math.max(0, Math.min(0.9, rateOf(c.uid, c.heroIds)))) === 0));
  for (const c of list) {
    const rate = Math.max(0, Math.min(0.9, rateOf(c.uid, c.heroIds)));
    const troops: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
    const gone: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
    let before = 0;
    let after = 0;
    for (const t of KEYS) {
      gone[t] = Math.min(c.troops[t], Math.round(c.troops[t] * rate));
      if (forced && c.troops[t] > 0) {
        gone[t] = 1;
        forced = false;
      }
      troops[t] = c.troops[t] - gone[t];
      before += c.troops[t];
      after += troops[t];
    }
    lost[c.uid] = gone;
    if (after === 0 && c.heroIds.length === 0) continue;
    next.push({
      ...c,
      troops,
      troopBase: before > 0 ? Math.round((c.troopBase * after) / before) : c.troopBase,
      // Reine Heldenbesatzung wird geschwächt
      heroBase: before > 0 ? c.heroBase : Math.round(c.heroBase * Math.max(0.65, 1 - rate * 0.35)),
    });
  }
  return { next, lost };
}

/** Besatzung eines Spielstands; ältere Stände hatten nur den Eroberer. */
export function garrisonContributions(v: {
  contributions?: VolcanoContribution[];
  holderUid?: string | null;
  holderTribeName?: string | null;
  garrisonPower?: number;
  garrisonHeroIds?: string[];
  garrisonHeroNames?: string[];
  garrisonTroops?: Partial<Troops>;
}): VolcanoContribution[] {
  if (v.contributions) return v.contributions;
  if (!v.holderUid) return [];
  return [{
    uid: v.holderUid,
    name: v.holderTribeName || 'Glutstamm',
    heroIds: [...(v.garrisonHeroIds ?? [])],
    heroNames: [...(v.garrisonHeroNames ?? [])],
    troops: { slinger: v.garrisonTroops?.slinger ?? 0, clubman: v.garrisonTroops?.clubman ?? 0, dinorider: v.garrisonTroops?.dinorider ?? 0 },
    heroBase: Math.max(0, Number(v.garrisonPower) || 0),
    troopBase: 0, pvpPct: 0, leadSkillPct: 0, leadHeroPower: 0, vipPct: 0,
  }];
}
