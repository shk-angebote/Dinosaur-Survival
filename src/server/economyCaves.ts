/**
 * Dino-Höhlen unter der Woche: Zugang der Besitzer, Züge durch die Kammern und der Kammerstand
 * (docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md). Reine Funktionen, Zahlen in src/shared/dinoCaves.ts.
 */
import type { DelveJobDTO, EconomyLedgerDTO, WorldStateDTO } from '../shared/apiTypes.ts';
import { CAVE_SPOTS, isCaveId } from '../shared/caveSpots.ts';
import { MAX_SQUAD_HEROES, huntSquadPower } from '../shared/combatPower.ts';
import { CAVE_ENTRY, CHAMBER_COUNT, DELVE, clearedChambers, delveLoot, delveWounded, planDelve } from '../shared/dinoCaves.ts';
import { DINO_HUNT_STAMINA_COST, MAX_HUNT_MARCHES } from '../shared/huntRules.ts';
import type { CaveContext } from './caveAttacks.ts';
import { squadLossFactor, troopBonusPct } from './economyCombat.ts';
import { companionAttackPct, companionLossFactor } from '../shared/companionRules.ts';
import { spendSkill } from './economyCompanions.ts';
import { cleanCompanion, cleanCounts, isMarching, marchCount, prepareHuntSquad, type Reservation } from './economyGather.ts';
import { queueCasualties } from './economyTroops.ts';

type Refusal = { ok: false; code: string; error: string };
const no = (code: string, error: string): Refusal => ({ ok: false, code, error });

/** `fight`: der Kampf, mit dem die Besitzer die Höhle gewonnen haben. `easy`: Testschalter CAVE_EASY. */
export type CaveAccess = { ok: true; caveId: string; fight: number; easy: boolean } | Refusal;
type AccessContext = Pick<CaveContext, 'caves' | 'cavesOn' | 'caveOpen' | 'allianceOf' | 'easy'>;

const NO_CAVE = no('no_cave', 'Diese Dino-Höhle gibt es nicht.');
const CLOSED = no('cave_closed', 'Diese Dino-Höhle ist zu, bis eine Allianz sie im Kampf gewinnt.');

/** Darf dieser Spieler in die Kammern? Wer beim Kampfende Mitglied der Besitzer-Allianz war und es noch ist. */
export function caveAccess(cc: AccessContext, uid: string, caveId: unknown): CaveAccess {
  if (!isCaveId(caveId)) return NO_CAVE;
  const cave = cc.caves.caves[caveId];
  if (!cc.cavesOn()) return CLOSED;
  if (!cc.caveOpen(cave)) return no('locked', 'Dieses Gebiet liegt noch im Nebel.');
  if (!cave.owner) return CLOSED;
  if (cc.allianceOf(uid)?.allianceId !== cave.owner.allianceId) return no('not_owner', CAVE_ENTRY.notOwner);
  if (!cave.owner.members.includes(uid)) return no('joined_late', CAVE_ENTRY.joinedLate);
  return { ok: true, caveId, fight: cc.caves.startsAt, easy: cc.easy === true };
}

/** Höhlen, in deren Kammern dieser Spieler gerade darf. */
export const openCaves = (cc: AccessContext, uid: string): string[] =>
  CAVE_SPOTS.map((s) => s.id).filter((id) => caveAccess(cc, uid, id).ok);

/**
 * Schickt einen Trupp durch die Kammern bis `depth`; er beginnt hinter der letzten geräumten. Wie weit er kommt, steht sofort fest.
 * Beute, Fortschritt und Verwundete bucht erst collectDelve. `access`, `travelSec` und `reserved` bestimmt der Server.
 */
