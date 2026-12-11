/**
 * Wirtschaftsbuch des Servers (M2b). Reine Rechenlogik ohne Netzwerk und ohne Speicher.
 *
 * Der Server kennt für jeden Spieler den maßgeblichen Bestand an Fleisch, Holz, Stein und Fell. Bei jedem Abgleich:
 *   1. Produktion seit dem letzten Abgleich nachrechnen (gemeinsame Regeln, Serverzeit, deterministisches Wetter),
 *   2. angemeldete Gutschriften prüfen (Grund-Code, Obergrenze pro Stunde, keine Doppelzählung),
 *   3. gemeldeten Bestand vergleichen: weniger = Ausgabe (Server folgt), mehr = unerklärter Überschuss (abgelehnt).
 * Glut, Moral, Bevölkerung, Gebäude und die Eingaben der Produktion kommen vorläufig vom Browser.
 */

import type {
  EconomyClaimDTO,
  EconomyClaimStatus,
  EconomyLedgerDTO,
  EconomySyncResponse,
  ResourceKey,
} from '../shared/apiTypes.ts';
import { SHADOW_ONLINE_MAX_GAP_MS, projectEconomy, tolerance, type ShadowInputs, type ShadowState } from './economyShadow.ts';
import { extractShadowSnapshot } from './economyShadowTracker.ts';
import { advanceLedger, sanitizeBuildState, type AdvanceResult } from './economyCommands.ts';

export const RESOURCE_KEYS: readonly ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];

/** Obergrenzen für angemeldete Gutschriften pro Rohstoff und Stunde (Übergangslösung bis M3 bis M5). */
export const CLAIM_LIMITS_PER_HOUR: Record<string, number> = {
  crate: 25_000,
  hunt_loot: 5_000,
  expedition_loot: 5_000,
  world_loot: 5_000,
  gift_code: 10_000,
  trade: 5_000,
  daily_reward: 5_000,
  refund: 5_000,
  volcano_loot: 5_000,
  hero_cave: 5_000,
  mailbox: 10_000,
  other: 500,
};

export const CLAIM_WINDOW_MS = 3_600_000;
export const MAX_CLAIMS_PER_REQUEST = 50;
export const MAX_SEEN_CLAIM_IDS = 100;
const MAX_CLAIM_AMOUNT = 1e9;

const zero = (): Record<ResourceKey, number> => ({ meat: 0, wood: 0, stone: 0, fur: 0 });

// ------------------------------------------------------------ Gutschriften einlesen

export function sanitizeClaims(raw: unknown): EconomyClaimDTO[] {
  if (!Array.isArray(raw)) return [];
  const out: EconomyClaimDTO[] = [];
  for (const item of raw.slice(0, MAX_CLAIMS_PER_REQUEST)) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    if (typeof c.id !== 'string' || c.id.length === 0 || c.id.length > 64) continue;
    const reason = typeof c.reason === 'string' ? c.reason.slice(0, 40) : 'other';
    const amounts: Partial<Record<ResourceKey, number>> = {};
    const rawAmounts = c.amounts && typeof c.amounts === 'object' ? (c.amounts as Record<string, unknown>) : {};
    for (const key of RESOURCE_KEYS) {
      const n = Number(rawAmounts[key]);
      if (Number.isFinite(n) && n > 0) amounts[key] = Math.min(n, MAX_CLAIM_AMOUNT);
    }
    out.push({ id: c.id, reason, amounts });
  }
  return out;
}

// ------------------------------------------------------------ Buch anlegen, prüfen, umwandeln

type Snapshot = NonNullable<ReturnType<typeof extractShadowSnapshot>>;

function ledgerFromSnapshot(snap: Snapshot, nowMs: number): EconomyLedgerDTO {
  return {
    atMs: nowMs,
    resources: { ...snap.state.resources },
    ember: snap.state.ember,
    morale: snap.state.morale,
    pop: { ...snap.state.pop },
    buildings: structuredClone(snap.state.buildings),
    inputs: structuredClone(snap.inputs),
    usage: {},
    seenClaimIds: [],
  };
}

function ledgerToShadowState(ledger: EconomyLedgerDTO): ShadowState {
  return {
    resources: { ...ledger.resources },
    ember: ledger.ember,
    morale: ledger.morale,
    pop: { ...ledger.pop },
    buildings: structuredClone(ledger.buildings),
  };
}

/**
 * Prüft ein aus der Weltdatei geladenes Buch. Gibt null zurück, wenn es unbrauchbar ist
 * (dann beginnt das Buch beim nächsten Abgleich neu).
 */
