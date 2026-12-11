import { gameNow } from './game/gameClock';
import type { User } from 'firebase/auth';
import {
  CLEAN_START_RESET_VERSION,
  INITIAL_SETTLEMENT_BONFIRE_LEVEL,
  INITIAL_SETTLEMENT_POWER,
  INITIAL_SETTLEMENT_TILE_X,
  INITIAL_SETTLEMENT_TILE_Y,
  type AllianceChatMessageDTO,
  type AllianceDTO,
  type AllianceRank,
  type AllianceSummaryDTO,
  type AllianceTradePostDTO,
  type BuildValidationRequest,
  type BuildValidationResponse,
  type DinoHuntCombatRequest,
  type DinoHuntCombatResponse,
  type ExplorationBattleRequest,
  type ExplorationBattleResponse,
  type NodeOccupyRequest,
  type NodeOccupyResponse,
  type RealtimeEvent,
  type ResourceKey,
  type TeleportResponse,
  type VolcanoAttackRequest,
  type VolcanoAttackResponse,
  type WorldAllianceNodeDTO,
  type WorldChatMessageDTO,
  type WorldDynamicSpawnDTO,
  type WorldMarchDTO,
  type WorldNodeContestResultDTO,
  type WorldNodeOccupantDTO,
  type WorldSettlementDTO,
  type WorldTradeDTO,
  type WorldVolcanoStateDTO,
  type EconomyCommandRequest,
  type EconomyCommandResponse,
  type EconomySyncRequest,
  type EconomySyncResponse,
} from './shared/apiTypes';
import {
  cancelTradeInFirestore,
  completeMarchInFirestore,
  confirmTradeInFirestore,
  createTradeInFirestore,
  FIREBASE_DIAGNOSTIC_CONFIG,
  getFirebaseIdToken,
  loadCloudSave,
  probeFirestoreConnection,
  publishChatToFirestore,
  publishMarchToFirestore,
  sanitizeId,
  sanitizeTribeName,
  saveCloudState,
  signInWithGooglePopup,
  signOutFirebase,
  subscribeAuth,
  subscribeFirestoreWorld,
  syncPublicProfileAndSettlement,
} from './services/firebaseClient';
import {
  fetchAlliances,
  fetchMyAlliance,
  fetchServerPlayerSave,
  fetchVolcanoState,
  fetchWorldState,
  GameRealtimeSocket,
  postAllianceChat,
  postAllianceHQBuild,
  postAllianceHQDismantle,
  postAllianceKick,
  postAllianceRank,
  postAllianceSettings,
  postAllianceSkillContribute,
  postAllianceSkillFundFromWarehouse,
  postAllianceSkillUpgrade,
  postAllianceTotemBuild,
  postAllianceTotemDismantle,
  postAllianceTradeForumAccept,
  postAllianceTradeForumCancel,
  postAllianceTradeForumCreate,
  postAllianceWarehouseDonate,
  postAuthGuest,
  postChatMessage,
  postCreateAlliance,
  postDinoHuntCombat,
  postExplorationBattle,
  postJoinAlliance,
  postLeaveAlliance,
  postMarch,
  postMigrateGuest,
  postNodeOccupy,
  postNodeRelease,
  postProposeTrade,
  postRespondTrade,
  postServerPlayerSave,
  postEconomySync,
  postEconomyCommand,
  fetchServerHealth,
  postSettlement,
  postSpawnRelocate,
  postValidateBuild,
  postVolcanoAttack,
  ApiRateLimitError,
  type SocketDebugEvent,
} from './services/gameApiClient';
import {
  localAcceptTradePost,
  localBuildHQ,
  localBuildTotem,
  localCancelTradePost,
  localContributeSkill,
  localCreateAlliance,
  localCreateTradePost,
  localDismantleHQ,
  localDismantleTotem,
  localDonateWarehouse,
  localFundSkillFromWarehouse,
  localGetAllAllianceSummaries,
  localGetMyAlliance,
  localJoinAlliance,
  localKickMember,
  localLeaveAlliance,
  localSendAllianceChat,
  localSetMemberRank,
  localUpdateSettings,
  localUpgradeSkill,
} from './services/localAllianceStore';
import {
  ALLIANCE_DEFAULT_SERVER_ID,
  normalizeAllianceServerId,
} from './shared/allianceConfig';

const GUEST_UID_KEY = 'glut_basalt_guest_uid_v1';
const GUEST_RECOVERY_KEY = 'glut_basalt_guest_recovery_v1';
const TRIBE_NAME_KEY = 'glut_basalt_tribe_name_v1';
const SETTLED_TRADES_KEY = 'glut_basalt_settled_trades_v1';

export type SyncState = 'connecting' | 'synced' | 'saving' | 'offline';
export type ChannelHealth = 'idle' | 'connecting' | 'ok' | 'degraded' | 'error' | 'offline';
export type DiagnosticLogLevel = 'info' | 'success' | 'warn' | 'error';
export type DiagnosticLogSource = 'Auth' | 'Firestore' | 'WebSocket' | 'API' | 'Sync' | 'Netzwerk';

export interface DiagnosticLogEntry {
  id: string;
  ts: number;
  level: DiagnosticLogLevel;
  source: DiagnosticLogSource;
  message: string;
  detail?: string;
}

export interface ConnectionDiagnostics {
  browserOnline: boolean;
  hostname: string;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  authStatus: ChannelHealth;
  authDetail: string;
  firestoreStatus: ChannelHealth;
  firestoreDetail: string;
  firestoreListeners: {
    settlements: ChannelHealth;
    marches: ChannelHealth;
    chat: ChannelHealth;
    trades: ChannelHealth;
  };
  apiStatus: ChannelHealth;
  apiDetail: string;
  wsStatus: ChannelHealth;
  wsDetail: string;
  wsCloseCode: number | null;
  wsAttempts: number;
  lastError: string | null;
  rootCauseHint: string | null;
}

export interface PlayerSession {
  uid: string;
  isGuest: boolean;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  tribeName: string;
  wsConnected: boolean;
  serverAuthenticated: boolean;
  cloudSynced: boolean;
  syncState: SyncState;
  lastServerSaveAt: number | null;
  lastCloudSaveAt: number | null;
  onlinePlayers: number;
  serverOffsetMs: number;
}

export interface BridgeCallbacks {
  onSessionChange?: (session: PlayerSession) => void;
  onWorldUpdate?: (data: {
    settlements: WorldSettlementDTO[];
    marches: WorldMarchDTO[];
    nodeOccupants: WorldNodeOccupantDTO[];
    dynamicSpawns: WorldDynamicSpawnDTO[];
    volcano: WorldVolcanoStateDTO | null;
    alliances: AllianceSummaryDTO[];
    allianceNodes: WorldAllianceNodeDTO[];
    onlinePlayers: number;
  }) => void;
  onNodeContest?: (contest: WorldNodeContestResultDTO, myUid: string) => void;
  onChatUpdate?: (messages: WorldChatMessageDTO[]) => void;
  onTradeCompleted?: (trade: WorldTradeDTO, myUid: string) => void;
  onCloudStateLoaded?: (cloudState: Record<string, unknown>, tribeName: string) => void;
  getCurrentLocalState?: () => Record<string, unknown> | null;
  getCurrentSettlementMeta?: () => {
    bonfireLevel: number;
    power: number;
    tileX: number;
    tileY: number;
  } | null;
}