export function startDelve(
  ledger: EconomyLedgerDTO,
  access: CaveAccess | undefined,
  req: { marchId?: unknown; depth?: unknown; heroIds?: unknown; troops?: unknown; travelSec?: number; companionId?: unknown; companionSkill?: unknown },
  nowMs: number,
  rand: () => number,
  reserved?: Reservation
): { ok: true; job: DelveJobDTO } | Refusal {
  const w = ledger.world;
  if (!w) return no('no_world', 'Ausdauer ist noch nicht abgeglichen.');
  const marchId = typeof req.marchId === 'string' ? req.marchId.slice(0, 64) : '';
  if (!access || !marchId) return NO_CAVE;
  if (!access.ok) return access;
  const { caveId, fight, easy } = access;
  if (isMarching(ledger, marchId)) return no('duplicate', 'Dieser Marsch läuft bereits.');
  if (w.delves?.some((d) => d.caveId === caveId)) return no('cave_busy', 'In dieser Dino-Höhle ist schon ein Trupp von dir unterwegs.');
  const from = clearedChambers(w.chambers, caveId, fight) + 1;
  if (from > CHAMBER_COUNT) return no('all_cleared', 'Du hast hier schon alle Kammern geräumt. Nach dem nächsten Kampf sind sie wieder bewohnt.');
  const to = Number.isInteger(req.depth) ? (req.depth as number) : 0;
  if (to < 1 || to > CHAMBER_COUNT) return no('invalid_depth', 'Diese Kammer gibt es nicht.');
  if (to < from) return no('invalid_depth', 'Diese Kammer hast du schon geräumt.');
  if (marchCount(ledger) + (reserved?.marches ?? 0) >= MAX_HUNT_MARCHES) return no('busy', 'Zu viele Trupps unterwegs.');
  const squad = prepareHuntSquad(ledger, req, null, reserved, nowMs);
  if (!squad.ok) return squad;

  const { heroIds, troops, travelSec, companion } = squad;
  const completed = ledger.inputs.completedTechs;
  const cut = squadLossFactor(ledger, heroIds, 'pve') * companionLossFactor(companion?.bonus);
  const steps = planDelve({
    from, to, troops, easy, lossFactor: cut,
    powerOf: (left, species) => huntSquadPower(heroIds, left, species, ledger.heroes!, ledger.gear, troopBonusPct(ledger) + companionAttackPct(companion?.bonus, 'dinos'), completed, ledger.troops?.tiers).total,
  });
  const lost = steps.findIndex((s) => rand() >= s.chance);
  const victory = lost < 0;
  const reached = victory ? to : from + lost;
  const standing = steps[victory ? steps.length - 1 : lost - 1]?.standing ?? troops;
  const arriveAt = nowMs + travelSec * 1000;
  const leavesAt = arriveAt + (reached - from + 1) * DELVE.chamberMs;
  const job: DelveJobDTO = {
    id: marchId, caveId, fight, from, to, reached, victory, heroIds, troops,
    ...(companion ? { companion } : {}),
    wounded: delveWounded(troops, standing, victory, cut),
    startedAt: nowMs, arriveAt, leavesAt, returnAt: leavesAt + travelSec * 1000,
  };
  w.stamina -= DINO_HUNT_STAMINA_COST;
  spendSkill(ledger, companion, nowMs);
  w.delves = [...(w.delves ?? []), job];
  return { ok: true, job };
}

/** Der Trupp ist zurück: Beute, Fortschritt und Verwundete, genau einmal. Geht auch, wenn die Höhle inzwischen zu ist. */
export function collectDelve(ledger: EconomyLedgerDTO, marchId: string | undefined, nowMs: number): { ok: true; job: DelveJobDTO; items: Record<string, number> } | Refusal {
  const { world: w, inventory } = ledger;
  if (!w || !inventory) return no('no_world', 'Märsche sind noch nicht abgeglichen.');
  const job = w.delves?.find((d) => d.id === marchId);
  if (!job) return no('no_delve', 'Höhlentrupp nicht gefunden.');
  if (nowMs < job.returnAt) return no('not_ready', 'Der Höhlentrupp ist noch unterwegs.');
  const items = job.victory ? delveLoot(job.caveId, job.from, job.to) : {};
  for (const [id, qty] of Object.entries(items)) inventory[id] = (inventory[id] ?? 0) + qty;
  if (job.victory) w.chambers = { ...w.chambers, [job.caveId]: { fight: job.fight, cleared: job.to } };
  // Die Marsch-Kennung wählt der Browser: Mit einer schon benutzten fielen die Verwundeten sonst unter den Tisch
  queueCasualties(ledger, { id: `delve:${job.startedAt}:${job.caveId}`, mode: 'infirmary', troops: job.wounded });
  w.delves = w.delves!.filter((d) => d !== job);
  return { ok: true, job, items };
}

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
    ...cleanCompanion(r.companion),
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
