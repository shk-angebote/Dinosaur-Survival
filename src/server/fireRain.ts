/**
 * Glutregen auf dem Server: welche Brocken wo liegen, welche vergeben sind und wer einen Trupp losschicken darf.
 * Den Stand der Brocken hält und speichert worldStore. Regeln und Zahlen: src/shared/fireRain.ts.
 */
import type { EconomyLedgerDTO, GatherJobDTO } from '../shared/apiTypes.ts';
import {
  FIRE_RAIN, fireRainTally, isFireChunkId, rollFireChunk,
  type FireChunkDTO, type FireRainDTO, type FireRainWindow,
} from '../shared/fireRain.ts';
import { homeTravelSec } from '../shared/heroSkills.ts';
import { MAX_HUNT_MARCHES } from '../shared/huntRules.ts';
import { FIRE_CHUNK_SUPPLY } from '../shared/companionRules.ts';
import { stableSupply } from './economyCompanions.ts';
import { ASH_ITEM } from '../shared/volcanicAsh.ts';
import { isNoSpawnSpot, pickFreeSpawnSpot, type ExclusionPoint, type SpawnAllowed } from '../shared/worldDinos.ts';
import { isMarching, marchCount, prepareSquad, type Reservation, type StartGatherRequest, type StartGatherResult } from './economyGather.ts';
import { hourlyProduction } from './economyShadow.ts';

/** Abstand zwischen zwei Brocken in Kartenfeldern, wie bei Sammelstellen. */
const CHUNK_DISTANCE = 22;

export interface FireRainState {
  /** Beginn und Ende des Regens, für den zuletzt Brocken gefallen sind. */
  startsAt: number;
  endsAt: number;
  chunks: FireChunkDTO[];
}

/** Gespeicherten Stand laden. Ist er unbrauchbar, fallen im laufenden Regen neue Brocken. */
export function sanitizeFireRain(raw: unknown): FireRainState {
  const { startsAt, endsAt, chunks } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (typeof startsAt !== 'number' || typeof endsAt !== 'number' || !(endsAt > startsAt) || !Array.isArray(chunks)) {
    return { startsAt: 0, endsAt: 0, chunks: [] };
  }
  const isPct = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 100;
  return {
    startsAt,
    endsAt,
    chunks: chunks.slice(0, 2 * FIRE_RAIN.maxChunks).flatMap((c): FireChunkDTO[] => {
      const { id, xPct, yPct, takenUntil } = (c ?? {}) as Record<string, unknown>;
      if (!isFireChunkId(id) || !isPct(xPct) || !isPct(yPct)) return [];
      return [{ id, xPct, yPct, ...(typeof takenUntil === 'number' && takenUntil > 0 ? { takenUntil } : {}) }];
    }),
  };
}

/** Sucht Plätze für die Brocken eines Regens. Ist kein Platz mit Abstand mehr frei, werden es weniger. */
export function placeFireChunks(startsAt: number, count: number, obstacles: ExclusionPoint[], rand: () => number, allowed: SpawnAllowed): FireChunkDTO[] {
  const blocked = [...obstacles];
  const chunks: FireChunkDTO[] = [];
  for (let i = 1; i <= count; i++) {
    const { gx, gy, xPct, yPct } = pickFreeSpawnSpot(blocked, rand, allowed);
    // Findet pickFreeSpawnSpot nichts Freies, gibt es am Ende auch einen Platz ohne Abstand zurück
    if (!allowed(gx, gy) || isNoSpawnSpot(gx, gy) || blocked.some((p) => Math.hypot(gx - p.gx, gy - p.gy) < p.minDist)) continue;
    blocked.push({ gx, gy, minDist: CHUNK_DISTANCE });
    chunks.push({ id: `fire_${startsAt.toString(36)}_${i}`, xPct, yPct });
  }
  return chunks;
}

/**
 * Bringt den Stand auf die aktuelle Zeit: Geborgene Brocken und nach dem Ende auch die übrigen verschwinden, zum neuen Regen
 * fallen neue (`place`). `window` ist null, wenn der Glutregen abgeschaltet ist.
 */
export function settleFireRain(
  state: FireRainState,
  window: FireRainWindow | null,
  nowMs: number,
  place: (startsAt: number) => FireChunkDTO[]
): { started: boolean; changed: boolean } {
  const before = state.chunks.length;
  if (!window) {
    state.chunks = [];
    return { started: false, changed: before > 0 };
  }
  const started = window.active && window.startsAt !== state.startsAt;
  // Von der Verwaltung vorzeitig beendet
  const cut = window.startsAt === state.startsAt && window.endsAt < state.endsAt;
  if (cut) state.endsAt = window.endsAt;
  const freeUntil = started ? 0 : state.endsAt;
  state.chunks = state.chunks.filter((c) => nowMs < (c.takenUntil ?? freeUntil));
  if (started) {
    state.startsAt = window.startsAt;
    state.endsAt = window.endsAt;
    state.chunks = [...state.chunks, ...place(window.startsAt)];
  }
  return { started, changed: started || cut || state.chunks.length !== before };
}

