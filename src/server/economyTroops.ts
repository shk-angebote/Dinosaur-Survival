/**
 * Truppen im Server-Wirtschaftsbuch (M4b). Reine Funktionen.
 *
 * Der Server kennt pro Truppentyp die Stufen-Bestände zu Hause ("tiers"), die Ausbildungs-/Aufwertungsaufträge
 * ("jobs") und eine Gutschrift "away" für alles, was das Dorf verlassen hat (Rally, Verwundete, Gefallene).
 * Abgleich mit dem Browser-Bericht:
 *  - weniger gemeldet = Verlust/Abmarsch: Server folgt, die Differenz wandert in "away"
 *  - mehr gemeldet = nur im Rahmen von "away" erlaubt (Rückkehr, Heilung, Wiederbelebung), der Rest wird abgelehnt
 *  - neue Truppen entstehen nur aus abgeschlossenen Server-Aufträgen
 */
import type { CompletedTrainingDTO, TroopJobDTO, TroopStateDTO } from '../shared/apiTypes.ts';
import { TROOP_TYPES, getMaxUnlockedTroopTier, isTroopType, type TroopType } from '../shared/troopRules.ts';

export const MAX_TROOPS_PER_TIER = 10_000_000;
type TierMap = Record<number, number>;
type Tiers = Record<TroopType, TierMap>;

export function emptyTierMap(): TierMap {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 };
}
export function emptyTiers(): Tiers {
  return { slinger: emptyTierMap(), clubman: emptyTierMap(), dinorider: emptyTierMap() };
}
export function emptyTroopState(): TroopStateDTO {
  return { tiers: emptyTiers(), away: emptyTiers(), jobs: { slinger: null, clubman: null, dinorider: null } };
}

function cleanTierMap(raw: unknown): TierMap {
  const out = emptyTierMap();
  if (!raw || typeof raw !== 'object') return out;
  for (let t = 1; t <= 8; t++) {
    const n = Math.floor(Number((raw as Record<string, unknown>)[t]));
    out[t] = Number.isFinite(n) && n > 0 ? Math.min(n, MAX_TROOPS_PER_TIER) : 0;
  }
  return out;
}
function cleanTiers(raw: unknown): Tiers {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return { slinger: cleanTierMap(o.slinger), clubman: cleanTierMap(o.clubman), dinorider: cleanTierMap(o.dinorider) };
}

export function sanitizeTroopJob(raw: unknown, type: TroopType): TroopJobDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const count = Math.floor(Number(r.count));
  const startedAt = Number(r.startedAt);
  const endsAt = Number(r.endsAt);
  const toTier = Math.floor(Number(r.toTier));
  const mode = r.mode === 'upgrade' ? 'upgrade' : 'train';
  if (!(count > 0) || count > MAX_TROOPS_PER_TIER || !Number.isFinite(startedAt) || !Number.isFinite(endsAt)) return null;
  if (!(toTier >= 1 && toTier <= 8)) return null;
  const fromTier = Math.floor(Number(r.fromTier));
  return {
    troopType: type,
    count,
    mode,
    ...(mode === 'upgrade' && fromTier >= 1 && fromTier <= 8 ? { fromTier } : {}),
    toTier,
    startedAt,
    endsAt,
  };
}

export function sanitizeTroopState(raw: unknown): TroopStateDTO {
  if (!raw || typeof raw !== 'object') return emptyTroopState();
  const r = raw as Record<string, unknown>;
  const jobsRaw = r.jobs && typeof r.jobs === 'object' ? (r.jobs as Record<string, unknown>) : {};
  const jobs = { slinger: null, clubman: null, dinorider: null } as TroopStateDTO['jobs'];
  for (const tk of TROOP_TYPES) jobs[tk] = sanitizeTroopJob(jobsRaw[tk], tk);
  return { tiers: cleanTiers(r.tiers), away: cleanTiers(r.away), jobs };
}

