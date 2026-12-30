/**
 * Bots als Mitglieder einer echten Allianz (Schalter --alliance <Kürzel>): reine Entscheidungen ohne Netzwerk.
 * Sie spenden, helfen auf der Baustelle, stellen eine Besatzung und ziehen bei Rallyes mit.
 * An Vulkan und Höhlen ziehen sie nicht mit: Dort würden Bots echten Spielern den Sieg nehmen.
 */
import { ALLIANCE_CONTRIBUTION_PACKS, ALLIANCE_SKILLS, getSkillXpRequiredForNextLevel, isSkillPrerequisiteMet } from '../../src/shared/allianceConfig.ts';
import { canDonateToAllianceSkill } from '../../src/shared/allianceResearch.ts';
import { builderReservation, soldierCount, type ConstructionBuilder, type GarrisonOwner } from '../../src/shared/allianceConstruction.ts';
import type { AllianceDTO, AllianceSummaryDTO } from '../../src/shared/apiTypes.ts';
import { bossMarchMs } from '../../src/shared/bossRules.ts';
import { MARCH_BASE } from '../../src/shared/marchSize.ts';
import { TROOP_TYPES } from '../../src/shared/troopRules.ts';
import type { RallyDTO, RallyTroopsDTO } from '../../src/shared/rallyEngine.ts';
import { rallyReservation } from '../../src/server/rallyTroops.ts';
import { totalSoldiers, type Resources, type TroopCounts } from './brain.ts';

export const RALLY_SHARE = 0.6;
export const BUILD_SHARE = 0.5;
/** So viele Trupps darf ein Bot dauerhaft in Bauwerken stehen haben, sonst fehlen sie bei Bau und Rallye. */
export const MAX_GARRISONS = 1;
/** Der Spieler soll seinen Trupp zuerst schicken können: Der erste legt fest, wie viele Soldaten auf die Baustelle passen. */
export const SITE_DELAY_MS = 60_000;
/** Mitglieder spenden selten, dafür mehr. Sonst wäre das Protokoll der Allianz voll mit Bot-Spenden. */
export const DONATE_EVERY_MS = 15 * 60_000;
/** Wer entfernt wurde, kommt nicht sofort zurück (sonst ließe sich das Entfernen nicht testen). */
export const REJOIN_AFTER_MS = 30 * 60_000;

/** Genau diese Allianz, nicht nur eine mit ähnlichem Namen. */
export const findAlliance = (list: AllianceSummaryDTO[], tag: string): AllianceSummaryDTO | undefined =>
  list.find((a) => a.tag.toLowerCase() === tag.trim().toLowerCase());

/** Gleichmäßiger Teil der freien Soldaten, höchstens `cap` und höchstens ein Trupp. */
export function squadOf(free: TroopCounts, share: number, cap = MARCH_BASE): TroopCounts {
  const all = totalSoldiers(free);
  const want = Math.max(0, Math.min(cap, MARCH_BASE, Math.ceil(all * share)));
  const out: TroopCounts = { slinger: 0, clubman: 0, dinorider: 0 };
  if (want <= 0) return out;
  for (const k of TROOP_TYPES) out[k] = Math.floor((free[k] * want) / all);
  let rest = want - totalSoldiers(out);
  for (const k of TROOP_TYPES) { const n = Math.min(rest, free[k] - out[k]); out[k] += n; rest -= n; }
  return out;
}

/** In welche Forschung gespendet wird: erst die vom Anführer gewünschte, sonst die, die am weitesten ist. */
export function chooseSkill(a: Pick<AllianceDTO, 'skills' | 'prioritySkillId' | 'activeResearch'>): string | null {
  const open = ALLIANCE_SKILLS.filter((s) => {
    const cur = a.skills[s.id] ?? { level: 0, xp: 0 };
    return cur.level < s.maxLevel && isSkillPrerequisiteMet(s.id, a.skills).met && canDonateToAllianceSkill(a.activeResearch, s.id)
      && cur.xp < getSkillXpRequiredForNextLevel(s.id, cur.level);
  });
  if (open.some((s) => s.id === a.prioritySkillId)) return a.prioritySkillId;
  const missing = (id: string) => getSkillXpRequiredForNextLevel(id, a.skills[id]?.level ?? 0) - (a.skills[id]?.xp ?? 0);
  return open.sort((x, y) => missing(x.id) - missing(y.id))[0]?.id ?? null;
}

