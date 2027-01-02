import { normalizeWorldPath, rememberWorld } from './services/lastWorld';
import { ALLIANCE_CONTRIBUTION_PACKS } from './shared/allianceConfig';
import { gameNow } from './game/gameClock';
import { OWN_CHARACTER_TRADE, characterUid, isSameAccount } from './shared/characterRules';
import { getActiveSlot, switchToSlot } from './services/characterSlot';
import { runMailboxSync } from './services/mailboxSync';
import { getMailboxEntries, replaceMailboxEntries } from './shared/mailboxStore';
import { AVATAR_PIXELS } from './shared/avatarRules';
import type { FireRainDTO } from './shared/fireRain';
import type { PlannedEvents } from './shared/eventCalendar';
import { mergeFireChunk } from './game/fireRainView';
import type { User } from 'firebase/auth';
import {
  CLEAN_START_RESET_VERSION,
  INITIAL_SETTLEMENT_BONFIRE_LEVEL,
  INITIAL_SETTLEMENT_POWER,
  INITIAL_SETTLEMENT_TILE_X,
  INITIAL_SETTLEMENT_TILE_Y,
  type RankingsResponse,
  type AvatarDTO,
  type PlayerProfileDTO,
  type AllianceChatMessageDTO,
  type AllianceDTO,
  type JoinRequestViewDTO,
  type AllianceRank,
  type AllianceSummaryDTO,
  type AllianceTradePostDTO,
  type MarketPostDTO,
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
  BossDTO,
  type MarchEmoteDTO,
  type WorldMarchDTO,
  type WorldNodeContestResultDTO,
  type WorldNodeOccupantDTO,
  type WorldSettlementDTO,
  type WorldTradeDTO,
  type WorldVolcanoStateDTO,
  type NestDTO,
  type CavesDTO,
  type EconomyCommandRequest,
  type EconomyCommandResponse,
  type EconomySyncRequest,
  type EconomySyncResponse,

  WorldBossViewDTO,
} from './shared/apiTypes';
import {
  FIREBASE_DIAGNOSTIC_CONFIG,
  getFirebaseIdToken,
  sanitizeId,
  sanitizeTribeName,
  signInWithGooglePopup,
  signOutFirebase,
  subscribeAuth,
} from './services/firebaseClient';
import { decideSaveSync } from './shared/saveSync';
import type { RenamePayment } from './shared/renameRules';
import { addKnownReset, KNOWN_RESETS_KEY } from './shared/villageReset';
import { isLinkLost, type ServerLink } from './shared/serverLink';
import { diagStep, diagTrail, flushReports, queueReport } from './services/clientDiag';
import { SIGN_IN_PROBLEM_TEXT, isHomeScreenApp, isNativeApp, signInProblem } from './shared/signInProblem';
import { volcanoGuardianPower } from './shared/volcanoGuardians';
import {
  fetchAlliances,
  fetchMyAlliance,
  fetchServerPlayerSave,
  fetchWeeklyGoals,
  fetchCharacters,
  fetchWorldList,
  fetchWorldInfoAt,
  fetchCharactersAt,
  fetchPlayerAvatarAt,
  fetchOwnAvatar,
  isSafeWorldPath,
  worldsOrigin,
  postCreateCharacter,
  type CharacterSummaryDTO,
  fetchVolcanoState,
  fetchWorldState,
  GameRealtimeSocket,
  postAllianceChat,
  postAllianceHQBuild,
  postAllianceHQDismantle,
  postConstructionSend,
  postConstructionCancel,
  postConstructionRecall,
  postConstructionDismiss,
  postAllianceKick,
  postAllianceRank,
  postAllianceSettings,
  postAllianceSkillContribute,
  postAllianceSkillFundFromWarehouse,
  postAllianceSkillUpgrade,
  postAllianceTotemBuild,
  postAllianceNestBuild,
  postAllianceNestUpgrade,
  postAllianceDodoPlan,
  postAllianceDodoStart,
  postAllianceNestDismantle,
  postAllianceTotemDismantle,
  postAllianceTradeForumAccept,
  postAllianceTradeForumCancel,
  postAllianceTradeForumCreate,
  getMarketPosts,
  postMarketAccept,
  postMarketCancel,
  postMarketPost,
  postAllianceWarehouseDonate,
  postAuthGuest,
  postChatMessage,
  postCreateAlliance,
  postDinoHuntCombat,
  postExplorationBattle,
  postJoinAlliance,
  postJoinRequest,
  postLeaveAlliance,
  postMarch,
  postMarchEmote,
  postMigrateGuest,
  postNodeOccupy,
  postNodeRelease,
  postProposeTrade,
  postRespondTrade,
  postServerPlayerSave,
  postEconomySync,
  postClientReport,
  postEconomyCommand,
  fetchServerHealth,
  postSettlement,
  fetchRankings,
  fetchChatAvatars,
  fetchPlayerProfile,
  postAvatar,
  postMailboxSync,
  postSpawnRelocate,
  postValidateBuild,
  postNestAttack,
  getPvpOverview,
  fetchWorldBoss, postWorldBossAttack,
  postPvpAttack, postPvpScout, postStructureAttack, postCaveAttack,
  postVolcanoAttack,
  postVolcanoLord,
  postVolcanoLordSkin,
  ApiRateLimitError,
  setBanHandler,
  setResetHandler,
  VillageResetError,
  type BanInfo,
  type ResetInfo,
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

const NO_JOIN_REQUESTS: JoinRequestViewDTO = { mine: [], blocked: [], incoming: [] };
const GUEST_UID_KEY = 'glut_basalt_guest_uid_v1';
const GUEST_RECOVERY_KEY = 'glut_basalt_guest_recovery_v1';
const TRIBE_NAME_KEY = 'glut_basalt_tribe_name_v1';
const SETTLED_TRADES_KEY = 'glut_basalt_settled_trades_v1';

export type SyncState = 'connecting' | 'synced' | 'saving' | 'offline';
export type ChannelHealth = 'idle' | 'connecting' | 'ok' | 'degraded' | 'error' | 'offline';
export type DiagnosticLogLevel = 'info' | 'success' | 'warn' | 'error';
export type DiagnosticLogSource = 'Auth' | 'WebSocket' | 'API' | 'Sync' | 'Netzwerk';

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
  authStatus: ChannelHealth;
  authDetail: string;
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
    bosses: BossDTO[];
    nests: NestDTO[];
    nextBossUnlockAt: number | null;
    fireRain: FireRainDTO | null;
    caves: CavesDTO | null;
    plannedEvents: PlannedEvents;
    volcano: WorldVolcanoStateDTO | null;
    alliances: AllianceSummaryDTO[];
    allianceNodes: WorldAllianceNodeDTO[];
    onlinePlayers: number;
  }) => void;
  onNodeContest?: (contest: WorldNodeContestResultDTO, myUid: string) => void;
  onChatUpdate?: (messages: WorldChatMessageDTO[]) => void;
  onTradeCompleted?: (trade: WorldTradeDTO, myUid: string) => void;
  /** Übernimmt den Server-Spielstand; false = nicht übernommen. */
  onCloudStateLoaded?: (cloudState: Record<string, unknown>, tribeName: string) => boolean;
  getCurrentLocalState?: () => Record<string, unknown> | null;
  /** Das Dorf im Browser gehört jetzt zu einem anderen Konto: Spieler-ID und Profilbild des alten vergessen. */
  onAccountChanged?: () => void;
  /** Ankündigung der Spielleitung, während gespielt wird. */
  onAnnouncement?: (id: string, text: string) => void;
  onMarchEmote?: (emote: MarchEmoteDTO) => void;
  /** Profilbild des Kontos vom Server. */
  onAvatarLoaded?: (avatar: AvatarDTO | null) => void;
  /** Der Server bestimmt, wo das eigene Dorf steht. */
  onOwnSettlement?: (tile: { tileX: number; tileY: number }) => void;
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
/** Ohne Server spielbar? Nur mit VITE_ALLOW_OFFLINE=true (Entwicklung, statische Seite). Sonst gilt: kein Server, kein Spiel. */
export const ALLOW_OFFLINE_PLAY =
  typeof import.meta !== 'undefined' && String(import.meta.env?.VITE_ALLOW_OFFLINE || '') === 'true';

export type { ServerLink };

/** Verbindung zwischen Spiel (gameRuntime.js) und Wirtschaftsabgleich. */
export interface EconomyAdapter {
  getPayload(): EconomySyncRequest | null;
  applyResponse(response: EconomySyncResponse, sentClaims: number): void;
  /** Verbindungsstatus zum Server; managed = Server führt Bauschleifen und Stufen. */
  setLink(link: ServerLink, managed: boolean): void;
  /** Zieht einen Betrag ab, den der Server schon gebucht hat (ohne Gutschrift-Meldung); negativ = Zugang (nur offline). */
  applySpend(cost: Partial<Record<ResourceKey, number>>): void;
}

