/**
 * Allianz-Rally-Service: spricht mit dem Spielserver, mit lokalem Ersatzspeicher, wenn dieser nicht antwortet.
 * Countdowns rechnet jeder Browser aus den Zeitstempeln der Rally. Die Rückkehr bucht der Server von allein.
 */

import { resetHeaders } from './gameApiClient';
import { gameNow } from '../game/gameClock';
import { isFortress } from '../shared/rallyPower';
import { clampInt, sanitizeId, sanitizeTribeName } from './firebaseClient';

type Unsubscribe = () => void;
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

import { isSettlementRallyTarget, SETTLEMENT_RALLY_BLOCKED } from '../shared/settlementActions';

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
  const type = t.type === 'titan' || t.type === 'nest' || t.type === 'volcano' || t.type === 'dodo' ? t.type : 'dino_boss';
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
    ...(Array.isArray(raw.heroIds) ? { heroIds: raw.heroIds.slice(0, 3).map(String) } : {}),
    ...(Array.isArray(raw.heroNames) ? { heroNames: raw.heroNames.slice(0, 3).map((n) => String(n).slice(0, 28)) } : {}),
    ...(Number(raw.skillPct) > 0 ? { skillPct: Number(raw.skillPct) } : {}),
    ...(Number(raw.leadSkillPct) > 0 ? { leadSkillPct: Number(raw.leadSkillPct) } : {}),
    ...(Number(raw.leadHeroPower) > 0 ? { leadHeroPower: Number(raw.leadHeroPower) } : {}),
    ...(Number(raw.heroBase) > 0 ? { heroBase: Math.round(Number(raw.heroBase)) } : {}),
    ...(Number(raw.auraPct) > 0 ? { auraPct: Number(raw.auraPct) } : {}),
    ...(Number(raw.leadAuraPct) > 0 ? { leadAuraPct: Number(raw.leadAuraPct) } : {}),
    ...(Number(raw.vipPct) > 0 ? { vipPct: Number(raw.vipPct) } : {}),
    ...(raw.reserved === true ? { reserved: true } : {}),
    ...(raw.auto === true ? { auto: true } : {}),
    ...(Number(raw.kickedAt) > 0 ? { kickedAt: Number(raw.kickedAt) } : {}),
    ...(Number(raw.travelMs) > 0 ? { travelMs: Math.floor(Number(raw.travelMs)) } : {}),
    ...(Number(raw.outCutMs) > 0 ? { outCutMs: Math.floor(Number(raw.outCutMs)) } : {}),
    ...(Number(raw.backCutMs) > 0 ? { backCutMs: Math.floor(Number(raw.backCutMs)) } : {}),
    ...(raw.from && typeof raw.from === 'object' ? { from: raw.from as { tileX: number; tileY: number } } : {}),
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
    ...(br.missed === true ? { missed: true } : {}),
    ...(br.cancelled === true ? { cancelled: true } : {}),
    ...(br.reinforced === true ? { reinforced: true } : {}),
    totalRallyPower: Math.max(0, Math.round(Number(br.totalRallyPower || 0))),
    targetPower: Math.max(1, Math.round(Number(br.targetPower || 1))),
    lossRate: Math.min(1, Math.max(0, Number(br.lossRate || 0))),
    battleTimestamp: Math.max(0, Math.floor(Number(br.battleTimestamp || gameNow()))),
    returnEndsAt: Math.max(0, Math.floor(Number(br.returnEndsAt || gameNow()))),
    participantOutcomes,
    ...(Array.isArray(br.ranking) ? { ranking: br.ranking as RallyBattleResultDTO['ranking'] } : {}),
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
    ...(typeof d.bossSpawn === 'number' ? { bossSpawn: d.bossSpawn } : {}),
    ...(d.volcanoBooked === true ? { volcanoBooked: true } : {}),
    ...(d.boosted && typeof d.boosted === 'object' ? { boosted: d.boosted as RallyDTO['boosted'] } : {}),
    ...(d.gatherTile && typeof d.gatherTile === 'object' ? { gatherTile: d.gatherTile as { tileX: number; tileY: number } } : {}),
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

// --- Server-API ---

