/**
 * Dino-Höhlen unter der Woche: Zugang der Besitzer, Züge durch die Kammern und der Kammerstand
 * (docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md). Reine Funktionen, Zahlen in src/shared/dinoCaves.ts.
 */
import type { DelveJobDTO, WorldStateDTO } from '../shared/apiTypes.ts';
import { CAVE_SPOTS, isCaveId } from '../shared/caveSpots.ts';
import { MAX_SQUAD_HEROES } from '../shared/combatPower.ts';
import { CHAMBER_COUNT } from '../shared/dinoCaves.ts';
import type { CaveContext } from './caveAttacks.ts';
import { cleanCounts } from './economyGather.ts';

type Refusal = { ok: false; code: string; error: string };
const no = (code: string, error: string): Refusal => ({ ok: false, code, error });

/** `fight`: der Kampf, mit dem die Besitzer die Höhle gewonnen haben. `easy`: Testschalter CAVE_EASY. */
export type CaveAccess = { ok: true; caveId: string; fight: number; easy: boolean } | Refusal;
type AccessContext = Pick<CaveContext, 'caves' | 'cavesOn' | 'caveOpen' | 'allianceOf' | 'easy'>;

const CLOSED = no('cave_closed', 'Diese Dino-Höhle ist zu, bis eine Allianz sie im Kampf gewinnt.');

/** Darf dieser Spieler in die Kammern? Wer beim Kampfende Mitglied der Besitzer-Allianz war und es noch ist. */
export function caveAccess(cc: AccessContext, uid: string, caveId: unknown): CaveAccess {
  if (!isCaveId(caveId)) return no('no_cave', 'Diese Dino-Höhle gibt es nicht.');
  const cave = cc.caves.caves[caveId];
  if (!cc.cavesOn()) return CLOSED;
  if (!cc.caveOpen(cave)) return no('locked', 'Dieses Gebiet liegt noch im Nebel.');
  if (!cave.owner) return CLOSED;
  if (cc.allianceOf(uid)?.allianceId !== cave.owner.allianceId) return no('not_owner', 'Hinein darf nur die Allianz, der diese Dino-Höhle gehört.');
  if (!cave.owner.members.includes(uid)) return no('joined_late', 'Hinein darf nur, wer beim Ende des letzten Kampfs schon in der Allianz war.');
  return { ok: true, caveId, fight: cc.caves.startsAt, easy: cc.easy === true };
}

/** Höhlen, in deren Kammern dieser Spieler gerade darf. */
export const openCaves = (cc: AccessContext, uid: string): string[] =>
  CAVE_SPOTS.map((s) => s.id).filter((id) => caveAccess(cc, uid, id).ok);

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const chamberNo = (v: unknown, min = 1) => Math.max(min, Math.min(CHAMBER_COUNT, Math.floor(num(v))));

function cleanDelve(raw: unknown): DelveJobDTO | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (typeof r.id !== 'string' || !isCaveId(r.caveId)) return null;
  return {
    id: r.id.slice(0, 64),
    caveId: r.caveId,
    fight: num(r.fight),
    from: chamberNo(r.from),
    to: chamberNo(r.to),
    reached: chamberNo(r.reached),
    victory: r.victory === true,
    heroIds: Array.isArray(r.heroIds) ? r.heroIds.filter((x): x is string => typeof x === 'string').slice(0, MAX_SQUAD_HEROES).map((x) => x.slice(0, 20)) : [],
    troops: cleanCounts(r.troops),
    wounded: cleanCounts(r.wounded),
    startedAt: num(r.startedAt),
    arriveAt: num(r.arriveAt),
    leavesAt: num(r.leavesAt),
    returnAt: num(r.returnAt),
  };
}

/** Höhlenzüge und Kammerstand aus einem gespeicherten Buch. Wer noch nie in einer Höhle war, hat keine Einträge. */
export function cleanCaveState(delves: unknown, chambers: unknown): Pick<WorldStateDTO, 'delves' | 'chambers'> {
  const jobs = (Array.isArray(delves) ? delves : []).map(cleanDelve).filter((j): j is DelveJobDTO => !!j).slice(0, CAVE_SPOTS.length);
  const saved = (chambers && typeof chambers === 'object' ? chambers : {}) as Record<string, { fight?: unknown; cleared?: unknown } | null | undefined>;
  const progress = CAVE_SPOTS.map(({ id }) => [id, { fight: num(saved[id]?.fight), cleared: chamberNo(saved[id]?.cleared, 0) }] as const)
    .filter(([, p]) => p.fight > 0 && p.cleared > 0);
  return { ...(jobs.length ? { delves: jobs } : {}), ...(progress.length ? { chambers: Object.fromEntries(progress) } : {}) };
}