const SAVE_OWNER_KEY = 'glut_und_basalt_save_owner_uid';
const SAVE_SERVER_AT_KEY = 'glut_und_basalt_save_server_at_v1';
const AVATAR_CHANGED_KEY = 'glut_basalt_avatar_changed_v1';
/** Gehört alles zum Dorf und nicht zum Gerät: Wechselt das Konto, darf davon nichts übrig bleiben. */
const VILLAGE_KEYS = [
  TRIBE_NAME_KEY,
  AVATAR_CHANGED_KEY,
  SAVE_SERVER_AT_KEY,
  'glut_basalt_profile_avatar_v1',
  'glut_und_basalt_immutable_player_id_v1',
  'glut_basalt_offer_purchases_v1',
  'glut_basalt_redeemed_gift_codes_v1',
];
/** So oft wird der Umzug des Gast-Dorfs versucht, bevor es ohne ihn weitergeht. */
const GUEST_MOVE_TRIES = 3;
type SaveSyncResult = 'ready' | 'replaced' | 'wait' | 'failed' | 'foreign' | 'elsewhere' | 'banned' | 'reset';

const readKey = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writeKey = (key: string, value: string | null): void => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Speicher voll oder gesperrt
  }
};

/** Profilbild aus dem Browser-Speicher (Schlüssel wie in gameRuntime.js), eigene Bilder verkleinert. */
async function readLocalAvatar(): Promise<AvatarDTO | null> {
  const saved = JSON.parse(localStorage.getItem('glut_basalt_profile_avatar_v1') || 'null');
  if (saved?.type === 'hero') return { type: 'hero', heroId: String(saved.heroId) };
  if (saved?.type !== 'upload' || typeof saved.src !== 'string') return null;
  const img = new Image();
  img.src = saved.src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = AVATAR_PIXELS;
  canvas.getContext('2d')?.drawImage(img, 0, 0, AVATAR_PIXELS, AVATAR_PIXELS);
  return { type: 'upload', src: canvas.toDataURL('image/jpeg', 0.8) };
}