export function sanitizeLedger(raw: unknown): EconomyLedgerDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>;
  const state = {
    resources: r.resources,
    ember: r.ember,
    morale: r.morale,
    pop: r.pop,
    buildings: r.buildings,
    economyInputs: r.inputs,
  };
  const snap = extractShadowSnapshot(state);
  if (!snap || !Number.isFinite(Number(r.atMs)) || Number(r.atMs) <= 0) return null;
  const ledger = ledgerFromSnapshot(snap, Number(r.atMs));

  if (r.usage && typeof r.usage === 'object') {
    for (const [reason, u] of Object.entries<any>(r.usage).slice(0, 20)) {
      if (!u || typeof u !== 'object') continue;
      const used = zero();
      for (const key of RESOURCE_KEYS) {
        const n = Number(u.used?.[key]);
        used[key] = Number.isFinite(n) && n > 0 ? n : 0;
      }
      const start = Number(u.windowStartMs);
      if (Number.isFinite(start) && start > 0) ledger.usage[reason.slice(0, 40)] = { windowStartMs: start, used };
    }
  }
  if (r.build) ledger.build = sanitizeBuildState(r.build);
  if (Number.isFinite(Number(r.sapphires)) && Number(r.sapphires) >= 0) ledger.sapphires = Math.floor(Number(r.sapphires));
  if (Array.isArray(r.seenClaimIds)) {
    ledger.seenClaimIds = r.seenClaimIds
      .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64)
      .slice(-MAX_SEEN_CLAIM_IDS);
  }
  return ledger;
}

// ------------------------------------------------------------ Bauschleifen aus dem Browser-Bericht

/** Bauschleifen und Saphire, wie der Browser sie meldet. Gilt nur für die einmalige Übernahme (M3a). */
function extractBuildReport(blob: unknown) {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : {};
  const build = sanitizeBuildState({
    slot1: o.activeBuild,
    slot2: o.activeBuild2,
    secondQueueUntil: o.secondBuildQueueUnlockedUntil,
    secondQueuePermanent: o.isSecondBuildQueuePermanent,
  });
  const sap = Number(o.sapphires);
  const sapphires = Number.isFinite(sap) && sap >= 0 ? Math.floor(sap) : undefined;
  return { build, sapphires };
}

function levelsOf(buildings: Record<string, { level: number; workers: number }>): Record<string, number> {
  return Object.fromEntries(Object.entries(buildings).map(([id, b]) => [id, b.level]));
}

// ------------------------------------------------------------ Abgleich

export interface ReconcileDiagnostics {
  mode: 'initial' | 'online' | 'offline';
  /** Rohstoffe, bei denen der Browser weniger gemeldet hat als erwartet (normale Ausgaben). */
  spends: Partial<Record<ResourceKey, number>>;
  /** Überschuss ohne angemeldete Gutschrift: abgelehnt. */
  surplus: Partial<Record<ResourceKey, number>>;
  /** Gutschriften, die nicht vollständig zugelassen wurden. */
  claimIssues: { id: string; reason: string; status: EconomyClaimStatus }[];
}

