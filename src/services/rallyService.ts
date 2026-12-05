/**
 * Write-optimierter Allianz-Rally-Service (Firestore-Primärschicht + Server/Lokal-Fallback).
 *
 * Striktes Write-Budget:
 * - Phase A (Starten): 1 Write in 'rallies/{rallyId}' (status: 'gathering') + 1 Spieler-Reserve-Write.
 * - Phase A (Beitreten): Vorabprüfung (Zeit & Kapazität), dann 1 Write via arrayUnion + increment + 1 Spieler-Reserve-Write.
 * - Countdown: 0 Firestore-Writes! Alle Clients berechnen Restzeiten lokal aus gatherEndsAt / marchDurationMs / returnEndsAt.
 * - Phase B (Auswertung): Atomare runTransaction(db, ...) mit Sperre status='evaluating', dann einmaliger Write von battleResult & status='resolved'.
 * - Phase C (Lazy Return): Kein Massen-Update fremder Spieler! Jeder Teilnehmer holt ab returnEndsAt genau 1x lokal/Cloud ab und markiert claimed=true.
 */

import { gameNow } from '../game/gameClock';
import {
  arrayUnion,
  collection,
  doc,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  clampInt,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeId,
  sanitizeTribeName,
} from './firebaseClient';
import {
  canPlayerClaimRally,
  computeRallyTroopPower,
  DEFAULT_ACTIVE_SERVER_ID,
  DEFAULT_RALLY_MARCH_MS,
  DEFAULT_RALLY_MAX_CAPACITY,
  DEFAULT_RALLY_RETURN_MS,
  evaluateRallyCombat,
  isRallyDueForResolution,
  sanitizeRallyTroops,
  sumRallyTroops,
  type RallyBattleResultDTO,
  type RallyDTO,
  type RallyParticipantDTO,
  type RallyParticipantOutcomeDTO,
  type RallyStatus,
  type RallyTargetDTO,
  type RallyTroopsDTO,
} from '../shared/rallyEngine';

const LOCAL_RALLIES_STORAGE_KEY = 'glut_basalt_rallies_local_v1';

// In-Flight-Sperren pro Rally-ID verhindern parallele Transaktionen innerhalb derselben Client-Session
const resolvingRallyIds = new Set<string>();
const claimingRallyKeys = new Set<string>();

// --- Hilfsfunktionen zum sicheren Parsen ---

function normalizeStatus(raw: unknown): RallyStatus {
  if (raw === 'marching' || raw === 'evaluating' || raw === 'resolved') return raw;
  return 'gathering';
}

function parseTarget(raw: Record<string, unknown> | null | undefined): RallyTargetDTO {
  const t = raw || {};
  const rew = (t.rewardResources && typeof t.rewardResources === 'object'
    ? t.rewardResources
    : {}) as Record<string, unknown>;
  const hpMax = Math.max(100, Math.round(Number(t.hpMax || 5000)));
  const type = t.type === 'titan' || t.type === 'nest' ? t.type : 'dino_boss';
  return {
    targetId: sanitizeId(String(t.targetId || 'boss_unknown')) || 'boss_unknown',
    targetName: String(t.targetName || 'Dino-Boss').trim().slice(0, 64) || 'Dino-Boss',
    type,
    icon: String(t.icon || 'tyrannosaurus').trim().slice(0, 32) || 'tyrannosaurus',
    x: clampInt(Number(t.x ?? 600), 0, 1200),
    y: clampInt(Number(t.y ?? 600), 0, 1200),
    level: clampInt(Number(t.level || 1), 1, 100),
    power: Math.max(1, Math.round(Number(t.power || 1000))),
    hpMax,
    hpCurrent: clampInt(Number(t.hpCurrent ?? hpMax), 0, hpMax),
    rewardResources: {
      meat: Math.max(0, Math.floor(Number(rew.meat || 0))),
      wood: Math.max(0, Math.floor(Number(rew.wood || 0))),
      stone: Math.max(0, Math.floor(Number(rew.stone || 0))),
      fur: Math.max(0, Math.floor(Number(rew.fur || 0))),
    },
  };
}