/** Bericht des Browsers: Stufen-Bestände und laufende Aufträge. `undefined`, wenn nichts gemeldet wurde. */
export function extractTroopReport(blob: unknown): { tiers: Tiers; jobs: TroopStateDTO['jobs'] } | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : {};
  if (!o.troopTiers || typeof o.troopTiers !== 'object') return undefined;
  const jobsRaw = o.activeTrainings && typeof o.activeTrainings === 'object' ? (o.activeTrainings as Record<string, unknown>) : {};
  const jobs = { slinger: null, clubman: null, dinorider: null } as TroopStateDTO['jobs'];
  for (const tk of TROOP_TYPES) jobs[tk] = sanitizeTroopJob(jobsRaw[tk], tk);
  return { tiers: cleanTiers(o.troopTiers), jobs };
}

export interface TroopCompare {
  tiers: Tiers;
  away: Tiers;
  /** Server-Wert minus Bericht je Stufe (nur Abweichungen). */
  corrections: Partial<Record<TroopType, TierMap>>;
}

/**
 * Vergleicht den Bericht mit dem bekannten Stand (ohne neu fertige Aufträge).
 * Gleichzeitiger Verlust und Zugang in verschiedenen Stufen (Rückkehr landet im Browser in der Höchststufe)
 * hebt sich auf, der Rest folgt den Regeln aus dem Kopfkommentar.
 */
export function compareTroops(base: TroopStateDTO, reported: Tiers): TroopCompare {
  const tiers = emptyTiers();
  const away = cleanTiers(base.away);
  const corrections: TroopCompare['corrections'] = {};
  for (const tk of TROOP_TYPES) {
    const b = cleanTierMap(base.tiers[tk]);
    const rep = reported[tk];
    const loss = emptyTierMap();
    const gain = emptyTierMap();
    let lossSum = 0;
    let gainSum = 0;
    for (let t = 1; t <= 8; t++) {
      if (rep[t] < b[t]) {
        loss[t] = b[t] - rep[t];
        lossSum += loss[t];
      } else if (rep[t] > b[t]) {
        gain[t] = rep[t] - b[t];
        gainSum += gain[t];
      }
    }
    // Umbuchung zwischen Stufen: gleiche Mengen heben sich auf
    let matched = Math.min(lossSum, gainSum);
    for (let t = 1; t <= 8 && matched > 0; t++) {
      const take = Math.min(loss[t], matched);
      loss[t] -= take;
      matched -= take;
    }
    matched = Math.min(lossSum, gainSum);
    for (let t = 1; t <= 8 && matched > 0; t++) {
      const take = Math.min(gain[t], matched);
      gain[t] -= take;
      matched -= take;
    }
    const final = { ...b };
    for (let t = 1; t <= 8; t++) {
      if (loss[t] > 0) {
        final[t] -= loss[t];
        away[tk][t] = Math.min(MAX_TROOPS_PER_TIER, away[tk][t] + loss[t]);
      }
    }
    let wantBack = 0;
    for (let t = 1; t <= 8; t++) wantBack += gain[t];
    for (let t = 1; t <= 8 && wantBack > 0; t++) {
      const take = Math.min(away[tk][t], wantBack);
      if (take > 0) {
        final[t] += take;
        away[tk][t] -= take;
        wantBack -= take;
      }
    }
    tiers[tk] = final;
    const diff: TierMap = {};
    for (let t = 1; t <= 8; t++) if (final[t] !== rep[t]) diff[t] = final[t] - rep[t];
    if (Object.keys(diff).length > 0) corrections[tk] = diff;
  }
  return { tiers, away, corrections };
}

/** Schließt fällige Aufträge ab und bucht die Truppen in die Stufen-Bestände. */
export function completeTroopJobs(state: TroopStateDTO, nowMs: number): CompletedTrainingDTO[] {
  const done: CompletedTrainingDTO[] = [];
  for (const tk of TROOP_TYPES) {
    const job = state.jobs[tk];
    if (!job || job.endsAt > nowMs) continue;
    state.tiers[tk][job.toTier] = Math.min(MAX_TROOPS_PER_TIER, (state.tiers[tk][job.toTier] || 0) + job.count);
    state.jobs[tk] = null;
    done.push({ troopType: tk, count: job.count, mode: job.mode, fromTier: job.fromTier ?? null, toTier: job.toTier });
  }
  return done;
}

export { getMaxUnlockedTroopTier, isTroopType };