export type ReconcileResult =
  | { ok: true; ledger: EconomyLedgerDTO; response: EconomySyncResponse; diagnostics: ReconcileDiagnostics }
  | { ok: false; error: string };

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function reconcileEconomy(
  prev: EconomyLedgerDTO | undefined,
  stateBlob: unknown,
  rawClaims: unknown,
  uid: string,
  nowMs: number,
  options: { authoritative: boolean }
): ReconcileResult {
  const snap = extractShadowSnapshot(stateBlob);
  if (!snap) return { ok: false, error: 'Ungültige Wirtschaftsdaten.' };
  const claims = sanitizeClaims(rawClaims);
  const reported = snap.state.resources;
  const report = extractBuildReport(stateBlob);

  // Erster Abgleich: Der gemeldete Stand wird einmalig übernommen, angemeldete Gutschriften sind darin enthalten.
  if (!prev) {
    const ledger = ledgerFromSnapshot(snap, nowMs);
    if (options.authoritative) {
      ledger.build = report.build;
      if (report.sapphires !== undefined) ledger.sapphires = report.sapphires;
    }
    for (const c of claims) ledger.seenClaimIds.push(c.id);
    ledger.seenClaimIds = ledger.seenClaimIds.slice(-MAX_SEEN_CLAIM_IDS);
    return {
      ok: true,
      ledger,
      response: {
        ok: true,
        authoritative: options.authoritative,
        mode: 'initial',
        serverTimeMs: nowMs,
        resources: { ...reported },
        corrections: zero(),
        acknowledgedClaimIds: claims.map((c) => c.id),
        claimResults: claims.map((c) => ({ id: c.id, status: 'approved' as const })),
        ...(options.authoritative
          ? { build: ledger.build, buildingLevels: levelsOf(ledger.buildings), completed: [], sapphires: ledger.sapphires }
          : {}),
      },
      diagnostics: { mode: 'initial', spends: {}, surplus: {}, claimIssues: [] },
    };
  }

  // 1. Produktion nachrechnen
  // Bei übernommenen Bauschleifen (M3a) schließt der Server Ausbauten selbst ab und rechnet stückweise.
  const managed = options.authoritative && Boolean(prev.build);
  const adv: AdvanceResult | null = managed ? advanceLedger(prev, uid, nowMs) : null;
  const projection = managed
    ? null
    : projectEconomy(ledgerToShadowState(prev), prev.inputs as ShadowInputs, uid, prev.atMs, nowMs);
  const syncMode: 'online' | 'offline' = projection
    ? projection.mode
    : nowMs - prev.atMs > SHADOW_ONLINE_MAX_GAP_MS
      ? 'offline'
      : 'online';
  const expected: Record<ResourceKey, number> = { ...(adv ? adv.ledger.resources : projection!.state.resources) };

  // 2. Gutschriften prüfen
  const usage = structuredClone(prev.usage);
  const seen = new Set(prev.seenClaimIds);
  const seenList = [...prev.seenClaimIds];
  const claimResults: { id: string; status: EconomyClaimStatus }[] = [];
  const claimIssues: ReconcileDiagnostics['claimIssues'] = [];

  for (const claim of claims) {
    if (seen.has(claim.id)) {
      claimResults.push({ id: claim.id, status: 'duplicate' });
      continue;
    }
    seen.add(claim.id);
    seenList.push(claim.id);

    const reasonKey = claim.reason in CLAIM_LIMITS_PER_HOUR ? claim.reason : 'other';
    const limit = CLAIM_LIMITS_PER_HOUR[reasonKey];
    let u = usage[reasonKey];
    if (!u || nowMs - u.windowStartMs >= CLAIM_WINDOW_MS || nowMs < u.windowStartMs) {
      u = { windowStartMs: nowMs, used: zero() };
      usage[reasonKey] = u;
    }

    let wanted = 0;
    let granted = 0;
    for (const key of RESOURCE_KEYS) {
      const want = claim.amounts[key] || 0;
      const allowed = Math.max(0, Math.min(want, limit - u.used[key]));
      wanted += want;
      granted += allowed;
      u.used[key] += allowed;
      expected[key] += allowed;
    }
    const status: EconomyClaimStatus =
      granted >= wanted ? 'approved' : granted <= 0 ? 'rejected' : 'partial';
    claimResults.push({ id: claim.id, status });
    if (status !== 'approved') claimIssues.push({ id: claim.id, reason: claim.reason, status });
  }

  // 3. Vergleichen
  const finalRes = zero();
  const spends: Partial<Record<ResourceKey, number>> = {};
  const surplus: Partial<Record<ResourceKey, number>> = {};
  for (const key of RESOURCE_KEYS) {
    const tol = tolerance(expected[key]);
    if (!options.authoritative) {
      finalRes[key] = reported[key];
    } else if (reported[key] < expected[key] - tol) {
      finalRes[key] = Math.max(0, reported[key]);
      spends[key] = expected[key] - reported[key];
    } else if (reported[key] > expected[key] + tol) {
      finalRes[key] = expected[key];
      surplus[key] = reported[key] - expected[key];
    } else {
      finalRes[key] = expected[key];
    }
  }

  const ledger: EconomyLedgerDTO = {
    atMs: nowMs,
    resources: finalRes,
    ember: snap.state.ember,
    morale: snap.state.morale,
    pop: { ...snap.state.pop },
    buildings: adv
      ? Object.fromEntries(
          Object.entries(adv.ledger.buildings).map(([id, b]) => [
            id,
            { level: b.level, workers: snap.state.buildings[id]?.workers ?? b.workers },
          ])
        )
      : structuredClone(snap.state.buildings),
    inputs: structuredClone(snap.inputs),
    usage,
    seenClaimIds: seenList.slice(-MAX_SEEN_CLAIM_IDS),
    ...(adv
      ? { build: structuredClone(adv.ledger.build) }
      : options.authoritative
        ? { build: report.build } // Übernahme bei alten Büchern ohne Bauschleifen
        : prev.build
          ? { build: structuredClone(prev.build) }
          : {}),
    ...(report.sapphires !== undefined
      ? { sapphires: report.sapphires }
      : typeof prev.sapphires === 'number'
        ? { sapphires: prev.sapphires }
        : {}),
  };

  const corrections = zero();
  for (const key of RESOURCE_KEYS) corrections[key] = options.authoritative ? round3(finalRes[key] - reported[key]) : 0;

  return {
    ok: true,
    ledger,
    response: {
      ok: true,
      authoritative: options.authoritative,
      mode: syncMode,
      serverTimeMs: nowMs,
      resources: finalRes,
      corrections,
      acknowledgedClaimIds: claimResults.map((r) => r.id),
      claimResults,
      ...(options.authoritative
        ? {
            build: ledger.build,
            buildingLevels: levelsOf(ledger.buildings),
            completed: adv ? adv.completed : [],
            sapphires: ledger.sapphires,
          }
        : {}),
    },
    diagnostics: { mode: syncMode, spends, surplus, claimIssues },
  };
}
