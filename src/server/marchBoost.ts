/**
 * Tempo-Items: Sie verkürzen die restliche Zeit eines laufenden Marschs um 25 % oder 50 %.
 * Gilt für Jagd, Sammeln und Dino-Höhlen (Hin- und Rückweg) und den Weg zum Rallye-Starter samt Heimweg,
 * nicht für den gemeinsamen Marsch einer Rallye und nicht für den Vulkan.
 */
import type { DelveJobDTO, GatherJobDTO, HuntJobDTO } from '../shared/apiTypes.ts';
import { isLateJoiner, joinerArrivesAt, participantReturnAt, turnsBackAt } from '../shared/rallyJoin.ts';
import type { RallyDTO } from '../shared/rallyEngine.ts';

export const MARCH_BOOSTS: Record<string, number> = { march_boost_25: 0.25, march_boost_50: 0.5 };

const cutOf = (endMs: number, nowMs: number, pct: number) => Math.floor(Math.max(0, endMs - nowMs) * pct);

export function boostHunt(job: HuntJobDTO, nowMs: number, pct: number): boolean {
  if (nowMs >= job.returnAt) return false;
  const out = nowMs < job.arriveAt;
  const cut = cutOf(out ? job.arriveAt : job.returnAt, nowMs, pct);
  if (out) job.arriveAt -= cut;
  job.returnAt -= cut;
  return true;
}

export function boostGather(job: Pick<GatherJobDTO, 'arriveAt' | 'gatherEndsAt' | 'returnAt'>, nowMs: number, pct: number): boolean {
  if (nowMs < job.arriveAt) {
    // Alles Spätere rückt mit vor. An einer Sammelstelle steht es bis zur Ankunft auf der Ankunftszeit, beim Glutbrocken schon fest.
    const cut = cutOf(job.arriveAt, nowMs, pct);
    job.arriveAt -= cut;
    job.gatherEndsAt -= cut;
    job.returnAt -= cut;
    return true;
  }
  if (nowMs < job.gatherEndsAt || nowMs >= job.returnAt) return false;
  job.returnAt -= cutOf(job.returnAt, nowMs, pct);
  return true;
}

/** Zug durch eine Dino-Höhle: wie beim Sammeln, die Zeit in den Kammern bleibt. */
export function boostDelve(job: DelveJobDTO, nowMs: number, pct: number): boolean {
  const trip = { arriveAt: job.arriveAt, gatherEndsAt: job.leavesAt, returnAt: job.returnAt };
  if (!boostGather(trip, nowMs, pct)) return false;
  Object.assign(job, { arriveAt: trip.arriveAt, leavesAt: trip.gatherEndsAt, returnAt: trip.returnAt });
  return true;
}

/** Liefert die geänderte Rallye oder null, wenn dieser Marsch nicht (mehr) läuft oder nicht dem Spieler gehört. */
export function boostRallyMarch(rally: RallyDTO, uid: string, marchId: string, nowMs: number, pct: number): RallyDTO | null {
  const p = rally.participants.find((x) => x.playerId === uid);
  if (!p?.travelMs) return null;
  const prefix = `rj_${rally.rallyId}_${uid}_`;
  let changed: typeof p | null = null;
  if (marchId === `${prefix}out` && p.kickedAt === undefined) {
    const arrives = joinerArrivesAt(p);
    if (nowMs < arrives) changed = { ...p, outCutMs: (p.outCutMs || 0) + cutOf(arrives, nowMs, pct) };
  } else if (marchId === `${prefix}back`) {
    const end = participantReturnAt(rally, p);
    const start = isLateJoiner(rally, p) ? turnsBackAt(p) : rally.battleResult?.returnEndsAt;
    if (end !== null && start !== undefined && nowMs >= start && nowMs < end) {
      changed = { ...p, backCutMs: (p.backCutMs || 0) + cutOf(end, nowMs, pct) };
    }
  }
  return changed ? { ...rally, participants: rally.participants.map((x) => (x === p ? changed! : x)) } : null;
}
