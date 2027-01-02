import type { ClientReport } from '../shared/clientReport';
import { KNOWN_RESETS_KEY, RESET_CODE, RESET_HEADER, RESET_MARK } from '../shared/villageReset.ts';
import { getActiveSlot } from './characterSlot';
import type { WorldZonesDTO } from '../shared/worldZones';
import type { PvpOverviewDTO, WorldBossViewDTO } from '../shared/apiTypes.ts';
import type { MailEntry } from '../shared/mailboxStore';
import type { MarketPostDTO } from '../shared/apiTypes.ts';
import type {
  RankingsResponse,
  AvatarDTO,
  PlayerProfileDTO,
  AllianceChatMessageDTO,
  AllianceDTO,
  JoinRequestViewDTO,
  AllianceRank,
  AllianceSummaryDTO,
  AllianceTradePostDTO,
  BuildValidationRequest,
  BuildValidationResponse,
  DinoHuntCombatRequest,
  DinoHuntCombatResponse,
  EconomyCommandRequest,
  EconomyCommandResponse,
  EconomySyncRequest,
  EconomySyncResponse,
  ExplorationBattleRequest,
  ExplorationBattleResponse,
  GuestAuthResponse,
  MigrateGuestResponse,
  NodeOccupyRequest,
  NodeOccupyResponse,
  PlayerSaveDTO,
  RealtimeEvent,
  ResourceKey,
  TeleportRequest,
  TeleportResponse,
  VolcanoAttackRequest,
  VolcanoAttackResponse,
  WorldChatMessageDTO,
  WorldDynamicSpawnDTO,
  WorldMarchDTO,
  WorldStateResponse,
  WorldTradeDTO,
  WorldVolcanoStateDTO,
} from '../shared/apiTypes';

export interface ApiStructuredResult {
  ok: boolean;
  error?: string;
  status?: number;
  backendUnavailable?: boolean;
}