function parseParticipant(raw: Record<string, unknown>): RallyParticipantDTO {
  const troops = sanitizeRallyTroops(raw.troops as Partial<RallyTroopsDTO> | undefined);
  const totalTroops = Math.max(0, Math.floor(Number(raw.totalTroops ?? sumRallyTroops(troops))));
  const power = Math.max(0, Math.round(Number(raw.power ?? computeRallyTroopPower(troops))));
  return {
    playerId: String(raw.playerId || ''),
    name: sanitizeTribeName(String(raw.name || 'Stamm')),
    troops,
    totalTroops,
    power,
    joinedAt: Math.max(0, Math.floor(Number(raw.joinedAt || gameNow()))),
    claimed: Boolean(raw.claimed),
  };
}

function parseBattleResult(raw: unknown): RallyBattleResultDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const br = raw as Record<string, unknown>;
  const outcomesRaw =
    br.participantOutcomes && typeof br.participantOutcomes === 'object'
      ? (br.participantOutcomes as Record<string, Record<string, unknown>>)
      : {};
  const participantOutcomes: Record<string, RallyParticipantOutcomeDTO> = {};
  for (const [pid, item] of Object.entries(outcomesRaw)) {
    if (!item || typeof item !== 'object') continue;
    const lootObj = (item.loot && typeof item.loot === 'object' ? item.loot : {}) as Record<
      string,
      unknown
    >;
    participantOutcomes[pid] = {
      surviving: sanitizeRallyTroops(item.surviving as Partial<RallyTroopsDTO> | undefined),
      wounded: sanitizeRallyTroops(item.wounded as Partial<RallyTroopsDTO> | undefined),
      dead: sanitizeRallyTroops(item.dead as Partial<RallyTroopsDTO> | undefined),
      loot: {
        meat: Math.max(0, Math.floor(Number(lootObj.meat || 0))),
        wood: Math.max(0, Math.floor(Number(lootObj.wood || 0))),
        stone: Math.max(0, Math.floor(Number(lootObj.stone || 0))),
        fur: Math.max(0, Math.floor(Number(lootObj.fur || 0))),
      },
    };
  }
  return {
    victory: Boolean(br.victory),
    totalRallyPower: Math.max(0, Math.round(Number(br.totalRallyPower || 0))),
    targetPower: Math.max(1, Math.round(Number(br.targetPower || 1))),
    lossRate: Math.min(1, Math.max(0, Number(br.lossRate || 0))),
    battleTimestamp: Math.max(0, Math.floor(Number(br.battleTimestamp || gameNow()))),
    returnEndsAt: Math.max(0, Math.floor(Number(br.returnEndsAt || gameNow()))),
    participantOutcomes,
  };
}

export function parseRallyDoc(id: string, d: Record<string, unknown>): RallyDTO {
  const participantsRaw = Array.isArray(d.participants) ? d.participants : [];
  const participants = participantsRaw
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map(parseParticipant);

  const createdAt = Math.max(1, Math.floor(Number(d.createdAt || gameNow())));
  const gatherEndsAt = Math.max(createdAt, Math.floor(Number(d.gatherEndsAt || createdAt + 180000)));
  const maxTroopCapacity = clampInt(
    Number(d.maxTroopCapacity || DEFAULT_RALLY_MAX_CAPACITY),
    1,
    5000000
  );
  const currentTroopCount = clampInt(
    Number(d.currentTroopCount ?? participants.reduce((s, p) => s + p.totalTroops, 0)),
    0,
    maxTroopCapacity
  );

  return {
    rallyId: sanitizeId(String(d.rallyId || id)) || id,
    serverId: sanitizeId(String(d.serverId || DEFAULT_ACTIVE_SERVER_ID)) || DEFAULT_ACTIVE_SERVER_ID,
    allianceId: sanitizeId(String(d.allianceId || '')),
    leaderId: String(d.leaderId || ''),
    leaderName: sanitizeTribeName(String(d.leaderName || 'Anführer')),
    target: parseTarget(d.target as Record<string, unknown> | undefined),
    status: normalizeStatus(d.status),
    createdAt,
    gatherEndsAt,
    marchDurationMs: clampInt(Number(d.marchDurationMs || DEFAULT_RALLY_MARCH_MS), 5000, 3600000),
    returnDurationMs: clampInt(
      Number(d.returnDurationMs || DEFAULT_RALLY_RETURN_MS),
      5000,
      3600000
    ),
    maxTroopCapacity,
    currentTroopCount,
    participants,
    battleResult: parseBattleResult(d.battleResult),
  };
}