function loadSettledTradeIds(): string[] {
  try {
    const raw = localStorage.getItem(SETTLED_TRADES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string').slice(-200) : [];
  } catch {
    return [];
  }
}

function saveSettledTradeIds(ids: Set<string>): void {
  try {
    localStorage.setItem(SETTLED_TRADES_KEY, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {
    // ignore storage quota errors
  }
}

function getOrCreateGuestUid(): string {
  try {
    const existing = localStorage.getItem(GUEST_UID_KEY);
    if (existing && /^guest_[a-zA-Z0-9_-]{6,64}$/.test(existing)) return existing;
    const created = `guest_${gameNow().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(GUEST_UID_KEY, created);
    return created;
  } catch {
    return `guest_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function getOrCreateTribeName(): string {
  try {
    const existing = localStorage.getItem(TRIBE_NAME_KEY);
    if (existing && existing.trim().length >= 2) return sanitizeTribeName(existing);
    const num = Math.floor(100 + Math.random() * 899);
    const fallback = `Glutstamm ${num}`;
    localStorage.setItem(TRIBE_NAME_KEY, fallback);
    return fallback;
  } catch {
    return 'Glutstamm';
  }
}

const ECONOMY_SYNC_INTERVAL_MS = 10_000;
/** Nach so vielen fehlgeschlagenen Abgleichen in Folge gilt die Verbindung als verloren. */
const ECONOMY_FAILURES_BEFORE_LOST = 2;
/** Ohne Server spielbar? Nur mit VITE_ALLOW_OFFLINE=true (Entwicklung, statische Seite). Sonst gilt: kein Server, kein Spiel. */
export const ALLOW_OFFLINE_PLAY =
  typeof import.meta !== 'undefined' && String(import.meta.env?.VITE_ALLOW_OFFLINE || '') === 'true';

export type ServerLink = 'connecting' | 'ok' | 'lost';

/** Verbindung zwischen Spiel (gameRuntime.js) und Wirtschaftsabgleich. */
export interface EconomyAdapter {
  getPayload(): EconomySyncRequest | null;
  applyResponse(response: EconomySyncResponse, sentClaims: number): void;
  /** Verbindungsstatus zum Server; managed = Server führt Bauschleifen und Stufen. */
  setLink(link: ServerLink, managed: boolean): void;
}

class DinoMultiplayerBridge {
  private callbacks: BridgeCallbacks = {};
  private firebaseUser: User | null = null;
  private guestUid: string = getOrCreateGuestUid();
  // Signiertes Gast-Token bleibt ausschließlich im Arbeitsspeicher (niemals in localStorage)
  private guestBearerToken: string | null = null;
  private guestTokenPromise: Promise<string | null> | null = null;

  private tribeName: string = getOrCreateTribeName();
  private serverAvailable = false;
  private bootstrapPromise: Promise<void> | null = null;
  private wsConnected = false;
  private cloudSynced = false;
  private syncState: SyncState = 'connecting';
  private lastServerSaveAt: number | null = null;
  private lastCloudSaveAt: number | null = null;
  private onlinePlayers = 1;
  private serverOffsetMs = 0;

  private settlementsMap = new Map<string, WorldSettlementDTO>();
  private marchesMap = new Map<string, WorldMarchDTO>();
  private nodeOccupantsMap = new Map<string, WorldNodeOccupantDTO>();
  private dynamicSpawnsMap = new Map<string, WorldDynamicSpawnDTO>();
  private volcanoState: WorldVolcanoStateDTO | null = null;
  private alliancesMap = new Map<string, AllianceSummaryDTO>();
  private allianceNodesMap = new Map<string, WorldAllianceNodeDTO>();
  private myAlliance: AllianceDTO | null = null;
  private activeServerId: string = ALLIANCE_DEFAULT_SERVER_ID;
  private allianceChatMap = new Map<string, AllianceChatMessageDTO>();
  private handledContestIds = new Set<string>();
  private chatMap = new Map<string, WorldChatMessageDTO>();
  private tradesMap = new Map<string, WorldTradeDTO>();
  private settledTradeIds = new Set<string>(loadSettledTradeIds());

  private socket: GameRealtimeSocket | null = null;
  private unsubAuth: (() => void) | null = null;
  private unsubFirestoreWorld: (() => void) | null = null;
  private saveTimer: number | null = null;
  private economyAdapter: EconomyAdapter | null = null;
  private economyTimer: number | null = null;
  private economyChain: Promise<unknown> = Promise.resolve();
  private economyFailures = 0;
  private economyBootstrapping = false;
  /** Das erste Anbinden an den Spielserver ist fehlgeschlagen (Server war nicht da). */
  private serverBootstrapFailed = false;
  private economyLink: ServerLink = 'connecting';
  private economyManaged = false;
  private initialized = false;
  private listeners = new Set<() => void>();
  private firestoreWriteQuotaPausedUntil = 0;
  private lastSyncedFirestoreSettlementKey = '';
  private lastSyncedFirestoreSettlementAt = 0;
  private lastCloudFirestoreWriteAt = 0;
  private pendingServerReset = false;

  private logSeq = 0;
  private logs: DiagnosticLogEntry[] = [];
  private diagnostics: ConnectionDiagnostics = {
    browserOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    hostname: typeof window !== 'undefined' ? window.location.hostname : 'unknown',
    firebaseProjectId: FIREBASE_DIAGNOSTIC_CONFIG.projectId,
    firestoreDatabaseId: FIREBASE_DIAGNOSTIC_CONFIG.firestoreDatabaseId,
    authStatus: 'connecting',
    authDetail: 'Warte auf Firebase Auth...',
    firestoreStatus: 'idle',
    firestoreDetail: 'Noch nicht verbunden',
    firestoreListeners: {
      settlements: 'idle',
      marches: 'idle',
      chat: 'idle',
      trades: 'idle',
    },
    apiStatus: 'connecting',
    apiDetail: 'Prüfe /api/v1/world/state...',
    wsStatus: 'idle',
    wsDetail: 'Warte auf Backend-Check',
    wsCloseCode: null,
    wsAttempts: 0,
    lastError: null,
    rootCauseHint: null,
  };

  private formatErrorDetail(err: unknown): string {
    if (err instanceof Error) {
      const msg = err.message || String(err);
      try {
        const parsed = JSON.parse(msg) as {
          error?: string;
          operationType?: string;
          path?: string;
          authInfo?: { userId?: string | null; email?: string | null };
        };
        if (parsed && typeof parsed === 'object' && parsed.error) {
          const op = parsed.operationType ? `${parsed.operationType.toUpperCase()} ` : '';
          const path = parsed.path ? `${parsed.path} — ` : '';
          const uid = parsed.authInfo?.userId ? ` (uid: ${parsed.authInfo.userId.slice(0, 8)}…)` : ' (kein Auth-User)';
          return `${op}${path}${parsed.error}${uid}`;
        }
      } catch {
        // plain error message
      }
      return msg;
    }
    return String(err);
  }

  private isQuotaExceededError(err: unknown): boolean {
    const detail = this.formatErrorDetail(err).toLowerCase();
    return (
      detail.includes('resource-exhausted') ||
      detail.includes('quota limit exceeded') ||
      detail.includes('quota exceeded')
    );
  }

  private isFirestoreWritePaused(): boolean {
    return gameNow() < this.firestoreWriteQuotaPausedUntil;
  }

  private markFirestoreWriteQuotaHit(source: DiagnosticLogSource, detail: string): void {
    const wasPaused = this.isFirestoreWritePaused();
    this.firestoreWriteQuotaPausedUntil = gameNow() + 10 * 60 * 1000;
    this.diagnostics.firestoreStatus = 'degraded';
    this.diagnostics.firestoreDetail = 'Tages-Schreibkontingent erreicht (lokale Speicherung aktiv)';
    if (!wasPaused) {
      this.pushLog(
        'warn',
        source,
        'Firestore-Tageskontingent für Schreibvorgänge erreicht — Cloud-Sync vorübergehend pausiert',
        detail
      );
    }
  }

  private pushLog(
    level: DiagnosticLogLevel,
    source: DiagnosticLogSource,
    message: string,
    detail?: string
  ): void {
    this.logSeq += 1;
    const entry: DiagnosticLogEntry = {
      id: `log_${this.logSeq}`,
      ts: gameNow(),
      level,
      source,
      message,
      detail: detail ? detail.slice(0, 420) : undefined,
    };
    this.logs = [...this.logs.slice(-79), entry];
    if (level === 'error') {
      this.diagnostics.lastError = `[${source}] ${message}${detail ? `: ${detail.slice(0, 180)}` : ''}`;
    }
    this.refreshRootCauseHint();
    this.notifyListeners();
  }

  private refreshRootCauseHint(): void {
    const d = this.diagnostics;
    if (!d.browserOnline) {
      d.rootCauseHint = 'Browser meldet keine Internetverbindung (navigator.onLine = false).';
      return;
    }
    if (this.firebaseUser && !this.cloudSynced) {
      if (d.firestoreStatus === 'error') {
        d.rootCauseHint = `Authentifiziert als ${this.firebaseUser.email || this.firebaseUser.uid.slice(0, 8)}, aber Cloud Firestore schlägt fehl: ${d.firestoreDetail}`;
      } else if (
        d.firestoreListeners.settlements === 'error' ||
        d.firestoreListeners.marches === 'error' ||
        d.firestoreListeners.chat === 'error' ||
        d.firestoreListeners.trades === 'error'
      ) {
        d.rootCauseHint = `Authentifiziert, aber ein Firestore-Echtzeit-Listener wurde blockiert (${d.lastError || 'Details im Log'}).`;
      } else if (d.firestoreStatus === 'offline') {
        d.rootCauseHint = 'Authentifiziert, aber der Firestore-Client ist offline (Adblocker, Firewall oder ungültige DB-ID blockiert firestore.googleapis.com).';
      } else {
        d.rootCauseHint = 'Authentifiziert, warte auf erste Server-Antwort von Cloud Firestore (Synchronisation noch ausstehend).';
      }
      return;
    }
    if (!this.firebaseUser && !this.wsConnected) {
      d.rootCauseHint =
        d.apiStatus === 'offline' || d.apiStatus === 'error'
          ? `Kein Node.js-Spielserver auf "${d.hostname}" erreichbar (statisches Hosting) und nicht mit Google angemeldet.`
          : 'WebSocket-Verbindung zum Spielserver unterbrochen und nicht mit Google angemeldet.';
      return;
    }
    if (this.firebaseUser && this.cloudSynced && !this.wsConnected) {
      d.rootCauseHint = `Live über Cloud Firestore verbunden (statisches Hosting ohne Node-WebSocket auf "${d.hostname}").`;
      return;
    }
    d.rootCauseHint = null;
  }

  getDiagnostics(): ConnectionDiagnostics {
    return {
      ...this.diagnostics,
      firestoreListeners: { ...this.diagnostics.firestoreListeners },
    };
  }

  getLogs(): DiagnosticLogEntry[] {
    return this.logs;
  }

  clearLogs(): void {
    this.logs = [];
    this.notifyListeners();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore listener errors
      }
    });
  }

  getSession(): PlayerSession {
    return {
      uid: this.firebaseUser ? this.firebaseUser.uid : this.guestUid,
      isGuest: !this.firebaseUser,
      email: this.firebaseUser?.email ?? null,
      displayName: this.firebaseUser?.displayName ?? null,
      photoURL: this.firebaseUser?.photoURL ?? null,
      tribeName: this.tribeName,
      wsConnected: this.wsConnected,
      serverAuthenticated: Boolean(this.firebaseUser || this.guestBearerToken),
      cloudSynced: this.cloudSynced,
      syncState: this.syncState,
      lastServerSaveAt: this.lastServerSaveAt,
      lastCloudSaveAt: this.lastCloudSaveAt,
      onlinePlayers: this.onlinePlayers,
      serverOffsetMs: this.serverOffsetMs,
    };
  }

  getWorldData(): {
    settlements: WorldSettlementDTO[];
    marches: WorldMarchDTO[];
    nodeOccupants: WorldNodeOccupantDTO[];
    dynamicSpawns: WorldDynamicSpawnDTO[];
    volcano: WorldVolcanoStateDTO | null;
    alliances: AllianceSummaryDTO[];
    allianceNodes: WorldAllianceNodeDTO[];
    myAlliance: AllianceDTO | null;
    allianceChat: AllianceChatMessageDTO[];
    chat: WorldChatMessageDTO[];
    trades: WorldTradeDTO[];
    onlinePlayers: number;
  } {
    const now = gameNow() + this.serverOffsetMs;
    const myUid = this.getSession().uid;
    const marches = Array.from(this.marchesMap.values()).filter(
      (m) => m.status === 'active' && m.endsAt + 8000 >= now
    );
    const nodeOccupants = Array.from(this.nodeOccupantsMap.values()).filter(
      (o) => o.endsAt + 8000 >= now
    );
    const dynamicSpawns = Array.from(this.dynamicSpawnsMap.values());
    const chat = Array.from(this.chatMap.values())
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(-60);
    const alliances = Array.from(this.alliancesMap.values())
      .filter((a) => normalizeAllianceServerId(a.serverId) === this.activeServerId)
      .sort(
        (a, b) => b.totalPower - a.totalPower || b.memberCount - a.memberCount || a.createdAt - b.createdAt
      );
    const allianceNodes = Array.from(this.allianceNodesMap.values());
    const allianceChat = this.myAlliance
      ? Array.from(this.allianceChatMap.values())
          .filter((m) => m.allianceId === this.myAlliance?.allianceId)
          .sort((a, b) => a.createdAt - b.createdAt)
          .slice(-80)
      : [];
    const trades = Array.from(this.tradesMap.values())
      .filter((t) => t.fromUid === myUid || t.toUid === myUid)
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt);
      })
      .slice(0, 30);
    return {
      settlements: Array.from(this.settlementsMap.values()),
      marches,
      nodeOccupants,
      dynamicSpawns,
      volcano: this.volcanoState,
      alliances,
      allianceNodes,
      myAlliance: this.myAlliance,
      allianceChat,
      chat,
      trades,
      onlinePlayers: this.onlinePlayers,
    };
  }

  private upsertTradeAndCheckSettlement(trade: WorldTradeDTO): void {
    const prev = this.tradesMap.get(trade.tradeId);
    if (
      !prev ||
      trade.updatedAt >= prev.updatedAt ||
      (prev.status === 'pending' && trade.status !== 'pending')
    ) {
      this.tradesMap.set(trade.tradeId, trade);
    }
    const latest = this.tradesMap.get(trade.tradeId);
    if (latest) {
      this.trySettleCompletedTrade(latest);
    }
  }

  private trySettleCompletedTrade(trade: WorldTradeDTO): void {
    if (trade.status !== 'completed' || !trade.fromConfirmed || !trade.toConfirmed) return;
    if (!this.callbacks.onTradeCompleted) return;
    const myUid = this.getSession().uid;
    if (trade.fromUid !== myUid && trade.toUid !== myUid) return;
    if (this.settledTradeIds.has(trade.tradeId)) return;

    this.settledTradeIds.add(trade.tradeId);
    saveSettledTradeIds(this.settledTradeIds);
    try {
      this.callbacks.onTradeCompleted(trade, myUid);
    } catch (err) {
      console.error('[Trade Settlement Error]', err);
    }
  }

  private sweepPendingSettlements(): void {
    this.tradesMap.forEach((trade) => {
      this.trySettleCompletedTrade(trade);
    });
  }

  private async ensureGuestToken(): Promise<string | null> {
    if (this.guestBearerToken) return this.guestBearerToken;
    if (this.guestTokenPromise) return this.guestTokenPromise;

    this.guestTokenPromise = (async () => {
      try {
        let storedRecoveryKey: string | undefined;
        try {
          storedRecoveryKey = localStorage.getItem(GUEST_RECOVERY_KEY) || undefined;
        } catch {
          storedRecoveryKey = undefined;
        }
        const res = await postAuthGuest(this.guestUid, storedRecoveryKey);
        if (res.ok && res.token && res.uid) {
          this.guestUid = res.uid;
          this.guestBearerToken = res.token;
          try {
            localStorage.setItem(GUEST_UID_KEY, res.uid);
            if (res.recoveryKey) localStorage.setItem(GUEST_RECOVERY_KEY, res.recoveryKey);
          } catch {
            // ignore
          }
          this.emitSession();
          return res.token;
        }
      } catch {
        // Server offline — fallback gracefully
      } finally {
        this.guestTokenPromise = null;
      }
      return null;
    })();
    return this.guestTokenPromise;
  }

  private async getActiveBearerToken(forceRefreshFirebase = false): Promise<string | null> {
    if (this.firebaseUser) {
      const fbToken = await getFirebaseIdToken(forceRefreshFirebase);
      if (fbToken) return fbToken;
    }
    return this.ensureGuestToken();
  }

  async getAuthToken(): Promise<string | null> {
    return this.getActiveBearerToken(false);
  }

  init(callbacks: BridgeCallbacks): void {
    this.callbacks = callbacks;
    queueMicrotask(() => this.sweepPendingSettlements());
    if (this.initialized) {
      this.emitSession();
      this.emitWorld();
      this.emitChat();
      return;
    }
    this.initialized = true;
    this.pushLog(
      'info',
      'Netzwerk',
      `Multiplayer-Bridge gestartet (${this.diagnostics.hostname})`,
      `Projekt: ${FIREBASE_DIAGNOSTIC_CONFIG.projectId} · DB: ${FIREBASE_DIAGNOSTIC_CONFIG.firestoreDatabaseId}`
    );

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.diagnostics.browserOnline = true;
        this.pushLog('success', 'Netzwerk', 'Browser-Netzwerk wieder online');
        void this.runConnectionDiagnostics();
      });
      window.addEventListener('offline', () => {
        this.diagnostics.browserOnline = false;
        this.pushLog('warn', 'Netzwerk', 'Browser meldet Offline-Status (navigator.onLine = false)');
      });
    }

    // 1. Mit Node.js Spielserver verbinden (signierte Gast-Session + dauerhafter Weltzustand + WebSocket)
    this.socket = new GameRealtimeSocket(
      (ev) => this.handleRealtimeEvent(ev),
      (connected) => {
        this.wsConnected = connected;
        this.syncState = connected || this.isCloudLive() ? 'synced' : 'offline';
        this.emitSession();
        if (connected) {
          if (!this.firebaseUser) {
            // Nach Server-Neustart ggf. abgelaufenes Gast-Token frisch ausstellen lassen
            this.guestBearerToken = null;
          }
          void (async () => {
            await this.syncSocketAuth();
            await this.pushCurrentSettlement(true);
            await this.refreshMyAlliance();
          })();
        }
      },
      (dbg: SocketDebugEvent) => {
        this.diagnostics.wsAttempts = dbg.attempt;
        if (dbg.phase === 'connecting') {
          this.diagnostics.wsStatus = 'connecting';
          this.diagnostics.wsDetail = `Verbinde mit ${dbg.url} (Versuch ${dbg.attempt + 1})`;
          this.pushLog('info', 'WebSocket', 'Verbindungsaufbau gestartet', dbg.url);
        } else if (dbg.phase === 'open') {
          this.diagnostics.wsStatus = 'ok';
          this.diagnostics.wsCloseCode = null;
          this.diagnostics.wsDetail = `Verbunden (${dbg.url})`;
          this.pushLog('success', 'WebSocket', 'Echtzeit-WebSocket verbunden', dbg.url);
        } else if (dbg.phase === 'close') {
          this.diagnostics.wsStatus = 'offline';
          this.diagnostics.wsCloseCode = dbg.code ?? null;
          this.diagnostics.wsDetail = `Geschlossen (Code ${dbg.code ?? '?'}${dbg.reason ? `: ${dbg.reason}` : ''})`;
          this.pushLog('warn', 'WebSocket', `Verbindung geschlossen (Code ${dbg.code ?? '?'})`, dbg.reason || dbg.url);
        } else if (dbg.phase === 'error') {
          this.diagnostics.wsStatus = 'error';
          this.diagnostics.wsDetail = `Socket-Fehler (${dbg.url})`;
          this.pushLog('error', 'WebSocket', 'WebSocket-Verbindungsfehler', dbg.url);
        }
      }
    );
    this.bootstrapPromise = this.bootstrapServerState();

    // 2. Firebase Authentication abonnieren (Google-Konto + Cloud Firestore Persistenz)
    this.unsubAuth = subscribeAuth((user) => {
      void this.handleAuthChanged(user);
    });

    this.emitSession();
  }

  private isCloudLive(): boolean {
    return Boolean(this.firebaseUser && this.cloudSynced);
  }

  private async bootstrapServerState(): Promise<void> {
    this.diagnostics.apiStatus = 'connecting';
    this.diagnostics.apiDetail = 'Frage /api/v1/world/state ab...';
    this.notifyListeners();
    try {
      const [world, guestToken] = await Promise.all([
        fetchWorldState(),
        this.firebaseUser ? Promise.resolve(null) : this.ensureGuestToken(),
      ]);
      this.serverAvailable = true;
      this.serverBootstrapFailed = false;
      this.diagnostics.apiStatus = 'ok';
      this.diagnostics.apiDetail = `API erreichbar (${world.settlements?.length || 0} Stämme)`;
      this.pushLog(
        'success',
        'API',
        'Node.js-Spielserver erreichbar',
        `${world.settlements?.length || 0} Stämme · ${world.onlinePlayers || 1} online`
      );
      // WebSocket nur verbinden, wenn ein aktiver Spielserver antwortet (verhindert Konsolenfehler auf statischem GitHub Pages)
      this.socket?.connect();
      this.serverOffsetMs = world.serverTimeMs - gameNow();
      this.onlinePlayers = Math.max(1, world.onlinePlayers || 1);
      for (const s of world.settlements || []) {
        this.settlementsMap.set(s.uid, s);
      }
      for (const m of world.marches || []) {
        this.marchesMap.set(m.marchId, m);
      }
      for (const c of world.chat || []) {
        this.chatMap.set(c.messageId, c);
      }
      for (const t of world.trades || []) {
        this.upsertTradeAndCheckSettlement(t);
      }
      for (const occ of world.nodeOccupants || []) {
        this.nodeOccupantsMap.set(occ.nodeId, occ);
      }
      for (const sp of world.dynamicSpawns || []) {
        this.dynamicSpawnsMap.set(sp.key, sp);
      }
      if (world.volcano) {
        this.volcanoState = world.volcano;
      }
      this.alliancesMap.clear();
      for (const ali of world.alliances || []) {
        this.alliancesMap.set(ali.allianceId, ali);
      }
      this.allianceNodesMap.clear();
      for (const node of world.allianceNodes || []) {
        this.allianceNodesMap.set(node.nodeId, node);
      }
      this.syncState = 'synced';
      this.emitSession();
      this.emitWorld();
      this.emitChat();
      await this.syncSocketAuth();
      await this.refreshMyAlliance();

      // Wenn Gast-Spieler einen neueren Server-Spielstand derselben Reset-Version hat, wiederherstellen
      if (!this.firebaseUser && guestToken) {
        try {
          const srvSave = await fetchServerPlayerSave(guestToken);
          const localState = this.callbacks.getCurrentLocalState?.();
          const localLastTick = Number((localState as { lastTick?: number } | null)?.lastTick || 0);
          const srvResetVersion = (
            srvSave.save?.state as { resetVersion?: string } | undefined
          )?.resetVersion;
          const isValidCurrentSave =
            !this.pendingServerReset &&
            srvSave.ok &&
            Boolean(srvSave.save?.state) &&
            srvResetVersion === CLEAN_START_RESET_VERSION;

          if (
            isValidCurrentSave &&
            srvSave.save &&
            srvSave.save.updatedAt > localLastTick + 5000
          ) {
            this.tribeName = sanitizeTribeName(srvSave.save.tribeName, this.tribeName);
            this.lastServerSaveAt = srvSave.save.updatedAt;
            this.callbacks.onCloudStateLoaded?.(srvSave.save.state, this.tribeName);
          } else if (localState) {
            const shouldResetServer =
              this.pendingServerReset ||
              Boolean(srvSave.save && srvResetVersion !== CLEAN_START_RESET_VERSION);
            await this.persistToServer(localState, guestToken, shouldResetServer);
          }
        } catch {
          // ignore non-fatal guest save check
        }
      }

      await this.pushCurrentSettlement(true);
    } catch (err) {
      this.serverAvailable = false;
      this.serverBootstrapFailed = true;
      const errMsg = this.formatErrorDetail(err);
      this.diagnostics.apiStatus = 'offline';
      this.diagnostics.apiDetail = 'Kein Node-Backend erreichbar (statisches Hosting / 404)';
      this.diagnostics.wsStatus = 'offline';
      this.diagnostics.wsDetail = 'Übersprungen (kein Backend-Server)';
      this.pushLog(
        'warn',
        'API',
        'Backend /api/v1/world/state nicht erreichbar — wechsle auf Cloud-Firestore/Lokal',
        errMsg
      );
      this.hydrateLocalAlliances();
      if (!this.isCloudLive()) {
        this.syncState = 'offline';
        this.emitSession();
      }
    }
  }

  private async ensureBootstrapped(): Promise<void> {
    if (this.bootstrapPromise) {
      try {
        await this.bootstrapPromise;
      } catch {
        // ignore bootstrap error
      }
    }
  }

  getActiveServerId(): string {
    return this.activeServerId;
  }

  private hydrateLocalAlliances(): void {
    const uid = this.getSession().uid;
    const summaries = localGetAllAllianceSummaries({ serverId: this.activeServerId });
    this.alliancesMap.clear();
    for (const a of summaries) {
      this.alliancesMap.set(a.allianceId, a);
    }
    const mine = localGetMyAlliance(uid, this.activeServerId);
    this.applyMyAllianceResponse(mine.alliance, mine.chat);
  }

  private isAllianceBackendLive(): boolean {
    return this.serverAvailable || this.wsConnected;
  }

  private markAllianceBackendOffline(): void {
    this.serverAvailable = false;
    this.diagnostics.apiStatus = 'offline';
    this.diagnostics.apiDetail = 'Kein Node-Backend erreichbar (statisches Hosting / 404)';
  }

  private handleRealtimeEvent(ev: RealtimeEvent): void {
    if (ev.type === 'world:init') {
      const w = ev.payload;
      this.serverOffsetMs = w.serverTimeMs - gameNow();
      this.onlinePlayers = Math.max(1, w.onlinePlayers || 1);
      for (const s of w.settlements || []) {
        this.settlementsMap.set(s.uid, s);
      }
      for (const m of w.marches || []) {
        this.marchesMap.set(m.marchId, m);
      }
      for (const c of w.chat || []) {
        this.chatMap.set(c.messageId, c);
      }
      for (const t of w.trades || []) {
        this.upsertTradeAndCheckSettlement(t);
      }
      this.nodeOccupantsMap.clear();
      for (const occ of w.nodeOccupants || []) {
        this.nodeOccupantsMap.set(occ.nodeId, occ);
      }
      for (const sp of w.dynamicSpawns || []) {
        this.dynamicSpawnsMap.set(sp.key, sp);
      }
      if (w.volcano) {
        this.volcanoState = w.volcano;
      }
      if (Array.isArray(w.alliances)) {
        this.alliancesMap.clear();
        for (const ali of w.alliances) {
          this.alliancesMap.set(ali.allianceId, ali);
        }
      }
      if (Array.isArray(w.allianceNodes)) {
        this.allianceNodesMap.clear();
        for (const node of w.allianceNodes) {
          this.allianceNodesMap.set(node.nodeId, node);
        }
      }
      this.emitSession();
      this.emitWorld();
      this.emitChat();
    } else if (ev.type === 'world:settlement') {
      this.settlementsMap.set(ev.payload.uid, ev.payload);
      this.emitWorld();
    } else if (ev.type === 'world:settlement_removed') {
      this.settlementsMap.delete(ev.payload.uid);
      this.emitWorld();
    } else if (ev.type === 'world:march') {
      if (ev.payload.status === 'completed') {
        this.marchesMap.delete(ev.payload.marchId);
      } else {
        this.marchesMap.set(ev.payload.marchId, ev.payload);
      }
      this.emitWorld();
    } else if (ev.type === 'world:node_occupant') {
      if (ev.payload.occupant) {
        this.nodeOccupantsMap.set(ev.payload.nodeId, ev.payload.occupant);
      } else {
        this.nodeOccupantsMap.delete(ev.payload.nodeId);
      }
      this.emitWorld();
    } else if (ev.type === 'world:node_contest') {
      const c = ev.payload;
      if (!this.handledContestIds.has(c.contestId)) {
        this.handledContestIds.add(c.contestId);
        if (this.handledContestIds.size > 120) {
          const first = this.handledContestIds.values().next().value;
          if (first) this.handledContestIds.delete(first);
        }
        this.callbacks.onNodeContest?.(c, this.getSession().uid);
      }
    } else if (ev.type === 'world:spawn_update') {
      this.dynamicSpawnsMap.set(ev.payload.key, ev.payload);
      this.emitWorld();
    } else if (ev.type === 'world:volcano') {
      this.volcanoState = ev.payload;
      this.emitWorld();
    } else if (ev.type === 'world:alliance_nodes') {
      this.allianceNodesMap.clear();
      for (const node of ev.payload || []) {
        this.allianceNodesMap.set(node.nodeId, node);
      }
      this.emitWorld();
    } else if (ev.type === 'alliance:summary') {
      this.alliancesMap.set(ev.payload.allianceId, ev.payload);
      this.emitWorld();
    } else if (ev.type === 'alliance:removed') {
      this.alliancesMap.delete(ev.payload.allianceId);
      if (this.myAlliance?.allianceId === ev.payload.allianceId) {
        this.myAlliance = null;
        this.allianceChatMap.clear();
      }
      this.emitWorld();
    } else if (ev.type === 'alliance:detail') {
      const myUid = this.getSession().uid;
      const isStillMember = ev.payload.members.some((m) => m.uid === myUid);
      if (isStillMember) {
        this.applyMyAllianceResponse(ev.payload);
      } else {
        const existingSummary = this.alliancesMap.get(ev.payload.allianceId);
        if (existingSummary) {
          this.alliancesMap.set(ev.payload.allianceId, {
            ...existingSummary,
            memberCount: ev.payload.memberCount,
            memberUids: ev.payload.members.map((m) => m.uid),
          });
        }
        if (this.myAlliance?.allianceId === ev.payload.allianceId) {
          this.applyMyAllianceResponse(null);
        } else {
          this.notifyListeners();
        }
      }
    } else if (ev.type === 'alliance:chat') {
      if (this.myAlliance && ev.payload.allianceId === this.myAlliance.allianceId) {
        this.allianceChatMap.set(ev.payload.messageId, ev.payload);
        this.notifyListeners();
      }
    } else if (ev.type === 'rally:update') {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('glut_rally_server_update', { detail: ev.payload }));
      }
    } else if (ev.type === 'world:trade') {
      this.upsertTradeAndCheckSettlement(ev.payload);
      this.notifyListeners();
    } else if (ev.type === 'chat:message') {
      this.chatMap.set(ev.payload.messageId, ev.payload);
      this.emitChat();
    } else if (ev.type === 'world:presence') {
      this.onlinePlayers = Math.max(1, ev.payload.onlinePlayers || 1);
      this.serverOffsetMs = ev.payload.serverTimeMs - gameNow();
      this.emitSession();
      this.emitWorld();
    }
  }

  private async handleAuthChanged(user: User | null): Promise<void> {
    this.firebaseUser = user;
    if (this.unsubFirestoreWorld) {
      this.unsubFirestoreWorld();
      this.unsubFirestoreWorld = null;
    }

    if (!user) {
      this.cloudSynced = false;
      this.diagnostics.authStatus = 'idle';
      this.diagnostics.authDetail = 'Gast-Modus (nicht mit Google angemeldet)';
      this.diagnostics.firestoreStatus = 'idle';
      this.diagnostics.firestoreDetail = 'Inaktiv (Google-Login erforderlich)';
      this.diagnostics.firestoreListeners = {
        settlements: 'idle',
        marches: 'idle',
        chat: 'idle',
        trades: 'idle',
      };
      this.pushLog('info', 'Auth', 'Kein Google-Konto angemeldet — Gast-Modus aktiv', `guestUid: ${this.guestUid}`);
      this.emitSession();
      await this.ensureGuestToken();
      await this.syncSocketAuth();
      await this.pushCurrentSettlement(true);
      await this.refreshMyAlliance();
      return;
    }

    this.diagnostics.authStatus = 'ok';
    this.diagnostics.authDetail = `Google (${user.email || user.uid.slice(0, 10)})`;
    this.diagnostics.firestoreStatus = 'connecting';
    this.diagnostics.firestoreDetail = 'Verbinde Cloud Firestore...';
    this.diagnostics.firestoreListeners = {
      settlements: 'connecting',
      marches: 'connecting',
      chat: 'connecting',
      trades: 'connecting',
    };
    this.pushLog(
      'success',
      'Auth',
      `Authentifiziert: ${user.email || user.displayName || user.uid}`,
      `uid=${user.uid} · verified=${String(user.emailVerified)}`
    );

    if (user.displayName && this.tribeName.startsWith('Glutstamm ')) {
      const first = user.displayName.split(' ')[0] || 'Stamm';
      this.tribeName = sanitizeTribeName(`${first}s Stamm`, this.tribeName);
      try {
        localStorage.setItem(TRIBE_NAME_KEY, this.tribeName);
      } catch {
        // ignore
      }
    }

    // 1. Firebase ID-Token prüfen & ggf. Gast-Siedlung auf Node-Server migrieren
    const fbToken = await getFirebaseIdToken(true);
    if (!fbToken) {
      this.diagnostics.authStatus = 'degraded';
      this.pushLog('warn', 'Auth', 'getIdToken(true) lieferte kein Token zurück');
    } else {
      this.pushLog('info', 'Auth', 'Firebase ID-Token erfolgreich erneuert');
    }

    if (fbToken && this.guestBearerToken && (this.serverAvailable || this.wsConnected)) {
      try {
        const migrated = await postMigrateGuest(fbToken, this.guestBearerToken);
        if (migrated.removedGuestUid) {
          this.settlementsMap.delete(migrated.removedGuestUid);
        }
        if (migrated.settlement) {
          this.settlementsMap.set(migrated.settlement.uid, migrated.settlement);
        }
        this.pushLog('info', 'Sync', 'Gast-Siedlung auf Google-UID migriert');
      } catch (err) {
        this.pushLog('warn', 'API', 'Gast-Migration auf Server übersprungen', this.formatErrorDetail(err));
      }
    }
    await this.syncSocketAuth();
    await this.refreshMyAlliance();

    // 1b. Direkt-Ping an Firestore-Server (erkennt sofort "client is offline" oder Konfigurationsfehler)
    const probe = await probeFirestoreConnection();
    if (probe.reachable) {
      this.pushLog(
        'success',
        'Firestore',
        `Server-Ping OK (${probe.latencyMs} ms)`,
        `${probe.code} — ${probe.message}`
      );
    } else {
      this.diagnostics.firestoreStatus = 'offline';
      this.diagnostics.firestoreDetail = `${probe.code}: ${probe.message}`;
      this.pushLog(
        'error',
        'Firestore',
        `Server-Ping fehlgeschlagen (${probe.latencyMs} ms)`,
        `${probe.code}: ${probe.message}`
      );
    }

    // 2. Echtzeit-Firestore-Listener für gemeinsame Weltkarte, Märsche & Welt-Chat aktivieren
    this.unsubFirestoreWorld = subscribeFirestoreWorld({
      onListenerStatus: (channel, status, detail) => {
        this.diagnostics.firestoreListeners[channel] = status === 'ok' ? 'ok' : 'error';
        if (status === 'error') {
          this.diagnostics.firestoreStatus = 'error';
          this.diagnostics.firestoreDetail = `${channel}: ${detail}`;
          this.pushLog('error', 'Firestore', `Listener "${channel}" fehlgeschlagen`, detail);
        } else {
          if (this.diagnostics.firestoreStatus !== 'error') {
            this.diagnostics.firestoreStatus = 'ok';
            this.diagnostics.firestoreDetail = `Live (${detail})`;
          }
          this.pushLog('info', 'Firestore', `Listener "${channel}" aktiv`, detail);
        }
      },
      onSettlements: (list) => {
        const localMeta = this.callbacks.getCurrentSettlementMeta?.();
        for (const s of list) {
          if (
            s.uid === user.uid &&
            localMeta &&
            (this.pendingServerReset ||
              (localMeta.bonfireLevel === INITIAL_SETTLEMENT_BONFIRE_LEVEL &&
                s.bonfireLevel > localMeta.bonfireLevel))
          ) {
            this.settlementsMap.set(user.uid, {
              ...s,
              tribeName: this.tribeName,
              bonfireLevel: localMeta.bonfireLevel,
              power: localMeta.power,
              tileX: localMeta.tileX,
              tileY: localMeta.tileY,
              chunkKey: `${Math.floor(localMeta.tileX / 50)}_${Math.floor(localMeta.tileY / 50)}`,
              updatedAt: gameNow(),
              resetVersion: CLEAN_START_RESET_VERSION,
            });
            continue;
          }
          const prev = this.settlementsMap.get(s.uid);
          if (!prev || s.updatedAt >= prev.updatedAt) {
            this.settlementsMap.set(s.uid, s);
          }
        }
        if (!this.wsConnected) {
          const recentCutoff = gameNow() - 15 * 60 * 1000;
          const recentCount = Array.from(this.settlementsMap.values()).filter(
            (s) => s.updatedAt >= recentCutoff
          ).length;
          this.onlinePlayers = Math.max(1, recentCount);
        }
        if (!this.cloudSynced) {
          this.cloudSynced = true;
          this.syncState = 'synced';
          this.emitSession();
        }
        this.emitWorld();
      },
      onMarches: (list) => {
        for (const m of list) {
          if (m.status === 'active') {
            this.marchesMap.set(m.marchId, m);
          }
        }
        this.emitWorld();
      },
      onChat: (list) => {
        for (const c of list) {
          this.chatMap.set(c.messageId, c);
        }
        this.emitChat();
      },
      onTrades: (list) => {
        for (const t of list) {
          this.upsertTradeAndCheckSettlement(t);
        }
        this.notifyListeners();
      },
    });

    // 3. Cloud Firestore & Server-Spielstand abgleichen (neuester Stand gewinnt)
    try {
      this.syncState = 'saving';
      this.emitSession();
      this.pushLog('info', 'Sync', 'Lade Cloud-Spielstand aus Firestore...', `users/${user.uid}/private/save`);

      const [cloudSave, serverSaveResp] = await Promise.all([
        loadCloudSave(user.uid),
        fbToken && (this.serverAvailable || this.wsConnected)
          ? fetchServerPlayerSave(fbToken).catch(() => null)
          : Promise.resolve(null),
      ]);

      const localState = this.callbacks.getCurrentLocalState?.() || null;
      const localTs = Number((localState as { lastTick?: number } | null)?.lastTick || 0);
      const cloudResetVersion = (
        cloudSave?.state as { resetVersion?: string } | undefined
      )?.resetVersion;
      const serverResetVersion = (
        serverSaveResp?.save?.state as { resetVersion?: string } | undefined
      )?.resetVersion;
      const validCloudSave =
        !this.pendingServerReset &&
        cloudSave &&
        cloudResetVersion === CLEAN_START_RESET_VERSION
          ? cloudSave
          : null;
      const validServerSave =
        !this.pendingServerReset &&
        serverSaveResp?.save &&
        serverResetVersion === CLEAN_START_RESET_VERSION
          ? serverSaveResp.save
          : null;
      const hadStaleRemote = Boolean(
        this.pendingServerReset ||
          (cloudSave && !validCloudSave) ||
          (serverSaveResp?.save && !validServerSave)
      );
      const cloudTs = validCloudSave?.updatedAt || 0;
      const serverTs = validServerSave?.updatedAt || 0;

      if (validCloudSave && cloudTs >= serverTs && cloudTs > localTs + 3000) {
        this.tribeName = sanitizeTribeName(validCloudSave.tribeName, this.tribeName);
        try {
          localStorage.setItem(TRIBE_NAME_KEY, this.tribeName);
        } catch {
          // ignore
        }
        this.cloudSynced = true;
        this.lastCloudSaveAt = validCloudSave.updatedAt;
        this.callbacks.onCloudStateLoaded?.(validCloudSave.state, this.tribeName);
        this.pushLog('success', 'Sync', 'Neuerer Cloud-Spielstand aus Firestore geladen');
        if (fbToken) {
          await this.persistToServer(validCloudSave.state, fbToken, false);
        }
      } else if (validServerSave && serverTs > cloudTs && serverTs > localTs + 3000) {
        this.tribeName = sanitizeTribeName(validServerSave.tribeName, this.tribeName);
        this.lastServerSaveAt = validServerSave.updatedAt;
        this.callbacks.onCloudStateLoaded?.(validServerSave.state, this.tribeName);
        if (!this.isFirestoreWritePaused()) {
          await saveCloudState(user.uid, this.tribeName, validServerSave.state, 1);
          this.lastCloudFirestoreWriteAt = gameNow();
          this.lastCloudSaveAt = this.lastCloudFirestoreWriteAt;
        }
        this.cloudSynced = true;
        this.pushLog('success', 'Sync', 'Server-Spielstand geladen & in Firestore gespiegelt');
      } else if (localState) {
        if (hadStaleRemote) {
          this.lastSyncedFirestoreSettlementKey = '';
        }
        if (
          !this.isFirestoreWritePaused() &&
          (hadStaleRemote || !validCloudSave || localTs > cloudTs + 15000)
        ) {
          await saveCloudState(user.uid, this.tribeName, localState, 1);
          this.lastCloudFirestoreWriteAt = gameNow();
          this.lastCloudSaveAt = this.lastCloudFirestoreWriteAt;
          this.pushLog('success', 'Sync', 'Lokaler Spielstand erfolgreich in Cloud Firestore gespeichert');
        }
        this.cloudSynced = true;
        if (fbToken) {
          await this.persistToServer(localState, fbToken, hadStaleRemote);
        }
      } else {
        // Firestore-Lesezugriff erfolgreich, lokaler Runtime-Zustand noch im Aufbau
        this.cloudSynced = probe.reachable;
        this.pushLog(
          'info',
          'Sync',
          validCloudSave ? 'Cloud-Spielstand geprüft (aktuell)' : 'Kein bestehender Cloud-Spielstand — warte auf erste Speicherung'
        );
      }

      if (this.getDiagnostics().firestoreStatus !== 'error' && !this.isFirestoreWritePaused()) {
        this.diagnostics.firestoreStatus = 'ok';
        this.diagnostics.firestoreDetail = 'Cloud Firestore synchronisiert';
      }
      this.syncState = 'synced';
      await this.pushCurrentSettlement(true);
    } catch (err) {
      const detail = this.formatErrorDetail(err);
      if (this.isQuotaExceededError(err)) {
        this.markFirestoreWriteQuotaHit('Sync', detail);
        this.syncState = this.wsConnected ? 'synced' : 'offline';
      } else {
        console.error('[Cloud Save Sync]', err);
        this.diagnostics.firestoreStatus = detail.toLowerCase().includes('offline') ? 'offline' : 'error';
        this.diagnostics.firestoreDetail = detail;
        this.pushLog('error', 'Sync', 'Cloud-Save-Sync fehlgeschlagen', detail);
        this.syncState = this.wsConnected ? 'synced' : 'offline';
      }
    }

    this.refreshRootCauseHint();
    this.emitSession();
  }

  private async persistToServer(
    stateObj: Record<string, unknown>,
    tokenOverride?: string | null,
    isReset = false
  ): Promise<void> {
    if (!this.serverAvailable && !this.wsConnected) return;
    const token = tokenOverride ?? (await this.getActiveBearerToken());
    if (!token) return;
    try {
      const res = await postServerPlayerSave(token, {
        schemaVersion: 1,
        tribeName: this.tribeName,
        state: stateObj,
        ...(isReset || this.pendingServerReset ? { reset: true } : {}),
      });
      if (res.ok) {
        this.lastServerSaveAt = res.updatedAt;
      }
    } catch {
      // ignore offline server backup errors
    }
  }

  async signInWithGoogle(): Promise<{ ok: boolean; error?: string }> {
    this.pushLog('info', 'Auth', 'Starte Google-Popup-Anmeldung...', `Host: ${this.diagnostics.hostname}`);
    try {
      await signInWithGooglePopup();
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.diagnostics.authStatus = 'error';
      this.diagnostics.authDetail = msg.slice(0, 120);
      this.pushLog('error', 'Auth', 'Google-Anmeldung fehlgeschlagen', msg);
      return { ok: false, error: msg };
    }
  }

  async signOut(): Promise<void> {
    this.pushLog('info', 'Auth', 'Benutzer meldet sich ab...');
    await signOutFirebase();
    this.firebaseUser = null;
    this.cloudSynced = false;
    this.emitSession();
  }

  async runConnectionDiagnostics(): Promise<ConnectionDiagnostics> {
    this.diagnostics.browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.pushLog(
      'info',
      'Netzwerk',
      `Diagnose gestartet (Browser: ${this.diagnostics.browserOnline ? 'online' : 'offline'})`,
      `Host: ${this.diagnostics.hostname} · Projekt: ${this.diagnostics.firebaseProjectId}`
    );

    if (this.firebaseUser) {
      const token = await getFirebaseIdToken(true);
      if (token) {
        this.diagnostics.authStatus = 'ok';
        this.diagnostics.authDetail = `Google (${this.firebaseUser.email || this.firebaseUser.uid.slice(0, 10)})`;
        this.pushLog('success', 'Auth', 'ID-Token-Prüfung erfolgreich', `uid=${this.firebaseUser.uid}`);
      } else {
        this.diagnostics.authStatus = 'error';
        this.diagnostics.authDetail = 'ID-Token konnte nicht abgerufen werden';
        this.pushLog('error', 'Auth', 'ID-Token-Prüfung fehlgeschlagen');
      }
    } else {
      this.pushLog('warn', 'Auth', 'Kein authentifizierter Firebase-Benutzer aktiv (Gast-Modus)');
    }

    const probe = await probeFirestoreConnection();
    if (probe.reachable) {
      if (this.firebaseUser) {
        this.diagnostics.firestoreStatus = 'ok';
        this.diagnostics.firestoreDetail = `Erreichbar (${probe.latencyMs} ms)`;
      }
      this.pushLog(
        'success',
        'Firestore',
        `Diagnose-Ping OK (${probe.latencyMs} ms)`,
        `${probe.code} — ${probe.message}`
      );
    } else {
      this.diagnostics.firestoreStatus = probe.message.includes('offline') ? 'offline' : 'error';
      this.diagnostics.firestoreDetail = `${probe.code}: ${probe.message}`;
      this.pushLog(
        'error',
        'Firestore',
        `Diagnose-Ping fehlgeschlagen (${probe.latencyMs} ms)`,
        `${probe.code}: ${probe.message}`
      );
    }

    if (this.firebaseUser) {
      await this.pushCurrentSettlement(true);
    }
    await this.bootstrapServerState();
    this.refreshRootCauseHint();
    this.emitSession();
    return this.getDiagnostics();
  }

  setTribeName(name: string): string {
    const clean = sanitizeTribeName(name, this.tribeName);
    this.tribeName = clean;
    try {
      localStorage.setItem(TRIBE_NAME_KEY, clean);
    } catch {
      // ignore
    }
    this.emitSession();
    void this.pushCurrentSettlement(false);
    return clean;
  }

  private async pushCurrentSettlement(autoAssignIfOccupied: boolean): Promise<void> {
    const meta = this.callbacks.getCurrentSettlementMeta?.();
    if (!meta) return;
    await this.syncSettlement({
      bonfireLevel: meta.bonfireLevel,
      power: meta.power,
      tileX: meta.tileX,
      tileY: meta.tileY,
      autoAssignIfOccupied,
      reset: this.pendingServerReset,
    });
  }

  async syncSettlement(payload: {
    bonfireLevel: number;
    power: number;
    tileX: number;
    tileY: number;
    autoAssignIfOccupied?: boolean;
    reset?: boolean;
  }): Promise<TeleportResponse | null> {
    const session = this.getSession();
    const isReset = Boolean(payload.reset || this.pendingServerReset);
    let finalTileX = payload.tileX;
    let finalTileY = payload.tileY;
    let finalBonfire = isReset ? INITIAL_SETTLEMENT_BONFIRE_LEVEL : payload.bonfireLevel;
    let finalPower = isReset
      ? Math.max(INITIAL_SETTLEMENT_POWER, payload.power || INITIAL_SETTLEMENT_POWER)
      : payload.power;
    let serverResp: TeleportResponse | null = null;

    if (isReset) {
      this.lastSyncedFirestoreSettlementKey = '';
    }

    if (this.serverAvailable || this.wsConnected) {
      const token = await this.getActiveBearerToken();
      if (token) {
        try {
          const resp = await postSettlement(
            {
              tribeName: session.tribeName,
              bonfireLevel: finalBonfire,
              power: finalPower,
              tileX: payload.tileX,
              tileY: payload.tileY,
              autoAssignIfOccupied: payload.autoAssignIfOccupied ?? true,
              ...(isReset ? { reset: true, resetVersion: CLEAN_START_RESET_VERSION } : { resetVersion: CLEAN_START_RESET_VERSION }),
            },
            token
          );
          serverResp = resp;
          if (resp.ok && resp.settlement) {
            finalTileX = resp.settlement.tileX;
            finalTileY = resp.settlement.tileY;
            finalBonfire = resp.settlement.bonfireLevel;
            finalPower = resp.settlement.power;
            this.settlementsMap.set(resp.settlement.uid, resp.settlement);
            if (isReset) {
              this.pendingServerReset = false;
            }
            this.emitWorld();
          }
        } catch {
          // Node-Server nicht erreichbar (z. B. statisches GitHub Pages) — Cloud Firestore übernimmt
        }
      }
    }

    if (this.firebaseUser) {
      const fbUid = this.firebaseUser.uid;
      const now = gameNow();
      const localDto: WorldSettlementDTO = {
        uid: fbUid,
        tribeName: session.tribeName,
        bonfireLevel: finalBonfire,
        power: finalPower,
        tileX: finalTileX,
        tileY: finalTileY,
        chunkKey: `${Math.floor(finalTileX / 50)}_${Math.floor(finalTileY / 50)}`,
        updatedAt: now,
        resetVersion: CLEAN_START_RESET_VERSION,
      };
      this.settlementsMap.set(fbUid, localDto);
      this.emitWorld();

      // Nur in Firestore schreiben, wenn sich Siedlungsdaten geändert haben, ein Reset vorliegt oder 10 Min vergangen sind
      const syncKey = `${fbUid}|${session.tribeName}|${finalBonfire}|${finalPower}|${finalTileX}|${finalTileY}`;
      const unchangedRecently =
        !isReset &&
        syncKey === this.lastSyncedFirestoreSettlementKey &&
        now - this.lastSyncedFirestoreSettlementAt < 10 * 60 * 1000;

      if (!unchangedRecently && !this.isFirestoreWritePaused()) {
        try {
          await syncPublicProfileAndSettlement({
            uid: fbUid,
            tribeName: session.tribeName,
            bonfireLevel: finalBonfire,
            power: finalPower,
            tileX: finalTileX,
            tileY: finalTileY,
          });
          this.lastSyncedFirestoreSettlementKey = syncKey;
          this.lastSyncedFirestoreSettlementAt = now;
          this.pendingServerReset = false;
          this.cloudSynced = true;
          this.syncState = 'synced';
          this.diagnostics.firestoreStatus = 'ok';
          this.diagnostics.firestoreDetail = `Siedlung synchronisiert [${finalTileX},${finalTileY}]`;
          this.pushLog(
            'success',
            'Firestore',
            `Siedlung in world_settlements gespeichert [${finalTileX},${finalTileY}]`,
            `Stamm: ${session.tribeName} · Feuer St.${finalBonfire}`
          );
          this.emitSession();
        } catch (err) {
          const detail = this.formatErrorDetail(err);
          if (this.isQuotaExceededError(err)) {
            this.markFirestoreWriteQuotaHit('Firestore', detail);
          } else {
            this.diagnostics.firestoreStatus = detail.toLowerCase().includes('offline') ? 'offline' : 'error';
            this.diagnostics.firestoreDetail = detail;
            this.pushLog('error', 'Firestore', 'Siedlungs-Sync fehlgeschlagen', detail);
          }
        }
      }
    } else if (isReset) {
      const guestDto: WorldSettlementDTO = {
        uid: session.uid,
        tribeName: session.tribeName,
        bonfireLevel: finalBonfire,
        power: finalPower,
        tileX: finalTileX,
        tileY: finalTileY,
        chunkKey: `${Math.floor(finalTileX / 50)}_${Math.floor(finalTileY / 50)}`,
        updatedAt: gameNow(),
        resetVersion: CLEAN_START_RESET_VERSION,
      };
      this.settlementsMap.set(session.uid, guestDto);
      this.emitWorld();
    }

    return serverResp;
  }

  /**
   * Setzt den eigenen Spieler-, Siedlungs- und Weltkarten-Stand sowohl im lokalen Bridge-Cache
   * als auch auf dem Node-Server und in Cloud Firestore auf INITIAL_GAME_STATE zurück.
   */
  resetServerAndCloudState(
    freshState: Record<string, unknown>,
    meta?: { bonfireLevel?: number; power?: number; tileX?: number; tileY?: number }
  ): void {
    this.pendingServerReset = true;
    this.lastSyncedFirestoreSettlementKey = '';
    const session = this.getSession();
    const myUid = session.uid;
    const tileX = meta?.tileX ?? INITIAL_SETTLEMENT_TILE_X;
    const tileY = meta?.tileY ?? INITIAL_SETTLEMENT_TILE_Y;
    const bonfireLevel = meta?.bonfireLevel ?? INITIAL_SETTLEMENT_BONFIRE_LEVEL;
    const power = meta?.power ?? INITIAL_SETTLEMENT_POWER;

    // Entferne veraltete lokale Marsch-, Sammelstellen- und Vulkan-Einträge für diesen Spieler
    for (const [mId, m] of this.marchesMap.entries()) {
      if (m.uid === myUid) this.marchesMap.delete(mId);
    }
    for (const [nId, occ] of this.nodeOccupantsMap.entries()) {
      if (occ.uid === myUid) this.nodeOccupantsMap.delete(nId);
    }
    if (this.volcanoState && this.volcanoState.holderUid === myUid) {
      this.volcanoState = {
        ...this.volcanoState,
        holderUid: null,
        holderTribeName: null,
        holderSince: null,
        garrisonHeroIds: [],
        garrisonHeroNames: ['Vulkan-Wächter'],
        garrisonTroops: { slinger: 20, clubman: 24, dinorider: 10 },
        garrisonPower: 380,
      };
    }

    this.settlementsMap.set(myUid, {
      uid: myUid,
      tribeName: session.tribeName,
      bonfireLevel,
      power,
      tileX,
      tileY,
      chunkKey: `${Math.floor(tileX / 50)}_${Math.floor(tileY / 50)}`,
      updatedAt: gameNow(),
      resetVersion: CLEAN_START_RESET_VERSION,
    });
    this.emitWorld();

    this.saveToCloud(freshState, true);
    void this.syncSettlement({
      bonfireLevel,
      power,
      tileX,
      tileY,
      autoAssignIfOccupied: true,
      reset: true,
    });
  }

  async teleportSettlement(payload: {
    bonfireLevel: number;
    power: number;
    tileX: number;
    tileY: number;
  }): Promise<TeleportResponse> {
    const session = this.getSession();
    let finalTileX = payload.tileX;
    let finalTileY = payload.tileY;
    let finalBonfire = payload.bonfireLevel;
    let finalPower = payload.power;
    let resp: TeleportResponse = { ok: true, serverTimeMs: gameNow() };

    if (this.serverAvailable || this.wsConnected) {
      const token = await this.getActiveBearerToken();
      if (token) {
        try {
          resp = await postSettlement(
            {
              tribeName: session.tribeName,
              bonfireLevel: payload.bonfireLevel,
              power: payload.power,
              tileX: payload.tileX,
              tileY: payload.tileY,
              autoAssignIfOccupied: false,
            },
            token
          );
          if (resp.ok && resp.settlement) {
            finalTileX = resp.settlement.tileX;
            finalTileY = resp.settlement.tileY;
            finalBonfire = resp.settlement.bonfireLevel;
            finalPower = resp.settlement.power;
            this.settlementsMap.set(resp.settlement.uid, resp.settlement);
            this.emitWorld();
          }
        } catch {
          resp = { ok: true, serverTimeMs: gameNow() };
        }
      }
    }

    if (resp.ok && this.firebaseUser) {
      const fbUid = this.firebaseUser.uid;
      this.settlementsMap.set(fbUid, {
        uid: fbUid,
        tribeName: session.tribeName,
        bonfireLevel: finalBonfire,
        power: finalPower,
        tileX: finalTileX,
        tileY: finalTileY,
        chunkKey: `${Math.floor(finalTileX / 50)}_${Math.floor(finalTileY / 50)}`,
        updatedAt: gameNow(),
      });
      this.emitWorld();
      if (!this.isFirestoreWritePaused()) {
        void syncPublicProfileAndSettlement({
          uid: fbUid,
          tribeName: session.tribeName,
          bonfireLevel: finalBonfire,
          power: finalPower,
          tileX: finalTileX,
          tileY: finalTileY,
        }).catch((err) => {
          if (this.isQuotaExceededError(err)) {
            this.markFirestoreWriteQuotaHit('Firestore', this.formatErrorDetail(err));
          }
        });
      }
    }

    return resp;
  }

  async broadcastMarch(payload: {
    marchId: string;
    kind: 'gather' | 'hunt';
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    targetLabel: string;
    durationMs: number;
  }): Promise<void> {
    const session = this.getSession();
    const now = gameNow() + this.serverOffsetMs;
    const marchId = sanitizeId(payload.marchId || `m_${now}_${Math.floor(Math.random() * 9999)}`);
    if (this.serverAvailable || this.wsConnected) {
      const token = await this.getActiveBearerToken();
      if (token) {
        try {
          await postMarch(
            {
              marchId,
              tribeName: session.tribeName,
              kind: payload.kind,
              fromX: payload.fromX,
              fromY: payload.fromY,
              toX: payload.toX,
              toY: payload.toY,
              targetLabel: payload.targetLabel,
              startedAt: now,
              endsAt: now + Math.max(4000, payload.durationMs),
              status: 'active',
            },
            token
          );
        } catch {
          // ignore offline broadcast errors
        }
      }
    }
    if (this.firebaseUser && !this.isFirestoreWritePaused()) {
      void publishMarchToFirestore({
        marchId,
        uid: this.firebaseUser.uid,
        tribeName: session.tribeName,
        kind: payload.kind,
        fromX: payload.fromX,
        fromY: payload.fromY,
        toX: payload.toX,
        toY: payload.toY,
        targetLabel: payload.targetLabel,
      }).catch((err) => {
        if (this.isQuotaExceededError(err)) {
          this.markFirestoreWriteQuotaHit('Firestore', this.formatErrorDetail(err));
        }
      });
    }
  }

  async completeMarch(marchIdRaw: string): Promise<void> {
    const marchId = sanitizeId(marchIdRaw);
    if (marchId.length < 3) return;
    this.marchesMap.delete(marchId);
    this.emitWorld();

    if (this.serverAvailable || this.wsConnected) {
      const token = await this.getActiveBearerToken();
      if (token) {
        void postMarch({ marchId, status: 'completed' }, token).catch(() => {});
      }
    }
    if (this.firebaseUser && !this.isFirestoreWritePaused()) {
      void completeMarchInFirestore(marchId).catch((err) => {
        if (this.isQuotaExceededError(err)) {
          this.markFirestoreWriteQuotaHit('Firestore', this.formatErrorDetail(err));
        }
      });
    }
  }

  async validateBuildServer(req: BuildValidationRequest): Promise<BuildValidationResponse | null> {
    if (!this.serverAvailable && !this.wsConnected) return null;
    try {
      return await postValidateBuild(req);
    } catch {
      return null;
    }
  }

  async resolveDinoHuntServer(req: DinoHuntCombatRequest): Promise<DinoHuntCombatResponse | null> {
    if (!this.serverAvailable && !this.wsConnected) return null;
    try {
      const token = await this.getActiveBearerToken();
      if (!token) return null;
      return await postDinoHuntCombat(req, token);
    } catch {
      return null;
    }
  }

  async resolveExplorationServer(req: ExplorationBattleRequest): Promise<ExplorationBattleResponse | null> {
    if (!this.serverAvailable && !this.wsConnected) return null;
    try {
      return await postExplorationBattle(req);
    } catch {
      return null;
    }
  }

  async occupyResourceNode(
    payload: Omit<NodeOccupyRequest, 'tribeName'>
  ): Promise<NodeOccupyResponse | null> {
    const session = this.getSession();
    if (!this.serverAvailable && !this.wsConnected) {
      return {
        ok: true,
        occupied: true,
        occupant: {
          nodeId: payload.nodeId,
          uid: session.uid,
          tribeName: session.tribeName,
          marchId: payload.marchId,
          squadPower: payload.squadPower,
          heroIds: payload.heroIds,
          heroNames: payload.heroNames,
          troops: payload.troops,
          startedAt: gameNow(),
          endsAt: gameNow() + payload.gatherSec * 1000,
          targetAmount: payload.targetAmount,
          resource: payload.resource,
        },
        serverTimeMs: gameNow(),
      };
    }
    const token = await this.getActiveBearerToken();
    if (!token) return null;
    try {
      const resp = await postNodeOccupy(
        {
          ...payload,
          tribeName: session.tribeName,
        },
        token
      );
      if (resp.occupant) {
        this.nodeOccupantsMap.set(payload.nodeId, resp.occupant);
        this.emitWorld();
      }
      if (resp.contest) {
        this.handledContestIds.add(resp.contest.contestId);
      }
      return resp;
    } catch {
      return null;
    }
  }

  async releaseResourceNode(nodeId: string, marchId?: string): Promise<void> {
    const existing = this.nodeOccupantsMap.get(nodeId);
    const myUid = this.getSession().uid;
    if (existing && existing.uid === myUid && (!marchId || existing.marchId === marchId)) {
      this.nodeOccupantsMap.delete(nodeId);
      this.emitWorld();
    }
    if (!this.serverAvailable && !this.wsConnected) return;
    const token = await this.getActiveBearerToken();
    if (!token) return;
    try {
      await postNodeRelease({ nodeId, marchId }, token);
    } catch {
      // ignore offline release errors
    }
  }

  async relocateWorldSpawn(
    payload: Omit<WorldDynamicSpawnDTO, 'key' | 'updatedAt'>
  ): Promise<WorldDynamicSpawnDTO | null> {
    const key = `${payload.kind}:${payload.id}`;
    const localDto: WorldDynamicSpawnDTO = {
      ...payload,
      key,
      updatedAt: gameNow(),
    };
    this.dynamicSpawnsMap.set(key, localDto);
    if (payload.kind === 'node') {
      this.nodeOccupantsMap.delete(payload.id);
    }
    this.emitWorld();

    if (!this.serverAvailable && !this.wsConnected) return localDto;
    const token = await this.getActiveBearerToken();
    if (!token) return localDto;
    try {
      const resp = await postSpawnRelocate(payload, token);
      if (resp.ok && resp.spawn) {
        this.dynamicSpawnsMap.set(resp.spawn.key, resp.spawn);
        this.emitWorld();
        return resp.spawn;
      }
    } catch {
      // keep local relocated spawn
    }
    return localDto;
  }

  async sendChat(
    text: string,
    bonfireLevel: number,
    sharedReport?: WorldChatMessageDTO['sharedReport']
  ): Promise<{ ok: boolean; error?: string }> {
    const clean = String(text || '').trim().slice(0, 240);
    if (!clean) return { ok: false, error: 'Nachricht ist leer.' };
    const session = this.getSession();
    const messageId = sanitizeId(`msg_${gameNow()}_${Math.floor(Math.random() * 99999)}`);
    let sent = false;

    if (this.serverAvailable || this.wsConnected) {
      const token = await this.getActiveBearerToken();
      if (token) {
        try {
          const resp = await postChatMessage(
            {
              messageId,
              tribeName: session.tribeName,
              bonfireLevel,
              text: clean,
              ...(sharedReport ? { sharedReport } : {}),
            },
            token
          );
          if (resp.ok && resp.message) {
            this.chatMap.set(resp.message.messageId, {
              ...resp.message,
              ...(sharedReport ? { sharedReport } : {}),
            });
            this.emitChat();
            sent = true;
          }
        } catch (err) {
          if (err instanceof ApiRateLimitError) {
            return {
              ok: false,
              error: `Zu viele Nachrichten in kurzer Zeit. Bitte ${err.retryAfterSec} Sekunden warten.`,
            };
          }
          // Node-Server nicht erreichbar — Cloud Firestore versuchen
        }
      }
    }

    if (this.firebaseUser) {
      try {
        await publishChatToFirestore({
          messageId,
          uid: this.firebaseUser.uid,
          tribeName: session.tribeName,
          bonfireLevel,
          text: clean,
        });
        if (!sent) {
          this.chatMap.set(messageId, {
            messageId,
            uid: this.firebaseUser.uid,
            tribeName: session.tribeName,
            bonfireLevel,
            text: clean,
            channel: 'world',
            ...(sharedReport ? { sharedReport } : {}),
            createdAt: gameNow(),
          });
          this.emitChat();
        }
        sent = true;
      } catch (err) {
        const detail = this.formatErrorDetail(err);
        this.pushLog('error', 'Firestore', 'Welt-Chat-Nachricht fehlgeschlagen', detail);
        if (!sent && !sharedReport) {
          return {
            ok: false,
            error: detail || 'Cloud-Chat fehlgeschlagen.',
          };
        }
      }
    }

    if (!sent && sharedReport) {
      this.chatMap.set(messageId, {
        messageId,
        uid: session.uid,
        tribeName: session.tribeName,
        bonfireLevel,
        text: clean,
        channel: 'world',
        sharedReport,
        createdAt: gameNow(),
      });
      this.emitChat();
      sent = true;
    }

    if (sent) return { ok: true };
    return {
      ok: false,
      error: 'Bitte unten links mit Google anmelden, um den Live-Welt-Chat zu nutzen.',
    };
  }

  async proposeTrade(req: {
    toUid: string;
    toTribeName: string;
    offerResource: ResourceKey;
    offerAmount: number;
    requestResource: ResourceKey;
    requestAmount: number;
  }): Promise<{ ok: boolean; trade?: WorldTradeDTO; error?: string }> {
    const session = this.getSession();
    if (!req.toUid || req.toUid === session.uid) {
      return { ok: false, error: 'Ungültiger Handelspartner.' };
    }
    if (req.offerResource === req.requestResource) {
      return { ok: false, error: 'Bitte zwei unterschiedliche Ressourcen wählen.' };
    }
    const offerAmount = Math.max(1, Math.min(5000, Math.floor(Number(req.offerAmount || 0))));
    const requestAmount = Math.max(1, Math.min(5000, Math.floor(Number(req.requestAmount || 0))));
    const tradeId = sanitizeId(`trd_${gameNow()}_${Math.floor(Math.random() * 99999)}`);
    const now = gameNow();
    let created: WorldTradeDTO | undefined;
    let lastError: string | undefined;

    if (this.serverAvailable || this.wsConnected) {
      const token = await this.getActiveBearerToken();
      if (token) {
        try {
          const resp = await postProposeTrade(
            {
              tradeId,
              fromTribeName: session.tribeName,
              toUid: req.toUid,
              toTribeName: sanitizeTribeName(req.toTribeName, 'Nachbar'),
              offerResource: req.offerResource,
              offerAmount,
              requestResource: req.requestResource,
              requestAmount,
            },
            token
          );
          if (resp.ok && resp.trade) {
            created = resp.trade;
            this.upsertTradeAndCheckSettlement(resp.trade);
            this.notifyListeners();
          } else if (resp.error) {
            lastError = resp.error;
          }
        } catch (err) {
          lastError = this.formatErrorDetail(err);
        }
      }
    }

    if (this.firebaseUser) {
      try {
        await createTradeInFirestore({
          tradeId,
          fromUid: this.firebaseUser.uid,
          fromTribeName: session.tribeName,
          toUid: req.toUid,
          toTribeName: sanitizeTribeName(req.toTribeName, 'Nachbar'),
          offerResource: req.offerResource,
          offerAmount,
          requestResource: req.requestResource,
          requestAmount,
        });
        if (!created) {
          created = {
            tradeId,
            fromUid: this.firebaseUser.uid,
            fromTribeName: session.tribeName,
            toUid: req.toUid,
            toTribeName: sanitizeTribeName(req.toTribeName, 'Nachbar'),
            offerResource: req.offerResource,
            offerAmount,
            requestResource: req.requestResource,
            requestAmount,
            fromConfirmed: false,
            toConfirmed: false,
            status: 'pending',
            createdAt: now,
            updatedAt: now,
          };
          this.upsertTradeAndCheckSettlement(created);
          this.notifyListeners();
        }
        this.pushLog('info', 'Firestore', `Tauschangebot an ${req.toTribeName} gesendet`, tradeId);
      } catch (err) {
        const detail = this.formatErrorDetail(err);
        this.pushLog('error', 'Firestore', 'Tauschangebot fehlgeschlagen', detail);
        if (!created) {
          return { ok: false, error: detail || 'Tauschangebot konnte nicht gespeichert werden.' };
        }
      }
    }

    if (created) {
      return { ok: true, trade: created };
    }
    return {
      ok: false,
      error:
        lastError ||
        'Bitte mit Google anmelden oder Online-Verbindung herstellen, um ein zweiseitiges Tauschangebot zu senden.',
    };
  }

  async confirmTrade(tradeIdRaw: string): Promise<{ ok: boolean; trade?: WorldTradeDTO; error?: string }> {
    const tradeId = sanitizeId(tradeIdRaw);
    if (tradeId.length < 3) return { ok: false, error: 'Ungültige Tausch-ID.' };
    let updated: WorldTradeDTO | undefined;
    let lastError: string | undefined;

    if (this.serverAvailable || this.wsConnected) {
      const token = await this.getActiveBearerToken();
      if (token) {
        try {
          const resp = await postRespondTrade({ tradeId, action: 'confirm' }, token);
          if (resp.ok && resp.trade) {
            updated = resp.trade;
            this.upsertTradeAndCheckSettlement(resp.trade);
            this.notifyListeners();
          } else if (resp.error) {
            lastError = resp.error;
          }
        } catch (err) {
          lastError = this.formatErrorDetail(err);
        }
      }
    }

    if (this.firebaseUser) {
      try {
        const fsTrade = await confirmTradeInFirestore(tradeId);
        if (fsTrade) {
          updated = fsTrade;
          this.upsertTradeAndCheckSettlement(fsTrade);
          this.notifyListeners();
          this.pushLog(
            'success',
            'Firestore',
            fsTrade.status === 'completed'
              ? `Tausch ${tradeId} beidseitig bestätigt!`
              : `Eigene Bestätigung für Tausch ${tradeId} gespeichert`
          );
        }
      } catch (err) {
        const detail = this.formatErrorDetail(err);
        this.pushLog('error', 'Firestore', 'Tausch-Bestätigung fehlgeschlagen', detail);
        if (!updated) {
          return { ok: false, error: detail || 'Tausch konnte nicht bestätigt werden.' };
        }
      }
    }

    if (updated) return { ok: true, trade: updated };
    return { ok: false, error: lastError || 'Tausch konnte nicht bestätigt werden.' };
  }

  async cancelTrade(tradeIdRaw: string): Promise<{ ok: boolean; error?: string }> {
    const tradeId = sanitizeId(tradeIdRaw);
    if (tradeId.length < 3) return { ok: false, error: 'Ungültige Tausch-ID.' };
    let cancelled = false;
    let lastError: string | undefined;

    if (this.serverAvailable || this.wsConnected) {
      const token = await this.getActiveBearerToken();
      if (token) {
        try {
          const resp = await postRespondTrade({ tradeId, action: 'cancel' }, token);
          if (resp.ok && resp.trade) {
            this.upsertTradeAndCheckSettlement(resp.trade);
            this.notifyListeners();
            cancelled = true;
          } else if (resp.error) {
            lastError = resp.error;
          }
        } catch (err) {
          lastError = this.formatErrorDetail(err);
        }
      }
    }

    if (this.firebaseUser) {
      try {
        await cancelTradeInFirestore(tradeId);
        const existing = this.tradesMap.get(tradeId);
        if (existing) {
          this.tradesMap.set(tradeId, {
            ...existing,
            status: 'cancelled',
            updatedAt: gameNow(),
          });
          this.notifyListeners();
        }
        cancelled = true;
      } catch (err) {
        const detail = this.formatErrorDetail(err);
        this.pushLog('error', 'Firestore', 'Tausch-Abbruch fehlgeschlagen', detail);
        if (!cancelled) {
          return { ok: false, error: detail || 'Tausch konnte nicht abgebrochen werden.' };
        }
      }
    }

    if (cancelled) return { ok: true };
    return { ok: false, error: lastError || 'Tausch konnte nicht abgebrochen werden.' };
  }

  saveToCloud(stateObj: Record<string, unknown>, immediate = false): void {
    const runSave = async () => {
      const now = gameNow();
      const shouldWriteFirestore =
        Boolean(this.firebaseUser) &&
        !this.isFirestoreWritePaused() &&
        (immediate || now - this.lastCloudFirestoreWriteAt >= 60_000);

      if (!shouldWriteFirestore && !this.serverAvailable && !this.wsConnected) {
        return;
      }

      this.syncState = 'saving';
      this.emitSession();
      try {
        // 1. Auf dem Spielserver sichern (sofern aktiver Backend-Server erreichbar)
        await this.persistToServer(stateObj);
        // 2. Bei verknüpftem Google-Konto gedrosselt in Cloud Firestore sichern (max. 1× pro Minute automatisch, schont Free-Tier-Kontingent)
        if (this.firebaseUser && shouldWriteFirestore) {
          await saveCloudState(this.firebaseUser.uid, this.tribeName, stateObj, 1);
          this.lastCloudFirestoreWriteAt = gameNow();
          this.cloudSynced = true;
          this.lastCloudSaveAt = this.lastCloudFirestoreWriteAt;
          this.diagnostics.firestoreStatus = 'ok';
          this.pushLog('success', 'Sync', 'Cloud-Spielstand gespeichert', `users/${this.firebaseUser.uid}/private/save`);
        }
        this.syncState = this.wsConnected || this.isCloudLive() ? 'synced' : 'offline';
      } catch (err) {
        const detail = this.formatErrorDetail(err);
        if (this.isQuotaExceededError(err)) {
          this.markFirestoreWriteQuotaHit('Sync', detail);
        } else {
          console.error('[Persistenz-Sync Fehler]', err);
          this.diagnostics.firestoreStatus = detail.toLowerCase().includes('offline') ? 'offline' : 'error';
          this.diagnostics.firestoreDetail = detail;
          this.pushLog('error', 'Sync', 'Cloud-Speicherung fehlgeschlagen', detail);
        }
        this.syncState = this.wsConnected || this.isCloudLive() ? 'synced' : 'offline';
      }
      this.refreshRootCauseHint();
      this.emitSession();
    };

    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }

    if (immediate) {
      void runSave();
    } else {
      this.saveTimer = window.setTimeout(() => {
        this.saveTimer = null;
        void runSave();
      }, 3000);
    }
  }

  /**
   * Wirtschaftsbuch (M2b-2/M3a): Das Spiel meldet einen Adapter an, die Bridge gleicht alle 10 s mit dem Server ab.
   * Abgleiche und Befehle laufen nacheinander (nie gleichzeitig), damit Ausgaben und Antworten nicht durcheinandergeraten.
   */
  registerEconomyAdapter(adapter: EconomyAdapter | null): void {
    this.economyAdapter = adapter;
    if (!adapter) {
      if (this.economyTimer !== null) {
        window.clearInterval(this.economyTimer);
        this.economyTimer = null;
      }
      return;
    }
    adapter.setLink(this.economyLink, this.economyManaged);
    if (this.economyTimer === null) {
      this.economyTimer = window.setInterval(() => {
        void this.requestEconomySync();
      }, ECONOMY_SYNC_INTERVAL_MS);
    }
    void this.requestEconomySync();
  }

  /** Server verlangt die Bauschleifen-Führung (Befehle statt lokaler Entscheidung). */
  isEconomyManaged(): boolean {
    return this.economyManaged;
  }

  /** Offline-Spiel erlaubt (nur mit VITE_ALLOW_OFFLINE=true). */
  get allowOffline(): boolean {
    return ALLOW_OFFLINE_PLAY;
  }

  getServerLink(): ServerLink {
    return this.economyLink;
  }

  /** Gleicht jetzt ab (z. B. nach Ablauf eines Ausbaus oder über "Erneut versuchen"). */
  requestEconomySync(): Promise<void> {
    return this.enqueueEconomy(() => this.runEconomySyncInner()).then(
      () => undefined,
      () => undefined
    );
  }

  private enqueueEconomy<T>(task: () => Promise<T>): Promise<T> {
    const next = this.economyChain.then(task, task);
    this.economyChain = next.catch(() => undefined);
    return next;
  }

  private setEconomyLink(link: ServerLink, managed: boolean): void {
    if (link === this.economyLink && managed === this.economyManaged) return;
    this.economyLink = link;
    this.economyManaged = managed;
    this.economyAdapter?.setLink(link, managed);
  }

  private noteEconomyFailure(): void {
    this.economyFailures += 1;
    if (this.economyFailures >= ECONOMY_FAILURES_BEFORE_LOST) this.setEconomyLink('lost', this.economyManaged);
  }

  private async runEconomySyncInner(): Promise<void> {
    const adapter = this.economyAdapter;
    if (!adapter) return;
    try {
      if (!this.serverAvailable && !this.wsConnected) {
        // Server war beim Start nicht da: erneut anklopfen und bei Erfolg normal anbinden
        // (nicht innerhalb der Warteschlange abwarten: das Anbinden kann länger dauern)
        let reachable = false;
        try {
          const health = await fetchServerHealth();
          reachable = Boolean(health && health.ok);
        } catch {
          reachable = false;
        }
        if (reachable) {
          if (this.serverBootstrapFailed && !this.economyBootstrapping) {
            this.economyBootstrapping = true;
            void this.bootstrapServerState().finally(() => {
              this.economyBootstrapping = false;
            });
          }
        } else {
          this.noteEconomyFailure();
        }
        return;
      }
      const payload = adapter.getPayload();
      if (!payload) return;
      const token = await this.getActiveBearerToken();
      if (!token) {
        this.noteEconomyFailure();
        return;
      }
      const res = await postEconomySync(token, payload);
      if (res && res.ok && res.authoritative) {
        this.economyFailures = 0;
        this.setEconomyLink('ok', Boolean(res.build));
        adapter.applyResponse(res, payload.claims?.length || 0);
      } else if (res && res.ok) {
        // Server erreichbar, aber ohne Autorität (Feuerschalter): lokal weiterspielen wie bisher
        this.economyFailures = 0;
        this.setEconomyLink('ok', false);
      } else {
        this.noteEconomyFailure();
      }
    } catch {
      this.noteEconomyFailure();
    }
  }

  /**
   * Schickt einen Server-Befehl. Vorher wird abgeglichen (Gutschriften und Stände sind dann aktuell).
   * Gibt die Antwort zurück; bei Netzproblemen ok:false mit backendUnavailable.
   */
  sendEconomyCommand(
    command: EconomyCommandRequest & { vipBuildSpeedPct?: number; freeFinishSec?: number; heroResearchPct?: number; heroMarchPct?: number; volcanoMarchPct?: number },
    onResponse?: (res: EconomyCommandResponse & { code?: string; backendUnavailable?: boolean }) => void
  ): Promise<EconomyCommandResponse & { code?: string; backendUnavailable?: boolean }> {
    return this.enqueueEconomy(async () => {
      await this.runEconomySyncInner();
      const token = await this.getActiveBearerToken();
      if (!token || this.economyLink !== 'ok') {
        return { ok: false, backendUnavailable: true, error: 'Server nicht erreichbar.', serverTimeMs: gameNow() };
      }
      const res = await postEconomyCommand(token, command);
      if (res.backendUnavailable) this.noteEconomyFailure();
      const typed = res as EconomyCommandResponse & { code?: string; backendUnavailable?: boolean };
      // Wird noch innerhalb der Sperre ausgeführt, damit kein Abgleich dazwischenfährt
      try {
        onResponse?.(typed);
      } catch (err) {
        console.error('[Wirtschafts-Befehl] Antwort konnte nicht angewendet werden', err);
      }
      return typed;
    });
  }

  async refreshVolcanoState(): Promise<WorldVolcanoStateDTO | null> {
    try {
      const resp = await fetchVolcanoState();
      if (resp && resp.ok && resp.volcano) {
        this.serverOffsetMs = resp.serverTimeMs - gameNow();
        this.volcanoState = resp.volcano;
        this.emitWorld();
        return resp.volcano;
      }
    } catch {
      // keep cached volcano state if offline
    }
    return this.volcanoState;
  }

  async attackVolcano(payload: Omit<VolcanoAttackRequest, 'tribeName'> & { tribeName?: string }): Promise<VolcanoAttackResponse | null> {
    const token = await this.getActiveBearerToken();
    if (!token) return null;
    try {
      const resp = await postVolcanoAttack(
        {
          tribeName: sanitizeTribeName(payload.tribeName || this.tribeName),
          squadPower: Math.max(10, Math.floor(Number(payload.squadPower || 10))),
          heroIds: Array.isArray(payload.heroIds) ? payload.heroIds.slice(0, 3) : [],
          heroNames: Array.isArray(payload.heroNames) ? payload.heroNames.slice(0, 3) : [],
          troops: payload.troops || { slinger: 0, clubman: 0, dinorider: 0 },
        },
        token
      );
      if (resp && resp.volcano) {
        this.serverOffsetMs = resp.serverTimeMs - gameNow();
        this.volcanoState = resp.volcano;
        this.emitWorld();
      }
      return resp;
    } catch (err) {
      this.pushLog('error', 'API', 'Vulkan-Angriff fehlgeschlagen', this.formatErrorDetail(err));
      return null;
    }
  }

  // ==================== ALLIANZSYSTEM (SUCHE, GRÜNDUNG, 5 RÄNGE, SKILLBAUM, CHAT) ====================

  private async syncSocketAuth(): Promise<void> {
    const token = await this.getActiveBearerToken();
    this.socket?.setAuthToken(token);
  }

  private applyMyAllianceResponse(
    alliance: AllianceDTO | null | undefined,
    chat?: AllianceChatMessageDTO[]
  ): void {
    const myUid = this.getSession().uid;
    const nextAllianceId = alliance?.allianceId || null;

    // Stelle sicher, dass myUid sofort aus memberUids aller anderen/verlassenen Allianzen entfernt wird
    for (const [aid, existing] of this.alliancesMap.entries()) {
      if (aid === nextAllianceId) continue;
      if (Array.isArray(existing.memberUids) && existing.memberUids.includes(myUid)) {
        const filteredUids = existing.memberUids.filter((id) => id !== myUid);
        this.alliancesMap.set(aid, {
          ...existing,
          memberUids: filteredUids,
          memberCount: Math.max(0, Math.min(existing.memberCount, filteredUids.length)),
        });
      }
    }

    this.myAlliance = alliance || null;
    if (alliance) {
      const summary: AllianceSummaryDTO = {
        allianceId: alliance.allianceId,
        serverId: normalizeAllianceServerId(alliance.serverId ?? this.activeServerId),
        name: alliance.name,
        tag: alliance.tag,
        description: alliance.description,
        emblemColor: alliance.emblemColor,
        openJoin: alliance.openJoin,
        leaderUid: alliance.leaderUid,
        leaderTribeName: alliance.leaderTribeName,
        memberCount: alliance.memberCount,
        memberLimit: alliance.memberLimit,
        memberUids: alliance.members.map((m) => m.uid),
        totalPower: alliance.totalPower,
        territoryCenter: alliance.territoryCenter,
        territoryRadius: alliance.territoryRadius,
        totalSkillLevels: alliance.totalSkillLevels,
        hq: alliance.hq,
        totems: alliance.totems,
        maxTotems: alliance.maxTotems,
        hqUnlocked: alliance.hqUnlocked,
        totemUnlocked: alliance.totemUnlocked,
        capturedNodeCount: alliance.capturedNodeCount,
        createdAt: alliance.createdAt,
        updatedAt: alliance.updatedAt,
      };
      this.alliancesMap.set(summary.allianceId, summary);
      if (Array.isArray(chat)) {
        this.allianceChatMap.clear();
        for (const msg of chat) {
          this.allianceChatMap.set(msg.messageId, msg);
        }
      }
    } else {
      this.allianceChatMap.clear();
    }
    this.emitWorld();
  }

  async refreshMyAlliance(): Promise<AllianceDTO | null> {
    await this.ensureBootstrapped();
    if (!this.isAllianceBackendLive()) {
      this.hydrateLocalAlliances();
      return this.myAlliance;
    }
    const token = await this.getActiveBearerToken();
    if (!token) {
      this.hydrateLocalAlliances();
      return this.myAlliance;
    }
    try {
      let resp = await fetchMyAlliance(token, this.activeServerId);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await fetchMyAlliance(refreshed, this.activeServerId);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        this.hydrateLocalAlliances();
        return this.myAlliance;
      }
      if (resp.ok) {
        this.applyMyAllianceResponse(resp.alliance ?? null, resp.chat);
        return resp.alliance ?? null;
      }
    } catch {
      // ignore non-fatal alliance refresh failure
    }
    return this.myAlliance;
  }

  async searchAlliances(params?: {
    q?: string;
    onlyOpen?: boolean;
    sort?: 'power' | 'members' | 'newest';
  }): Promise<{ ok: boolean; alliances: AllianceSummaryDTO[]; error?: string }> {
    await this.ensureBootstrapped();
    const isUnfiltered = !params?.q?.trim() && !params?.onlyOpen;
    const applySummaryList = (list: AllianceSummaryDTO[]) => {
      if (isUnfiltered) {
        this.alliancesMap.clear();
      }
      for (const a of list) {
        this.alliancesMap.set(a.allianceId, a);
      }
      this.notifyListeners();
    };

    if (!this.isAllianceBackendLive()) {
      const localList = localGetAllAllianceSummaries({
        ...params,
        serverId: this.activeServerId,
      });
      applySummaryList(localList);
      return { ok: true, alliances: localList };
    }
    try {
      const resp = await fetchAlliances({
        ...params,
        serverId: this.activeServerId,
      });
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        const localList = localGetAllAllianceSummaries({
          ...params,
          serverId: this.activeServerId,
        });
        applySummaryList(localList);
        return { ok: true, alliances: localList };
      }
      if (resp.ok && Array.isArray(resp.alliances)) {
        applySummaryList(resp.alliances);
        return { ok: true, alliances: resp.alliances };
      }
      return {
        ok: false,
        alliances: this.getWorldData().alliances,
        error: resp.error || 'Allianzen konnten nicht geladen werden.',
      };
    } catch (err) {
      return {
        ok: false,
        alliances: this.getWorldData().alliances,
        error: this.formatErrorDetail(err),
      };
    }
  }

  async createAlliance(payload: {
    name: string;
    tag: string;
    description: string;
    emblemColor: string;
    openJoin: boolean;
    bonfireLevel?: number;
    power?: number;
    tileX?: number;
    tileY?: number;
  }): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const meta = this.callbacks.getCurrentSettlementMeta?.();
    const fullPayload = {
      serverId: this.activeServerId,
      name: payload.name,
      tag: payload.tag,
      description: payload.description,
      emblemColor: payload.emblemColor,
      openJoin: payload.openJoin,
      tribeName: this.tribeName,
      bonfireLevel: payload.bonfireLevel ?? meta?.bonfireLevel ?? 1,
      power: payload.power ?? meta?.power ?? 120,
      tileX: payload.tileX ?? meta?.tileX ?? 240,
      tileY: payload.tileY ?? meta?.tileY ?? 940,
    };
    const runLocal = () => {
      const localRes = localCreateAlliance(this.getSession().uid, fullPayload);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance, localRes.chat);
        return { ok: true, alliance: localRes.alliance };
      }
      return { ok: false, error: localRes.error || 'Allianz konnte nicht erstellt werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postCreateAlliance(fullPayload, token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postCreateAlliance(fullPayload, refreshed);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance, resp.chat);
        await this.syncSocketAuth();
        return { ok: true, alliance: resp.alliance };
      }
      if (resp.status === 409) {
        await this.refreshMyAlliance();
      }
      return { ok: false, error: resp.error || 'Allianz konnte nicht erstellt werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async joinAlliance(
    allianceId: string,
    opts?: { bonfireLevel?: number; power?: number }
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const meta = this.callbacks.getCurrentSettlementMeta?.();
    const fullPayload = {
      serverId: this.activeServerId,
      allianceId,
      tribeName: this.tribeName,
      bonfireLevel: opts?.bonfireLevel ?? meta?.bonfireLevel ?? 1,
      power: opts?.power ?? meta?.power ?? 100,
    };
    const runLocal = () => {
      const localRes = localJoinAlliance(this.getSession().uid, fullPayload);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance, localRes.chat);
        return { ok: true, alliance: localRes.alliance };
      }
      return { ok: false, error: localRes.error || 'Beitritt fehlgeschlagen.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postJoinAlliance(fullPayload, token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postJoinAlliance(fullPayload, refreshed);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance, resp.chat);
        await this.syncSocketAuth();
        return { ok: true, alliance: resp.alliance };
      }
      if (resp.status === 409) {
        if (resp.alliance) {
          this.applyMyAllianceResponse(resp.alliance, resp.chat);
        } else {
          await this.refreshMyAlliance();
        }
      } else if (resp.status === 404) {
        this.alliancesMap.delete(allianceId);
        this.emitWorld();
      }
      return { ok: false, error: resp.error || 'Beitritt fehlgeschlagen.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async leaveAlliance(): Promise<{ ok: boolean; dissolved?: boolean; error?: string }> {
    await this.ensureBootstrapped();
    const prevId = this.myAlliance?.allianceId;
    const runLocal = () => {
      const localRes = localLeaveAlliance(this.getSession().uid);
      if (localRes.ok) {
        if (localRes.dissolved && (localRes.allianceId || prevId)) {
          this.alliancesMap.delete(localRes.allianceId || prevId || '');
        }
        this.applyMyAllianceResponse(null);
        return { ok: true, dissolved: localRes.dissolved };
      }
      return { ok: false, error: localRes.error || 'Austritt fehlgeschlagen.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postLeaveAlliance(token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postLeaveAlliance(refreshed);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok) {
        if (resp.dissolved && prevId) {
          this.alliancesMap.delete(prevId);
        }
        this.applyMyAllianceResponse(null);
        return { ok: true, dissolved: resp.dissolved };
      }
      if (resp.status === 404) {
        this.applyMyAllianceResponse(null);
        return { ok: true, dissolved: false };
      }
      return { ok: false, error: resp.error || 'Austritt fehlgeschlagen.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async setAllianceMemberRank(
    targetUid: string,
    nextRank: AllianceRank
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localSetMemberRank(this.getSession().uid, targetUid, nextRank);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance };
      }
      return { ok: false, error: localRes.error || 'Rang konnte nicht geändert werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postAllianceRank({ targetUid, nextRank }, token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postAllianceRank({ targetUid, nextRank }, refreshed);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Rang konnte nicht geändert werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async kickAllianceMember(targetUid: string): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localKickMember(this.getSession().uid, targetUid);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance };
      }
      return { ok: false, error: localRes.error || 'Mitglied konnte nicht entfernt werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postAllianceKick({ targetUid }, token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postAllianceKick({ targetUid }, refreshed);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Mitglied konnte nicht entfernt werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async updateAllianceSettings(payload: {
    description?: string;
    notice?: string;
    openJoin?: boolean;
    emblemColor?: string;
    prioritySkillId?: string | null;
  }): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localUpdateSettings(this.getSession().uid, payload);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance };
      }
      return { ok: false, error: localRes.error || 'Einstellungen konnten nicht gespeichert werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postAllianceSettings(payload, token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postAllianceSettings(payload, refreshed);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Einstellungen konnten nicht gespeichert werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async sendAllianceChat(
    text: string,
    sharedReport?: AllianceChatMessageDTO['sharedReport']
  ): Promise<{ ok: boolean; message?: AllianceChatMessageDTO; error?: string }> {
    const clean = text.trim().slice(0, 240);
    if (!clean) return { ok: false, error: 'Nachricht darf nicht leer sein.' };
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localSendAllianceChat(this.getSession().uid, clean, sharedReport);
      if (localRes.ok && localRes.message) {
        this.allianceChatMap.set(localRes.message.messageId, localRes.message);
        this.notifyListeners();
        return { ok: true, message: localRes.message };
      }
      return { ok: false, error: localRes.error || 'Allianznachricht konnte nicht gesendet werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postAllianceChat(
        { text: clean, ...(sharedReport ? { sharedReport } : {}) },
        token
      );
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postAllianceChat(
            { text: clean, ...(sharedReport ? { sharedReport } : {}) },
            refreshed
          );
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.message) {
        this.allianceChatMap.set(resp.message.messageId, {
          ...resp.message,
          ...(sharedReport ? { sharedReport } : {}),
        });
        this.notifyListeners();
        return { ok: true, message: resp.message };
      }
      return { ok: false, error: resp.error || 'Allianznachricht konnte nicht gesendet werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  private async getFreshTokenAfter401(): Promise<string | null> {
    if (!this.firebaseUser) {
      this.guestBearerToken = null;
    }
    return this.getActiveBearerToken(true);
  }

  async contributeAllianceSkill(
    skillId: string,
    resource: ResourceKey
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; xpGained?: number; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localContributeSkill(this.getSession().uid, skillId, resource);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, xpGained: localRes.xpGained };
      }
      return { ok: false, error: localRes.error || 'Spende fehlgeschlagen.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postAllianceSkillContribute({ skillId, resource }, token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postAllianceSkillContribute({ skillId, resource }, refreshed);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.status === 404 && localGetMyAlliance(this.getSession().uid).alliance) {
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance, xpGained: resp.xpGained };
      }
      return { ok: false, error: resp.error || 'Spende fehlgeschlagen.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async upgradeAllianceSkill(
    skillId: string
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; upgradedLevel?: number; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localUpgradeSkill(this.getSession().uid, skillId);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, upgradedLevel: localRes.upgradedLevel };
      }
      return { ok: false, error: localRes.error || 'Skill-Ausbau fehlgeschlagen.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postAllianceSkillUpgrade({ skillId }, token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postAllianceSkillUpgrade({ skillId }, refreshed);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.status === 404 && localGetMyAlliance(this.getSession().uid).alliance) {
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance, upgradedLevel: resp.upgradedLevel };
      }
      return { ok: false, error: resp.error || 'Skill-Ausbau fehlgeschlagen.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async donateToAllianceWarehouse(
    resource: ResourceKey,
    amount: number
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; donatedAmount?: number; xpEarned?: number; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localDonateWarehouse(this.getSession().uid, resource, amount);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return {
          ok: true,
          alliance: localRes.alliance,
          donatedAmount: localRes.donatedAmount,
          xpEarned: localRes.xpEarned,
        };
      }
      return { ok: false, error: localRes.error || 'Spende ins Allianz-Lager fehlgeschlagen.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postAllianceWarehouseDonate({ resource, amount }, token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postAllianceWarehouseDonate({ resource, amount }, refreshed);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.status === 404 && localGetMyAlliance(this.getSession().uid).alliance) {
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance, donatedAmount: resp.donatedAmount, xpEarned: resp.xpEarned };
      }
      return { ok: false, error: resp.error || 'Spende ins Allianz-Lager fehlgeschlagen.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async fundAllianceSkillFromWarehouse(payload: {
    skillId: string;
    resource?: ResourceKey;
    amount?: number;
    autoFill?: boolean;
  }): Promise<{ ok: boolean; alliance?: AllianceDTO; xpGained?: number; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localFundSkillFromWarehouse(this.getSession().uid, payload);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, xpGained: localRes.xpGained };
      }
      return { ok: false, error: localRes.error || 'Skill-Förderung aus dem Allianz-Lager fehlgeschlagen.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await postAllianceSkillFundFromWarehouse(payload, token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await postAllianceSkillFundFromWarehouse(payload, refreshed);
        }
      }
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.status === 404 && localGetMyAlliance(this.getSession().uid).alliance) {
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance, xpGained: resp.xpGained };
      }
      return { ok: false, error: resp.error || 'Skill-Förderung aus dem Allianz-Lager fehlgeschlagen.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async buildAllianceHQ(
    tileX: number,
    tileY: number
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localBuildHQ(this.getSession().uid, tileX, tileY);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance };
      }
      return { ok: false, error: localRes.error || 'Hauptstützpunkt konnte nicht gebaut werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      const resp = await postAllianceHQBuild({ tileX, tileY }, token);
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Hauptstützpunkt konnte nicht gebaut werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async dismantleAllianceHQ(): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localDismantleHQ(this.getSession().uid);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance };
      }
      return { ok: false, error: localRes.error || 'Hauptstützpunkt konnte nicht abgebaut werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      const resp = await postAllianceHQDismantle(token);
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Hauptstützpunkt konnte nicht abgebaut werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async buildAllianceTotem(
    tileX: number,
    tileY: number
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; capturedNodes?: number; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localBuildTotem(this.getSession().uid, tileX, tileY);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, capturedNodes: localRes.capturedNodes };
      }
      return { ok: false, error: localRes.error || 'Totempfahl konnte nicht gebaut werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      const resp = await postAllianceTotemBuild({ tileX, tileY }, token);
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance, capturedNodes: resp.capturedNodes };
      }
      return { ok: false, error: resp.error || 'Totempfahl konnte nicht gebaut werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async dismantleAllianceTotem(
    totemId: string
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localDismantleTotem(this.getSession().uid, totemId);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance };
      }
      return { ok: false, error: localRes.error || 'Totempfahl konnte nicht abgebaut werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      const resp = await postAllianceTotemDismantle({ totemId }, token);
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Totempfahl konnte nicht abgebaut werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async createAllianceTradePost(payload: {
    requestResource: ResourceKey;
    requestAmount: number;
    offerResource: ResourceKey;
    offerAmount: number;
    note?: string;
  }): Promise<{ ok: boolean; alliance?: AllianceDTO; post?: AllianceTradePostDTO; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localCreateTradePost(this.getSession().uid, payload);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, post: localRes.post };
      }
      return { ok: false, error: localRes.error || 'Handelsanfrage konnte nicht veröffentlicht werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      const resp = await postAllianceTradeForumCreate(payload, token);
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance, post: resp.post };
      }
      return { ok: false, error: resp.error || 'Handelsanfrage konnte nicht veröffentlicht werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async acceptAllianceTradePost(
    postId: string
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; post?: AllianceTradePostDTO; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localAcceptTradePost(this.getSession().uid, postId);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, post: localRes.post };
      }
      return { ok: false, error: localRes.error || 'Handel konnte nicht durchgeführt werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      const resp = await postAllianceTradeForumAccept({ postId }, token);
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance, post: resp.post };
      }
      return { ok: false, error: resp.error || 'Handel konnte nicht durchgeführt werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async cancelAllianceTradePost(
    postId: string
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; post?: AllianceTradePostDTO; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      const localRes = localCancelTradePost(this.getSession().uid, postId);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, post: localRes.post };
      }
      return { ok: false, error: localRes.error || 'Handelsanfrage konnte nicht zurückgezogen werden.' };
    };
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      const resp = await postAllianceTradeForumCancel({ postId }, token);
      if (resp.backendUnavailable) {
        this.markAllianceBackendOffline();
        return runLocal();
      }
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance, post: resp.post };
      }
      return { ok: false, error: resp.error || 'Handelsanfrage konnte nicht zurückgezogen werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  private emitSession(): void {
    this.callbacks.onSessionChange?.(this.getSession());
    this.notifyListeners();
  }

  private emitWorld(): void {
    const w = this.getWorldData();
    this.callbacks.onWorldUpdate?.({
      settlements: w.settlements,
      marches: w.marches,
      nodeOccupants: w.nodeOccupants,
      dynamicSpawns: w.dynamicSpawns,
      volcano: w.volcano,
      alliances: w.alliances,
      allianceNodes: w.allianceNodes,
      onlinePlayers: w.onlinePlayers,
    });
    this.notifyListeners();
  }

  private emitChat(): void {
    const w = this.getWorldData();
    this.callbacks.onChatUpdate?.(w.chat);
    this.notifyListeners();
  }
}

const bridge = new DinoMultiplayerBridge();

declare global {
  interface Window {
    DinoMultiplayer?: DinoMultiplayerBridge;
  }
}

window.DinoMultiplayer = bridge;
export default bridge;