function getConfiguredApiBase(): string {
  const envBase =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL).trim()
      : '';
  const winBase =
    typeof window !== 'undefined'
      ? String((window as unknown as { __GAME_API_BASE__?: string }).__GAME_API_BASE__ || '').trim()
      : '';
  const chosen = envBase || winBase;
  if (chosen) {
    return chosen.replace(/\/+$/, '');
  }
  // Falls die App unter einem absoluten Unterpfad (z. B. /staging/) gehostet wird,
  // diesen Prefix für API-Routen berücksichtigen; bei '/' oder './' direkt '/api/...' nutzen.
  const viteBase =
    typeof import.meta !== 'undefined' && typeof import.meta.env?.BASE_URL === 'string'
      ? import.meta.env.BASE_URL.trim()
      : '/';
  if (viteBase.startsWith('/') && viteBase !== '/') {
    return viteBase.replace(/\/+$/, '');
  }
  return '';
}

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getConfiguredApiBase();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function resolveWebSocketUrl(): string {
  const base = getConfiguredApiBase();
  if (/^https?:\/\//i.test(base)) {
    const parsed = new URL(base);
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    const basePath = parsed.pathname.replace(/\/+$/, '');
    return `${wsProtocol}//${parsed.host}${basePath}/ws`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const basePath = base.startsWith('/') ? base : '';
  return `${protocol}//${window.location.host}${basePath}/ws`;
}

/** Der Server hat die Anfrage wegen zu vieler Anfragen in kurzer Zeit abgelehnt (HTTP 429). */
/** Der Server weist das Konto ab, weil die Spielleitung es gesperrt hat. */
export interface BanInfo { until: number | null; reason: string }
let onBanned: (ban: BanInfo) => void = () => {};
export function setBanHandler(handler: (ban: BanInfo) => void): void {
  onBanned = handler;
}
function noticeBan(status: number, data: unknown): void {
  const d = data as { code?: unknown; until?: unknown; reason?: unknown } | null;
  if (status === 403 && d?.code === 'banned') onBanned({ until: typeof d.until === 'number' ? d.until : null, reason: String(d.reason ?? '') });
}

/** Die Spielleitung hat dieses Dorf zurückgesetzt, und das Gerät weiß es noch nicht. started = woanders läuft schon das neue Dorf. */
export interface ResetInfo { mark: string; started: boolean }
let onReset: (info: ResetInfo) => void = () => {};
export function setResetHandler(handler: (info: ResetInfo) => void): void {
  onReset = handler;
}
/** true = der Server hat das Gerät deshalb abgewiesen, die Antwort enthält keine Daten. */
function noticeReset(status: number, data: unknown): boolean {
  const d = data as { code?: unknown; mark?: unknown; started?: unknown } | null;
  if (status !== 409 || d?.code !== RESET_CODE || typeof d.mark !== 'string' || !RESET_MARK.test(d.mark)) return false;
  onReset({ mark: d.mark, started: d.started === true });
  return true;
}
/** Kopf für jede angemeldete Anfrage: welche Neuanfänge dieses Gerät kennt. */
export function resetHeaders(): Record<string, string> {
  try {
    const known = localStorage.getItem(KNOWN_RESETS_KEY);
    return known ? { [RESET_HEADER]: known } : {};
  } catch {
    return {};
  }
}

/** Das Dorf wurde zurückgesetzt. Als Fehler, damit niemand in der Absage nach Spieldaten sucht. */
export class VillageResetError extends Error {}

export class ApiRateLimitError extends Error {
  retryAfterSec: number;
  constructor(retryAfterSec: number) {
    super(`Zu viele Anfragen. Bitte ${retryAfterSec} Sekunden warten.`);
    this.name = 'ApiRateLimitError';
    this.retryAfterSec = retryAfterSec;
  }
}

async function fetchJson<T>(url: string, init?: RequestInit, bearerToken?: string | null): Promise<T> {
  const targetUrl = resolveApiUrl(url);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((init?.headers as Record<string, string> | undefined) || {}),
    };
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
      Object.assign(headers, resetHeaders());
    }
    const res = await fetch(targetUrl, {
      ...init,
      headers,
      signal: controller.signal,
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      throw new Error(`API ${targetUrl} nicht erreichbar (${res.status}, kein JSON)`);
    }
    const data = (await res.json()) as T;
    noticeBan(res.status, data);
    if (noticeReset(res.status, data)) throw new VillageResetError(RESET_CODE);
    if (res.status === 429) {
      const retry = Number((data as { retryAfterSec?: unknown } | null)?.retryAfterSec);
      throw new ApiRateLimitError(Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : 30);
    }
    if (!res.ok && res.status !== 409) {
      throw new Error(`API ${targetUrl} fehlgeschlagen (${res.status})`);
    }
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchStructuredJson<T extends ApiStructuredResult>(
  url: string,
  init?: RequestInit,
  bearerToken?: string | null
): Promise<T> {
  const targetUrl = resolveApiUrl(url);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((init?.headers as Record<string, string> | undefined) || {}),
    };
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
      Object.assign(headers, resetHeaders());
    }
    const res = await fetch(targetUrl, {
      ...init,
      headers,
      signal: controller.signal,
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    let data: T | null = null;
    if (contentType.includes('application/json')) {
      try {
        data = (await res.json()) as T;
      } catch {
        data = null;
      }
    }
    if (!data) {
      // Nicht-JSON-Antwort (z. B. HTML-404 auf statischem Test-Hosting / GitHub Pages)
      const unavailable = res.status === 404 || res.status === 405 || res.status >= 502;
      return {
        ok: false,
        status: res.status,
        backendUnavailable: unavailable,
        error: unavailable
          ? 'Spielserver-API nicht erreichbar (statische Testversion).'
          : `Serverfehler (${res.status})`,
      } as T;
    }
    noticeBan(res.status, data);
    noticeReset(res.status, data);
    if (!res.ok && !data.error) {
      return {
        ...data,
        ok: false,
        status: res.status,
        error: `Anfrage fehlgeschlagen (${res.status})`,
      };
    }
    return { ...data, status: res.status };
  } catch {
    return {
      ok: false,
      backendUnavailable: true,
      error: 'Spielserver momentan nicht erreichbar.',
    } as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchServerHealth(): Promise<{
  ok: boolean;
  firebaseProjectLinked: boolean;
  persistentStoreActive: boolean;
  serverTimeMs: number;
  onlinePlayers: number;
  settlementsCount: number;
  savesCount: number;
}> {
  return fetchJson('/api/v1/health');
}

export async function fetchPublicGameConfig(): Promise<{
  serverTimeMs: number;
  config: Record<string, unknown>;
}> {
  return fetchJson('/api/v1/config');
}

export async function postAuthGuest(
  existingGuestUid?: string,
  recoveryKey?: string
): Promise<GuestAuthResponse> {
  return fetchJson('/api/v1/auth/guest', {
    method: 'POST',
    body: JSON.stringify({ existingGuestUid, recoveryKey }),
  });
}

export interface WorldListEntryDTO { id: string; name: string; path: string }
export interface WorldInfoDTO { ok: boolean; id: string; name: string; path: string; players: number; online: number; phase: number; startedAt: number; serverTimeMs: number }

/** Server, auf dem die Adressen der Welten liegen (der gleiche Ursprung wie die Spielseite, sonst der eingestellte Server). */
export function worldsOrigin(): string {
  const base = getConfiguredApiBase();
  if (/^https?:\/\//i.test(base)) return new URL(base).origin;
  return typeof window !== 'undefined' ? window.location.origin : '';
}

/** Gültiger Welt-Pfad aus der Liste (nur eigene Pfade, nie fremde Adressen). */
export function isSafeWorldPath(p: unknown): p is string {
  return typeof p === 'string' && (p === '' || /^\/[a-z0-9_\-/]{0,38}$/.test(p));
}

export async function fetchWorldList(): Promise<{ ok: boolean; current: string; worlds: WorldListEntryDTO[] }> {
  return fetchJson('/api/v1/worlds');
}

/** Kurzinfo einer Welt (öffentlich, ohne Anmeldung). */
export async function fetchWorldInfoAt(worldPath: string): Promise<WorldInfoDTO> {
  return fetchJson(`${worldsOrigin()}${worldPath}/api/v1/world/info`);
}

/** Öffentlicher Zustand einer anderen Welt zum Ansehen (nur lesen, ohne Anmeldung). */
export async function fetchWorldPreviewData(worldPath: string): Promise<{ state: Record<string, unknown>; zones: Record<string, unknown> | null }> {
  const base = `${worldsOrigin()}${worldPath}/api/v1/world`;
  const [state, zones] = await Promise.all([
    fetchJson<Record<string, unknown>>(`${base}/state`),
    fetchJson<Record<string, unknown>>(`${base}/zones`).catch(() => null),
  ]);
  return { state, zones };
}

/** Profilbild eines Spielers in einer (anderen) Welt. */
export async function fetchPlayerAvatarAt(worldPath: string, uid: string, bearerToken: string): Promise<{ ok: boolean; avatar: AvatarDTO | null }> {
  return fetchJson(`${worldsOrigin()}${worldPath}/api/v1/avatars/player?uid=${encodeURIComponent(uid)}`, { method: 'GET' }, bearerToken);
}

/** Eigenes Profilbild in dieser Welt. */
export async function fetchOwnAvatar(uid: string, bearerToken: string): Promise<{ ok: boolean; avatar: AvatarDTO | null }> {
  return fetchJson(`/api/v1/avatars/player?uid=${encodeURIComponent(uid)}`, { method: 'GET' }, bearerToken);
}

/** Charaktere des Kontos in einer bestimmten Welt. */
export async function fetchCharactersAt(worldPath: string, bearerToken: string): Promise<{ ok: boolean; characters: CharacterSummaryDTO[] }> {
  return fetchJson(`${worldsOrigin()}${worldPath}/api/v1/characters`, { method: 'GET' }, bearerToken);
}

export interface CharacterSummaryDTO { slot: 1 | 2; exists: boolean; tribeName?: string; bonfireLevel?: number; power?: number }

/** Charaktere dieser Welt (Konto-Ebene). */
export async function fetchCharacters(bearerToken: string): Promise<{ ok: boolean; characters: CharacterSummaryDTO[] }> {
  return fetchJson('/api/v1/characters', { method: 'GET' }, bearerToken);
}

export async function postCreateCharacter(bearerToken: string, slot: 1 | 2): Promise<{ ok: boolean; characters: CharacterSummaryDTO[] }> {
  return fetchJson('/api/v1/characters', { method: 'POST', body: JSON.stringify({ slot }) }, bearerToken);
}

/** Wochenziele des eigenen Spielers (Zähler führt der Server). */
export async function fetchWeeklyGoals(bearerToken: string): Promise<{ ok: boolean; weekly: import('../shared/weeklyRules').WeeklyView; serverTimeMs: number }> {
  return fetchJson('/api/v1/weekly', { method: 'GET' }, bearerToken);
}

export async function fetchServerPlayerSave(bearerToken: string): Promise<{
  ok: boolean;
  uid: string;
  provider: 'firebase' | 'guest';
  save: PlayerSaveDTO | null;
  serverTimeMs: number;
}> {
  return fetchJson('/api/v1/player/save', { method: 'GET' }, bearerToken);
}

export async function postServerPlayerSave(
  bearerToken: string,
  payload: {
    schemaVersion: number;
    tribeName: string;
    state: Record<string, unknown>;
    reset?: boolean;
    page?: string;
    takeOver?: boolean;
  }
): Promise<{ ok: boolean; uid: string; updatedAt: number; serverTimeMs: number; code?: string }> {
  return fetchJson(
    '/api/v1/player/save',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    bearerToken
  );
}

export async function postClientReport(bearerToken: string, report: ClientReport): Promise<ApiStructuredResult> {
  return fetchStructuredJson('/api/v1/client/report', { method: 'POST', body: JSON.stringify(report) }, bearerToken);
}

export async function postEconomySync(
  bearerToken: string,
  payload: EconomySyncRequest
): Promise<EconomySyncResponse & ApiStructuredResult> {
  return fetchStructuredJson(
    '/api/v1/economy/sync',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    bearerToken
  );
}

/** Server-Befehl (M3a). Liefert bei Ablehnung ok:false mit code/error, bei Netzproblemen backendUnavailable:true. */
export async function postEconomyCommand(
  bearerToken: string,
  payload: EconomyCommandRequest & { vipBuildSpeedPct?: number; freeFinishSec?: number; heroResearchPct?: number; heroMarchPct?: number; volcanoMarchPct?: number }
): Promise<EconomyCommandResponse & ApiStructuredResult & { code?: string }> {
  return fetchStructuredJson(
    '/api/v1/economy/command',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    bearerToken
  );
}

export async function postMigrateGuest(
  firebaseIdToken: string,
  guestToken: string
): Promise<MigrateGuestResponse> {
  return fetchJson(
    '/api/v1/world/migrate-guest',
    {
      method: 'POST',
      body: JSON.stringify({ guestToken }),
    },
    firebaseIdToken
  );
}

export async function fetchWorldZones(): Promise<WorldZonesDTO> {
  return fetchJson('/api/v1/world/zones');
}

export async function fetchWorldState(): Promise<WorldStateResponse> {
  return fetchJson('/api/v1/world/state');
}

export async function postValidateBuild(
  req: BuildValidationRequest
): Promise<BuildValidationResponse> {
  return fetchJson('/api/v1/economy/validate-build', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

export async function postDinoHuntCombat(
  req: DinoHuntCombatRequest,
  bearerToken?: string | null
): Promise<DinoHuntCombatResponse> {
  return fetchJson('/api/v1/combat/dino-hunt', {
    method: 'POST',
    body: JSON.stringify(req),
  }, bearerToken);
}

export async function postExplorationBattle(
  req: ExplorationBattleRequest
): Promise<ExplorationBattleResponse> {
  return fetchJson('/api/v1/combat/exploration', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

/** Öffentliches Profil eines Spielers, ohne Kennung das eigene. */
export async function fetchPlayerProfile(uid: string | undefined, bearerToken: string): Promise<{ ok: boolean; profile: PlayerProfileDTO }> {
  return fetchJson(`/api/v1/profile${uid ? `?uid=${encodeURIComponent(uid)}` : ''}`, { method: 'GET' }, bearerToken);
}

export async function postAvatar(avatar: AvatarDTO | null, bearerToken: string): Promise<{ ok: boolean }> {
  return fetchJson('/api/v1/player/avatar', { method: 'POST', body: JSON.stringify({ avatar }) }, bearerToken);
}

export async function postMailboxSync(
  req: { upsert: unknown[]; remove: string[]; rev: number },
  bearerToken: string
): Promise<{ ok: boolean; rev: number; entries?: MailEntry[] }> {
  return fetchJson('/api/v1/mailbox/sync', { method: 'POST', body: JSON.stringify(req) }, bearerToken);
}

export async function fetchChatAvatars(bearerToken: string): Promise<{ ok: boolean; avatars: Record<string, AvatarDTO>; vip?: Record<string, number> }> {
  return fetchJson('/api/v1/avatars/chat', { method: 'GET' }, bearerToken);
}

export async function fetchRankings(serverId: string, bearerToken: string): Promise<RankingsResponse> {
  return fetchJson(`/api/v1/rankings?serverId=${encodeURIComponent(serverId)}`, { method: 'GET' }, bearerToken);
}

export async function postSettlement(
  req: Omit<TeleportRequest, 'uid'> & { uid?: string; autoAssignIfOccupied?: boolean },
  bearerToken: string
): Promise<TeleportResponse> {
  return fetchJson(
    '/api/v1/world/settlement',
    {
      method: 'POST',
      body: JSON.stringify(req),
    },
    bearerToken
  );
}

export async function postMarch(
  march: Partial<WorldMarchDTO>,
  bearerToken: string
): Promise<{ ok: boolean; march?: WorldMarchDTO; serverTimeMs: number }> {
  return fetchJson(
    '/api/v1/world/march',
    {
      method: 'POST',
      body: JSON.stringify(march),
    },
    bearerToken
  );
}

export async function postChatMessage(
  payload: {
    messageId?: string;
    tribeName: string;
    bonfireLevel: number;
    text: string;
    sharedReport?: WorldChatMessageDTO['sharedReport'];
  },
  bearerToken: string
): Promise<{ ok: boolean; message?: WorldChatMessageDTO; error?: string; serverTimeMs: number }> {
  return fetchJson(
    '/api/v1/chat',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    bearerToken
  );
}

export async function postProposeTrade(
  payload: {
    tradeId: string;
    fromTribeName: string;
    toUid: string;
    toTribeName: string;
    offerResource: ResourceKey;
    offerAmount: number;
    requestResource: ResourceKey;
    requestAmount: number;
  },
  bearerToken: string
): Promise<{ ok: boolean; trade?: WorldTradeDTO; error?: string; serverTimeMs?: number }> {
  return fetchJson(
    '/api/v1/world/trade/propose',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    bearerToken
  );
}

export async function postRespondTrade(
  payload: {
    tradeId: string;
    action: 'confirm' | 'cancel';
  },
  bearerToken: string
): Promise<{ ok: boolean; trade?: WorldTradeDTO; error?: string; serverTimeMs?: number }> {
  return fetchJson(
    '/api/v1/world/trade/respond',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    bearerToken
  );
}

export async function postNodeOccupy(
  payload: NodeOccupyRequest,
  bearerToken: string
): Promise<NodeOccupyResponse> {
  return fetchJson(
    '/api/v1/world/node/occupy',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    bearerToken
  );
}

export async function postNodeRelease(
  payload: { nodeId: string; marchId?: string },
  bearerToken: string
): Promise<{ ok: boolean; serverTimeMs: number }> {
  return fetchJson(
    '/api/v1/world/node/release',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    bearerToken
  );
}

export async function postSpawnRelocate(
  payload: Omit<WorldDynamicSpawnDTO, 'key' | 'updatedAt'>,
  bearerToken: string
): Promise<{ ok: boolean; spawn?: WorldDynamicSpawnDTO; serverTimeMs: number }> {
  return fetchJson(
    '/api/v1/world/spawn/relocate',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    bearerToken
  );
}

export async function fetchVolcanoState(): Promise<{
  ok: boolean;
  volcano: WorldVolcanoStateDTO;
  serverTimeMs: number;
}> {
  return fetchJson('/api/v1/world/volcano');
}

export async function postVolcanoAttack(
  payload: VolcanoAttackRequest,
  bearerToken: string
): Promise<VolcanoAttackResponse> {
  return fetchJson(
    '/api/v1/world/volcano/attack',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    bearerToken
  );
}

export async function postVolcanoLord(uid: string, bearerToken: string): Promise<{ ok: boolean; error?: string; volcano?: WorldVolcanoStateDTO }> {
  return fetchJson('/api/v1/world/volcano/lord', { method: 'POST', body: JSON.stringify({ uid }) }, bearerToken);
}

export async function postVolcanoLordSkin(active: boolean, kind: 'march' | 'settlement', bearerToken: string): Promise<{ ok: boolean; error?: string; volcano?: WorldVolcanoStateDTO }> {
  return fetchJson('/api/v1/world/volcano/lord-skin', { method: 'POST', body: JSON.stringify({ active, kind }) }, bearerToken);
}

export async function fetchAlliances(params?: {
  serverId?: string;
  q?: string;
  onlyOpen?: boolean;
  sort?: 'power' | 'members' | 'newest';
}): Promise<ApiStructuredResult & { alliances?: AllianceSummaryDTO[]; serverTimeMs?: number }> {
  const sp = new URLSearchParams();
  if (params?.serverId) sp.set('serverId', params.serverId);
  if (params?.q && params.q.trim()) sp.set('q', params.q.trim());
  if (params?.onlyOpen) sp.set('onlyOpen', '1');
  if (params?.sort) sp.set('sort', params.sort);
  const qs = sp.toString();
  return fetchStructuredJson(`/api/v1/alliances${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function fetchMyAlliance(
  bearerToken: string,
  serverId?: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO | null;
    chat?: AllianceChatMessageDTO[];
    requests?: JoinRequestViewDTO;
    serverTimeMs?: number;
  }
> {
  const qs = serverId ? `?serverId=${encodeURIComponent(serverId)}` : '';
  return fetchStructuredJson(
    `/api/v1/alliances/mine${qs}`,
    { method: 'GET', cache: 'no-store' },
    bearerToken
  );
}

export async function postCreateAlliance(
  payload: {
    serverId?: string;
    name: string;
    tag: string;
    description: string;
    emblemSymbol?: string;
    emblemColor: string;
    openJoin: boolean;
    minBonfire?: number;
    minPower?: number;
    tribeName: string;
    bonfireLevel: number;
    power: number;
    tileX: number;
    tileY: number;
  },
  bearerToken: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO;
    chat?: AllianceChatMessageDTO[];
    serverTimeMs?: number;
  }
> {
  return fetchStructuredJson(
    '/api/v1/alliances/create',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postJoinAlliance(
  payload: {
    serverId?: string;
    allianceId: string;
    tribeName: string;
    bonfireLevel: number;
    power: number;
  },
  bearerToken: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO;
    chat?: AllianceChatMessageDTO[];
    serverTimeMs?: number;
  }
> {
  return fetchStructuredJson(
    '/api/v1/alliances/join',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

/** Beitrittsanfrage senden, zurückziehen oder (R4/R5) beantworten. */
export async function postJoinRequest(
  action: 'send' | 'withdraw' | 'decide',
  payload: { allianceId: string } | { uid: string; accept: boolean },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; requests?: JoinRequestViewDTO }> {
  return fetchStructuredJson(`/api/v1/alliances/requests/${action}`, { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

export async function postLeaveAlliance(
  bearerToken: string
): Promise<ApiStructuredResult & { dissolved?: boolean; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/leave', { method: 'POST', body: '{}' }, bearerToken);
}

export async function postAllianceRank(
  payload: { targetUid: string; nextRank: AllianceRank },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson(
    '/api/v1/alliances/rank',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceKick(
  payload: { targetUid: string },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson(
    '/api/v1/alliances/kick',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceSettings(
  payload: {
    description?: string;
    notice?: string;
    openJoin?: boolean;
    minBonfire?: number;
    minPower?: number;
    emblemSymbol?: string;
    emblemColor?: string;
    prioritySkillId?: string | null;
  },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson(
    '/api/v1/alliances/settings',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceChat(
  payload: {
    text: string;
    messageId?: string;
    sharedReport?: AllianceChatMessageDTO['sharedReport'];
  },
  bearerToken: string
): Promise<ApiStructuredResult & { message?: AllianceChatMessageDTO; serverTimeMs?: number }> {
  return fetchStructuredJson(
    '/api/v1/alliances/chat',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceSkillContribute(
  payload: { skillId: string; resource: ResourceKey; packs?: number },
  bearerToken: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO;
    xpGained?: number;
    /** Vom Server gebuchter Betrag, den der Browser ebenfalls abzieht. */
    charged?: Partial<Record<ResourceKey, number>>;
    serverTimeMs?: number;
  }
> {
  return fetchStructuredJson(
    '/api/v1/alliances/skill/contribute',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceSkillUpgrade(
  payload: { skillId: string },
  bearerToken: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO;
    upgradedLevel?: number;
    researchStarted?: boolean;
    endsAt?: number;
    targetLevel?: number;
    serverTimeMs?: number;
  }
> {
  return fetchStructuredJson(
    '/api/v1/alliances/skill/upgrade',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceWarehouseDonate(
  payload: { resource: ResourceKey; amount: number },
  bearerToken: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO;
    donatedAmount?: number;
    xpEarned?: number;
    /** Vom Server gebuchter Betrag, den der Browser ebenfalls abzieht. */
    charged?: Partial<Record<ResourceKey, number>>;
    serverTimeMs?: number;
  }
> {
  return fetchStructuredJson(
    '/api/v1/alliances/warehouse/donate',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceSkillFundFromWarehouse(
  payload: { skillId: string; resource?: ResourceKey; amount?: number; autoFill?: boolean },
  bearerToken: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO;
    xpGained?: number;
    spent?: Partial<Record<ResourceKey, number>>;
    serverTimeMs?: number;
  }
> {
  return fetchStructuredJson(
    '/api/v1/alliances/skill/fund-warehouse',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceHQBuild(
  payload: { tileX: number; tileY: number; kind?: 'hq' | 'hq2' },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson(
    '/api/v1/alliances/hq/build',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postConstructionSend(
  payload: { troops: { slinger: number; clubman: number; dinorider: number }; heroIds?: string[]; target?: string },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/construction/send', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

export async function postMarchEmote(payload: { marchId: string; emote: string }, bearerToken: string): Promise<ApiStructuredResult> {
  return fetchStructuredJson('/api/v1/world/march/emote', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

export async function postConstructionRecall(
  payload: { target: string },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/construction/recall', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

export async function postConstructionDismiss(
  payload: { target: string; uid?: string },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/construction/dismiss', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

export async function postConstructionCancel(
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/construction/cancel', { method: 'POST', body: '{}' }, bearerToken);
}

export async function postAllianceHQDismantle(
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson(
    '/api/v1/alliances/hq/dismantle',
    { method: 'POST', body: '{}' },
    bearerToken
  );
}

export async function postAllianceTotemBuild(
  payload: { tileX: number; tileY: number },
  bearerToken: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO;
    capturedNodes?: number;
    serverTimeMs?: number;
  }
> {
  return fetchStructuredJson(
    '/api/v1/alliances/totem/build',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceNestBuild(
  payload: { tileX: number; tileY: number },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/nest/build', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

export async function postAllianceNestUpgrade(
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/nest/upgrade', { method: 'POST', body: JSON.stringify({}) }, bearerToken);
}

export async function postAllianceDodoStart(
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/dodo/start', { method: 'POST', body: JSON.stringify({}) }, bearerToken);
}

/** Startzeit der Dodo-Jagd vormerken; `startAt: null` löscht den Termin. */
export async function postAllianceDodoPlan(
  payload: { startAt: number | null; repeat?: boolean },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/dodo/plan', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

export async function postAllianceNestDismantle(
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/nest/dismantle', { method: 'POST', body: JSON.stringify({}) }, bearerToken);
}

export async function postAllianceTotemDismantle(
  payload: { totemId: string },
  bearerToken: string
): Promise<ApiStructuredResult & { alliance?: AllianceDTO; serverTimeMs?: number }> {
  return fetchStructuredJson(
    '/api/v1/alliances/totem/dismantle',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceTradeForumCreate(
  payload: {
    requestResource: ResourceKey;
    requestAmount: number;
    offerResource: ResourceKey;
    offerAmount: number;
    note?: string;
  },
  bearerToken: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO;
    post?: AllianceTradePostDTO;
    /** Vom Server gebuchter Betrag, den der Browser ebenfalls abzieht. */
    charged?: Partial<Record<ResourceKey, number>>;
    serverTimeMs?: number;
  }
> {
  return fetchStructuredJson(
    '/api/v1/alliances/trade-forum/post',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceTradeForumAccept(
  payload: { postId: string },
  bearerToken: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO;
    post?: AllianceTradePostDTO;
    /** Vom Server gebuchter Betrag, den der Browser ebenfalls abzieht. */
    charged?: Partial<Record<ResourceKey, number>>;
    serverTimeMs?: number;
  }
> {
  return fetchStructuredJson(
    '/api/v1/alliances/trade-forum/accept',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceTradeForumCancel(
  payload: { postId: string },
  bearerToken: string
): Promise<
  ApiStructuredResult & {
    alliance?: AllianceDTO;
    post?: AllianceTradePostDTO;
    /** Vom Server gebuchter Betrag, den der Browser ebenfalls abzieht. */
    charged?: Partial<Record<ResourceKey, number>>;
    serverTimeMs?: number;
  }
> {
  return fetchStructuredJson(
    '/api/v1/alliances/trade-forum/cancel',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export interface SocketDebugEvent {
  phase: 'connecting' | 'open' | 'close' | 'error';
  url: string;
  code?: number;
  reason?: string;
  attempt: number;
}

export class GameRealtimeSocket {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private closedByClient = false;
  private attempt = 0;
  private authToken: string | null = null;
  private onEvent: (ev: RealtimeEvent) => void;
  private onStatusChange: (connected: boolean) => void;
  private onDebug?: (info: SocketDebugEvent) => void;

  constructor(
    onEvent: (ev: RealtimeEvent) => void,
    onStatusChange: (connected: boolean) => void,
    onDebug?: (info: SocketDebugEvent) => void
  ) {
    this.onEvent = onEvent;
    this.onStatusChange = onStatusChange;
    this.onDebug = onDebug;
  }

  setAuthToken(token: string | null): void {
    this.authToken = token;
    if (token && this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'auth', token, slot: getActiveSlot() }));
      } catch {
        // ignore send errors
      }
    }
  }

  connect(): void {
    this.closedByClient = false;
    this.openSocket();
  }

  disconnect(): void {
    this.closedByClient = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  /** Sofort neu verbinden, statt die Wartezeit abzusitzen (nur wenn gerade auf einen neuen Versuch gewartet wird). */
  reconnectNow(): void {
    if (this.closedByClient || this.ws || this.reconnectTimer === null) return;
    window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.attempt = 0;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.closedByClient) return;
    const wsUrl = resolveWebSocketUrl();
    try {
      this.onDebug?.({ phase: 'connecting', url: wsUrl, attempt: this.attempt });
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.attempt = 0;
        this.onDebug?.({ phase: 'open', url: wsUrl, attempt: 0 });
        if (this.authToken) {
          try {
            socket.send(JSON.stringify({ type: 'auth', token: this.authToken, slot: getActiveSlot() }));
          } catch {
            // ignore
          }
        }
        this.onStatusChange(true);
      };

      socket.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as RealtimeEvent;
          if (parsed && typeof parsed.type === 'string') {
            this.onEvent(parsed);
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = (ev) => {
        this.ws = null;
        this.onDebug?.({
          phase: 'close',
          url: wsUrl,
          code: ev.code,
          reason: ev.reason || undefined,
          attempt: this.attempt,
        });
        this.onStatusChange(false);
        if (!this.closedByClient) {
          this.scheduleReconnect();
        }
      };

      socket.onerror = () => {
        this.onDebug?.({ phase: 'error', url: wsUrl, attempt: this.attempt });
        this.onStatusChange(false);
      };
    } catch {
      this.onDebug?.({ phase: 'error', url: wsUrl, attempt: this.attempt });
      this.onStatusChange(false);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    const delay = Math.min(15000, 1200 * Math.pow(1.6, this.attempt));
    this.attempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }
}

export async function postNestAttack(
  payload: { nestId: string; heroIds: string[]; heroNames: string[]; troops: { slinger: number; clubman: number; dinorider: number } },
  bearerToken: string
): Promise<{ ok: boolean; won: boolean; reinforced?: boolean; error?: string }> {
  return fetchJson('/api/v1/world/nest/attack', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

export async function getPvpOverview(bearerToken: string): Promise<{ ok: boolean } & PvpOverviewDTO> {
  return fetchJson('/api/v1/world/pvp', { method: 'GET' }, bearerToken);
}

export async function postPvpAttack(
  payload: { targetUid: string; heroIds: string[]; troops: { slinger: number; clubman: number; dinorider: number }; acceptShieldLoss?: boolean },
  bearerToken: string
): Promise<{ ok: boolean; attack?: { attackId: string; arrivesAt: number; returnsAt: number; defenderName: string }; code?: string; error?: string }> {
  return fetchJson('/api/v1/world/pvp/attack', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

export async function postStructureAttack(
  payload: { allianceId: string; target: 'hq' | 'hq2' | 'totem'; totemId?: string; heroIds: string[]; troops: { slinger: number; clubman: number; dinorider: number }; acceptShieldLoss?: boolean },
  bearerToken: string
): Promise<{ ok: boolean; attack?: { attackId: string; arrivesAt: number; returnsAt: number; defenderName: string }; code?: string; error?: string }> {
  return fetchJson('/api/v1/world/pvp/structure-attack', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

/** Trupp zu einer Dino-Höhle schicken: angreifen oder die eigene Besatzung verstärken. */
export async function postCaveAttack(
  payload: { caveId: string; heroIds: string[]; troops: { slinger: number; clubman: number; dinorider: number }; acceptShieldLoss?: boolean },
  bearerToken: string
): Promise<{ ok: boolean; attack?: { attackId: string; arrivesAt: number; returnsAt: number; defenderName: string }; code?: string; error?: string }> {
  return fetchJson('/api/v1/world/caves/attack', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

export async function fetchWorldBoss(bearerToken: string): Promise<WorldBossViewDTO> {
  return fetchJson('/api/v1/world/boss', { method: 'GET' }, bearerToken);
}

export async function postWorldBossAttack(bearerToken: string): Promise<WorldBossViewDTO & { error?: string; code?: string }> {
  return fetchJson('/api/v1/world/boss/attack', { method: 'POST', body: '{}' }, bearerToken);
}

export async function postPvpScout(
  payload: { targetUid: string; acceptShieldLoss?: boolean },
  bearerToken: string
): Promise<{ ok: boolean; attack?: { attackId: string; arrivesAt: number; returnsAt: number; defenderName: string }; code?: string; error?: string }> {
  return fetchJson('/api/v1/world/pvp/scout', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}

/** Handelsposten (offener Marktstand): Liste, Einstellen, Annehmen, Zurückziehen. Nur mit Server. */
type MarketResult = ApiStructuredResult & {
  post?: MarketPostDTO;
  posts?: MarketPostDTO[];
  /** Vom Server gebuchter Betrag, den der Browser ebenfalls abzieht. */
  charged?: Partial<Record<ResourceKey, number>>;
  serverTimeMs?: number;
};
export function getMarketPosts(bearerToken: string): Promise<MarketResult> {
  return fetchStructuredJson('/api/v1/market/posts', { method: 'GET' }, bearerToken);
}
export function postMarketPost(
  payload: { offerResource: ResourceKey; offerAmount: number; requestResource: ResourceKey; requestAmount: number },
  bearerToken: string
): Promise<MarketResult> {
  return fetchStructuredJson('/api/v1/market/post', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}
export function postMarketAccept(payload: { postId: string }, bearerToken: string): Promise<MarketResult> {
  return fetchStructuredJson('/api/v1/market/accept', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}
export function postMarketCancel(payload: { postId: string }, bearerToken: string): Promise<MarketResult> {
  return fetchStructuredJson('/api/v1/market/cancel', { method: 'POST', body: JSON.stringify(payload) }, bearerToken);
}