/** Aus dem größten Überschuss, höchstens ein Viertel davon. */
export function chooseContribution(res: Resources): { resource: keyof Resources; packs: number } | null {
  const keep: Resources = { meat: 400, wood: 450, stone: 250, fur: 150 };
  let best: { resource: keyof Resources; packs: number } | null = null;
  for (const p of ALLIANCE_CONTRIBUTION_PACKS) {
    const packs = Math.min(100, Math.floor((res[p.resource] - keep[p.resource]) / 4 / p.amount));
    if (packs > (best?.packs ?? 0)) best = { resource: p.resource, packs };
  }
  return best;
}

const structures = (a: AllianceDTO): { target: string; owner: GarrisonOwner }[] => [
  ...(a.hq ? [{ target: 'hq', owner: a.hq as GarrisonOwner }] : []),
  ...(a.nest ? [{ target: 'nest', owner: a.nest as GarrisonOwner }] : []),
  ...(a.hq2 ? [{ target: 'hq2', owner: a.hq2 as GarrisonOwner }] : []),
  ...a.totems.map((t) => ({ target: t.totemId, owner: t as GarrisonOwner })),
];
const room = (squads: ConstructionBuilder[] | undefined, cap: number | null | undefined): number =>
  cap == null ? MARCH_BASE : Math.max(0, cap - (squads ?? []).reduce((n, b) => n + soldierCount(b.troops), 0));

export type Duty = { do: 'send'; target: string; max: number } | { do: 'recall'; target: string } | null;

/** Baustelle zuerst, dann eine Besatzung. Wer zu viele Trupps in Bauwerken hat, holt den jüngsten zurück. */
export function chooseDuty(a: AllianceDTO, uid: string, index: number, nowMs: number): Duty {
  const mine = structures(a).filter((s) => s.owner.garrison?.some((b) => b.uid === uid));
  if (mine.length > MAX_GARRISONS) return { do: 'recall', target: mine[mine.length - 1].target };
  const c = a.construction;
  if (c) {
    if (c.builders.some((b) => b.uid === uid)) return null;
    const max = room(c.builders, c.capacity);
    return max > 0 && nowMs - c.startedAt >= SITE_DELAY_MS ? { do: 'send', target: 'site', max } : null;
  }
  if (mine.length) return null;
  // Reihum verteilen, damit nicht alle im selben Bauwerk stehen
  const free = structures(a).map((s) => ({ ...s, max: room(s.owner.garrison, s.owner.garrisonCapacity) })).filter((s) => s.max > 0);
  const pick = free[index % Math.max(1, free.length)];
  return pick ? { do: 'send', target: pick.target, max: pick.max } : null;
}

/** Eine Rallye gegen Boss oder Dodo, die der Bot noch rechtzeitig erreicht. */
export function chooseRally(rallies: RallyDTO[], uid: string, tile: { tileX: number; tileY: number }, nowMs: number): { rallyId: string; max: number } | null {
  for (const r of rallies) {
    if (r.status !== 'gathering' || (r.bossSpawn === undefined && r.target.type !== 'dodo')) continue;
    if (r.participants.some((p) => p.playerId === uid)) continue;
    const travel = r.gatherTile ? bossMarchMs(tile, { x: r.gatherTile.tileX, y: r.gatherTile.tileY }) : 0;
    if (nowMs + travel + 5_000 >= r.gatherEndsAt) continue;
    const max = r.maxTroopCapacity - r.currentTroopCount;
    if (max > 0) return { rallyId: r.rallyId, max };
  }
  return null;
}

/** Die Rallye benennt Truppenarten anders als das Dorf. */
export const toRallyTroops = (t: TroopCounts): RallyTroopsDTO => ({ slinger: t.slinger, clubber: t.clubman, rider: t.dinorider });

/** Was in Bauwerken, auf dem Heimweg und in Rallyes steckt (der Server rechnet genauso). */
export function boundTroops(a: AllianceDTO | null, rallies: RallyDTO[], uid: string, nowMs: number): { troops: TroopCounts; marches: number } {
  const b = builderReservation(a ? [a] : [], uid, nowMs);
  const r = rallyReservation(rallies, uid);
  const troops: TroopCounts = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const k of TROOP_TYPES) troops[k] = b.troops[k] + r.troops[k];
  return { troops, marches: b.marches ?? 0 };
}