export interface WorldCardDTO { id: string; name: string; path: string; players: number; online: number; phase: number; current: boolean; myCharacters: number }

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
  private bossList: BossDTO[] = [];
  private nextBossUnlockAt: number | null = null;
  /** Glutregen, null = auf dem Server abgeschaltet. */
  private fireRain: FireRainDTO | null = null;
  /** Kampf um die Dino-Höhlen, null = auf dem Server abgeschaltet. */
  private caves: CavesDTO | null = null;
  private plannedEvents: PlannedEvents = {};
  private volcanoState: WorldVolcanoStateDTO | null = null;
  private nestList: NestDTO[] = [];
  private alliancesMap = new Map<string, AllianceSummaryDTO>();
  private allianceNodesMap = new Map<string, WorldAllianceNodeDTO>();
  private myAlliance: AllianceDTO | null = null;
  private joinRequests: JoinRequestViewDTO = NO_JOIN_REQUESTS;
  private activeServerId: string = ALLIANCE_DEFAULT_SERVER_ID;
  private mailboxRun: Promise<void> | null = null;
  private allianceChatMap = new Map<string, AllianceChatMessageDTO>();
  private handledContestIds = new Set<string>();
  private chatMap = new Map<string, WorldChatMessageDTO>();
  private tradesMap = new Map<string, WorldTradeDTO>();
  private settledTradeIds = new Set<string>(loadSettledTradeIds());

  private socket: GameRealtimeSocket | null = null;
  private unsubAuth: (() => void) | null = null;
  private saveTimer: number | null = null;
  private economyAdapter: EconomyAdapter | null = null;
  private economyTimer: number | null = null;
  private economyChain: Promise<unknown> = Promise.resolve();
  private economyFailures = 0;
  private firstFailureAt = 0;
  private lostAt = 0;
  private economyBootstrapping = false;
  /** Das erste Anbinden an den Spielserver ist fehlgeschlagen (Server war nicht da). */
  private serverBootstrapFailed = false;
  private economyLink: ServerLink = 'connecting';
  private economyManaged = false;
  private initialized = false;
  private listeners = new Set<() => void>();
  private pendingServerReset = false;
  /** Konto, dessen Server-Spielstand schon mit dem Browser-Stand verglichen wurde. */
  private saveSyncedUid: string | null = null;
  private saveSyncPromise: Promise<SaveSyncResult> | null = null;
  private migratingGuest = false;
  /** Kennung dieser Spielseite, bei jedem Laden neu (src/server/onePlace.ts). */
  private readonly page = `p${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12).padEnd(10, '0')}`;
  /** Der nächste Abgleich übernimmt das Dorf: Es gilt das Buch des Servers, nicht der Stand dieser Seite. */
  private takeOver = true;
  /** Für dieses Konto wird nichts gespeichert und nichts gemeldet, bis der Spieler sich entscheidet. */
  private stopped: { reason: 'foreign' | 'elsewhere' | 'banned' | 'reset'; uid: string } | null = null;
  /** Ende und Grund der Sperre für den Sperrbildschirm. */
  banInfo: BanInfo | null = null;
  private resetInfo: ResetInfo | null = null;
  private worldStartedAt = 0;
  /** „Hier weiterspielen“: Der Server-Stand gilt auf jeden Fall. */
  private preferServer = false;
  private guestMove: { uid: string; tries: number; done: boolean } | null = null;
  private markAuthReady: () => void = () => {};
  /** Erst wenn Firebase gemeldet hat, ob ein Google-Konto angemeldet ist, steht das Konto fest. */
  private readonly authReady = new Promise<void>((resolve) => {
    this.markAuthReady = resolve;
  });

  private logSeq = 0;
  private logs: DiagnosticLogEntry[] = [];
  private diagnostics: ConnectionDiagnostics = {
    browserOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    hostname: typeof window !== 'undefined' ? window.location.hostname : 'unknown',
    firebaseProjectId: FIREBASE_DIAGNOSTIC_CONFIG.projectId,
    authStatus: 'connecting',
    authDetail: 'Warte auf Firebase Auth...',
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
    if (!this.wsConnected) {
      d.rootCauseHint =
        d.apiStatus === 'offline' || d.apiStatus === 'error'
          ? `Kein Node.js-Spielserver auf "${d.hostname}" erreichbar.`
          : 'WebSocket-Verbindung zum Spielserver unterbrochen.';
      return;
    }
    d.rootCauseHint = null;
  }

  getDiagnostics(): ConnectionDiagnostics {
    return { ...this.diagnostics };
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

  /** Gewählter Charakter-Platz (1 oder 2). */
  getCharacterSlot(): 1 | 2 {
    return getActiveSlot();
  }

  /** Charaktere dieser Welt für das Konto. */
  async listCharacters(): Promise<CharacterSummaryDTO[]> {
    const token = await this.getActiveBearerToken();
    if (!token) return [];
    const res = await fetchCharacters(token);
    return res.ok ? res.characters : [];
  }

  async createCharacter(slot: 1 | 2): Promise<boolean> {
    const token = await this.getActiveBearerToken();
    if (!token) return false;
    try {
      const res = await postCreateCharacter(token, slot);
      return !!res.ok;
    } catch {
      return false;
    }
  }

  /** Alle Welten mit Kurzinfo und den eigenen Charakteren dort (Fehler einzelner Welten werden übersprungen). */
  async listWorlds(): Promise<WorldCardDTO[]> {
    let list: Awaited<ReturnType<typeof fetchWorldList>>;
    try {
      list = await fetchWorldList();
    } catch {
      return [];
    }
    if (!list.ok) return [];
    const token = await this.getActiveBearerToken();
    const cards = await Promise.all(
      list.worlds
        .filter((w) => isSafeWorldPath(w.path))
        .map(async (w): Promise<WorldCardDTO | null> => {
          try {
            const info = await fetchWorldInfoAt(w.path);
            if (!info.ok) return null;
            let myCharacters = 0;
            if (token) {
              try {
                const ch = await fetchCharactersAt(w.path, token);
                myCharacters = ch.ok ? ch.characters.filter((c) => c.exists).length : 0;
              } catch {
                myCharacters = 0;
              }
            }
            return { id: w.id, name: info.name || w.name, path: w.path, players: info.players, online: info.online, phase: info.phase, current: w.id === list.current, myCharacters };
          } catch {
            return null;
          }
        })
    );
    return cards.filter((c): c is WorldCardDTO => c !== null);
  }

  /** Profilbild eines Spielers einer anderen Welt (für den Ansehen-Modus); null, wenn keines oder nicht erreichbar. */
  async getWorldPlayerAvatar(worldPath: string, uid: string): Promise<AvatarDTO | null> {
    if (!isSafeWorldPath(worldPath)) return null;
    try {
      const token = await this.getActiveBearerToken();
      if (!token) return null;
      const r = await fetchPlayerAvatarAt(worldPath, uid, token);
      return r.ok ? r.avatar : null;
    } catch {
      return null;
    }
  }

  /** Eigenen Stand sichern und in eine andere Welt wechseln (öffnet deren Adresse). */
  switchWorld(worldPath: string): void {
    if (!isSafeWorldPath(worldPath)) return;
    const state = this.callbacks.getCurrentLocalState?.();
    if (state) this.saveToCloud(state as Record<string, unknown>, true);
    rememberWorld(normalizeWorldPath(worldPath));
    window.setTimeout(() => {
      window.location.href = `${worldsOrigin()}${worldPath.replace(/\/+$/, '')}/`;
    }, 700);
  }

  /** Eigenen Stand sichern und mit dem anderen Charakter neu starten. */
  switchCharacter(slot: 1 | 2): void {
    const state = this.callbacks.getCurrentLocalState?.();
    if (state) this.saveToCloud(state as Record<string, unknown>, true);
    window.setTimeout(() => switchToSlot(slot), 700);
  }

  getSession(): PlayerSession {
    return {
      uid: characterUid(this.firebaseUser ? this.firebaseUser.uid : this.guestUid, getActiveSlot()),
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
    bosses: BossDTO[];
    nests: NestDTO[];
    nextBossUnlockAt: number | null;
    fireRain: FireRainDTO | null;
    caves: CavesDTO | null;
    plannedEvents: PlannedEvents;
    volcano: WorldVolcanoStateDTO | null;
    alliances: AllianceSummaryDTO[];
    allianceNodes: WorldAllianceNodeDTO[];
    myAlliance: AllianceDTO | null;
    joinRequests: JoinRequestViewDTO;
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
      bosses: this.bossList,
      nextBossUnlockAt: this.nextBossUnlockAt,
      fireRain: this.fireRain,
      caves: this.caves,
      plannedEvents: this.plannedEvents,
      volcano: this.volcanoState,
      nests: this.nestList,
      alliances,
      allianceNodes,
      myAlliance: this.myAlliance,
      joinRequests: this.joinRequests,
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
      `Projekt: ${FIREBASE_DIAGNOSTIC_CONFIG.projectId}`
    );

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.diagnostics.browserOnline = true;
        this.pushLog('success', 'Netzwerk', 'Browser-Netzwerk wieder online');
        void this.runConnectionDiagnostics();
      });
      // Zurück im Spiel: Fehlschläge aus dem Hintergrund zählen nicht, sofort neu verbinden und abgleichen
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        this.economyFailures = 0;
        this.socket?.reconnectNow();
        void this.requestEconomySync();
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
        this.syncState = connected || this.serverAvailable ? 'synced' : 'offline';
        this.emitSession();
        if (connected) {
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
          diagStep(`ws close ${dbg.code ?? '?'}`);
          if (dbg.code === 4003) void this.requestEconomySync(); // rausgeworfen: sofort nachfragen statt erst beim nächsten Abgleich
          this.pushLog('warn', 'WebSocket', `Verbindung geschlossen (Code ${dbg.code ?? '?'})`, dbg.reason || dbg.url);
        } else if (dbg.phase === 'error') {
          this.diagnostics.wsStatus = 'error';
          this.diagnostics.wsDetail = `Socket-Fehler (${dbg.url})`;
          this.pushLog('error', 'WebSocket', 'WebSocket-Verbindungsfehler', dbg.url);
        }
      }
    );
    setBanHandler((ban) => {
      this.banInfo = ban;
      this.stopFor('banned');
    });
    setResetHandler((info) => this.noticeVillageReset(info));
    this.bootstrapPromise = this.bootstrapServerState();

    // 2. Firebase Authentication abonnieren (Google-Konto, nur zur Anmeldung)
    this.unsubAuth = subscribeAuth((user) => {
      void this.handleAuthChanged(user);
      this.markAuthReady();
    });
    // Antwortet Firebase nicht (z. B. blockiert), geht es als Gast weiter
    window.setTimeout(() => this.markAuthReady(), 5000);

    this.emitSession();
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
      if (this.leftOldWorld(world.worldStartedAt)) return;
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
      if (world.nests) this.nestList = world.nests;
      if (world.bosses) {
        this.bossList = world.bosses;
        this.nextBossUnlockAt = world.nextUnlockAt ?? null;
      }
      this.fireRain = world.fireRain ?? null;
      this.caves = world.caves ?? null;
      this.plannedEvents = world.plannedEvents ?? {};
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
      await this.loadMyAlliance();

      // Erst klären, welcher Spielstand gilt (Server oder Browser); vorher wird nichts gespeichert
      if ((await this.ensureSaveSynced()) === 'ready') {
        const localState = this.callbacks.getCurrentLocalState?.();
        if (localState) await this.persistToServer(localState);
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
        'Backend /api/v1/world/state nicht erreichbar',
        errMsg
      );
      this.hydrateLocalAlliances();
      this.syncState = 'offline';
      this.emitSession();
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

  /**
   * Schickt ein hier geändertes (oder gelöschtes) Profilbild verkleinert an den Server, damit andere es sehen.
   * Ohne Änderung passiert nichts, sonst überschriebe ein altes Gerät das neuere Bild des Kontos.
   */
  async syncAvatar(changed = false): Promise<void> {
    if (changed) writeKey(AVATAR_CHANGED_KEY, String(gameNow()));
    const mark = readKey(AVATAR_CHANGED_KEY);
    if (!mark) return;
    try {
      const avatar = await readLocalAvatar();
      await this.ensureBootstrapped();
      const token = await this.getAuthToken();
      if (!token || this.saveSyncedUid !== this.getSession().uid) return;
      const res = await postAvatar(avatar, token);
      // Inzwischen noch einmal geändert? Dann bleibt der Vermerk für den nächsten Versuch.
      if (res.ok && readKey(AVATAR_CHANGED_KEY) === mark) writeKey(AVATAR_CHANGED_KEY, null);
    } catch {
      // Ohne Server bleibt das Bild lokal, beim nächsten Öffnen wird es erneut versucht.
    }
  }

  /** Holt das Profilbild des Kontos, wenn der Server-Spielstand übernommen wurde. */
  private async pullAvatar(uid: string): Promise<void> {
    if (readKey(AVATAR_CHANGED_KEY)) return;
    try {
      const token = await this.getAuthToken();
      if (!token) return;
      const res = await fetchOwnAvatar(uid, token);
      if (res.ok && uid === this.getSession().uid && !readKey(AVATAR_CHANGED_KEY)) this.callbacks.onAvatarLoaded?.(res.avatar);
    } catch {
      // Das Bild ist nur Anzeige, beim nächsten Öffnen kommt es wieder
    }
  }

  /** Gleicht das Postfach mit dem Server ab. Ohne Server bleibt alles lokal bis zum nächsten Versuch. */
  syncMailbox(): Promise<void> {
    this.mailboxRun ??= (async () => {
      try {
        await this.ensureBootstrapped();
        const token = await this.getAuthToken();
        if (!token) return;
        await runMailboxSync({
          uid: this.getSession().uid,
          storage: localStorage,
          read: getMailboxEntries,
          replace: replaceMailboxEntries,
          post: async (req) => {
            const res = await postMailboxSync(req, token);
            if (!res.ok) throw new Error('Postfach-Abgleich abgelehnt');
            return res;
          },
        });
      } catch {
        // nächster Versuch beim nächsten Anlass
      } finally {
        this.mailboxRun = null;
      }
    })();
    return this.mailboxRun;
  }

  async getRankings(): Promise<RankingsResponse | null> {
    await this.ensureBootstrapped();
    await this.syncAvatar();
    const token = await this.getAuthToken();
    if (!token) return null;
    try {
      return await fetchRankings(this.activeServerId, token);
    } catch {
      return null;
    }
  }

  /** Profilbilder zu den Chat-Nachrichten. Lädt vorher das eigene Bild hoch. */
  async fetchChatAvatars(): Promise<{ avatars: Record<string, AvatarDTO>; vip: Record<string, number> } | null> {
    await this.syncAvatar();
    const token = await this.getAuthToken();
    if (!token) return null;
    try {
      const res = await fetchChatAvatars(token);
      return { avatars: res.avatars, vip: res.vip ?? {} };
    } catch {
      return null;
    }
  }

  /** Profilbilder zu Kennungen (Kampfbericht). Einmal geholt bleiben sie bis zum Neuladen. */
  private avatarCache = new Map<string, Promise<AvatarDTO | null>>();
  async fetchPlayerAvatars(uids: readonly string[]): Promise<Record<string, AvatarDTO>> {
    const token = await this.getAuthToken();
    if (!token) return {};
    const out: Record<string, AvatarDTO> = {};
    await Promise.all(uids.slice(0, 14).map(async (uid) => {
      if (!this.avatarCache.has(uid)) this.avatarCache.set(uid, fetchOwnAvatar(uid, token).then((r) => r.avatar, () => null));
      const avatar = await this.avatarCache.get(uid);
      if (avatar) out[uid] = avatar;
    }));
    return out;
  }

  /** Öffentliches Profil eines Spielers, ohne Kennung das eigene. null = gerade nicht erreichbar. */
  async getPlayerProfile(uid?: string): Promise<PlayerProfileDTO | null> {
    const token = await this.getAuthToken();
    if (!token) return null;
    try {
      const res = await fetchPlayerProfile(uid, token);
      return res.ok ? res.profile : null;
    } catch {
      return null;
    }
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

  /** Die Welt wurde zurückgesetzt, während die Seite offen war: Alles, was sie kennt, gibt es nicht mehr. true = Seite lädt neu. */
  private leftOldWorld(startedAt: number | undefined): boolean {
    const old = this.worldStartedAt;
    if (startedAt) this.worldStartedAt = startedAt;
    if (!old || !startedAt || old === startedAt) return false;
    window.location.reload();
    return true;
  }

  private handleRealtimeEvent(ev: RealtimeEvent): void {
    if (ev.type === 'world:init') {
      const w = ev.payload;
      if (this.leftOldWorld(w.worldStartedAt)) return;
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
      if (w.nests) this.nestList = w.nests;
      if (w.bosses) {
        this.bossList = w.bosses;
        this.nextBossUnlockAt = w.nextUnlockAt ?? null;
      }
      this.fireRain = w.fireRain ?? null;
      this.caves = w.caves ?? null;
      this.plannedEvents = w.plannedEvents ?? {};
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
    } else if (ev.type === 'world:march_emote') {
      this.callbacks.onMarchEmote?.(ev.payload);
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
    } else if (ev.type === 'world:bosses') {
      this.bossList = ev.payload.bosses;
      this.nextBossUnlockAt = ev.payload.nextUnlockAt;
      this.emitWorld();
    } else if (ev.type === 'world:fire_rain') {
      this.fireRain = ev.payload;
      this.emitWorld();
    } else if (ev.type === 'world:fire_chunk') {
      this.fireRain = mergeFireChunk(this.fireRain, ev.payload);
      this.emitWorld();
    } else if (ev.type === 'world:caves') {
      this.caves = ev.payload;
      this.emitWorld();
    } else if (ev.type === 'world:planned_events') {
      this.plannedEvents = ev.payload;
      this.emitWorld();
      // Zeiten des Weltboss holt sein eigenes Fenster
      window.dispatchEvent(new CustomEvent('ashvale:worldboss-times'));
    } else if (ev.type === 'world:nests') {
      this.nestList = ev.payload;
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
        // Gerade aufgenommen (Anfrage angenommen): Den Allianz-Chat gibt es nur auf Nachfrage
        const isNew = this.myAlliance?.allianceId !== ev.payload.allianceId;
        this.applyMyAllianceResponse(ev.payload);
        if (isNew) void this.refreshMyAlliance();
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
    } else if (ev.type === 'alliance:requests') {
      this.joinRequests = ev.payload;
      this.notifyListeners();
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
      if (ev.payload.eventCategory === 'announcement') this.callbacks.onAnnouncement?.(ev.payload.messageId, ev.payload.text);
    } else if (ev.type === 'mailbox:new') {
      void this.syncMailbox();
    } else if (ev.type === 'world:presence') {
      this.onlinePlayers = Math.max(1, ev.payload.onlinePlayers || 1);
      this.serverOffsetMs = ev.payload.serverTimeMs - gameNow();
      this.emitSession();
      this.emitWorld();
    }
  }

  private async handleAuthChanged(user: User | null): Promise<void> {
    this.firebaseUser = user;

    if (!user) {
      this.cloudSynced = false;
      this.diagnostics.authStatus = 'idle';
      this.diagnostics.authDetail = 'Gast-Modus (nicht mit Google angemeldet)';
      this.pushLog('info', 'Auth', 'Kein Google-Konto angemeldet — Gast-Modus aktiv', `guestUid: ${this.guestUid}`);
      this.emitSession();
      await this.ensureGuestToken();
      await this.syncSocketAuth();
      await this.pushCurrentSettlement(true);
      await this.refreshMyAlliance();
      // Gleich nachsehen, welches Dorf jetzt gilt, statt bis zum nächsten Abgleich zu warten
      void this.requestEconomySync();
      return;
    }

    this.diagnostics.authStatus = 'ok';
    this.diagnostics.authDetail = `Google (${user.email || user.uid.slice(0, 10)})`;
    this.migratingGuest = true;
    this.pushLog(
      'success',
      'Auth',
      `Authentifiziert: ${user.email || user.displayName || user.uid}`,
      `uid=${user.uid} · verified=${String(user.emailVerified)}`
    );

    // Erst den laufenden Server-Start abwarten, sonst wird die Gast-Übertragung übersprungen
    await this.ensureBootstrapped();

    // 1. Firebase ID-Token prüfen & ggf. Gast-Siedlung auf Node-Server migrieren
    const fbToken = await getFirebaseIdToken(true);
    if (!fbToken) {
      this.diagnostics.authStatus = 'degraded';
      this.pushLog('warn', 'Auth', 'getIdToken(true) lieferte kein Token zurück');
    } else {
      this.pushLog('info', 'Auth', 'Firebase ID-Token erfolgreich erneuert');
    }

    await this.moveGuestVillage();
    this.migratingGuest = false;
    await this.syncSocketAuth();
    await this.refreshMyAlliance();

    // Weltstand, Chat, Handel und Spielstand mit der neuen Anmeldung vom Server holen
    await this.bootstrapServerState();
    this.refreshRootCauseHint();
    this.emitSession();
  }

  /**
   * Zieht das Gast-Dorf dieses Geräts zum Google-Konto um; was mit zwei Dörfern passiert, entscheidet der Server.
   * false = noch nicht geklärt. Dann darf auch noch kein Spielstand verglichen werden, sonst wäre das Gast-Dorf übergangen.
   */
  private async moveGuestVillage(): Promise<boolean> {
    const user = this.firebaseUser;
    if (!user) return true;
    if (this.guestMove?.uid !== user.uid) this.guestMove = { uid: user.uid, tries: 0, done: false };
    const move = this.guestMove;
    if (move.done) return true;
    try {
      const fbToken = await getFirebaseIdToken();
      // Der Schlüssel des Gasts wird bei jedem neuen Verbinden verworfen, deshalb hier immer neu holen
      const guestToken = await this.ensureGuestToken();
      if (!fbToken || !guestToken) return false;
      const migrated = await postMigrateGuest(fbToken, guestToken);
      if (migrated.removedGuestUid) this.settlementsMap.delete(migrated.removedGuestUid);
      if (migrated.settlement) this.settlementsMap.set(migrated.settlement.uid, migrated.settlement);
      move.done = true;
      this.pushLog('info', 'Sync', 'Gast-Siedlung auf Google-UID migriert');
    } catch (err) {
      // Nur Absagen des Servers zählen. Ist er nicht da, wird später weiter versucht.
      if (/\(4\d\d\)/.test(this.formatErrorDetail(err))) move.tries += 1;
      move.done = move.tries >= GUEST_MOVE_TRIES;
      this.pushLog('warn', 'API', 'Gast-Migration auf Server übersprungen', this.formatErrorDetail(err));
    }
    return move.done;
  }

  private ensureSaveSynced(): Promise<SaveSyncResult> {
    if (!this.saveSyncPromise) {
      this.saveSyncPromise = this.runSaveSync().finally(() => {
        this.saveSyncPromise = null;
      });
    }
    return this.saveSyncPromise;
  }

  private markSaveSynced(uid: string): void {
    this.saveSyncedUid = uid;
    this.stopped = null;
    this.preferServer = false;
    this.takeOver = true;
    writeKey(SAVE_OWNER_KEY, uid);
  }

  /** Nichts mehr speichern oder melden, bis der Spieler sich entscheidet. */
  private stopFor(reason: 'foreign' | 'elsewhere' | 'banned' | 'reset'): void {
    this.stopped = { reason, uid: this.getSession().uid };
    this.saveSyncedUid = null;
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.economyFailures = 0;
    this.setEconomyLink(reason, this.economyManaged);
  }

  /** Das Dorf im Browser gehört zu einem anderen Konto: dessen Name, Bild und Spieler-ID nicht weiterverwenden. */
  private forgetVillageOfDevice(): void {
    for (const key of VILLAGE_KEYS) writeKey(key, null);
    this.tribeName = getOrCreateTribeName();
    this.callbacks.onAccountChanged?.();
  }

  /** „Hier weiterspielen“: holt den Server-Stand und übernimmt das Dorf von der anderen Stelle. */
  playHere(): void {
    this.stopped = null;
    this.saveSyncedUid = null;
    this.preferServer = true;
    this.setEconomyLink('connecting', this.economyManaged);
    void this.requestEconomySync();
  }

  /** Der Server weist den alten Stand dieses Geräts ab. Gibt es das neue Dorf schon, holt es eine frisch geöffnete Seite. Eine Seite, die nur noch offen war, nimmt es dem anderen Gerät nicht weg. */
  private noticeVillageReset(info: ResetInfo): void {
    if ((readKey(KNOWN_RESETS_KEY) ?? '').split(',').includes(info.mark)) return; // Antwort auf eine ältere Anfrage
    this.resetInfo = info;
    if (!info.started) {
      this.stopFor('reset');
      return;
    }
    const wasOpen = this.stopped !== null || this.saveSyncedUid !== null;
    this.forgetOldVillage(info.mark);
    if (wasOpen) this.stopFor('elsewhere');
    else this.playHere();
  }

  /** Erst mit der Kennung nimmt der Server wieder etwas von diesem Gerät an. */
  private forgetOldVillage(mark: string): void {
    for (const key of ['glut_basalt_offer_purchases_v1', 'glut_basalt_redeemed_gift_codes_v1']) writeKey(key, null);
    writeKey(KNOWN_RESETS_KEY, addKnownReset(readKey(KNOWN_RESETS_KEY), mark));
    this.resetInfo = null;
  }

  /**
   * „Neues Dorf beginnen“ nach dem Zurücksetzen. Fragt vorher noch einmal nach: Hat der Spieler inzwischen auf einem anderen Gerät
   * angefangen, würde ein zweiter Neuanfang dieses Dorf löschen. 'fresh' = jetzt neu anfangen, 'moved' = das neue Dorf wird geholt.
   */
  async acceptVillageReset(): Promise<'fresh' | 'moved' | 'offline'> {
    try {
      const token = await this.getActiveBearerToken();
      if (!token) return 'offline';
      await fetchServerPlayerSave(token);
    } catch (err) {
      if (!(err instanceof VillageResetError)) return 'offline';
    }
    if (!this.resetInfo) {
      this.playHere();
      return 'moved';
    }
    this.forgetOldVillage(this.resetInfo.mark);
    return 'fresh';
  }

  /** Der Spieler hat das Dorf betreten: Erst jetzt gehört es auf die Karte. */
  enterVillage(): void {
    void this.requestEconomySync().then(() => this.pushCurrentSettlement(true));
  }

  /**
   * Vergleicht einmal je Konto den Server-Spielstand mit dem im Browser. 'replaced' = der Server-Stand wurde übernommen,
   * 'wait' = Konto steht noch nicht fest, 'failed' = Server nicht erreichbar, 'foreign' und 'elsewhere' = der Spieler entscheidet.
   */
  private async runSaveSync(): Promise<SaveSyncResult> {
    await this.authReady;
    if (this.migratingGuest) return 'wait';
    if (this.saveSyncedUid === this.getSession().uid) return 'ready';
    if (this.stopped?.uid === this.getSession().uid) return this.stopped.reason;
    if (!(await this.moveGuestVillage())) return 'failed';
    const token = await this.getActiveBearerToken();
    if (!token) return 'failed';
    if (this.firebaseUser && !(await getFirebaseIdToken())) return 'failed';
    const uid = this.getSession().uid;
    const local = this.callbacks.getCurrentLocalState?.();
    if (!local) return 'wait';
    // Bewusster Neustart durch den Spieler: der Browser-Stand gilt
    if (this.pendingServerReset) {
      this.markSaveSynced(uid);
      return 'ready';
    }
    try {
      const remote = await fetchServerPlayerSave(token);
      if (!remote.ok) return 'failed';
      const version = (remote.save?.state as { resetVersion?: string } | undefined)?.resetVersion;
      const server = remote.save?.state && version === CLEAN_START_RESET_VERSION ? remote.save : null;
      const localOwner = readKey(SAVE_OWNER_KEY);
      const newOwner = localOwner !== null && localOwner !== uid;
      const knownServerAt = Number(readKey(SAVE_SERVER_AT_KEY)) || null;
      if (uid !== this.getSession().uid) return 'wait';
      const decision = server && this.preferServer ? 'take-server' : decideSaveSync({ server, local, localOwner, uid, knownServerAt });
      if (decision === 'foreign') {
        this.stopFor('foreign');
        return 'foreign';
      }
      if (server && decision === 'take-server') {
        // Noch wartende Speicherungen gehören zum alten Stand
        if (this.saveTimer !== null) {
          window.clearTimeout(this.saveTimer);
          this.saveTimer = null;
        }
        const tribeName = sanitizeTribeName(server.tribeName, this.tribeName);
        if (newOwner) this.forgetVillageOfDevice();
        if (!this.callbacks.onCloudStateLoaded?.(server.state, tribeName)) return 'failed';
        this.tribeName = tribeName;
        writeKey(TRIBE_NAME_KEY, tribeName);
        this.lastServerSaveAt = server.updatedAt;
        writeKey(SAVE_SERVER_AT_KEY, String(server.updatedAt));
        this.markSaveSynced(uid);
        this.emitSession();
        void this.pullAvatar(uid);
        return 'replaced';
      }
      if (newOwner) this.forgetVillageOfDevice();
      this.markSaveSynced(uid);
      return 'ready';
    } catch {
      // Der Server hat gerade gesperrt oder zurückgesetzt
      if (this.stopped?.uid === uid) return this.stopped.reason;
      if (getActiveSlot() === 2 && !(await this.hasSecondCharacter())) {
        switchToSlot(1);
        return 'wait';
      }
      return 'failed';
    }
  }

  /** Gibt es Charakter 2 bei dieser Anmeldung? Ohne Antwort des Servers gilt: ja. */
  private async hasSecondCharacter(): Promise<boolean> {
    try {
      const token = await this.getActiveBearerToken();
      if (!token) return true;
      const res = await fetchCharacters(token);
      return !res.ok || res.characters.some((c) => c.slot === 2 && c.exists);
    } catch {
      return true;
    }
  }

  private async persistToServer(
    stateObj: Record<string, unknown>,
    tokenOverride?: string | null,
    isReset = false
  ): Promise<void> {
    if (!this.serverAvailable && !this.wsConnected) return;
    // Wer die Seite nur ansieht, bekommt noch kein Dorf
    if (!stateObj.started) return;
    if (!isReset && !this.pendingServerReset && (await this.ensureSaveSynced()) !== 'ready') return;
    const token = tokenOverride ?? (await this.getActiveBearerToken());
    if (!token) return;
    try {
      const res = await postServerPlayerSave(token, {
        schemaVersion: 1,
        tribeName: this.tribeName,
        state: stateObj,
        page: this.page,
        ...(this.takeOver ? { takeOver: true } : {}),
        ...(isReset || this.pendingServerReset ? { reset: true } : {}),
      });
      if (res.code === 'other_place') {
        this.stopFor('elsewhere');
        return;
      }
      if (res.ok) {
        this.lastServerSaveAt = res.updatedAt;
        writeKey(SAVE_SERVER_AT_KEY, String(res.updatedAt));
        if (this.firebaseUser) {
          this.cloudSynced = true;
          this.lastCloudSaveAt = res.updatedAt;
        }
      }
    } catch {
      // ignore offline server backup errors
    }
  }

  /** `error` ist ein fertiger Hinweis für den Spieler, die technische Meldung steht im Protokoll. */
  async signInWithGoogle(): Promise<{ ok: boolean; error?: string }> {
    if (isNativeApp(window)) return { ok: false, error: SIGN_IN_PROBLEM_TEXT.app };
    if (isHomeScreenApp(navigator)) return { ok: false, error: SIGN_IN_PROBLEM_TEXT.homeScreen };
    this.pushLog('info', 'Auth', 'Starte Google-Popup-Anmeldung...', `Host: ${this.diagnostics.hostname}`);
    try {
      await signInWithGooglePopup();
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.diagnostics.authStatus = 'error';
      this.diagnostics.authDetail = msg.slice(0, 120);
      this.pushLog('error', 'Auth', 'Google-Anmeldung fehlgeschlagen', msg);
      return { ok: false, error: SIGN_IN_PROBLEM_TEXT[signInProblem(err)] };
    }
  }

  async signOut(): Promise<void> {
    this.pushLog('info', 'Auth', 'Benutzer meldet sich ab...');
    await signOutFirebase();
    this.firebaseUser = null;
    this.cloudSynced = false;
    this.emitSession();
    // Charakter 2 gehört zum Google-Konto, als Gast gäbe es ihn nicht
    if (getActiveSlot() === 2) switchToSlot(1);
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

    await this.bootstrapServerState();
    this.refreshRootCauseHint();
    this.emitSession();
    return this.getDiagnostics();
  }

  /** Übernimmt den Namen in diesem Browser. Gilt erst, wenn der Server ihn kennt (siehe renameTribe). */
  private adoptTribeName(name: string): string {
    const clean = sanitizeTribeName(name, this.tribeName);
    this.tribeName = clean;
    try {
      localStorage.setItem(TRIBE_NAME_KEY, clean);
    } catch {
      // ignore
    }
    this.emitSession();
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

    // Vor dem Spielstand-Vergleich nichts melden, sonst überschreibt ein neues Gerät die Siedlung des Kontos
    const mayPost = isReset || (this.saveSyncedUid === session.uid && this.callbacks.getCurrentLocalState?.()?.started === true);
    if (mayPost && (this.serverAvailable || this.wsConnected)) {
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
            if (resp.settlement.uid === this.getSession().uid && resp.settlement.tribeName !== this.tribeName) this.adoptTribeName(resp.settlement.tribeName);
            this.callbacks.onOwnSettlement?.({ tileX: finalTileX, tileY: finalTileY });
            if (isReset) {
              this.pendingServerReset = false;
            }
            this.emitWorld();
          }
        } catch {
          // Server nicht erreichbar: der nächste Aufruf holt es nach
        }
      }
    }

    if (isReset && !serverResp?.ok) {
      this.settlementsMap.set(session.uid, {
        uid: session.uid,
        tribeName: session.tribeName,
        bonfireLevel: finalBonfire,
        power: finalPower,
        tileX: finalTileX,
        tileY: finalTileY,
        chunkKey: `${Math.floor(finalTileX / 50)}_${Math.floor(finalTileY / 50)}`,
        updatedAt: gameNow(),
        resetVersion: CLEAN_START_RESET_VERSION,
      });
      this.emitWorld();
    }

    return serverResp;
  }

  /**
   * Setzt den eigenen Spieler-, Siedlungs- und Weltkarten-Stand sowohl im lokalen Bridge-Cache
   * als auch auf dem Node-Server auf INITIAL_GAME_STATE zurück.
   */
  resetServerAndCloudState(
    freshState: Record<string, unknown>,
    meta?: { bonfireLevel?: number; power?: number; tileX?: number; tileY?: number }
  ): void {
    const newOwner = this.stopped?.reason === 'foreign';
    const wasLocked = newOwner || this.stopped?.reason === 'reset';
    this.pendingServerReset = true;
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (newOwner) this.forgetVillageOfDevice();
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
        garrisonTroops: { slinger: 0, clubman: 0, dinorider: 0 },
        garrisonPower: volcanoGuardianPower('volcano'),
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

    this.markSaveSynced(myUid);
    if (wasLocked) this.setEconomyLink('connecting', this.economyManaged);
    void this.requestEconomySync();
  }

  /**
   * Meldet den Neuanfang. Läuft in der Kette des Abgleichs: Käme einer dazwischen, holte er das alte Dorf aus dem Buch zurück.
   * true = der Server hat ihn übernommen.
   */
  private async runPendingReset(): Promise<boolean> {
    const state = this.callbacks.getCurrentLocalState?.();
    const meta = this.callbacks.getCurrentSettlementMeta?.();
    if (!state || !meta) return false;
    await this.persistToServer(state, null, true);
    await this.syncSettlement({ ...meta, autoAssignIfOccupied: true, reset: true });
    return !this.pendingServerReset;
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
  }

  async sendMarchEmote(marchId: string, emote: string): Promise<{ ok: boolean; error?: string }> {
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Nicht angemeldet.' };
    try {
      return await postMarchEmote({ marchId, emote }, token);
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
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
          } else if (resp.error) {
            return { ok: false, error: resp.error };
          }
        } catch (err) {
          if (err instanceof ApiRateLimitError) {
            return {
              ok: false,
              error: `Zu viele Nachrichten in kurzer Zeit. Bitte ${err.retryAfterSec} Sekunden warten.`,
            };
          }
          // Server nicht erreichbar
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
      error: 'Spielserver nicht erreichbar. Die Nachricht wurde nicht gesendet.',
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
    if (isSameAccount(req.toUid, session.uid)) return { ok: false, error: OWN_CHARACTER_TRADE };
    if (req.offerResource === req.requestResource) {
      return { ok: false, error: 'Bitte zwei unterschiedliche Ressourcen wählen.' };
    }
    const offerAmount = Math.max(1, Math.min(5000, Math.floor(Number(req.offerAmount || 0))));
    const requestAmount = Math.max(1, Math.min(5000, Math.floor(Number(req.requestAmount || 0))));
    const tradeId = sanitizeId(`trd_${gameNow()}_${Math.floor(Math.random() * 99999)}`);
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

    if (created) {
      return { ok: true, trade: created };
    }
    return {
      ok: false,
      error:
        lastError || 'Spielserver nicht erreichbar. Das Tauschangebot wurde nicht gesendet.',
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

    if (cancelled) return { ok: true };
    return { ok: false, error: lastError || 'Tausch konnte nicht abgebrochen werden.' };
  }

  /** Speichert sofort. false = der Server hat es nicht bestätigt. */
  async saveNow(stateObj: Record<string, unknown>): Promise<boolean> {
    const before = this.lastServerSaveAt;
    await this.persistToServer(stateObj);
    return this.lastServerSaveAt !== before;
  }

  /** Speichert den Spielstand auf dem Spielserver (verzögert, außer bei immediate). */
  saveToCloud(stateObj: Record<string, unknown>, immediate = false): void {
    const runSave = async () => {
      if (!this.serverAvailable && !this.wsConnected) {
        return;
      }

      this.syncState = 'saving';
      this.emitSession();
      await this.persistToServer(stateObj);
      this.syncState = this.wsConnected || this.serverAvailable ? 'synced' : 'offline';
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

  /**
   * Server-Buchung in der Wirtschafts-Kette ausführen und direkt im Spiel nachziehen, damit kein Abgleich
   * dazwischenkommt (sonst würde doppelt abgezogen).
   */
  private paidRequest<T extends { ok?: boolean; charged?: Partial<Record<ResourceKey, number>> }>(run: () => Promise<T>): Promise<T> {
    return this.enqueueEconomy(async () => {
      const resp = await run();
      if (resp.ok && resp.charged) this.economyAdapter?.applySpend(resp.charged);
      return resp;
    });
  }

  /** Lokaler Notbetrieb nur ohne Server-Führung (Offline-Entwicklung); sonst gilt: kein Server, keine Aktion. */
  private localOnly<T>(
    run: () => T,
    booking?: (res: T) => Partial<Record<ResourceKey, number>> | undefined
  ): T | { ok: false; error: string } {
    if (this.economyManaged) return { ok: false, error: 'Der Spielserver ist nicht erreichbar. Bitte erneut versuchen.' };
    const res = run();
    const cost = (res as { ok?: boolean }).ok ? booking?.(res) : undefined;
    if (cost) this.economyAdapter?.applySpend(cost);
    return res;
  }

  private enqueueEconomy<T>(task: () => Promise<T>): Promise<T> {
    const next = this.economyChain.then(task, task);
    this.economyChain = next.catch(() => undefined);
    return next;
  }

  private setEconomyLink(link: ServerLink, managed: boolean): void {
    if (link === this.economyLink && managed === this.economyManaged) return;
    if (link !== this.economyLink) {
      diagStep(`link ${link}`);
      if (link === 'lost') this.lostAt = this.firstFailureAt || performance.now();
      if (link === 'ok' && this.lostAt) {
        queueReport({
          kind: 'lost',
          durationMs: performance.now() - this.lostAt,
          note: `ws ${this.diagnostics.wsCloseCode ?? '-'}`,
          trail: diagTrail(),
        });
        this.lostAt = 0;
      }
    }
    this.economyLink = link;
    this.economyManaged = managed;
    this.economyAdapter?.setLink(link, managed);
  }

  private noteEconomyFailure(): void {
    if (this.economyFailures === 0) this.firstFailureAt = performance.now();
    this.economyFailures += 1;
    if (isLinkLost(this.economyFailures, this.firstFailureAt, performance.now())) this.setEconomyLink('lost', this.economyManaged);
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
      if (this.pendingServerReset && !(await this.runPendingReset())) {
        this.noteEconomyFailure();
        return;
      }
      // Erst muss feststehen, welcher Spielstand gilt: ein leerer Browser-Stand würde sonst als Ausgabe gebucht
      const synced = await this.ensureSaveSynced();
      if (synced === 'wait' || synced === 'foreign' || synced === 'elsewhere' || synced === 'banned' || synced === 'reset') return;
      if (synced === 'failed') {
        this.noteEconomyFailure();
        return;
      }
      if (!adapter.getPayload()) return;
      const uid = this.getSession().uid;
      const token = await this.getActiveBearerToken();
      if (!token) {
        this.noteEconomyFailure();
        return;
      }
      // Konto während des Wartens gewechselt: diesen Stand nicht mehr schicken
      if (uid !== this.getSession().uid || this.saveSyncedUid !== uid) return;
      // Erst jetzt melden: Pausiert das Handy während der Anmeldung, wäre ein vorher gebauter Stand veraltet
      const payload = adapter.getPayload();
      if (!payload) return;
      const res = await postEconomySync(token, { ...payload, page: this.page, ...(this.takeOver ? { takeOver: true } : {}) });
      if (res.code === 'other_place' || res.code === 'import_rejected') {
        this.stopFor(res.code === 'other_place' ? 'elsewhere' : 'foreign');
        return;
      }
      // Anmeldung abgelaufen oder vom Server verworfen: beim nächsten Abgleich neu holen
      if (res.status === 401 && !this.firebaseUser) this.guestBearerToken = null;
      if (res.ok) {
        this.takeOver = false;
        void flushReports(async (report) => (await postClientReport(token, report)).ok === true);
      }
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
      if (!token || this.economyLink !== 'ok' || this.saveSyncedUid !== this.getSession().uid) {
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

  /** Name ändern: Der Server prüft und kassiert, erst danach gilt der Name hier. */
  async renameTribe(
    name: string,
    payment: RenamePayment,
    onPaid?: (res: EconomyCommandResponse) => void
  ): Promise<EconomyCommandResponse & { code?: string; backendUnavailable?: boolean }> {
    const res = await this.sendEconomyCommand({ type: 'rename', tribeName: name, payment }, (r) => {
      if (!r.ok) return;
      const settlement = (r as { settlement?: WorldSettlementDTO }).settlement;
      this.adoptTribeName(settlement?.tribeName ?? name);
      if (settlement) this.settlementsMap.set(settlement.uid, settlement);
      onPaid?.(r);
      this.emitWorld();
    });
    return res;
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

  async setVolcanoLordSkin(active: boolean, kind: 'march' | 'settlement' = 'march'): Promise<{ ok: boolean; error?: string }> {
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false };
    try {
      const resp = await postVolcanoLordSkin(active, kind, token);
      if (resp.volcano) {
        this.volcanoState = resp.volcano;
        this.emitWorld();
      }
      return resp;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : undefined };
    }
  }

  async chooseVolcanoLord(uid: string): Promise<{ ok: boolean; error?: string }> {
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false };
    try {
      const resp = await postVolcanoLord(uid, token);
      if (resp.volcano) {
        this.volcanoState = resp.volcano;
        this.emitWorld();
      }
      return resp;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : undefined };
    }
  }

  async attackVolcano(payload: Omit<VolcanoAttackRequest, 'tribeName'> & { tribeName?: string }): Promise<VolcanoAttackResponse | null> {
    // Vorher abgleichen: Der Server prüft Helden und Soldaten gegen sein Buch
    await this.requestEconomySync();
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

  /** Trupp ist am Nest angekommen: Der Server prüft und rechnet den Kampf. */
  async attackNest(payload: Parameters<typeof postNestAttack>[0]): Promise<{ ok: boolean; won: boolean; reinforced?: boolean; error?: string } | null> {
    await this.requestEconomySync();
    const token = await this.getActiveBearerToken();
    if (!token) return null;
    try {
      return await postNestAttack(payload, token);
    } catch (err) {
      this.pushLog('error', 'API', 'Nest-Angriff fehlgeschlagen', this.formatErrorDetail(err));
      return { ok: false, won: false, error: err instanceof Error ? err.message : undefined };
    }
  }

  /** Angriff auf eine Siedlung: Der Server prüft, führt den Marsch und rechnet den Kampf. */
  async attackPlayer(payload: Parameters<typeof postPvpAttack>[0]): Promise<{ ok: boolean; error?: string; code?: string }> {
    await this.requestEconomySync();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false };
    try {
      return await postPvpAttack(payload, token);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : undefined };
    }
  }

  /** Angriff auf ein Allianz-Bauwerk (HQ, zweites HQ, Totem): Der Server prüft, führt den Marsch und rechnet den Kampf. */
  async attackStructure(payload: Parameters<typeof postStructureAttack>[0]): Promise<{ ok: boolean; error?: string; code?: string }> {
    await this.requestEconomySync();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false };
    try {
      return await postStructureAttack(payload, token);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : undefined };
    }
  }

  /** Trupp zu einer Dino-Höhle: Der Server prüft, führt den Marsch und rechnet den Kampf. */
  async attackCave(payload: Parameters<typeof postCaveAttack>[0]): Promise<{ ok: boolean; error?: string; code?: string }> {
    await this.requestEconomySync();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false };
    try {
      return await postCaveAttack(payload, token);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : undefined };
    }
  }

  /** Weltboss: Stand vom Server, null = nicht erreichbar. */
  async getWorldBoss(): Promise<WorldBossViewDTO | null> {
    const token = await this.getActiveBearerToken();
    if (!token) return null;
    try {
      return await fetchWorldBoss(token);
    } catch {
      return null;
    }
  }

  /** Trupp zum Weltboss: Der Server stellt ihn zusammen und rechnet den Schaden. */
  async attackWorldBoss(): Promise<{ ok: boolean; error?: string; code?: string }> {
    await this.requestEconomySync();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false };
    try {
      return await postWorldBossAttack(token);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : undefined };
    }
  }

  /** Spähtrupp losschicken; der Server nimmt das Fleisch und schreibt den Bericht. */
  async scoutPlayer(targetUid: string, acceptShieldLoss = false): Promise<{ ok: boolean; error?: string; code?: string }> {
    await this.requestEconomySync();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false };
    try {
      const res = await postPvpScout({ targetUid, ...(acceptShieldLoss ? { acceptShieldLoss: true } : {}) }, token);
      // Die Kosten gleich im Lager zeigen
      if (res.ok) await this.requestEconomySync();
      return res;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : undefined };
    }
  }

  /** Eigene und eingehende Angriffe; null, wenn der Server gerade nicht antwortet. */
  async fetchPvp(): Promise<Awaited<ReturnType<typeof getPvpOverview>> | null> {
    const token = await this.getActiveBearerToken();
    if (!token) return null;
    try {
      return await getPvpOverview(token);
    } catch {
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
        emblemSymbol: alliance.emblemSymbol,
        openJoin: alliance.openJoin,
        minBonfire: alliance.minBonfire,
        minPower: alliance.minPower,
        leaderUid: alliance.leaderUid,
        leaderTribeName: alliance.leaderTribeName,
        memberCount: alliance.memberCount,
        memberLimit: alliance.memberLimit,
        memberUids: alliance.members.map((m) => m.uid),
        totalPower: alliance.totalPower,
        territoryCenter: alliance.territoryCenter,
        territoryRadius: alliance.territoryRadius,
        totalSkillLevels: alliance.totalSkillLevels,
        allianceLevel: alliance.allianceLevel,
        hq: alliance.hq,
        hq2: alliance.hq2 ?? null,
        nest: alliance.nest ?? null,
        dodo: alliance.dodo ?? null,
        construction: alliance.construction ?? null,
        constructionReturns: alliance.constructionReturns ?? [],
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

  /** Wochenziele vom Server (null, wenn nicht erreichbar oder nicht angemeldet). */
  async fetchWeekly(): Promise<import('./shared/weeklyRules').WeeklyView | null> {
    try {
      const token = await this.getAuthToken();
      if (!token) return null;
      const r = await fetchWeeklyGoals(token);
      return r.ok ? r.weekly : null;
    } catch {
      return null;
    }
  }

  async refreshMyAlliance(): Promise<AllianceDTO | null> {
    await this.ensureBootstrapped();
    return this.loadMyAlliance();
  }

  /** Ohne Warten auf den Server-Start: der Start selbst ruft das auf (sonst wartet er auf sich selbst). */
  private async loadMyAlliance(): Promise<AllianceDTO | null> {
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
        if (resp.requests) this.joinRequests = resp.requests;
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
    emblemSymbol?: string;
    emblemColor: string;
    openJoin: boolean;
    minBonfire?: number;
    minPower?: number;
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
      emblemSymbol: payload.emblemSymbol,
      openJoin: payload.openJoin,
      minBonfire: payload.minBonfire,
      minPower: payload.minPower,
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

  /** Beitrittsanfrage senden, zurückziehen oder beantworten. Der Server prüft und schickt den neuen Stand. */
  async joinRequest(
    action: 'send' | 'withdraw' | 'decide',
    payload: { allianceId: string } | { uid: string; accept: boolean }
  ): Promise<{ ok: boolean; error?: string }> {
    await this.ensureBootstrapped();
    try {
      const token = await this.getActiveBearerToken();
      if (!token) return { ok: false, error: 'Der Spielserver ist gerade nicht erreichbar.' };
      let resp = await postJoinRequest(action, payload, token);
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) resp = await postJoinRequest(action, payload, refreshed);
      }
      if (resp.requests) this.joinRequests = resp.requests;
      if (resp.ok && resp.alliance) this.applyMyAllianceResponse(resp.alliance);
      else this.notifyListeners();
      return { ok: resp.ok, error: resp.ok ? undefined : resp.error || 'Der Spielserver ist gerade nicht erreichbar.' };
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
    minBonfire?: number;
    minPower?: number;
    emblemSymbol?: string;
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
    resource: ResourceKey,
    packs = 1
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; xpGained?: number; error?: string }> {
    await this.ensureBootstrapped();
    const cost = () => {
      const pack = ALLIANCE_CONTRIBUTION_PACKS.find((c) => c.resource === resource);
      return pack ? { [resource]: pack.amount } : undefined;
    };
    const localRun = () => {
      const localRes = localContributeSkill(this.getSession().uid, skillId, resource);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, xpGained: localRes.xpGained };
      }
      return { ok: false, error: localRes.error || 'Spende fehlgeschlagen.' };
    };
    const runLocal = () => this.localOnly(localRun, cost);
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await this.paidRequest(() => postAllianceSkillContribute({ skillId, resource, packs }, token));
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await this.paidRequest(() => postAllianceSkillContribute({ skillId, resource, packs }, refreshed));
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
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; upgradedLevel?: number; endsAt?: number; error?: string }> {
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
        return { ok: true, alliance: resp.alliance, upgradedLevel: resp.upgradedLevel, endsAt: resp.endsAt };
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
    const localRun = () => {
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
    const runLocal = () => this.localOnly(localRun, () => ({ [resource]: amount }));
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      let resp = await this.paidRequest(() => postAllianceWarehouseDonate({ resource, amount }, token));
      if (resp.status === 401) {
        const refreshed = await this.getFreshTokenAfter401();
        if (refreshed) {
          resp = await this.paidRequest(() => postAllianceWarehouseDonate({ resource, amount }, refreshed));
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
    tileY: number,
    kind: 'hq' | 'hq2' = 'hq'
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const runLocal = () => {
      if (kind === 'hq2') return { ok: false, error: 'Das zweite Hauptquartier braucht den Spielserver.' };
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
      const resp = await postAllianceHQBuild({ tileX, tileY, kind }, token);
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

  /** Eigenen Trupp zurückrufen (target: 'site', 'hq', 'hq2' oder Totem-Kennung). */
  async recallConstructionSquad(target: string): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    return this.constructionSquadCall((token) => postConstructionRecall({ target }, token), 'Trupp konnte nicht zurückgerufen werden.');
  }

  /** R4/R5: Trupps ausweisen (alle, oder nur die von uid). */
  async dismissConstructionSquads(target: string, uid?: string): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    return this.constructionSquadCall((token) => postConstructionDismiss({ target, ...(uid ? { uid } : {}) }, token), 'Trupps konnten nicht ausgewiesen werden.');
  }

  private async constructionSquadCall(call: (token: string) => Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }>, fallback: string): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Nicht angemeldet.' };
    try {
      const resp = await call(token);
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || fallback };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async sendConstructionTroops(troops: { slinger: number; clubman: number; dinorider: number }, heroIds: string[] = [], target = 'site'): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Nicht angemeldet.' };
    try {
      const resp = await postConstructionSend({ troops, heroIds, target }, token);
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Soldaten konnten nicht geschickt werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async cancelConstruction(): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Nicht angemeldet.' };
    try {
      const resp = await postConstructionCancel(token);
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Baustelle konnte nicht abgebrochen werden.' };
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

  /** Dodonest: nur über den Spielserver (kein lokaler Ersatz). */
  async buildAllianceNest(tileX: number, tileY: number): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Das Dodonest braucht die Verbindung zum Spielserver.' };
    try {
      const resp = await postAllianceNestBuild({ tileX, tileY }, token);
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Das Dodonest konnte nicht gebaut werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async upgradeAllianceNest(): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Das Dodonest braucht die Verbindung zum Spielserver.' };
    try {
      const resp = await postAllianceNestUpgrade(token);
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Das Dodonest konnte nicht ausgebaut werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async startAllianceDodo(): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Die Dodo-Jagd braucht die Verbindung zum Spielserver.' };
    try {
      const resp = await postAllianceDodoStart(token);
      if (resp.ok && resp.alliance) {
        this.applyMyAllianceResponse(resp.alliance);
        return { ok: true, alliance: resp.alliance };
      }
      return { ok: false, error: resp.error || 'Die Dodo-Jagd konnte nicht gestartet werden.' };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async planAllianceDodo(startAt: number | null, repeat = false): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Die Dodo-Jagd braucht die Verbindung zum Spielserver.' };
    try {
      const resp = await postAllianceDodoPlan({ startAt, repeat }, token);
      if (!resp.ok || !resp.alliance) return { ok: false, error: resp.error || 'Die Startzeit konnte nicht gespeichert werden.' };
      this.applyMyAllianceResponse(resp.alliance);
      return { ok: true, alliance: resp.alliance };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  async dismantleAllianceNest(): Promise<{ ok: boolean; alliance?: AllianceDTO; error?: string }> {
    await this.ensureBootstrapped();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Das Dodonest braucht die Verbindung zum Spielserver.' };
    try {
      const resp = await postAllianceNestDismantle(token);
      if (!resp.ok || !resp.alliance) return { ok: false, error: resp.error || 'Das Dodonest konnte nicht abgebaut werden.' };
      this.applyMyAllianceResponse(resp.alliance);
      return { ok: true, alliance: resp.alliance };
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
    const localRun = () => {
      const localRes = localCreateTradePost(this.getSession().uid, payload);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, post: localRes.post };
      }
      return { ok: false, error: localRes.error || 'Handelsanfrage konnte nicht veröffentlicht werden.' };
    };
    const runLocal = () => this.localOnly(localRun, () => ({ [payload.offerResource]: payload.offerAmount }));
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      const resp = await this.paidRequest(() => postAllianceTradeForumCreate(payload, token));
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
    const localRun = () => {
      const localRes = localAcceptTradePost(this.getSession().uid, postId);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, post: localRes.post };
      }
      return { ok: false, error: localRes.error || 'Handel konnte nicht durchgeführt werden.' };
    };
    const runLocal = () => this.localOnly(localRun, ({ post }: { post?: AllianceTradePostDTO }) =>
      post ? { [post.requestResource]: post.requestAmount, [post.offerResource]: -post.offerAmount } : undefined
    );
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      const resp = await this.paidRequest(() => postAllianceTradeForumAccept({ postId }, token));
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

  /** Handelsposten: Liste laden. Ohne Server gibt es keinen Handel (kein lokaler Notbetrieb). */
  async fetchMarketPosts(): Promise<{ ok: boolean; posts?: MarketPostDTO[]; error?: string }> {
    await this.ensureBootstrapped();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Der Spielserver ist nicht erreichbar. Bitte erneut versuchen.' };
    try {
      const resp = await getMarketPosts(token);
      return resp.ok ? { ok: true, posts: resp.posts || [] } : { ok: false, error: resp.error };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  private async marketAction(
    call: (token: string) => ReturnType<typeof postMarketPost>,
    fallback: string
  ): Promise<{ ok: boolean; post?: MarketPostDTO; error?: string }> {
    await this.ensureBootstrapped();
    const token = await this.getActiveBearerToken();
    if (!token) return { ok: false, error: 'Der Spielserver ist nicht erreichbar. Bitte erneut versuchen.' };
    try {
      const resp = await this.paidRequest(() => call(token));
      return resp.ok ? { ok: true, post: resp.post } : { ok: false, error: resp.error || fallback };
    } catch (err) {
      return { ok: false, error: this.formatErrorDetail(err) };
    }
  }

  createMarketPost(payload: { offerResource: ResourceKey; offerAmount: number; requestResource: ResourceKey; requestAmount: number }) {
    return this.marketAction((t) => postMarketPost(payload, t), 'Angebot konnte nicht eingestellt werden.');
  }

  acceptMarketPost(postId: string) {
    return this.marketAction((t) => postMarketAccept({ postId }, t), 'Handel konnte nicht durchgeführt werden.');
  }

  cancelMarketPost(postId: string) {
    return this.marketAction((t) => postMarketCancel({ postId }, t), 'Angebot konnte nicht zurückgezogen werden.');
  }

  async cancelAllianceTradePost(
    postId: string
  ): Promise<{ ok: boolean; alliance?: AllianceDTO; post?: AllianceTradePostDTO; error?: string }> {
    await this.ensureBootstrapped();
    const localRun = () => {
      const localRes = localCancelTradePost(this.getSession().uid, postId);
      if (localRes.ok && localRes.alliance) {
        this.applyMyAllianceResponse(localRes.alliance);
        return { ok: true, alliance: localRes.alliance, post: localRes.post };
      }
      return { ok: false, error: localRes.error || 'Handelsanfrage konnte nicht zurückgezogen werden.' };
    };
    const runLocal = () => this.localOnly(localRun, ({ post }: { post?: AllianceTradePostDTO }) =>
      post && post.creatorUid === this.getSession().uid ? { [post.offerResource]: -post.offerAmount } : undefined
    );
    if (!this.isAllianceBackendLive()) return runLocal();
    const token = await this.getActiveBearerToken();
    if (!token) return runLocal();
    try {
      const resp = await this.paidRequest(() => postAllianceTradeForumCancel({ postId }, token));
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
      bosses: w.bosses,
      nextBossUnlockAt: w.nextBossUnlockAt,
      fireRain: w.fireRain,
      caves: w.caves,
      plannedEvents: w.plannedEvents,
      volcano: w.volcano,
      nests: w.nests,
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
    /** Vom Weltboss-Fenster gesetzt: Die Weltkarte zeigt den T-Rex nur, solange `open` gilt. */
    AshvaleWorldBoss?: { open: boolean; enabled: boolean; startsAt: number; endsAt: number };
  }
}

window.DinoMultiplayer = bridge;
export default bridge;
