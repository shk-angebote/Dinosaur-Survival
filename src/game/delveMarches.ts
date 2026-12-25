/**
 * Höhlentrupps als Märsche im Browser: Sie belegen Marschplätze, Truppen und Helden und haben eine Karte auf der Weltkarte.
 * Sie entstehen allein aus der Liste des Servers, deshalb stehen sie auch auf einem anderen Gerät und nach langer Abwesenheit da.
 */
import type { DelveJobDTO } from '../shared/apiTypes.ts';
import { CAVE_SPOTS, cavePoint } from '../shared/caveSpots.ts';
import { DELVE } from '../shared/dinoCaves.ts';

export interface DelveMarch {
  id: string;
  kind: 'delve';
  job: DelveJobDTO;
  targetName: string;
  targetTileX: number;
  targetTileY: number;
  targetX: number;
  targetY: number;
  heroes: string[];
  troops: DelveJobDTO['troops'];
  phase: 'marching_out' | 'exploring' | 'marching_back';
  startedAt: number;
  phaseEndsAt: number;
  travelSec: number;
}

/** Setzt Abschnitt und Uhr nach der Serverzeit. In der Höhle zählt sie zum geplanten Ende, damit sie eine Niederlage nicht vorher verrät. */
export function advanceDelveMarch(march: DelveMarch, nowMs: number): void {
  const { startedAt, arriveAt, leavesAt, returnAt, from, to } = march.job;
  const [phase, since, until] =
    nowMs < arriveAt ? (['marching_out', startedAt, arriveAt] as const)
    : nowMs < leavesAt ? (['exploring', arriveAt, arriveAt + (to - from + 1) * DELVE.chamberMs] as const)
    : (['marching_back', leavesAt, returnAt] as const);
  Object.assign(march, { phase, startedAt: since, phaseEndsAt: until });
}

function delveMarch(job: DelveJobDTO, nowMs: number): DelveMarch {
  const spot = CAVE_SPOTS.find((s) => s.id === job.caveId)!;
  const { xPct, yPct } = cavePoint(job.caveId)!;
  const march: DelveMarch = {
    id: job.id, kind: 'delve', job,
    targetName: spot.name, targetTileX: spot.x, targetTileY: spot.y, targetX: xPct, targetY: yPct,
    heroes: job.heroIds, troops: job.troops,
    phase: 'marching_out', startedAt: job.startedAt, phaseEndsAt: job.arriveAt,
    travelSec: Math.round((job.arriveAt - job.startedAt) / 1000),
  };
  advanceDelveMarch(march, nowMs);
  return march;
}

/** Ersetzt die Höhlentrupps durch die Liste des Servers; alle anderen Märsche bleiben. Sie stehen vorn, damit die Karten nicht springen. */
export function syncDelveMarches<T extends { id: string; kind?: string }>(marches: readonly T[] | undefined, delves: readonly DelveJobDTO[] | undefined, nowMs: number): (T | DelveMarch)[] {
  return [...(delves ?? []).map((job) => delveMarch(job, nowMs)), ...(marches ?? []).filter((m) => m.kind !== 'delve')];
}