// --- Lokaler Fallback-Speicher (für Offline-Modus / Gast ohne Server) ---

const localListeners = new Set<() => void>();

function readLocalRallies(): RallyDTO[] {
  try {
    const raw = localStorage.getItem(LOCAL_RALLIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => parseRallyDoc(String(item?.rallyId || ''), item));
  } catch {
    return [];
  }
}

function writeLocalRallies(list: RallyDTO[]): void {
  try {
    localStorage.setItem(LOCAL_RALLIES_STORAGE_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
  localListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

function isFirestoreRallyMode(): boolean {
  return Boolean(auth.currentUser);
}

// --- Server-API Fallback für Gast-Modus (wenn Node-Backend erreichbar) ---

async function apiJson<T>(
  path: string,
  opts: { method?: 'GET' | 'POST'; token?: string | null; body?: unknown } = {}
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) {
    headers.Authorization = `Bearer ${opts.token}`;
  }
  const resp = await fetch(path, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || `HTTP ${resp.status}`);
  }
  return data;
}

// --- Öffentliche Rally-Service-Schnittstelle ---

export interface StartRallyInput {
  serverId?: string;
  allianceId: string;
  leaderId: string;
  leaderName: string;
  target: RallyTargetDTO;
  troops: RallyTroopsDTO;
  power: number;
  gatherDurationMs: number;
  marchDurationMs?: number;
  returnDurationMs?: number;
  maxTroopCapacity?: number;
  authToken?: string | null;
}

export interface JoinRallyInput {
  rally: RallyDTO;
  playerId: string;
  playerName: string;
  troops: RallyTroopsDTO;
  power: number;
  authToken?: string | null;
}

export interface RallyActionResult<T = RallyDTO> {
  ok: boolean;
  rally?: T;
  outcome?: RallyParticipantOutcomeDTO;
  error?: string;
  alreadyHandled?: boolean;
}

/**
 * Abonniert alle Rallies einer Allianz auf demselben Server.
 * - Bei Google/Firebase Auth: genau 1 gebundener Firestore onSnapshot-Listener (kein Polling!).
 * - Filterung nach serverId und Sortierung nach createdAt erfolgen clientseitig (kein Composite-Index nötig).
 */
export function subscribeAllianceRallies(params: {
  serverId?: string;
  allianceId: string | null;
  authToken?: string | null;
  onUpdate: (rallies: RallyDTO[], source: 'firestore' | 'server' | 'local') => void;
  onError?: (message: string) => void;
}): Unsubscribe {
  const serverId = sanitizeId(params.serverId || DEFAULT_ACTIVE_SERVER_ID) || DEFAULT_ACTIVE_SERVER_ID;
  const allianceId = params.allianceId ? sanitizeId(params.allianceId) : '';

  if (!allianceId) {
    params.onUpdate([], isFirestoreRallyMode() ? 'firestore' : 'local');
    return () => {};
  }

  // 1. Primärmodus: Cloud Firestore (echtzeitfähig, 0 Polling)
  if (isFirestoreRallyMode()) {
    const path = 'rallies';
    const q = query(
      collection(db, path),
      where('allianceId', '==', allianceId),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list: RallyDTO[] = [];
        snap.forEach((docSnap) => {
          const parsed = parseRallyDoc(docSnap.id, docSnap.data() as Record<string, unknown>);
          if (parsed.serverId === serverId) {
            list.push(parsed);
          }
        });
        list.sort((a, b) => b.createdAt - a.createdAt);
        params.onUpdate(list, 'firestore');
      },
      (error) => {
        params.onError?.(error instanceof Error ? error.message : String(error));
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Fehler bereits strukturiert geloggt
        }
      }
    );
  }

  // 2. Gast-/Fallback-Modus: Einmaliger Abruf vom Node-Server (+ Live-Updates über lokale Store-Events)
  let cancelled = false;
  const emitLocal = () => {
    if (cancelled) return;
    const filtered = readLocalRallies()
      .filter((r) => r.serverId === serverId && r.allianceId === allianceId)
      .sort((a, b) => b.createdAt - a.createdAt);
    params.onUpdate(filtered, 'local');
  };

  void (async () => {
    try {
      const qs = new URLSearchParams({ serverId, allianceId });
      const res = await apiJson<{ ok: boolean; rallies: RallyDTO[] }>(`/api/v1/rallies?${qs.toString()}`, {
        token: params.authToken,
      });
      if (!cancelled && res.ok && Array.isArray(res.rallies)) {
        const parsed = res.rallies
          .map((r) => parseRallyDoc(r.rallyId, r as unknown as Record<string, unknown>))
          .sort((a, b) => b.createdAt - a.createdAt);
        params.onUpdate(parsed, 'server');
        return;
      }
    } catch {
      // Fallback auf localStorage
    }
    emitLocal();
  })();

  const onLocalChange = () => emitLocal();
  localListeners.add(onLocalChange);

  const onServerRallyEvent = (ev: Event) => {
    const customEv = ev as CustomEvent<RallyDTO>;
    const updated = customEv.detail;
    if (!updated || updated.allianceId !== allianceId || updated.serverId !== serverId) return;
    // Server-Push direkt übernehmen, ohne neuen HTTP-Read
    const qs = new URLSearchParams({ serverId, allianceId });
    void apiJson<{ ok: boolean; rallies: RallyDTO[] }>(`/api/v1/rallies?${qs.toString()}`, {
      token: params.authToken,
    })
      .then((res) => {
        if (!cancelled && res.ok && Array.isArray(res.rallies)) {
          params.onUpdate(
            res.rallies
              .map((r) => parseRallyDoc(r.rallyId, r as unknown as Record<string, unknown>))
              .sort((a, b) => b.createdAt - a.createdAt),
            'server'
          );
        }
      })
      .catch(() => {});
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('glut_rally_server_update', onServerRallyEvent);
  }

  return () => {
    cancelled = true;
    localListeners.delete(onLocalChange);
    if (typeof window !== 'undefined') {
      window.removeEventListener('glut_rally_server_update', onServerRallyEvent);
    }
  };
}

