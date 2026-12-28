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
import type { CompletedHealingDTO, CompletedTrainingDTO, HealJobDTO, TroopJobDTO, TroopStateDTO, TroopCasualtyDTO, EconomyLedgerDTO } from '../shared/apiTypes.ts';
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
  return {
    tiers: cleanTiers(r.tiers),
    away: cleanTiers(r.away),
    jobs,
    heal: sanitizeHealJob(r.heal),
    ...(r.awaySeeded === true ? { awaySeeded: true } : {}),
    ...(r.casualties ? { casualties: cleanTiers(r.casualties) } : {}),
    ...(Array.isArray(r.pending) && r.pending.length > 0 ? { pending: cleanPending(r.pending) } : {}),
  };
}

const MAX_PENDING_CASUALTIES = 100;

function cleanPending(raw: unknown[]): TroopCasualtyDTO[] {
  const out: TroopCasualtyDTO[] = [];
  for (const e of raw) {
    const o = e && typeof e === 'object' ? (e as Record<string, unknown>) : {};
    const src = o.troops && typeof o.troops === 'object' ? (o.troops as Record<string, unknown>) : {};
    const troops = { slinger: 0, clubman: 0, dinorider: 0 };
    for (const tk of TROOP_TYPES) troops[tk] = Math.min(MAX_TROOPS_PER_TIER, Math.max(0, Math.floor(Number(src[tk]) || 0)));
    const mode = o.mode === 'infirmary' || o.mode === 'split' || o.mode === 'rally' ? o.mode : 'capacity';
    const dead = o.fallen && typeof o.fallen === 'object' ? (o.fallen as Record<string, unknown>) : {};
    const fallen = { slinger: 0, clubman: 0, dinorider: 0 };
    for (const tk of TROOP_TYPES) fallen[tk] = Math.min(troops[tk], Math.max(0, Math.floor(Number(dead[tk]) || 0)));
    if (typeof o.id === 'string' && TROOP_TYPES.some((tk) => troops[tk] > 0)) out.push({ id: o.id.slice(0, 80), mode, troops, ...(mode === 'rally' || (mode === 'capacity' && TROOP_TYPES.some((tk) => fallen[tk] > 0)) ? { fallen } : {}) });
  }
  return out.slice(-MAX_PENDING_CASUALTIES);
}

/** Merkt Verluste vor; abgebucht wird beim nächsten Abgleich. Jede Kennung nur einmal. */
export function queueCasualties(ledger: EconomyLedgerDTO, event: TroopCasualtyDTO): void {
  if (!ledger.troops) return;
  const list = ledger.troops.pending ?? [];
  if (list.some((e) => e.id === event.id)) return;
  const next = cleanPending([...list, event]);
  if (next.length > 0) ledger.troops.pending = next;
}

/** Dinoschwärme kommen alle 30 Sekunden: offene Verluste zu einer Buchung sammeln, damit die Liste nicht überläuft. */
export function queueSwarmCasualties(ledger: EconomyLedgerDTO, lost: TroopCasualtyDTO['troops'], nowMs: number): void {
  if (!ledger.troops) return;
  const open = ledger.troops.pending?.find((e) => e.id.startsWith('swarm:'));
  if (!open) return queueCasualties(ledger, { id: `swarm:${nowMs}`, mode: 'capacity', troops: lost });
  for (const tk of TROOP_TYPES) open.troops[tk] = Math.min(MAX_TROOPS_PER_TIER, open.troops[tk] + Math.max(0, Math.floor(lost[tk] || 0)));
}

/** Bucht vorgemerkte Verluste aus dem Dorf ab (niedrigste Stufe zuerst) und gibt sie zur Meldung zurück. */
export function applyPendingCasualties(state: TroopStateDTO): TroopCasualtyDTO[] {
  const done: TroopCasualtyDTO[] = [];
  for (const event of state.pending ?? []) {
    const troops = { slinger: 0, clubman: 0, dinorider: 0 };
    const byTier = emptyTiers();
    const pool = state.casualties ?? (state.casualties = emptyTiers());
    for (const tk of TROOP_TYPES) {
      let rem = event.troops[tk];
      for (let t = 1; t <= 8 && rem > 0; t++) {
        const take = Math.min(state.tiers[tk][t] || 0, rem);
        if (take <= 0) continue;
        state.tiers[tk][t] -= take;
        pool[tk][t] = Math.min(MAX_TROOPS_PER_TIER, (pool[tk][t] || 0) + take);
        byTier[tk][t] += take;
        troops[tk] += take;
        rem -= take;
      }
    }
    if (TROOP_TYPES.some((tk) => troops[tk] > 0)) done.push({ id: event.id, mode: event.mode, troops, byTier, ...(event.fallen ? { fallen: event.fallen } : {}) });
  }
  delete state.pending;
  return done;
}

const sumTier = (m: TierMap) => Object.values(m).reduce((a, b) => a + b, 0);
export const awayTotal = (state: TroopStateDTO, tk: TroopType) => sumTier(state.away[tk]) + (state.casualties ? sumTier(state.casualties[tk]) : 0);

/** Nimmt bis zu `want` Truppen aus dem Abwesend-Vorrat (niedrigste Stufe zuerst) und gibt die Herkunftsstufen zurück. */
export function takeFromAway(state: TroopStateDTO, tk: TroopType, want: number): TierMap {
  const out = emptyTierMap();
  let rem = Math.max(0, Math.floor(want));
  // Vom Server gebuchte Verluste zuerst, dann der übrige Abwesend-Vorrat
  for (const pool of [state.casualties, state.away]) {
    for (let t = 1; t <= 8 && rem > 0 && pool; t++) {
      const take = Math.min(pool[tk][t] || 0, rem);
      if (take > 0) {
        pool[tk][t] -= take;
        out[t] += take;
        rem -= take;
      }
    }
  }
  return out;
}