async function apiJson<T>(
  path: string,
  opts: { method?: 'GET' | 'POST'; token?: string | null; body?: unknown } = {}
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) {
    headers.Authorization = `Bearer ${opts.token}`;
    Object.assign(headers, resetHeaders());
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
  heroIds?: string[];
  heroNames?: string[];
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
  heroIds?: string[];
  heroNames?: string[];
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
 * Einmaliger Abruf vom Server, danach Aktualisierung über Server-Meldungen.
 */
export function subscribeAllianceRallies(params: {
  serverId?: string;
  allianceId: string | null;
  authToken?: string | null;
  onUpdate: (rallies: RallyDTO[], source: 'server' | 'local') => void;
  onError?: (message: string) => void;
}): Unsubscribe {
  const serverId = sanitizeId(params.serverId || DEFAULT_ACTIVE_SERVER_ID) || DEFAULT_ACTIVE_SERVER_ID;
  const allianceId = params.allianceId ? sanitizeId(params.allianceId) : '';

  if (!allianceId) {
    params.onUpdate([], 'local');
    return () => {};
  }

  // Einmaliger Abruf vom Server (+ Live-Updates über lokale Store-Events)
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
 * Meldet die neue Rally an den Server (status: 'gathering').
 */
/** Vulkan- und Nest-Rallyes zählen als Angriff auf Spieler-Gebiet: bei brennendem Feuerring erst fragen. */
async function confirmRingLoss(target: { type?: string } | undefined): Promise<boolean> {
  if (!target || (target.type !== 'volcano' && target.type !== 'nest')) return true;
  const guard = (window as unknown as { DinoShield?: { confirmAttack?: () => Promise<boolean> } }).DinoShield;
  return guard?.confirmAttack ? guard.confirmAttack() : true;
}

export async function startAllianceRally(input: StartRallyInput): Promise<RallyActionResult> {
  if (!(await confirmRingLoss(input.target))) return { ok: false, error: '' };
  const cleanTroops = sanitizeRallyTroops(input.troops);
  const totalTroops = sumRallyTroops(cleanTroops);
  if (totalTroops <= 0) {
    return { ok: false, error: 'Bitte mindestens 1 Einheit für die Rally auswählen.' };
  }

  if (isSettlementRallyTarget(input.target)) {
    return { ok: false, error: SETTLEMENT_RALLY_BLOCKED };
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
    heroIds: input.heroIds,
    heroNames: input.heroNames,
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

  try {
    const res = await apiJson<{ ok: boolean; rally: RallyDTO }>('/api/v1/rallies/start', {
      method: 'POST',
      token: input.authToken,
      body: rallyDoc,
    });
    if (res.ok && res.rally) {
      return { ok: true, rally: res.rally };
    }
  } catch (err) {
    // Lehnt der Server ab, gibt es keine Rally; der lokale Ersatzweg gilt nur ohne Netz (fetch wirft dann TypeError)
    if (!(err instanceof TypeError)) {
      return { ok: false, error: err instanceof Error ? err.message : 'Rally abgelehnt.' };
    }
  }

  const localList = readLocalRallies();
  writeLocalRallies([rallyDoc, ...localList]);
  return { ok: true, rally: rallyDoc };
}

/**
 * Phase A — Rally beitreten:
 * Vorabprüfung: gameNow() < gatherEndsAt & currentTroopCount + joinCount <= maxTroopCapacity.
 * Meldet den Beitritt an den Server.
 */
/** Ein Mitglied aus einer sammelnden Rallye entfernen (Starter, R4, R5). */
export async function kickFromAllianceRally(rallyId: string, uid: string, authToken: string | null): Promise<{ ok: boolean; rally?: RallyDTO; error?: string }> {
  try {
    const res = await apiJson<{ ok: boolean; rally: RallyDTO }>('/api/v1/rallies/kick', { method: 'POST', token: authToken, body: { rallyId, uid } });
    return { ok: true, rally: parseRallyDoc(res.rally.rallyId, res.rally as unknown as Record<string, unknown>) };
  } catch (err) {
    return { ok: false, error: err instanceof Error && !err.message.includes('Failed to fetch') ? err.message : 'Server nicht erreichbar.' };
  }
}

export async function joinAllianceRally(input: JoinRallyInput): Promise<RallyActionResult> {
  if (!(await confirmRingLoss(input.rally.target))) return { ok: false, error: '' };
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
    heroIds: input.heroIds,
    heroNames: input.heroNames,
    troops: cleanTroops,
    totalTroops: joinCount,
    power: Math.max(1, Math.round(input.power || computeRallyTroopPower(cleanTroops))),
    joinedAt: now,
    claimed: false,
  };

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

  // Lokaler Fallback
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
 * Der Server wertet genau einmal aus, sobald gameNow() >= (gatherEndsAt + marchDurationMs) gilt.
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

    // Lokaler Fallback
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
 * Phase C — Truppenrückkehr des eigenen Spielers:
 * Der Server bucht sie von allein, sobald der Trupp zu Hause ist. Die Nachfrage beschleunigt das nur und liefert das
 * eigene Ergebnis. Steht darin `reported`, hat der Server schon gebucht und berichtet, sonst rechnet der Browser ab.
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

    // Lokaler Fallback
    const list = readLocalRallies();
    const idx = list.findIndex((r) => r.rallyId === rally.rallyId);
    if (idx < 0) return { ok: false, alreadyHandled: true };
    const current = list[idx];
    if (!canPlayerClaimRally(current, playerId, gameNow())) {
      return { ok: false, alreadyHandled: true };
    }
    const outcome = current.battleResult?.participantOutcomes[playerId];
    if (!outcome) return { ok: false, alreadyHandled: true };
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