/**
 * Phase A — Rally starten:
 * Schreibt genau 1x in 'rallies/{rallyId}' (status: 'gathering').
 */
export async function startAllianceRally(input: StartRallyInput): Promise<RallyActionResult> {
  const cleanTroops = sanitizeRallyTroops(input.troops);
  const totalTroops = sumRallyTroops(cleanTroops);
  if (totalTroops <= 0) {
    return { ok: false, error: 'Bitte mindestens 1 Einheit für die Rally auswählen.' };
  }

  const maxCap = clampInt(input.maxTroopCapacity || DEFAULT_RALLY_MAX_CAPACITY, 1, 5000000);
  if (totalTroops > maxCap) {
    return { ok: false, error: `Truppenanzahl überschreitet das Rally-Limit (${maxCap.toLocaleString('de-DE')}).` };
  }

  const now = gameNow();
  const gatherDurationMs = clampInt(input.gatherDurationMs, 15000, 30 * 60 * 1000);
  const marchDurationMs = clampInt(input.marchDurationMs || DEFAULT_RALLY_MARCH_MS, 5000, 3600000);
  const returnDurationMs = clampInt(input.returnDurationMs || DEFAULT_RALLY_RETURN_MS, 5000, 3600000);
  const serverId = sanitizeId(input.serverId || DEFAULT_ACTIVE_SERVER_ID) || DEFAULT_ACTIVE_SERVER_ID;
  const allianceId = sanitizeId(input.allianceId);
  const rallyId = sanitizeId(`rally_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`);

  const leaderParticipant: RallyParticipantDTO = {
    playerId: input.leaderId,
    name: sanitizeTribeName(input.leaderName),
    troops: cleanTroops,
    totalTroops,
    power: Math.max(1, Math.round(input.power || computeRallyTroopPower(cleanTroops))),
    joinedAt: now,
    claimed: false,
  };

  const rallyDoc: RallyDTO = {
    rallyId,
    serverId,
    allianceId,
    leaderId: input.leaderId,
    leaderName: sanitizeTribeName(input.leaderName),
    target: parseTarget(input.target as unknown as Record<string, unknown>),
    status: 'gathering',
    createdAt: now,
    gatherEndsAt: now + gatherDurationMs,
    marchDurationMs,
    returnDurationMs,
    maxTroopCapacity: maxCap,
    currentTroopCount: totalTroops,
    participants: [leaderParticipant],
    battleResult: null,
  };

  // 1. Firestore-Write (genau 1 Write in rallies/{rallyId})
  if (isFirestoreRallyMode()) {
    const path = `rallies/${rallyId}`;
    try {
      await setDoc(doc(db, 'rallies', rallyId), rallyDoc);
      return { ok: true, rally: rallyDoc };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      try {
        handleFirestoreError(error, OperationType.CREATE, path);
      } catch {
        // strukturiert geloggt
      }
      return { ok: false, error: `Rally konnte nicht in Firestore erstellt werden: ${msg}` };
    }
  }

  // 2. Server-Fallback (Gast-Modus)
  try {
    const res = await apiJson<{ ok: boolean; rally: RallyDTO }>('/api/v1/rallies/start', {
      method: 'POST',
      token: input.authToken,
      body: rallyDoc,
    });
    if (res.ok && res.rally) {
      return { ok: true, rally: res.rally };
    }
  } catch {
    // Lokaler Fallback
  }

  const localList = readLocalRallies();
  writeLocalRallies([rallyDoc, ...localList]);
  return { ok: true, rally: rallyDoc };
}