export function sanitizeHealJob(raw: unknown): HealJobDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const troops = { slinger: 0, clubman: 0, dinorider: 0 };
  const byTier = emptyTiers();
  const rawTroops = r.troops && typeof r.troops === 'object' ? (r.troops as Record<string, unknown>) : {};
  const rawBy = r.byTier && typeof r.byTier === 'object' ? cleanTiers(r.byTier) : undefined;
  let total = 0;
  for (const tk of TROOP_TYPES) {
    const n = Math.floor(Number(rawTroops[tk]));
    troops[tk] = Number.isFinite(n) && n > 0 ? Math.min(n, MAX_TROOPS_PER_TIER) : 0;
    byTier[tk] = rawBy ? rawBy[tk] : { ...emptyTierMap(), 1: troops[tk] };
    total += troops[tk];
  }
  const startedAt = Number(r.startedAt);
  const endsAt = Number(r.endsAt);
  if (total <= 0 || !Number.isFinite(startedAt) || !Number.isFinite(endsAt)) return null;
  const base = Number(r.baseDurationMs);
  const herbal = Math.floor(Number(r.herbalUsed ?? r.herbalUsedCount));
  return {
    troops,
    byTier,
    total,
    startedAt,
    endsAt,
    baseDurationMs: Number.isFinite(base) && base > 0 ? base : Math.max(1000, endsAt - startedAt),
    herbalUsed: Number.isFinite(herbal) && herbal > 0 ? herbal : 0,
  };
}

/** Bericht über Truppen, die schon außerhalb sind (Verwundete, Gefallene, in Rally): einmalige Startgutschrift. */
export function extractAwaySeed(blob: unknown): Record<TroopType, number> | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : {};
  if (!o.awaySeed || typeof o.awaySeed !== 'object') return undefined;
  const raw = o.awaySeed as Record<string, unknown>;
  const out = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const tk of TROOP_TYPES) {
    const n = Math.floor(Number(raw[tk]));
    out[tk] = Number.isFinite(n) && n > 0 ? Math.min(n, MAX_TROOPS_PER_TIER) : 0;
  }
  return out;
}

/** Übernimmt die Startgutschrift genau einmal (nur den Teil, den `away` noch nicht abdeckt). */
export function seedAway(state: TroopStateDTO, seed: Record<TroopType, number>): void {
  if (state.awaySeeded) return;
  for (const tk of TROOP_TYPES) {
    const missing = Math.max(0, seed[tk] - awayTotal(state, tk));
    if (missing > 0) state.away[tk][1] = Math.min(MAX_TROOPS_PER_TIER, (state.away[tk][1] || 0) + missing);
  }
  state.awaySeeded = true;
}

/** Schließt eine fällige Heilung ab: die Truppen kehren in ihre Herkunftsstufe zurück. */
export function completeHeal(state: TroopStateDTO, nowMs: number): CompletedHealingDTO | null {
  const job = state.heal;
  if (!job || job.endsAt > nowMs) return null;
  for (const tk of TROOP_TYPES) {
    for (let t = 1; t <= 8; t++) {
      state.tiers[tk][t] = Math.min(MAX_TROOPS_PER_TIER, (state.tiers[tk][t] || 0) + (job.byTier[tk][t] || 0));
    }
  }
  state.heal = null;
  return { troops: { ...job.troops }, byTier: structuredClone(job.byTier), total: job.total };
}

/** Bericht des Browsers: Stufen-Bestände und laufende Aufträge. `undefined`, wenn nichts gemeldet wurde. */
export function extractTroopReport(blob: unknown): { tiers: Tiers; jobs: TroopStateDTO['jobs']; heal: HealJobDTO | null; awaySeed?: Record<TroopType, number> } | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : {};
  if (!o.troopTiers || typeof o.troopTiers !== 'object') return undefined;
  const jobsRaw = o.activeTrainings && typeof o.activeTrainings === 'object' ? (o.activeTrainings as Record<string, unknown>) : {};
  const jobs = { slinger: null, clubman: null, dinorider: null } as TroopStateDTO['jobs'];
  for (const tk of TROOP_TYPES) jobs[tk] = sanitizeTroopJob(jobsRaw[tk], tk);
  return { tiers: cleanTiers(o.troopTiers), jobs, heal: sanitizeHealJob(o.activeHealing), awaySeed: extractAwaySeed(o) };
}

export interface TroopCompare {
  tiers: Tiers;
  away: Tiers;
  /** Server-Wert minus Bericht je Stufe (nur Abweichungen). */
  corrections: Partial<Record<TroopType, TierMap>>;
}

/** Stand im Buch minus Bericht je Stufe, nur Abweichungen. */
export function tierDifference(book: Tiers, reported: Tiers): TroopCompare['corrections'] {
  const out: TroopCompare['corrections'] = {};
  for (const tk of TROOP_TYPES) {
    const b = cleanTierMap(book[tk]);
    const rep = cleanTierMap(reported[tk]);
    for (let t = 1; t <= 8; t++) if (b[t] !== rep[t]) (out[tk] ??= {} as TierMap)[t] = b[t] - rep[t];
  }
  return out;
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
