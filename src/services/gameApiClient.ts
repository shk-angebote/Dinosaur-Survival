import type {
  AllianceChatMessageDTO,
  AllianceDTO,
  AllianceRank,
  AllianceSummaryDTO,
  AllianceTradePostDTO,
  BuildValidationRequest,
  BuildValidationResponse,
  DinoHuntCombatRequest,
  DinoHuntCombatResponse,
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

async function fetchJson<T>(url: string, init?: RequestInit, bearerToken?: string | null): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((init?.headers as Record<string, string> | undefined) || {}),
    };
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
    }
    const res = await fetch(url, {
      ...init,
      headers,
      signal: controller.signal,
    });
    const data = (await res.json()) as T;
    if (!res.ok && res.status !== 409) {
      throw new Error(`API ${url} fehlgeschlagen (${res.status})`);
    }
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchStructuredJson<T extends { ok: boolean; error?: string }>(
  url: string,
  init?: RequestInit,
  bearerToken?: string | null
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((init?.headers as Record<string, string> | undefined) || {}),
    };
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
    }
    const res = await fetch(url, {
      ...init,
      headers,
      signal: controller.signal,
    });
    let data: T;
    try {
      data = (await res.json()) as T;
    } catch {
      return { ok: false, error: `Serverfehler (${res.status})` } as T;
    }
    if (!res.ok && !data.error) {
      return { ...data, ok: false, error: `Anfrage fehlgeschlagen (${res.status})` };
    }
    return data;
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

export async function postAuthGuest(existingGuestUid?: string): Promise<GuestAuthResponse> {
  return fetchJson('/api/v1/auth/guest', {
    method: 'POST',
    body: JSON.stringify({ existingGuestUid }),
  });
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
  }
): Promise<{ ok: boolean; uid: string; updatedAt: number; serverTimeMs: number }> {
  return fetchJson(
    '/api/v1/player/save',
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
  req: DinoHuntCombatRequest
): Promise<DinoHuntCombatResponse> {
  return fetchJson('/api/v1/combat/dino-hunt', {
    method: 'POST',
    body: JSON.stringify(req),
  });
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
  },
  bearerToken: string
): Promise<{ ok: boolean; message?: WorldChatMessageDTO; serverTimeMs: number }> {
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

export async function fetchAlliances(params?: {
  q?: string;
  onlyOpen?: boolean;
  sort?: 'power' | 'members' | 'newest';
}): Promise<{ ok: boolean; alliances?: AllianceSummaryDTO[]; error?: string; serverTimeMs?: number }> {
  const sp = new URLSearchParams();
  if (params?.q && params.q.trim()) sp.set('q', params.q.trim());
  if (params?.onlyOpen) sp.set('onlyOpen', '1');
  if (params?.sort) sp.set('sort', params.sort);
  const qs = sp.toString();
  return fetchStructuredJson(`/api/v1/alliances${qs ? `?${qs}` : ''}`, { method: 'GET' });
}

export async function fetchMyAlliance(
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO | null;
  chat?: AllianceChatMessageDTO[];
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson('/api/v1/alliances/mine', { method: 'GET' }, bearerToken);
}

export async function postCreateAlliance(
  payload: {
    name: string;
    tag: string;
    description: string;
    emblemColor: string;
    openJoin: boolean;
    tribeName: string;
    bonfireLevel: number;
    power: number;
    tileX: number;
    tileY: number;
  },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  chat?: AllianceChatMessageDTO[];
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/create',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postJoinAlliance(
  payload: {
    allianceId: string;
    tribeName: string;
    bonfireLevel: number;
    power: number;
  },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  chat?: AllianceChatMessageDTO[];
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/join',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postLeaveAlliance(
  bearerToken: string
): Promise<{ ok: boolean; dissolved?: boolean; error?: string; serverTimeMs?: number }> {
  return fetchStructuredJson('/api/v1/alliances/leave', { method: 'POST', body: '{}' }, bearerToken);
}

export async function postAllianceRank(
  payload: { targetUid: string; nextRank: AllianceRank },
  bearerToken: string
): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string; serverTimeMs?: number }> {
  return fetchStructuredJson(
    '/api/v1/alliances/rank',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceKick(
  payload: { targetUid: string },
  bearerToken: string
): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string; serverTimeMs?: number }> {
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
    emblemColor?: string;
    prioritySkillId?: string | null;
  },
  bearerToken: string
): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string; serverTimeMs?: number }> {
  return fetchStructuredJson(
    '/api/v1/alliances/settings',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceChat(
  payload: { text: string; messageId?: string },
  bearerToken: string
): Promise<{ ok: boolean; message?: AllianceChatMessageDTO; error?: string; serverTimeMs?: number }> {
  return fetchStructuredJson(
    '/api/v1/alliances/chat',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceSkillContribute(
  payload: { skillId: string; resource: ResourceKey },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  xpGained?: number;
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/skill/contribute',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceSkillUpgrade(
  payload: { skillId: string },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  upgradedLevel?: number;
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/skill/upgrade',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceWarehouseDonate(
  payload: { resource: ResourceKey; amount: number },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  donatedAmount?: number;
  xpEarned?: number;
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/warehouse/donate',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceSkillFundFromWarehouse(
  payload: { skillId: string; resource?: ResourceKey; amount?: number; autoFill?: boolean },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  xpGained?: number;
  spent?: Partial<Record<ResourceKey, number>>;
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/skill/fund-warehouse',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceHQBuild(
  payload: { tileX: number; tileY: number },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/hq/build',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceHQDismantle(
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/hq/dismantle',
    { method: 'POST', body: '{}' },
    bearerToken
  );
}

export async function postAllianceTotemBuild(
  payload: { tileX: number; tileY: number },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  capturedNodes?: number;
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/totem/build',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceTotemDismantle(
  payload: { totemId: string },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  error?: string;
  serverTimeMs?: number;
}> {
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
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  post?: AllianceTradePostDTO;
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/trade-forum/post',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceTradeForumAccept(
  payload: { postId: string },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  post?: AllianceTradePostDTO;
  error?: string;
  serverTimeMs?: number;
}> {
  return fetchStructuredJson(
    '/api/v1/alliances/trade-forum/accept',
    { method: 'POST', body: JSON.stringify(payload) },
    bearerToken
  );
}

export async function postAllianceTradeForumCancel(
  payload: { postId: string },
  bearerToken: string
): Promise<{
  ok: boolean;
  alliance?: AllianceDTO;
  post?: AllianceTradePostDTO;
  error?: string;
  serverTimeMs?: number;
}> {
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
        this.ws.send(JSON.stringify({ type: 'auth', token }));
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

  private openSocket(): void {
    if (this.closedByClient) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    try {
      this.onDebug?.({ phase: 'connecting', url: wsUrl, attempt: this.attempt });
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.attempt = 0;
        this.onDebug?.({ phase: 'open', url: wsUrl, attempt: 0 });
        if (this.authToken) {
          try {
            socket.send(JSON.stringify({ type: 'auth', token: this.authToken }));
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