/**
 * Phase A — Rally beitreten:
 * Vorabprüfung: gameNow() < gatherEndsAt & currentTroopCount + joinCount <= maxTroopCapacity.
 * Schreibt per arrayUnion(...) und increment(joinCount) genau 1x ins Rally-Dokument.
 */
export async function joinAllianceRally(input: JoinRallyInput): Promise<RallyActionResult> {
  const { rally } = input;
  const cleanTroops = sanitizeRallyTroops(input.troops);
  const joinCount = sumRallyTroops(cleanTroops);
  const now = gameNow();

  if (joinCount <= 0) {
    return { ok: false, error: 'Bitte mindestens 1 Einheit zum Beitreten auswählen.' };
  }
  if (rally.status !== 'gathering' || now >= rally.gatherEndsAt) {
    return { ok: false, error: 'Die Sammelphase dieser Rally ist bereits abgelaufen.' };
  }
  if (rally.participants.some((p) => p.playerId === input.playerId)) {
    return { ok: false, error: 'Du nimmst bereits an dieser Rally teil.' };
  }
  if (rally.currentTroopCount + joinCount > rally.maxTroopCapacity) {
    const free = Math.max(0, rally.maxTroopCapacity - rally.currentTroopCount);
    return {
      ok: false,
      error: `Maximale Rally-Kapazität überschritten (noch ${free.toLocaleString('de-DE')} Plätze frei).`,
    };
  }

  const newParticipant: RallyParticipantDTO = {
    playerId: input.playerId,
    name: sanitizeTribeName(input.playerName),
    troops: cleanTroops,
    totalTroops: joinCount,
    power: Math.max(1, Math.round(input.power || computeRallyTroopPower(cleanTroops))),
    joinedAt: now,
    claimed: false,
  };

  // 1. Firestore-Write (genau 1 Write per arrayUnion + increment)
  if (isFirestoreRallyMode()) {
    const path = `rallies/${rally.rallyId}`;
    try {
      await updateDoc(doc(db, 'rallies', rally.rallyId), {
        participants: arrayUnion(newParticipant),
        currentTroopCount: increment(joinCount),
      });
      return {
        ok: true,
        rally: {
          ...rally,
          currentTroopCount: rally.currentTroopCount + joinCount,
          participants: [...rally.participants, newParticipant],
        },
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      try {
        handleFirestoreError(error, OperationType.UPDATE, path);
      } catch {
        // strukturiert geloggt
      }
      return { ok: false, error: `Beitritt fehlgeschlagen: ${msg}` };
    }
  }

  // 2. Server-Fallback
  try {
    const res = await apiJson<{ ok: boolean; rally: RallyDTO }>('/api/v1/rallies/join', {
      method: 'POST',
      token: input.authToken,
      body: {
        rallyId: rally.rallyId,
        participant: newParticipant,
      },
    });
    if (res.ok && res.rally) {
      return { ok: true, rally: res.rally };
    }
  } catch (err) {
    // Wenn der Server ausdrücklich fachlich ablehnt, Fehler durchreichen
    if (err instanceof Error && !err.message.includes('Failed to fetch') && !err.message.includes('HTTP 404')) {
      return { ok: false, error: err.message };
    }
  }

  // 3. Lokaler Fallback
  const list = readLocalRallies();
  const idx = list.findIndex((r) => r.rallyId === rally.rallyId);
  if (idx < 0) return { ok: false, error: 'Rally nicht gefunden.' };
  const targetRally = list[idx];
  if (targetRally.status !== 'gathering' || now >= targetRally.gatherEndsAt) {
    return { ok: false, error: 'Sammelphase abgelaufen.' };
  }
  if (targetRally.currentTroopCount + joinCount > targetRally.maxTroopCapacity) {
    return { ok: false, error: 'Maximale Rally-Kapazität erreicht.' };
  }
  const updated: RallyDTO = {
    ...targetRally,
    currentTroopCount: targetRally.currentTroopCount + joinCount,
    participants: [...targetRally.participants, newParticipant],
  };
  list[idx] = updated;
  writeLocalRallies(list);
  return { ok: true, rally: updated };
}

/**
 * Phase B — Einmalige Kampfauswertung (March & Resolution):
 * Nutzt Firestore runTransaction(db, ...), um status zuerst atomar auf 'evaluating' zu sperren,
 * sobald gameNow() >= (gatherEndsAt + marchDurationMs) gilt, und schreibt danach exakt einmal
 * das vollständige battleResult + status='resolved' + returnEndsAt.
 */
export async function evaluateAndResolveRallyIfDue(
  rally: RallyDTO,
  authToken?: string | null
): Promise<RallyActionResult> {
  const now = gameNow();
  if (!isRallyDueForResolution(rally, now)) {
    return { ok: false, alreadyHandled: true };
  }
  if (resolvingRallyIds.has(rally.rallyId)) {
    return { ok: false, alreadyHandled: true };
  }

  resolvingRallyIds.add(rally.rallyId);
  try {
    // 1. Firestore-Primärmodus: Atomare Sperre + einmalige Auswertung
    if (isFirestoreRallyMode()) {
      const ref = doc(db, 'rallies', rally.rallyId);
      const path = `rallies/${rally.rallyId}`;
      try {
        // Schritt 1: Atomar in runTransaction sperren (status -> 'evaluating')
        const lockedRally = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return null;
          const current = parseRallyDoc(snap.id, snap.data() as Record<string, unknown>);
          if (current.status !== 'gathering' && current.status !== 'marching') {
            return null; // Ein anderer Client wertet bereits aus oder hat abgeschlossen
          }
          if (gameNow() < current.gatherEndsAt + current.marchDurationMs) {
            return null;
          }
          tx.update(ref, { status: 'evaluating' });
          return { ...current, status: 'evaluating' as RallyStatus };
        });

        if (!lockedRally) {
          return { ok: true, alreadyHandled: true };
        }

        // Schritt 2: Deterministische Kampfformel & 1x Schreiben des Endergebnisses
        const { battleResult, updatedTarget } = evaluateRallyCombat(lockedRally, gameNow());
        await updateDoc(ref, {
          status: 'resolved',
          battleResult,
          target: updatedTarget,
        });

        return {
          ok: true,
          rally: {
            ...lockedRally,
            status: 'resolved',
            battleResult,
            target: updatedTarget,
          },
        };
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        try {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } catch {
          // strukturiert geloggt
        }
        return { ok: false, error: msg };
      }
    }

    // 2. Server-Fallback (Gast-Modus)
    try {
      const res = await apiJson<{ ok: boolean; rally?: RallyDTO; alreadyHandled?: boolean }>(
        '/api/v1/rallies/resolve',
        {
          method: 'POST',
          token: authToken,
          body: { rallyId: rally.rallyId },
        }
      );
      if (res.ok) {
        return { ok: true, rally: res.rally, alreadyHandled: res.alreadyHandled };
      }
    } catch {
      // Lokaler Fallback
    }

    // 3. Lokaler Fallback
    const list = readLocalRallies();
    const idx = list.findIndex((r) => r.rallyId === rally.rallyId);
    if (idx < 0) return { ok: false, alreadyHandled: true };
    const current = list[idx];
    if (!isRallyDueForResolution(current, gameNow())) {
      return { ok: true, alreadyHandled: true };
    }
    const { battleResult, updatedTarget } = evaluateRallyCombat(current, gameNow());
    const resolved: RallyDTO = {
      ...current,
      status: 'resolved',
      battleResult,
      target: updatedTarget,
    };
    list[idx] = resolved;
    writeLocalRallies(list);
    return { ok: true, rally: resolved };
  } finally {
    resolvingRallyIds.delete(rally.rallyId);
  }
}