/** Was der Browser sieht. Fehlt ganz, wenn der Glutregen abgeschaltet ist. */
export const fireRainView = (state: FireRainState, window: FireRainWindow | null): FireRainDTO | undefined =>
  window ? { ...window, chunks: state.chunks } : undefined;

/** Meldung für „Server Ereignisse“ zum Beginn eines Regens. */
export const fireRainStartMessage = (rain: FireRainState): string =>
  `☄️ Glutregen! ${rain.chunks.filter((c) => !c.takenUntil).length} Glutbrocken liegen ${Math.round((rain.endsAt - rain.startsAt) / 60_000)} Minuten lang auf der Weltkarte. Jeder darf bis zu ${FIRE_RAIN.chunksPerPlayerAndRain} holen.`;

/**
 * Schickt einen Trupp zu einem Brocken. Wer zuerst losschickt, hat ihn sicher: Beute und alle Zeiten stehen sofort im Buch,
 * deshalb geht der Trupp auch dann nicht leer aus, wenn der Regen vorher endet. Abgeholt wird mit `gather_collect`.
 */
export function startFireChunk(
  ledger: EconomyLedgerDTO,
  rain: FireRainState | undefined,
  req: StartGatherRequest,
  nowMs: number,
  rand: () => number,
  reserved?: Reservation
): StartGatherResult {
  const w = ledger.world;
  if (!w) return { ok: false, code: 'no_world', error: 'Ausdauer ist noch nicht abgeglichen.' };
  if (!ledger.heroes || !ledger.troops) return { ok: false, code: 'no_ledger_data', error: 'Helden/Truppen sind noch nicht abgeglichen.' };
  const marchId = typeof req.marchId === 'string' ? req.marchId.slice(0, 64) : '';
  const chunk = rain?.chunks.find((c) => c.id === req.nodeId);
  if (!marchId || !rain || !chunk || nowMs >= rain.endsAt) return { ok: false, code: 'no_chunk', error: 'Dieser Glutbrocken ist nicht mehr da.' };
  if (isMarching(ledger, marchId)) return { ok: false, code: 'duplicate', error: 'Dieser Marsch läuft bereits.' };
  if (chunk.takenUntil) return { ok: false, code: 'chunk_taken', error: 'Zu diesem Glutbrocken ist schon ein Trupp unterwegs.' };
  const tally = fireRainTally(w.fireRain, rain.startsAt, nowMs);
  if (tally.chunks >= FIRE_RAIN.chunksPerPlayerAndRain) {
    return { ok: false, code: 'chunk_limit', error: `Du hast in diesem Glutregen schon ${FIRE_RAIN.chunksPerPlayerAndRain} Brocken geholt.` };
  }
  if (marchCount(ledger) + (reserved?.marches ?? 0) >= MAX_HUNT_MARCHES) return { ok: false, code: 'busy', error: 'Zu viele Trupps unterwegs.' };
  const prepared = prepareSquad(ledger, req, nowMs, reserved);
  if (!prepared.ok) return prepared;

  const { arriveAt, travelSec } = prepared.squad;
  const gatherEndsAt = arriveAt + FIRE_RAIN.salvageMs;
  const loot = rollFireChunk(hourlyProduction(ledger, ledger.inputs).stone, FIRE_RAIN.ashPerDay - tally.ash, rand);
  const items = { ...loot.items, ...stableSupply(ledger, FIRE_CHUNK_SUPPLY as Record<string, number>) };
  const job: GatherJobDTO = {
    id: marchId, nodeId: chunk.id, resource: 'stone', level: 1,
    ...prepared.squad,
    amount: loot.stone, items, xp: 0,
    gatherEndsAt, returnAt: gatherEndsAt + homeTravelSec(travelSec, prepared.squad.heroIds, ledger.heroes) * 1000, nodeVersion: 0, resolved: true,
  };
  chunk.takenUntil = gatherEndsAt;
  w.fireRain = { ...tally, chunks: tally.chunks + 1, ash: tally.ash + (loot.items[ASH_ITEM] ?? 0) };
  (w.gathers ??= []).push(job);
  return { ok: true, job };
}