/**
 * Phase C — Lazy Truppenrückkehr (Lazy Return / Claim):
 * Wird niemals für fremde Spieler ausgeführt!
 * Prüft atomar, ob gameNow() >= returnEndsAt und participant.claimed === false,
 * markiert participants[i].claimed = true im Rally-Dokument und liefert das eigene Outcome
 * zurück, damit der Caller exakt 1 Update auf das eigene Spielerprofil ausführen kann.
 */
export async function claimOwnRallyReturn(params: {
  rally: RallyDTO;
  playerId: string;
  authToken?: string | null;
}): Promise<RallyActionResult> {
  const { rally, playerId } = params;
  const now = gameNow();
  if (!canPlayerClaimRally(rally, playerId, now)) {
    return { ok: false, alreadyHandled: true };
  }

  const claimKey = `${rally.rallyId}:${playerId}`;
  if (claimingRallyKeys.has(claimKey)) {
    return { ok: false, alreadyHandled: true };
  }

  claimingRallyKeys.add(claimKey);
  try {
    // 1. Firestore-Primärmodus: Atomare Transaktion gegen Mehrfachabholung
    if (isFirestoreRallyMode()) {
      const ref = doc(db, 'rallies', rally.rallyId);
      const path = `rallies/${rally.rallyId}`;
      try {
        const result = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return null;
          const current = parseRallyDoc(snap.id, snap.data() as Record<string, unknown>);
          if (current.status !== 'resolved' || !current.battleResult) return null;
          if (gameNow() < current.battleResult.returnEndsAt) return null;

          const pIdx = current.participants.findIndex((p) => p.playerId === playerId);
          if (pIdx < 0 || current.participants[pIdx].claimed) return null;

          const outcome = current.battleResult.participantOutcomes[playerId];
          if (!outcome) return null;

          const updatedParticipants = current.participants.map((p, idx) =>
            idx === pIdx ? { ...p, claimed: true } : p
          );

          tx.update(ref, { participants: updatedParticipants });
          return {
            rally: { ...current, participants: updatedParticipants },
            outcome,
          };
        });

        if (!result) {
          return { ok: false, alreadyHandled: true };
        }
        return { ok: true, rally: result.rally, outcome: result.outcome };
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        try {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } catch {
          // strukturiert geloggt
        }
        return { ok: false, error: msg };
      }
    }

    // 2. Server-Fallback
    try {
      const res = await apiJson<{
        ok: boolean;
        rally?: RallyDTO;
        outcome?: RallyParticipantOutcomeDTO;
        alreadyHandled?: boolean;
      }>('/api/v1/rallies/claim', {
        method: 'POST',
        token: params.authToken,
        body: { rallyId: rally.rallyId },
      });
      if (res.ok && res.outcome) {
        return { ok: true, rally: res.rally, outcome: res.outcome };
      }
      if (res.alreadyHandled) {
        return { ok: false, alreadyHandled: true };
      }
    } catch {
      // Lokaler Fallback
    }

    // 3. Lokaler Fallback
    const list = readLocalRallies();
    const idx = list.findIndex((r) => r.rallyId === rally.rallyId);
    if (idx < 0) return { ok: false, alreadyHandled: true };
    const current = list[idx];
    if (!canPlayerClaimRally(current, playerId, gameNow())) {
      return { ok: false, alreadyHandled: true };
    }
    const outcome = current.battleResult!.participantOutcomes[playerId];
    const updatedParticipants = current.participants.map((p) =>
      p.playerId === playerId ? { ...p, claimed: true } : p
    );
    const updated: RallyDTO = { ...current, participants: updatedParticipants };
    list[idx] = updated;
    writeLocalRallies(list);
    return { ok: true, rally: updated, outcome };
  } finally {
    claimingRallyKeys.delete(claimKey);
  }
}
