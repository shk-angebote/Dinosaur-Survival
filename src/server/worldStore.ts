import { hqMinMembers } from './allianceTest.ts';
import { effectiveShieldUntil } from '../shared/shieldRules.ts';
import { spawnAnywhere, type SpawnAllowed } from '../shared/worldDinos.ts';
import type { AvatarDTO, CavesDTO } from '../shared/apiTypes.ts';
import { sanitizeAvatar } from '../shared/avatarRules.ts';
/**
 * Dauerhafte, atomare Server-Speicherung für die gemeinsame Dinosaurier-Weltkarte,
 * den Welt-Chat und serverseitige Spieler-Spielstände (überlebt Server-Neustarts).
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { FileWorldPersistence, type WorldPersistence } from './worldPersistence.ts';
import { SqliteWorldPersistence } from './sqlitePersistence.ts';
import { sanitizeSquads } from '../shared/allianceConstruction.ts';
import { buildExclusions, growDinoWorld, sanitizeDinoWorld, settleDinos, type DinoWorld } from './dinoWorld.ts';
import { testPhaseFrom, zoneAt, zoneStatus } from '../shared/worldZones.ts';
import { countActivePlayers, missingCounts } from '../shared/worldDensity.ts';
import { loadMarketPosts } from './marketPosts.ts';
import { dropAllianceRequests, dropPlayerRequests, emptyJoinRequests, loadJoinRequests, type JoinRequestState } from './joinRequests.ts';
import { sanitizeMinBonfire, sanitizeMinPower } from '../shared/joinRules.ts';
import { renameUid } from './renameUid.ts';
import { decideAccountMove, PLAYED_FROM_BONFIRE, type AccountMove, type AccountSize } from './accountMove.ts';
import { hasCharacter, loadCharacterBook, renameCharacterAccount, serializeCharacterBook, type CharacterBook, type CharacterRecord } from './characters.ts';
import { characterUid } from '../shared/characterRules.ts';
import { readWorldConfig } from './worldConfig.ts';
import { VOLCANO_BATTLE_DURATION_MS, VOLCANO_CYCLE_INTERVAL_MS, testVolcanoWindow } from '../shared/volcanoSchedule.ts';
import { creditHold, volcanoWinner } from '../shared/volcanoControl.ts';
import { wornSkins } from '../shared/skinRules.ts';
import { isFireLordSkinActive, crownWinner } from '../shared/volcanoLord.ts';
import { ensureBosses, sanitizeBossWorld, settleBosses, type BossWorld } from './bossWorld.ts';
import { buildNodeExclusions, growNodeWorld, sanitizeNodeWorld, type NodeWorld } from './nodeWorld.ts';
import { placeFireChunks, sanitizeFireRain, settleFireRain, type FireRainState } from './fireRain.ts';
import { fireChunkCount, testFireRainWindow, type FireRainWindow } from '../shared/fireRain.ts';
import { createNests, currentGuardianPower, resetNests, type Nests } from './nests.ts';
import { caveGuardianPower, testCaveWindow, type CaveWindow } from '../shared/caveBattle.ts';
import { isCaveId } from '../shared/caveSpots.ts';
import {
  caveSwitches, cavesView, createCaves, evictFromCaves, settleCaves, stopCaves, type CaveEvent, type CaveWorld,
} from './caves.ts';
import { loadRallies, putRally } from './rallyStore.ts';
import type { RallyDTO } from '../shared/rallyEngine.ts';
import { loadPvpAttacks } from './pvpAttacks.ts';
import { loadResetMarks, newResetMark, type ResetMarks } from './villageReset.ts';
import { changeEvent, emptyPlan, plannedCaves, plannedFireRain, plannedVolcano, sanitizeEventPlan, type EventClock, type EventPlan } from './eventPlan.ts';
import type { PanelEvent, PanelEventKind } from '../shared/panelTypes.ts';
import { loadWorldBoss, type WorldBossStore } from './worldBoss.ts';
import { emptyPvpScores, loadPvpScores, renamePvpUid, type PvpScores } from '../shared/pvpRanking.ts';
import type { PvpAttackDTO, MarketPostDTO } from '../shared/apiTypes.ts';
import { resolveNodeArrivals, type NodeFight } from './nodeArrivals.ts';
import type { WorldNodeDTO } from '../shared/worldNodes.ts';
import type { WorldDinoDTO } from '../shared/worldDinos.ts';
import {
  CLEAN_START_RESET_VERSION,
  INITIAL_SETTLEMENT_BONFIRE_LEVEL,
  INITIAL_SETTLEMENT_POWER,
  INITIAL_SETTLEMENT_TILE_X,
  INITIAL_SETTLEMENT_TILE_Y,
  type AllianceActivityCategory,
  type AllianceActivityDTO,
  type AllianceChatMessageDTO,
  type AllianceDTO,
  type AllianceHQDTO,
  type AllianceNestDTO,
  type AllianceSummaryDTO,
  type AllianceTotemDTO,
  type AllianceTradePostDTO,
  type ResourceKey,
  type WorldAllianceNodeDTO,
  type WorldChatMessageDTO,
  type WorldDynamicSpawnDTO,
  type WorldMarchDTO,
  type WorldNodeOccupantDTO,
  type WorldSettlementDTO,
  type WorldTradeDTO,
  type WorldVolcanoStateDTO,
  type EconomyLedgerDTO,
  type EconomyStateDTO,
} from '../shared/apiTypes.ts';
import {
  ALLIANCE_TERRITORY_FIELD_SIZE,
  ALLIANCE_HQ_FIELD_SIZE,
  activeTotems,
  computeAllianceTerritoryStats,
  createEmptyWarehouse,
  isTileInside15x15Field,
  normalizeAllianceServerId,
  sanitizeEmblemSymbol,
} from '../shared/allianceConfig.ts';
import { finishDueAllianceResearch } from '../shared/allianceResearch.ts';
import { addAllianceEp, allianceLevelForEp, computeAllianceStatsWithLevel, epForEvent, startEpForExistingAlliance, type AllianceEpSource } from '../shared/allianceLevel.ts';
import { getChunkKey, getStaticWorldTileState, TILE_FREE } from '../shared/gameEngine.ts';
import { computeVolcanoAllianceBuffs } from '../shared/volcanoBuffs.ts';
import { DODO_NEST_MAX_LEVEL } from '../shared/dodoNest.ts';
import { cleanDodoState } from '../shared/dodoEvent.ts';
import { cleanDodoPlan } from '../shared/dodoPlan.ts';
import { createEmptyEconomyState } from './economy.ts';
import { sanitizeLedger } from './economyAuthority.ts';

export { VOLCANO_CYCLE_INTERVAL_MS, VOLCANO_BATTLE_DURATION_MS };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Mehrere Welten: Jede Welt hat ihren eigenen Datenordner (Umgebungsvariable DATA_DIR, sonst data/)
const DATA_DIR = readWorldConfig(process.env, path.resolve(__dirname, '../../data')).dataDir;

/** Höchstzahl der Spielerstände, die in die Weltdatei geschrieben werden (die aktivsten zuerst). */
/**
 * Standard ist die SQLite-Datenbank (`data/world.db`). Eine vorhandene `world-state.json` wird beim ersten Start
 * übernommen. Notausstieg: Umgebungsvariable `WORLD_STORAGE=file` speichert wieder in die Datei (Achtung: dann gilt
 * der Stand der Datei, nicht der der Datenbank).
 */
function createDefaultPersistence(): WorldPersistence {
  return process.env.WORLD_STORAGE === 'file' ? new FileWorldPersistence(DATA_DIR) : new SqliteWorldPersistence(DATA_DIR);
}

const MAX_PERSISTED_PLAYER_SAVES = 500;
const MAX_PERSISTED_ECONOMY_LEDGERS = 5000;
const CAP_WARNING_INTERVAL_MS = 10 * 60 * 1000;

/** Ergebnis der Google-Anmeldung eines Gasts. */
export interface GuestMoveResult {
  move: AccountMove;
  removedGuestUid: string | null;
  migratedSettlement: WorldSettlementDTO | null;
  /** Sammelstellen, die durch ein weggefallenes Dorf frei geworden sind. */
  releasedNodeIds: string[];
}

export interface PersistedPlayerSave {
  uid: string;
  schemaVersion: number;
  tribeName: string;
  state: Record<string, unknown>;
  economy?: EconomyStateDTO;
  updatedAt: number;
}

interface PersistedWorldSnapshot {
  version: number;
  resetVersion?: string;
  savedAt: number;
  settlements: WorldSettlementDTO[];
  chatHistory: WorldChatMessageDTO[];
  playerSaves: Record<string, PersistedPlayerSave>;
  trades?: WorldTradeDTO[];
  dynamicSpawns?: WorldDynamicSpawnDTO[];
  /** Gemeinsame Dino-Welt (Aufgabe 10 C). */
  dinoWorld?: Record<string, unknown>;
  bossWorld?: unknown;
  nests?: Partial<Nests>;
  caves?: unknown;
  nodeWorld?: Record<string, unknown>;
  fireRain?: unknown;
  rallies?: RallyDTO[];
  marketPosts?: MarketPostDTO[];
  joinRequests?: JoinRequestState;
  characters?: Record<string, CharacterRecord[]>;
  pvpAttacks?: PvpAttackDTO[];
  pvpScores?: unknown;
  eventPlan?: unknown;
  resetMarks?: unknown;
  worldBoss?: unknown;
  volcanoState?: WorldVolcanoStateDTO;
  alliances?: AllianceDTO[];
  allianceChats?: Record<string, AllianceChatMessageDTO[]>;
  allianceNodes?: WorldAllianceNodeDTO[];
  economyLedgers?: Record<string, EconomyLedgerDTO>;
  avatars?: Record<string, AvatarDTO>;
}

interface AllianceNodeSeed {
  nodeId: string;
  name: string;
  resource: ResourceKey;
  tileX: number;
  tileY: number;
  ratePerMin: number;
}

const ALLIANCE_NODE_SEEDS: AllianceNodeSeed[] = [
  // Südwest-Startquadrant (nahe Startdorf 240/940)
  { nodeId: 'ali_node_sw_wood_1', name: 'Allianz-Urwald-Sägewerk', resource: 'wood', tileX: 254, tileY: 932, ratePerMin: 28 },
  { nodeId: 'ali_node_sw_stone_1', name: 'Allianz-Basaltbruch', resource: 'stone', tileX: 224, tileY: 950, ratePerMin: 24 },
  { nodeId: 'ali_node_sw_meat_1', name: 'Allianz-Jagdrevier', resource: 'meat', tileX: 268, tileY: 956, ratePerMin: 30 },
  { nodeId: 'ali_node_sw_fur_1', name: 'Allianz-Mammutpfad', resource: 'fur', tileX: 212, tileY: 920, ratePerMin: 18 },
  // Südwest-Umland
  { nodeId: 'ali_node_sw_wood_2', name: 'Allianz-Zedernhain', resource: 'wood', tileX: 320, tileY: 880, ratePerMin: 30 },
  { nodeId: 'ali_node_sw_stone_2', name: 'Allianz-Obsidianader', resource: 'stone', tileX: 180, tileY: 820, ratePerMin: 26 },
  { nodeId: 'ali_node_sw_meat_2', name: 'Allianz-Herdenweide', resource: 'meat', tileX: 370, tileY: 990, ratePerMin: 30 },
  { nodeId: 'ali_node_sw_fur_2', name: 'Allianz-Nebelgrat', resource: 'fur', tileX: 430, tileY: 890, ratePerMin: 22 },
  // Nordwest-Quadrant
  { nodeId: 'ali_node_nw_wood_1', name: 'Allianz-Mammutwald Nord', resource: 'wood', tileX: 220, tileY: 310, ratePerMin: 32 },
  { nodeId: 'ali_node_nw_stone_1', name: 'Allianz-Schieferklippe', resource: 'stone', tileX: 310, tileY: 220, ratePerMin: 28 },
  { nodeId: 'ali_node_nw_meat_1', name: 'Allianz-Saurier-Senke', resource: 'meat', tileX: 390, tileY: 340, ratePerMin: 32 },
  { nodeId: 'ali_node_nw_fur_1', name: 'Allianz-Gletscherkamm', resource: 'fur', tileX: 170, tileY: 410, ratePerMin: 22 },
  // Nordost-Quadrant
  { nodeId: 'ali_node_ne_wood_1', name: 'Allianz-Farnwald Ost', resource: 'wood', tileX: 840, tileY: 260, ratePerMin: 32 },
  { nodeId: 'ali_node_ne_stone_1', name: 'Allianz-Granitspalte', resource: 'stone', tileX: 920, tileY: 340, ratePerMin: 28 },
  { nodeId: 'ali_node_ne_meat_1', name: 'Allianz-Steppental', resource: 'meat', tileX: 780, tileY: 190, ratePerMin: 32 },
  { nodeId: 'ali_node_ne_fur_1', name: 'Allianz-Frostpelz-Höhle', resource: 'fur', tileX: 1010, tileY: 290, ratePerMin: 22 },
  // Südost-Quadrant
  { nodeId: 'ali_node_se_wood_1', name: 'Allianz-Aschenhain', resource: 'wood', tileX: 840, tileY: 860, ratePerMin: 32 },
  { nodeId: 'ali_node_se_stone_1', name: 'Allianz-Vulkansteinbruch', resource: 'stone', tileX: 930, tileY: 790, ratePerMin: 28 },
  { nodeId: 'ali_node_se_meat_1', name: 'Allianz-Küstengrund', resource: 'meat', tileX: 780, tileY: 980, ratePerMin: 32 },
  { nodeId: 'ali_node_se_fur_1', name: 'Allianz-Säbelzahnpfad', resource: 'fur', tileX: 1020, tileY: 860, ratePerMin: 22 },
  // Äußerer Kaldera-Ring (besonders ergiebig!)
  { nodeId: 'ali_node_ring_stone', name: 'Kaldera-Basaltmine', resource: 'stone', tileX: 420, tileY: 560, ratePerMin: 38 },
  { nodeId: 'ali_node_ring_fur', name: 'Kaldera-Urzeit-Horst', resource: 'fur', tileX: 780, tileY: 640, ratePerMin: 30 },
  { nodeId: 'ali_node_ring_meat', name: 'Kaldera-Weidegrund', resource: 'meat', tileX: 600, tileY: 390, ratePerMin: 42 },
  { nodeId: 'ali_node_ring_wood', name: 'Kaldera-Glutwald', resource: 'wood', tileX: 600, tileY: 810, ratePerMin: 42 },
];

function findFreeTileNear(baseX: number, baseY: number): { tileX: number; tileY: number } {
  if (getStaticWorldTileState(baseX, baseY) === TILE_FREE) {
    return { tileX: baseX, tileY: baseY };
  }
  for (let r = 1; r <= 30; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const tx = baseX + dx;
        const ty = baseY + dy;
        if (getStaticWorldTileState(tx, ty) === TILE_FREE) {
          return { tileX: tx, tileY: ty };
        }
      }
    }
  }
  return { tileX: baseX, tileY: baseY };
}

function createInitialVolcanoState(nowMs: number): WorldVolcanoStateDTO {
  return {
    cycleNumber: 0,
    cycleIntervalMs: VOLCANO_CYCLE_INTERVAL_MS,
    battleDurationMs: VOLCANO_BATTLE_DURATION_MS,
    phase: 'peace',
    cycleStartedAt: nowMs,
    battleEndsAt: nowMs,
    nextBattleStartAt: nowMs + VOLCANO_CYCLE_INTERVAL_MS,
    holderUid: null,
    holderTribeName: null,
    holderSince: null,
    garrisonPower: currentGuardianPower('volcano'),
    garrisonHeroIds: [],
    garrisonHeroNames: ['Vulkan-Wächter'],
    garrisonTroops: { slinger: 0, clubman: 0, dinorider: 0 },
    reignCount: 0,
    recentBattles: [],
    updatedAt: nowMs,
  };
}

export class PersistentWorldStore {
  readonly settlements = new Map<string, WorldSettlementDTO>();
  readonly activeMarches = new Map<string, WorldMarchDTO>();
  readonly nodeOccupants = new Map<string, WorldNodeOccupantDTO>();
  readonly dynamicSpawns = new Map<string, WorldDynamicSpawnDTO>();
  /** Alle wilden Dinos der Welt: für alle Spieler dieselben, nur der Server verändert sie. */
  dinoWorld: DinoWorld = sanitizeDinoWorld(undefined, Date.now());
  bossWorld: BossWorld = sanitizeBossWorld(undefined, Date.now());
  /** Wo Dinos, Sammelstellen und Bosse neu erscheinen dürfen; der Server sperrt damit den Nebel. */
  spawnAllowed: SpawnAllowed = spawnAnywhere;
  nodeWorld: NodeWorld = sanitizeNodeWorld(undefined);
  /** Glutbrocken des laufenden Regens (src/server/fireRain.ts). */
  fireRain: FireRainState = sanitizeFireRain(undefined);
  nests: Nests = createNests();
  /** Freitagskampf um die Dino-Höhlen (src/server/caves.ts). */
  caves: CaveWorld = createCaves();
  readonly trades = new Map<string, WorldTradeDTO>();
  /** Gruppenangriffe (Aufgabe 12a), mit der Weltdatei gespeichert. */
  rallies = new Map<string, RallyDTO>();
  /** Handelsposten: Angebote aller Spieler, mit der Weltdatei gespeichert. */
  marketPosts: MarketPostDTO[] = [];
  /** Beitrittsanfragen an Allianzen (nicht in den Allianzdaten, denn die sehen alle Mitglieder). */
  joinRequests: JoinRequestState = emptyJoinRequests();
  /** Angelegte Zusatz-Charaktere je Konto (Charakter 2). Charakter 1 ist immer da. */
  characters: CharacterBook = new Map();
  /** Laufende Angriffe auf Siedlungen (docs/pvp.md). */
  pvpAttacks = new Map<string, PvpAttackDTO>();
  pvpScores: PvpScores = emptyPvpScores(Date.now());
  /** Von der Verwaltung geänderte Event-Termine. */
  eventPlan: EventPlan = emptyPlan();
  /** Von der Verwaltung zurückgesetzte Dörfer, siehe villageReset.ts. */
  resetMarks: ResetMarks = {};
  worldBoss: WorldBossStore = { attacks: {} };
  readonly chatHistory: WorldChatMessageDTO[] = [];
  readonly playerSaves = new Map<string, PersistedPlayerSave>();
  /** Wirtschaftsbuch pro Spieler (M2b): maßgeblicher Rohstoffbestand. */
  readonly economyLedgers = new Map<string, EconomyLedgerDTO>();
  readonly avatars = new Map<string, AvatarDTO>();
  readonly alliances = new Map<string, AllianceDTO>();
  readonly allianceChats = new Map<string, AllianceChatMessageDTO[]>();
  readonly allianceNodes = new Map<string, WorldAllianceNodeDTO>();
  volcanoState: WorldVolcanoStateDTO = createInitialVolcanoState(Date.now());
  /** Beginn für die Testschalter VOLCANO_BATTLE_MINUTES, FIRE_RAIN=now und CAVE_BATTLE=now. */
  private readonly testStartedAt = Date.now();

  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private dirty = false;
  private lastCapWarningMs = 0;
  private readonly persistence: WorldPersistence;

  constructor(persistence?: WorldPersistence) {
    this.persistence = persistence || createDefaultPersistence();
    this.loadFromDisk();
    this.ensureDefaultAllianceNodes(Date.now());
    this.recomputeAllianceNodeOwnership(Date.now());
    if (this.chatHistory.length === 0) {
      this.chatHistory.push({
        messageId: 'sys_welcome_1',
        uid: 'system_caldera',
        tribeName: 'Server Ereignisse',
        bonfireLevel: 25,
        text: 'Willkommen in der gemeinsamen Dinosaurierwelt! Alle globalen Ereignisse rund um Vulkan-Zyklen, Eroberungen und Allianzen erscheinen hier live.',
        channel: 'server_events',
        isSystem: true,
        eventCategory: 'world',
        createdAt: Date.now(),
      });
    }
  }

  private ensureDefaultAllianceNodes(nowMs: number): void {
    let added = false;
    for (const seed of ALLIANCE_NODE_SEEDS) {
      if (this.allianceNodes.has(seed.nodeId)) continue;
      const spot = findFreeTileNear(seed.tileX, seed.tileY);
      this.allianceNodes.set(seed.nodeId, {
        nodeId: seed.nodeId,
        name: seed.name,
        resource: seed.resource,
        tileX: spot.tileX,
        tileY: spot.tileY,
        ratePerMin: seed.ratePerMin,
        ownerAllianceId: null,
        ownerAllianceTag: null,
        ownerAllianceName: null,
        ownerEmblemColor: null,
        capturedByStructureId: null,
        totalHarvested: 0,
        lastHarvestAt: nowMs,
      });
      added = true;
    }
    if (added) {
      this.schedulePersist();
    }
  }

  private loadFromDisk(): void {
    // Wirft nur, wenn eine defekte Weltdatei nicht gesichert werden kann: dann startet der Server lieber nicht,
    // als später die Daten zu überschreiben.
    const loaded = this.persistence.load();
    if (!loaded) return;
    try {
      const parsed = JSON.parse(loaded.raw) as Partial<PersistedWorldSnapshot>;
      const isCurrentResetSnapshot = parsed.resetVersion === CLEAN_START_RESET_VERSION;
      const nowMs = Date.now();

      if (Array.isArray(parsed.settlements)) {
        for (const s of parsed.settlements) {
          if (s && typeof s.uid === 'string' && typeof s.tileX === 'number' && typeof s.tileY === 'number') {
            const isCleanSettlement =
              isCurrentResetSnapshot && s.resetVersion === CLEAN_START_RESET_VERSION;
            const normalizedSettlement: WorldSettlementDTO = isCleanSettlement
              ? s
              : {
                  ...s,
                  bonfireLevel: INITIAL_SETTLEMENT_BONFIRE_LEVEL,
                  power: INITIAL_SETTLEMENT_POWER,
                  resetVersion: CLEAN_START_RESET_VERSION,
                  updatedAt: nowMs,
                };
            this.settlements.set(s.uid, normalizedSettlement);
          }
        }
      }
      if (Array.isArray(parsed.chatHistory)) {
        for (const msg of parsed.chatHistory.slice(-100)) {
          if (msg && typeof msg.messageId === 'string' && typeof msg.text === 'string') {
            this.chatHistory.push(msg);
          }
        }
      }
      if (isCurrentResetSnapshot && parsed.playerSaves && typeof parsed.playerSaves === 'object') {
        for (const [uid, save] of Object.entries(parsed.playerSaves)) {
          if (
            save &&
            typeof save === 'object' &&
            save.state &&
            typeof save.state === 'object' &&
            (save.state as { resetVersion?: string }).resetVersion === CLEAN_START_RESET_VERSION
          ) {
            this.playerSaves.set(uid, save);
          }
        }
      }
      if (isCurrentResetSnapshot && parsed.economyLedgers && typeof parsed.economyLedgers === 'object') {
        for (const [uid, rawLedger] of Object.entries(parsed.economyLedgers)) {
          const ledger = sanitizeLedger(rawLedger);
          if (ledger) this.economyLedgers.set(uid, ledger);
        }
      }
      if (isCurrentResetSnapshot && parsed.avatars && typeof parsed.avatars === 'object') {
        for (const [uid, raw] of Object.entries(parsed.avatars)) {
          const avatar = sanitizeAvatar(raw);
          if (avatar) this.avatars.set(uid, avatar);
        }
      }
      if (Array.isArray(parsed.trades)) {
        for (const t of parsed.trades.slice(-200)) {
          if (t && typeof t.tradeId === 'string' && typeof t.fromUid === 'string' && typeof t.toUid === 'string') {
            this.trades.set(t.tradeId, t);
          }
        }
      }
      if (isCurrentResetSnapshot) this.dinoWorld = sanitizeDinoWorld(parsed.dinoWorld, Date.now());
      if (isCurrentResetSnapshot) this.nodeWorld = sanitizeNodeWorld(parsed.nodeWorld);
      if (isCurrentResetSnapshot) this.fireRain = sanitizeFireRain(parsed.fireRain);
      if (isCurrentResetSnapshot) this.bossWorld = sanitizeBossWorld(parsed.bossWorld, Date.now());
      if (isCurrentResetSnapshot) this.nests = createNests(parsed.nests);
      if (isCurrentResetSnapshot) this.caves = createCaves(parsed.caves);
      if (isCurrentResetSnapshot) this.rallies = loadRallies(parsed.rallies);
      if (isCurrentResetSnapshot) this.marketPosts = loadMarketPosts(parsed.marketPosts);
      if (isCurrentResetSnapshot) this.joinRequests = loadJoinRequests(parsed.joinRequests);
      if (isCurrentResetSnapshot) this.characters = loadCharacterBook(parsed.characters);
      if (isCurrentResetSnapshot) this.pvpAttacks = loadPvpAttacks(parsed.pvpAttacks);
      if (isCurrentResetSnapshot) this.eventPlan = sanitizeEventPlan(parsed.eventPlan);
      if (isCurrentResetSnapshot) this.resetMarks = loadResetMarks(parsed.resetMarks);
      if (isCurrentResetSnapshot) this.pvpScores = loadPvpScores(parsed.pvpScores, Date.now());
      if (isCurrentResetSnapshot) this.worldBoss = loadWorldBoss(parsed.worldBoss);
      if (Array.isArray(parsed.dynamicSpawns)) {
        for (const sp of parsed.dynamicSpawns.slice(-200)) {
          if (sp && sp.kind !== 'dino' && sp.kind !== 'node' && typeof sp.key === 'string' && typeof sp.id === 'string' && typeof sp.xPct === 'number') {
            this.dynamicSpawns.set(sp.key, sp);
          }
        }
      }
      if (
        isCurrentResetSnapshot &&
        parsed.volcanoState &&
        typeof parsed.volcanoState === 'object' &&
        typeof parsed.volcanoState.cycleNumber === 'number'
      ) {
        const vs = parsed.volcanoState;
        this.volcanoState = {
          ...createInitialVolcanoState(nowMs),
          ...vs,
          garrisonHeroIds: Array.isArray(vs.garrisonHeroIds) ? vs.garrisonHeroIds.slice(0, 3) : [],
          cycleIntervalMs: VOLCANO_CYCLE_INTERVAL_MS,
          battleDurationMs: VOLCANO_BATTLE_DURATION_MS,
          recentBattles: Array.isArray(vs.recentBattles) ? vs.recentBattles.slice(0, 24) : [],
        };
        // Ohne Herrscher gilt die heutige Stärke der Wächter, in alten Spielständen stehen dort 380
        if (!vs.holderUid) {
          const { garrisonPower, garrisonTroops } = createInitialVolcanoState(nowMs);
          Object.assign(this.volcanoState, { garrisonPower, garrisonTroops });
        }
      } else {
        this.volcanoState = createInitialVolcanoState(nowMs);
      }
      if (Array.isArray(parsed.alliances)) {
        for (const a of parsed.alliances) {
          if (a && typeof a.allianceId === 'string' && typeof a.name === 'string' && Array.isArray(a.members)) {
            if (!isCurrentResetSnapshot) {
              for (const m of a.members) {
                if (m && typeof m === 'object') {
                  m.bonfireLevel = INITIAL_SETTLEMENT_BONFIRE_LEVEL;
                  m.power = INITIAL_SETTLEMENT_POWER;
                }
              }
            }
            this.alliances.set(a.allianceId, this.normalizeAlliance(a));
          }
        }
      }
      if (!isCurrentResetSnapshot) {
        this.schedulePersist();
      }
      if (parsed.allianceChats && typeof parsed.allianceChats === 'object') {
        for (const [aid, list] of Object.entries(parsed.allianceChats)) {
          if (this.alliances.has(aid) && Array.isArray(list)) {
            this.allianceChats.set(
              aid,
              list
                .filter((m) => m && typeof m.messageId === 'string' && typeof m.text === 'string')
                .slice(-100)
            );
          }
        }
      }
      if (Array.isArray(parsed.allianceNodes)) {
        const nowMs = Date.now();
        for (const n of parsed.allianceNodes) {
          if (
            n &&
            typeof n.nodeId === 'string' &&
            typeof n.tileX === 'number' &&
            typeof n.tileY === 'number' &&
            (n.resource === 'meat' || n.resource === 'wood' || n.resource === 'stone' || n.resource === 'fur')
          ) {
            this.allianceNodes.set(n.nodeId, {
              nodeId: n.nodeId,
              name: typeof n.name === 'string' ? n.name : 'Allianz-Sammelstelle',
              resource: n.resource,
              tileX: Math.floor(n.tileX),
              tileY: Math.floor(n.tileY),
              ratePerMin: Math.max(5, Math.floor(Number(n.ratePerMin || 24))),
              ownerAllianceId: typeof n.ownerAllianceId === 'string' ? n.ownerAllianceId : null,
              ownerAllianceTag: typeof n.ownerAllianceTag === 'string' ? n.ownerAllianceTag : null,
              ownerAllianceName: typeof n.ownerAllianceName === 'string' ? n.ownerAllianceName : null,
              ownerEmblemColor: typeof n.ownerEmblemColor === 'string' ? n.ownerEmblemColor : null,
              capturedByStructureId: typeof n.capturedByStructureId === 'string' ? n.capturedByStructureId : null,
              totalHarvested: Math.max(0, Math.floor(Number(n.totalHarvested || 0))),
              lastHarvestAt: typeof n.lastHarvestAt === 'number' ? n.lastHarvestAt : nowMs,
            });
          }
        }
      }
      // Wurde aus einem Backup geladen, die Hauptdatei daraus neu schreiben.
      if (loaded.source === 'backup') this.schedulePersist();
    } catch (err) {
      console.error('[WorldStore] Laden fehlgeschlagen, starte mit leerem Weltstand:', err);
      // Den gelesenen Stand sofort sichern, bevor er beim nächsten Speichern überschrieben wird.
      this.persistence.snapshotNow();
    }
  }

  /** Die Welt wurde zurückgesetzt, dieser Prozess hält nur noch den alten Stand. */
  private closed = false;

  schedulePersist(): void {
    this.dirty = true;
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushSync();
    }, 800);
  }

  flushSync(): void {
    if (!this.dirty || this.closed) return;
    this.dirty = false;
    try {
      const payload = this.buildSnapshot();
      if (this.persistence.saveSnapshot) this.persistence.saveSnapshot(payload as unknown as Record<string, unknown>);
      else this.persistence.save(JSON.stringify(payload));
    } catch (err) {
      console.error('[WorldStore] Speichern fehlgeschlagen:', err);
    }
  }

  /**
   * Ersetzt den gespeicherten Weltstand durch eine leere Welt, die jetzt beginnt. Danach speichert dieser Prozess nichts mehr und muss
   * neu starten. Es bleiben nur der Platz für Charakter 2 und die Kennungen, mit denen alte Spielstände abgewiesen werden.
   */
  writeFreshWorld(nowMs: number): void {
    const fresh: PersistedWorldSnapshot = {
      version: 4,
      resetVersion: CLEAN_START_RESET_VERSION,
      savedAt: nowMs,
      settlements: [],
      chatHistory: [],
      playerSaves: {},
      bossWorld: { startedAt: nowMs, bosses: {} },
      characters: serializeCharacterBook(this.characters),
    };
    this.replaceWorld(fresh);
  }

  /**
   * Ersetzt den gespeicherten Weltstand durch eine Sicherung. Jedes Dorf bekommt eine neue Kennung: Sonst meldet ein Gerät, auf dem
   * inzwischen ein neues Dorf läuft, dessen Zahlen, und der Server bucht den Unterschied als Ausgabe ab.
   */
  writeRestoredWorld(raw: string): void {
    const snapshot = JSON.parse(raw) as PersistedWorldSnapshot;
    if (snapshot.resetVersion !== CLEAN_START_RESET_VERSION || !Array.isArray(snapshot.settlements)) throw new Error('Backup does not fit this game version.');
    this.replaceWorld(snapshot);
  }

  private replaceWorld(next: PersistedWorldSnapshot): void {
    const mark = newResetMark();
    const resetMarks = { ...loadResetMarks(next.resetMarks), ...this.resetMarks };
    const known = [
      this.settlements.keys(), this.playerSaves.keys(), this.economyLedgers.keys(), Object.keys(resetMarks),
      next.settlements.map((s) => s.uid), Object.keys(next.playerSaves ?? {}), Object.keys(next.economyLedgers ?? {}),
    ];
    for (const uids of known) for (const uid of uids) resetMarks[uid] = mark;
    const world = { ...next, resetMarks };
    if (this.persistence.saveSnapshot) this.persistence.saveSnapshot(world as unknown as Record<string, unknown>);
    else this.persistence.save(JSON.stringify(world));
    this.closed = true;
  }

  /** Der ganze Weltstand, wie er gespeichert wird. */
  snapshotText(): string {
    return JSON.stringify(this.buildSnapshot());
  }

  private buildSnapshot(): PersistedWorldSnapshot {
    const savesObj: Record<string, PersistedPlayerSave> = {};
    // Nur der Datei-Speicher (Notausstieg) braucht Obergrenzen. Der Datenbank-Speicher (saveSnapshot) hat keine.
    const capped = !this.persistence.saveSnapshot;
    // Begrenze gespeicherte Spielerstände auf die aktivsten Einträge (Grenze sichtbar melden)
    const allSaves = Array.from(this.playerSaves.entries());
    const sortedSaves = capped
      ? allSaves.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0)).slice(0, MAX_PERSISTED_PLAYER_SAVES)
      : allSaves;
    const droppedSaves = this.playerSaves.size - sortedSaves.length;
    if (droppedSaves > 0 && Date.now() - this.lastCapWarningMs > CAP_WARNING_INTERVAL_MS) {
      this.lastCapWarningMs = Date.now();
      console.warn(
        `[WorldStore] ACHTUNG: ${droppedSaves} Spielerstände werden NICHT gespeichert (Grenze ${MAX_PERSISTED_PLAYER_SAVES}). ` +
          'Sie gehen beim nächsten Neustart verloren. Vor dem Live-Betrieb muss der Speicher auf eine Datenbank umgestellt werden.'
      );
    }
    for (const [uid, save] of sortedSaves) {
      savesObj[uid] = save;
    }

    const recentTrades = Array.from(this.trades.values())
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 200);

    const allianceChatsObj: Record<string, AllianceChatMessageDTO[]> = {};
    for (const [aid, list] of this.allianceChats.entries()) {
      if (this.alliances.has(aid)) {
        allianceChatsObj[aid] = list.slice(-100);
      }
    }

    const ledgersObj: Record<string, EconomyLedgerDTO> = {};
    const allLedgers = Array.from(this.economyLedgers.entries());
    const sortedLedgers = capped
      ? allLedgers.sort((a, b) => (b[1].atMs || 0) - (a[1].atMs || 0)).slice(0, MAX_PERSISTED_ECONOMY_LEDGERS)
      : allLedgers;
    for (const [uid, ledger] of sortedLedgers) ledgersObj[uid] = ledger;
    if (this.economyLedgers.size > sortedLedgers.length && Date.now() - this.lastCapWarningMs > CAP_WARNING_INTERVAL_MS) {
      this.lastCapWarningMs = Date.now();
      console.warn(
        `[WorldStore] ACHTUNG: ${this.economyLedgers.size - sortedLedgers.length} Wirtschaftsbücher werden NICHT gespeichert (Grenze ${MAX_PERSISTED_ECONOMY_LEDGERS}).`
      );
    }

    return {
      version: 4,
      resetVersion: CLEAN_START_RESET_VERSION,
      savedAt: Date.now(),
      settlements: Array.from(this.settlements.values()),
      chatHistory: this.chatHistory.slice(-100),
      playerSaves: savesObj,
      trades: recentTrades,
      dynamicSpawns: Array.from(this.dynamicSpawns.values()),
      dinoWorld: this.dinoWorld as unknown as Record<string, unknown>,
      nodeWorld: this.nodeWorld as unknown as Record<string, unknown>,
      fireRain: this.fireRain,
      bossWorld: this.bossWorld,
      nests: this.nests,
      caves: this.caves,
      rallies: Array.from(this.rallies.values()),
      marketPosts: this.marketPosts,
      joinRequests: this.joinRequests,
      characters: serializeCharacterBook(this.characters),
      pvpAttacks: Array.from(this.pvpAttacks.values()),
      pvpScores: this.pvpScores,
      eventPlan: this.eventPlan,
      resetMarks: this.resetMarks,
      worldBoss: this.worldBoss,
      volcanoState: this.volcanoState,
      alliances: Array.from(this.alliances.values()),
      allianceChats: allianceChatsObj,
      allianceNodes: Array.from(this.allianceNodes.values()),
      economyLedgers: ledgersObj,
      avatars: Object.fromEntries(this.avatars),
    };
  }

  /** Gibt die gespeicherte Fassung zurück: Nur dort steht der wirksame Feuerring, auch wenn er erloschen ist (0). */
  upsertSettlement(dto: WorldSettlementDTO): WorldSettlementDTO {
    const worn = wornSkins(this.economyLedgers.get(dto.uid)?.roulette);
    const stored: WorldSettlementDTO = {
      ...dto,
      resetVersion: dto.resetVersion || CLEAN_START_RESET_VERSION,
      shieldUntil: effectiveShieldUntil(this.economyLedgers.get(dto.uid)?.shieldUntil, dto),
      skin: worn.skin,
      marchSkin: worn.marchSkin,
    };
    this.settlements.set(dto.uid, stored);
    this.schedulePersist();
    return stored;
  }

  upsertMarch(dto: WorldMarchDTO): void {
    if (dto.status === 'completed') {
      this.activeMarches.delete(dto.marchId);
    } else {
      this.activeMarches.set(dto.marchId, dto);
    }
  }

  pruneExpiredMarches(nowMs: number): void {
    for (const [id, m] of this.activeMarches.entries()) {
      if (m.status === 'completed' || m.endsAt + 12000 < nowMs) {
        this.activeMarches.delete(id);
      }
    }
    for (const [nodeId, occ] of this.nodeOccupants.entries()) {
      if (occ.endsAt + 10000 < nowMs) {
        this.nodeOccupants.delete(nodeId);
      }
    }
  }

  /** Bosse nach Serveralter anlegen und fällige neu setzen. true = etwas hat sich geändert. */
  updateBossWorld(nowMs: number, unlockAll: boolean, rand: () => number = Math.random): boolean {
    const settlements = Array.from(this.settlements.values()).map((s) => ({ tileX: Number(s.tileX) || 0, tileY: Number(s.tileY) || 0 }));
    const exclusions = buildExclusions(this.dinoWorld, '', settlements, [...Object.values(this.nodeWorld), ...this.fireRain.chunks]);
    const settled = settleBosses(this.bossWorld, nowMs, exclusions, rand, this.spawnAllowed);
    const added = ensureBosses(this.bossWorld, nowMs, unlockAll, exclusions, rand, this.spawnAllowed);
    if (settled || added) this.schedulePersist();
    return settled || added;
  }

  /**
   * Die Welt wächst mit den aktiven Spielern (src/shared/worldDensity.ts): fehlende Dinos und Sammelstellen werden im
   * Startgebiet ergänzt, nie entfernt. Schalter WORLD_GROWTH=false schaltet das ab. Gibt die neuen Dinge zurück.
   */
  growWorld(nowMs: number, rand: () => number = Math.random): { dinos: WorldDinoDTO[]; nodes: WorldNodeDTO[] } {
    const none = { dinos: [] as WorldDinoDTO[], nodes: [] as WorldNodeDTO[] };
    if (process.env.WORLD_GROWTH === 'false') return none;
    const miss = missingCounts(Object.keys(this.dinoWorld).length, Object.keys(this.nodeWorld).length, this.activePlayers(nowMs));
    if (miss.dinos <= 0 && miss.nodes <= 0) return none;
    const settlements = Array.from(this.settlements.values()).map((s) => ({ tileX: Number(s.tileX) || 0, tileY: Number(s.tileY) || 0 }));
    const startOnly = (gx: number, gy: number) => this.spawnAllowed(gx, gy) && zoneAt(gx, gy) === 'start';
    const others = [...Object.values(this.bossWorld.bosses), ...this.fireRain.chunks];
    const dinos = growDinoWorld(this.dinoWorld, miss.dinos, nowMs, settlements, rand, [...Object.values(this.nodeWorld), ...others], startOnly);
    const nodes = growNodeWorld(this.nodeWorld, miss.nodes, nowMs, settlements, rand, [...Object.values(this.dinoWorld), ...others], startOnly);
    if (dinos.length > 0 || nodes.length > 0) this.schedulePersist();
    return { dinos, nodes };
  }

  /** Angekommene Jagden abschließen (Sieg = Dino neu setzen). Gibt die geänderten Dinos zurück. */
  settleDinoWorld(nowMs: number, rand: () => number = Math.random): WorldDinoDTO[] {
    const settlements = Array.from(this.settlements.values()).map((s) => ({ tileX: Number(s.tileX) || 0, tileY: Number(s.tileY) || 0 }));
    const others = [...Object.values(this.nodeWorld), ...Object.values(this.bossWorld.bosses), ...this.fireRain.chunks];
    const changed = settleDinos(this.dinoWorld, nowMs, settlements, rand, others, this.spawnAllowed);
    if (changed.length > 0) this.schedulePersist();
    return changed;
  }

  saveRally(rally: RallyDTO): void {
    putRally(this.rallies, this.bookRallyEp(rally));
    this.schedulePersist();
  }

  /**
   * Schreibt der Allianz einmalig EP für einen Rallye-Sieg gut (Boss oder Vulkan/Nest, nicht für die Dino-Höhlen).
   * Das Gespeicherte entscheidet, ob schon gebucht wurde, damit ein späteres Speichern denselben Sieg nicht doppelt zählt.
   */
  private bookRallyEp(rally: RallyDTO): RallyDTO {
    const stored = this.rallies.get(rally.rallyId);
    if (stored?.epBooked && !rally.epBooked) rally = { ...rally, epBooked: true };
    const r = rally.battleResult;
    if (rally.epBooked || rally.status !== 'resolved' || !r?.victory || r.missed || r.cancelled || r.reinforced || isCaveId(rally.target?.targetId)) return rally;
    const type = rally.target?.type;
    const source: AllianceEpSource | null = type === 'dino_boss' || type === 'titan' ? 'boss' : type === 'volcano' || type === 'nest' ? 'volcano' : null;
    const alliance = source ? this.alliances.get(rally.allianceId) : undefined;
    if (!source || !alliance) return rally;
    this.upsertAlliance({ ...alliance, ep: addAllianceEp(alliance.ep, epForEvent(source, 1)) });
    return { ...rally, epBooked: true };
  }

  /** Ankünfte an Sammelstellen auswerten und leere Stellen neu setzen. Gibt die geänderten Stellen zurück, `onFight` meldet jeden Kampf. */
  settleNodeWorld(nowMs: number, rand: () => number = Math.random, onFight?: (fight: NodeFight) => void): WorldNodeDTO[] {
    const settlements = Array.from(this.settlements.values()).map((s) => ({ tileX: Number(s.tileX) || 0, tileY: Number(s.tileY) || 0 }));
    const changed = resolveNodeArrivals(this.nodeWorld, nowMs, settlements, rand, {
      get: (uid) => this.getEconomyLedger(uid),
      put: (uid, ledger) => this.setEconomyLedger(uid, ledger),
    }, [...Object.values(this.dinoWorld), ...this.fireRain.chunks], this.spawnAllowed, onFight);
    if (changed.length > 0) this.schedulePersist();
    return changed;
  }

  /** Woran sich die Zeitpläne der Events ausrichten. */
  eventClock(): EventClock {
    return { serverStartedAt: this.bossWorld.startedAt, testPhase: testPhaseFrom(process.env.WORLD_PHASE, process.env.NODE_ENV === 'production') };
  }

  /** Ein Schalter in der Umgebung geht vor: Dann lässt sich das Event nicht über die Verwaltung ändern. */
  eventState(kind: PanelEventKind): PanelEvent['state'] {
    const env = process.env;
    const prod = env.NODE_ENV === 'production';
    if (kind === 'fire_rain') return env.FIRE_RAIN === 'off' ? 'off' : !prod && env.FIRE_RAIN === 'now' ? 'test' : 'on';
    if (kind === 'worldboss') return env.WORLD_BOSS === 'off' || env.ECONOMY_AUTHORITY === 'false' ? 'off' : !prod && /^now(:\d+)?$/.test(env.WORLD_BOSS ?? '') ? 'test' : 'on';
    if (kind === 'volcano') return Number(env.VOLCANO_BATTLE_MINUTES) > 0 || env.VOLCANO_BATTLE_NOW === 'true' ? 'test' : 'on';
    const { enabled, testFight } = caveSwitches(env);
    return !enabled ? 'off' : testFight ? 'test' : 'on';
  }

  /** Ändert einen Termin. Endet ein laufendes Event, bekommt auch sein Stand das neue Ende, abgerechnet wird danach wie sonst. */
  changeEvent(kind: PanelEventKind, body: Record<string, unknown>, nowMs: number): { ok: true } | { ok: false; code: string } {
    if (this.eventState(kind) !== 'on') return { ok: false, code: 'event_off' };
    const result = changeEvent(this.eventPlan, kind, body, this.eventClock(), nowMs);
    if (!result.ok) return result;
    this.eventPlan = result.plan;
    if (result.ended && kind === 'volcano' && this.volcanoState.phase === 'battle') this.volcanoState.battleEndsAt = nowMs;
    if (result.ended && kind === 'worldboss' && this.worldBoss.state && !this.worldBoss.state.settled) this.worldBoss.state.endsAt = nowMs;
    if (result.ended && kind === 'caves' && this.caves.fighting) {
      this.caves.endsAt = nowMs;
      for (const c of Object.values(this.caves.caves)) c.battleEndsAt = nowMs;
    }
    this.schedulePersist();
    return { ok: true };
  }

  /**
   * Zeitplan des Glutregens. Schalter: FIRE_RAIN=off schaltet ihn ab (null), FIRE_RAIN=now lässt es zum Testen ab dem
   * Serverstart ohne Pause regnen (im Livebetrieb ohne Wirkung).
   */
  fireRainWindow(nowMs: number): FireRainWindow | null {
    if (process.env.FIRE_RAIN === 'off') return null;
    const testing = process.env.FIRE_RAIN === 'now' && process.env.NODE_ENV !== 'production';
    return testing ? testFireRainWindow(this.testStartedAt, nowMs) : plannedFireRain(this.eventPlan, this.eventClock(), nowMs);
  }

  /** Lässt zum Beginn eines Glutregens Brocken fallen und räumt abgelaufene weg. true = gerade hat ein neuer Regen begonnen. */
  settleFireRainWorld(nowMs: number, rand: () => number = Math.random): boolean {
    const { started, changed } = settleFireRain(this.fireRain, this.fireRainWindow(nowMs), nowMs, (startsAt) => {
      const sites = [
        ...this.settlements.values(),
        ...Array.from(this.alliances.values()).flatMap((a) => [a.hq, a.hq2, a.nest, ...(a.totems ?? [])].flatMap((x) => (x ? [x] : []))),
        ...this.allianceNodes.values(),
      ].map((s) => ({ tileX: Number(s.tileX) || 0, tileY: Number(s.tileY) || 0 }));
      const others = [...Object.values(this.dinoWorld), ...Object.values(this.bossWorld.bosses), ...this.fireRain.chunks];
      const obstacles = buildNodeExclusions(this.nodeWorld, '', sites, others);
      return placeFireChunks(startsAt, fireChunkCount(this.activePlayers(nowMs)), obstacles, rand, this.spawnAllowed);
    });
    if (changed) this.schedulePersist();
    return started;
  }

  /** Laufender oder nächster Kampf um die Dino-Höhlen; null = abgeschaltet oder keiner in Sicht. */
  caveWindow(nowMs: number): CaveWindow | null {
    const { enabled, testFight } = caveSwitches(process.env);
    if (!enabled) return null;
    return (testFight && testCaveWindow(this.testStartedAt, nowMs)) || plannedCaves(this.eventPlan, this.eventClock(), nowMs);
  }

  /** Wer nicht mehr in der Allianz ist, verlässt die Besatzung; danach Auswertung, Ankündigung und Beginn. */
  settleCaveWorld(nowMs: number): { changed: boolean; events: CaveEvent[] } {
    const { enabled, easy } = caveSwitches(process.env);
    let changed: boolean;
    let events: CaveEvent[] = [];
    if (enabled) {
      const left = evictFromCaves(this.caves, (uid, allianceId) => this.getAllianceByUid(uid)?.allianceId !== allianceId, nowMs);
      events = settleCaves(this.caves, this.caveWindow(nowMs), nowMs, caveGuardianPower(easy), (id) => this.alliances.get(id));
      changed = left || events.length > 0;
    } else {
      changed = stopCaves(this.caves, nowMs);
    }
    if (changed) this.schedulePersist();
    return { changed, events };
  }

  /** Stand der Höhlen für alle Spieler; null = abgeschaltet. */
  cavesDTO(nowMs: number): CavesDTO | null {
    const { enabled, easy } = caveSwitches(process.env);
    if (!enabled) return null;
    return { ...cavesView(this.caves, this.caveWindow(nowMs), nowMs, (id) => this.alliances.get(id)), ...(easy ? { easy } : {}) };
  }

  /** Spieler, die in den letzten 7 Tagen da waren. Testbots speichern keinen Spielstand und zählen deshalb nicht mit. */
  private activePlayers(nowMs: number): number {
    return countActivePlayers(Array.from(this.playerSaves.values(), (s) => s.updatedAt), nowMs);
  }

  upsertDynamicSpawn(dto: WorldDynamicSpawnDTO): void {
    this.dynamicSpawns.set(dto.key, dto);
    this.schedulePersist();
  }

  /**
   * Synchronisiert den server-autoritativen 4-Wochen-Zyklus der zentralen Vulkan-Zitadelle.
   * Zeitplan in shared/volcanoSchedule.ts; außerhalb der Schlacht schützt der Kaldera-Schild.
   */
  syncVolcanoCycle(nowMs: number): {
    state: WorldVolcanoStateDTO;
    changed: boolean;
    announcement?: string;
  } {
    const v = this.volcanoState;
    let changed = false;
    let announcement: string | undefined;

    // Testschalter wie BOSS_UNLOCK_ALL: Vulkan sofort offen; VOLCANO_BATTLE_MINUTES = kurze Schlacht mit Ende
    const testMinutes = Number(process.env.VOLCANO_BATTLE_MINUTES) || 0;
    const openNow = process.env.VOLCANO_BATTLE_NOW === 'true';
    const w = testMinutes > 0
      ? testVolcanoWindow(this.testStartedAt, testMinutes, nowMs)
      : openNow
      ? { cycleNumber: 1, phase: 'battle' as const, cycleStartedAt: nowMs, battleEndsAt: nowMs + VOLCANO_BATTLE_DURATION_MS, nextBattleStartAt: nowMs + VOLCANO_CYCLE_INTERVAL_MS }
      : plannedVolcano(this.eventPlan, this.eventClock(), nowMs);
    const opened = w.phase === 'battle' && (v.phase !== 'battle' || v.cycleNumber !== w.cycleNumber || (testMinutes > 0 && v.cycleStartedAt !== w.cycleStartedAt));
    const closed = w.phase === 'peace' && v.phase === 'battle' && w.cycleNumber > 0;
    const testRunning = openNow && testMinutes <= 0 && v.phase === 'battle' && nowMs < v.battleEndsAt;

    creditHold(v, nowMs);
    if (!testRunning && (opened || v.phase !== w.phase || v.cycleNumber !== w.cycleNumber || v.nextBattleStartAt !== w.nextBattleStartAt)) {
      const winner = closed ? volcanoWinner(v) : null;
      Object.assign(v, w, { updatedAt: nowMs });
      changed = true;
      if (closed || opened) resetNests(this.nests, nowMs);
      if (closed) {
        // Feuerfürst krönen, Truppen gehen heim
        const winnerAlliance = winner?.key.startsWith('a:') ? this.alliances.get(winner.key.slice(2)) ?? null : null;
        crownWinner(v, winner, winnerAlliance);
        v.winnerSide = winner?.key ?? null;
        v.winnerName = winner?.name ?? null;
        if (v.lordUid) v.reignCount = (v.reignCount || 0) + 1;
        announcement = winner
          ? `🌋 Die Vulkanschlacht (Zyklus #${v.cycleNumber}) ist beendet! „${winner.name}“ hielt den Vulkan am längsten (${Math.round(winner.ms / 60_000)} Minuten) und gewinnt!`
          : `🌋 Die Vulkanschlacht (Zyklus #${v.cycleNumber}) ist beendet. Die Vulkan-Wächter halten die Zitadelle bis zur nächsten Schlacht.`;
      } else if (opened) {
        v.holds = {};
        v.holderSide = null;
        v.winnerSide = null;
        v.winnerName = null;
        // Neue Schlacht: die Wächter halten den Vulkan, alte Boni enden
        const guard = createInitialVolcanoState(nowMs);
        Object.assign(v, {
          holderUid: null, holderTribeName: null, holderSince: null, contributions: [], peakBuffs: {}, lordBuffs: null, lordAllianceId: null,
          garrisonPower: guard.garrisonPower, garrisonHeroIds: [], garrisonHeroNames: guard.garrisonHeroNames, garrisonTroops: guard.garrisonTroops,
        });
        announcement = `🌋 ALARM IN DER KALDERA! Der 4-Wochen-Schild der Vulkan-Zitadelle (Zyklus #${v.cycleNumber}) ist gefallen — alle Stämme können jetzt um die Herrschaft kämpfen!`;
      }
    }

    this.enrichVolcanoState(v);

    if (changed) {
      this.schedulePersist();
    }
    return { state: v, changed, announcement };
  }

  enrichVolcanoState(v: WorldVolcanoStateDTO): WorldVolcanoStateDTO {
    const holderAlliance = v.holderUid ? this.getAllianceByUid(v.holderUid) : null;
    v.holderAllianceId = holderAlliance ? holderAlliance.allianceId : null;
    v.holderAllianceTag = holderAlliance ? holderAlliance.tag : null;
    v.holderAllianceName = holderAlliance ? holderAlliance.name : null;
    v.activeBuffs = computeVolcanoAllianceBuffs(v, holderAlliance);
    // Nach der Schlacht gelten die gemerkten Boni der Siegerseite
    if (v.phase !== 'battle' && v.lordBuffs) {
      const winners = v.lordAllianceId ? this.alliances.get(v.lordAllianceId) : null;
      v.holderAllianceId = winners?.allianceId ?? null;
      v.holderAllianceTag = winners?.tag ?? null;
      v.holderAllianceName = winners?.name ?? null;
      v.activeBuffs = { ...v.lordBuffs, holderAllianceId: v.holderAllianceId, holderAllianceTag: v.holderAllianceTag, holderAllianceName: v.holderAllianceName, holderTribeName: v.holderTribeName, expiresAt: v.nextBattleStartAt };
    }
    return v;
  }

  saveNests(): void {
    this.schedulePersist();
  }

  setVolcanoState(next: WorldVolcanoStateDTO): void {
    this.enrichVolcanoState(next);
    this.volcanoState = next;
    this.schedulePersist();
  }

  upsertTrade(dto: WorldTradeDTO): void {
    this.trades.set(dto.tradeId, dto);
    if (this.trades.size > 240) {
      const oldest = Array.from(this.trades.values())
        .sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0))
        .slice(0, this.trades.size - 200);
      for (const old of oldest) {
        this.trades.delete(old.tradeId);
      }
    }
    this.schedulePersist();
  }

  getRecentTrades(): WorldTradeDTO[] {
    return Array.from(this.trades.values())
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 120);
  }

  appendChat(msg: WorldChatMessageDTO): boolean {
    if (this.chatHistory.some((m) => m.messageId === msg.messageId)) {
      return false;
    }
    this.chatHistory.push(msg);
    if (this.chatHistory.length > 140) {
      this.chatHistory.shift();
    }
    this.schedulePersist();
    return true;
  }

  getPlayerSave(uid: string): PersistedPlayerSave | null {
    const save = this.playerSaves.get(uid);
    if (!save) return null;
    const resetVer = (save.state as { resetVersion?: string } | undefined)?.resetVersion;
    if (resetVer !== CLEAN_START_RESET_VERSION) {
      this.playerSaves.delete(uid);
      this.schedulePersist();
      return null;
    }
    return save;
  }

  getPlayerEconomy(uid: string): EconomyStateDTO {
    const save = this.playerSaves.get(uid);
    if (!save?.economy) return createEmptyEconomyState(Date.now());
    return save.economy;
  }

  getAvatar(uid: string): AvatarDTO | undefined {
    return this.avatars.get(uid);
  }

  setAvatar(uid: string, avatar: AvatarDTO | null): void {
    if (avatar) this.avatars.set(uid, avatar);
    else this.avatars.delete(uid);
    this.schedulePersist();
  }

  getEconomyLedger(uid: string): EconomyLedgerDTO | undefined {
    const ledger = this.economyLedgers.get(uid);
    if (ledger) ledger.fireLordSkin = isFireLordSkinActive(this.volcanoState, uid) || undefined;
    return ledger;
  }

  setEconomyLedger(uid: string, ledger: EconomyLedgerDTO): void {
    this.economyLedgers.set(uid, ledger);
    this.schedulePersist();
  }

  upsertPlayerSave(save: PersistedPlayerSave): boolean {
    const resetVer = (save.state as { resetVersion?: string } | undefined)?.resetVersion;
    if (resetVer !== CLEAN_START_RESET_VERSION) {
      return false;
    }
    this.playerSaves.set(save.uid, save);
    this.schedulePersist();
    return true;
  }

  /** Trupps und Schaden eines gelöschten Spielers am Weltboss entfernen. */
  private dropFromWorldBoss(uids: ReadonlySet<string>): void {
    for (const [id, a] of Object.entries(this.worldBoss.attacks)) if (uids.has(a.uid)) delete this.worldBoss.attacks[id];
    for (const uid of uids) delete this.worldBoss.state?.fighters[uid];
  }

  /**
   * Setzt den serverseitigen Welt-, Siedlungs- und Spielstand eines Spielers sauber
   * auf INITIAL_GAME_STATE zurück (Level 1, Anfangskampfkraft, keine alten Märsche/Garnisonen).
   */
  resetPlayerWorldState(
    uid: string,
    opts?: { tribeName?: string; tileX?: number; tileY?: number }
  ): {
    settlement: WorldSettlementDTO | null;
    volcanoChanged: boolean;
    releasedNodeIds: string[];
    completedMarchIds: string[];
    affectedAlliance: AllianceDTO | null;
  } {
    const nowMs = Date.now();
    this.playerSaves.delete(uid);
    this.economyLedgers.delete(uid);
    this.avatars.delete(uid);
    delete this.pvpScores.scores[uid];
    this.dropFromWorldBoss(new Set([uid]));
    for (const [id, a] of this.pvpAttacks) if (a.attackerUid === uid) this.pvpAttacks.delete(id);

    const completedMarchIds: string[] = [];
    for (const [marchId, march] of this.activeMarches.entries()) {
      if (march.uid === uid) {
        this.activeMarches.delete(marchId);
        completedMarchIds.push(marchId);
      }
    }

    const releasedNodeIds: string[] = [];
    for (const [nodeId, occ] of this.nodeOccupants.entries()) {
      if (occ.uid === uid) {
        this.nodeOccupants.delete(nodeId);
        releasedNodeIds.push(nodeId);
      }
    }

    for (const n of Object.values(this.nests)) {
      if (n.holderUid === uid) n.holderUid = null;
      n.contributions = n.contributions.filter((c) => c.uid !== uid);
    }
    evictFromCaves(this.caves, (u) => u === uid, nowMs);

    let volcanoChanged = false;
    if (this.volcanoState.holderUid === uid) {
      this.volcanoState = createInitialVolcanoState(nowMs);
      volcanoChanged = true;
    } else if (this.volcanoState.contributions?.some((c) => c.uid === uid)) {
      this.volcanoState.contributions = this.volcanoState.contributions.filter((c) => c.uid !== uid);
      volcanoChanged = true;
    }

    const existingSettlement = this.settlements.get(uid);
    const tileX = opts?.tileX ?? existingSettlement?.tileX ?? INITIAL_SETTLEMENT_TILE_X;
    const tileY = opts?.tileY ?? existingSettlement?.tileY ?? INITIAL_SETTLEMENT_TILE_Y;
    const tribeName = opts?.tribeName || existingSettlement?.tribeName || 'Urzeit-Stamm';

    let settlement: WorldSettlementDTO | null = null;
    // Ohne bekannte Position entsteht hier kein Dorf: Den Platz wählt der Server beim Anmelden (zufällig)
    if (existingSettlement || opts?.tileX !== undefined) {
      settlement = {
        uid,
        tribeName,
        bonfireLevel: INITIAL_SETTLEMENT_BONFIRE_LEVEL,
        power: INITIAL_SETTLEMENT_POWER,
        tileX,
        tileY,
        chunkKey: getChunkKey(tileX, tileY),
        updatedAt: nowMs,
        resetVersion: CLEAN_START_RESET_VERSION,
      };
      this.settlements.set(uid, settlement);
    }

    let affectedAlliance: AllianceDTO | null = null;
    const ali = this.getAllianceByUid(uid);
    if (ali) {
      for (const m of ali.members) {
        if (m.uid === uid) {
          m.bonfireLevel = INITIAL_SETTLEMENT_BONFIRE_LEVEL;
          m.power = INITIAL_SETTLEMENT_POWER;
          m.tribeName = tribeName;
        }
      }
      affectedAlliance = this.upsertAlliance(ali);
    }

    this.schedulePersist();
    return {
      settlement,
      volcanoChanged,
      releasedNodeIds,
      completedMarchIds,
      affectedAlliance,
    };
  }

  /** Wie viel an diesem Konto (Gast oder Google) hängt, siehe accountMove.ts. */
  private accountSize(accountUid: string): AccountSize {
    if (hasCharacter(this.characters, accountUid, 2) || this.getAllianceByUid(accountUid)) return 'played';
    const ledger = this.economyLedgers.get(accountUid);
    if (!ledger) return this.settlements.has(accountUid) || this.playerSaves.has(accountUid) ? 'started' : 'none';
    const bought = Object.keys(ledger.shopPurchases ?? {}).length > 0;
    return bought || (ledger.buildings?.bonfire?.level ?? 0) >= PLAYED_FROM_BONFIRE ? 'played' : 'started';
  }

  /**
   * Der Gast hat sich mit Google angemeldet. Sein Dorf zieht ins Google-Konto um. Hat das Konto schon ein richtiges Dorf,
   * bleiben beide getrennt (`move: 'keep'`), dann wird hier nichts verändert.
   */
  migrateGuestToVerifiedUid(guestUid: string, verifiedUid: string): GuestMoveResult {
    const move = decideAccountMove(this.accountSize(guestUid), this.accountSize(verifiedUid));
    if (move === 'keep') return { move, removedGuestUid: null, migratedSettlement: null, releasedNodeIds: [] };
    if (move === 'remove') {
      const hadSettlement = this.settlements.has(guestUid);
      const { releasedNodeIds } = this.removePlayers(new Set([guestUid]));
      return { move, removedGuestUid: hadSettlement ? guestUid : null, migratedSettlement: null, releasedNodeIds };
    }
    const releasedNodeIds = move === 'replace' ? this.removePlayers(new Set([verifiedUid])).releasedNodeIds : [];
    // Hatte der Gast einen zweiten Charakter, zieht er mit (eigene Siedlung, eigenes Buch, eigene Allianz).
    const hadSecond = hasCharacter(this.characters, guestUid, 2);
    const result = this.migrateOneUid(guestUid, verifiedUid);
    if (hadSecond) {
      this.migrateOneUid(characterUid(guestUid, 2), characterUid(verifiedUid, 2));
      renameCharacterAccount(this.characters, guestUid, verifiedUid);
      this.schedulePersist();
    }
    return { move, ...result, releasedNodeIds };
  }

  private migrateOneUid(guestUid: string, verifiedUid: string): { removedGuestUid: string | null; migratedSettlement: WorldSettlementDTO | null } {
    const nowMs = Date.now();
    const hadSettlement = this.settlements.has(guestUid);
    const ruledVolcano = this.volcanoState.holderUid === guestUid;
    const save = this.playerSaves.get(guestUid);
    if (save) {
      this.playerSaves.delete(guestUid);
      this.playerSaves.set(verifiedUid, { ...save, uid: verifiedUid, updatedAt: nowMs });
    }
    // Alles außer den Spielständen (groß, und fremde nennen keine anderen Spieler)
    const world = [
      this.settlements, this.economyLedgers, this.avatars, this.alliances, this.allianceChats, this.allianceNodes, this.chatHistory, this.trades, this.marketPosts, this.joinRequests, this.resetMarks,
      this.rallies, this.pvpAttacks, this.worldBoss, this.volcanoState, this.nests, this.caves, this.dinoWorld, this.nodeWorld, this.bossWorld, this.fireRain,
      this.nodeOccupants, this.activeMarches, this.dynamicSpawns,
    ];
    for (const part of world) renameUid(part, guestUid, verifiedUid);
    renamePvpUid(this.pvpScores, guestUid, verifiedUid);
    if (ruledVolcano) this.volcanoState.updatedAt = nowMs;
    const settlement = hadSettlement ? this.settlements.get(verifiedUid) ?? null : null;
    if (settlement) settlement.updatedAt = nowMs;
    const alliance = this.getAllianceByUid(verifiedUid);
    if (alliance) this.upsertAlliance(alliance);
    this.schedulePersist();
    return { removedGuestUid: hadSettlement ? guestUid : null, migratedSettlement: settlement };
  }

  normalizeAlliance(alliance: AllianceDTO): AllianceDTO {
    // Abgelaufene Allianzforschung abschließen (auch wenn niemand online war)
    const researchDone = finishDueAllianceResearch(alliance.skills || {}, alliance.activeResearch, Date.now());
    // Abgeschlossene Forschung bringt Allianz-EP (nach Zielstufe)
    const researchEp = researchDone.finished ? epForEvent('research', alliance.activeResearch?.targetLevel ?? 1) : 0;
    alliance = { ...alliance, skills: researchDone.skills, activeResearch: researchDone.activeResearch };
    const researchStats = computeAllianceTerritoryStats(alliance.skills);
    // Allianz-EP: bestehende Allianzen ohne Wert starten einmalig mit Start-EP aus ihrer bisherigen Leistung
    const hasEp = typeof alliance.ep === 'number' && Number.isFinite(alliance.ep) && alliance.ep >= 0;
    const baseEp = hasEp
      ? (alliance.ep as number)
      : startEpForExistingAlliance({
          totalDonated: alliance.warehouseTotalDonated,
          totalSkillLevels: researchStats.totalSkillLevels,
          memberCount: Array.isArray(alliance.members) ? alliance.members.length : 0,
        });
    const ep = addAllianceEp(baseEp, researchEp);
    // Endgültige Werte: Forschung plus Level-Boni
    const stats = computeAllianceStatsWithLevel(alliance.skills, ep);
    const members = Array.isArray(alliance.members) ? alliance.members : [];
    // Synchronisiere aktuelle Siedlungswerte (Macht, Signalfeuer, Name) der Mitglieder
    for (const m of members) {
      const s = this.settlements.get(m.uid);
      if (s) {
        m.tribeName = s.tribeName || m.tribeName;
        m.bonfireLevel = s.bonfireLevel || m.bonfireLevel;
        m.power = s.power || m.power;
      }
    }
    members.sort((a, b) => b.rank - a.rank || b.power - a.power || a.joinedAt - b.joinedAt);
    const leader = members.find((m) => m.rank === 5) || members[0];
    const totalPower = members.reduce((sum, m) => sum + Math.max(0, Math.floor(m.power || 0)), 0);

    const rawWh = alliance.warehouse || createEmptyWarehouse();
    const cap = stats.warehouseCapacity;
    const warehouse: Record<ResourceKey, number> = {
      meat: Math.max(0, Math.min(cap, Math.floor(Number(rawWh.meat || 0)))),
      wood: Math.max(0, Math.min(cap, Math.floor(Number(rawWh.wood || 0)))),
      stone: Math.max(0, Math.min(cap, Math.floor(Number(rawWh.stone || 0)))),
      fur: Math.max(0, Math.min(cap, Math.floor(Number(rawWh.fur || 0)))),
    };

    // Besatzung (Trupps im fertigen Gebäude) bleibt beim Normalisieren erhalten
    const garrisonFields = (o: { garrison?: unknown; garrisonCapacity?: number | null }) =>
      Array.isArray(o.garrison)
        ? { garrison: sanitizeSquads(o.garrison), garrisonCapacity: typeof o.garrisonCapacity === 'number' ? Math.max(0, Math.floor(o.garrisonCapacity)) : null }
        : {};
    const hpFields = (o: { hp?: unknown; hpAt?: unknown }) =>
      typeof o.hp === 'number' && Number.isFinite(o.hp) ? { hp: Math.max(0, Math.floor(o.hp)), hpAt: Number.isFinite(Number(o.hpAt)) ? Number(o.hpAt) : Date.now() } : {};
    const normHq = (raw: AllianceHQDTO | null | undefined): AllianceHQDTO | null =>
      raw && typeof raw.tileX === 'number' && typeof raw.tileY === 'number'
        ? {
            tileX: Math.floor(raw.tileX),
            tileY: Math.floor(raw.tileY),
            fieldSize: ALLIANCE_HQ_FIELD_SIZE,
            builtAt: Number(raw.builtAt || alliance.createdAt || Date.now()),
            builtByUid: String(raw.builtByUid || alliance.leaderUid || ''),
            builtByTribeName: String(raw.builtByTribeName || alliance.leaderTribeName || 'Anführer'),
            ...garrisonFields(raw),
            ...hpFields(raw),
          }
        : null;
    const hq = normHq(alliance.hq);
    const hq2 = normHq(alliance.hq2); // eigenständig, auch ohne Hauptstützpunkt
    const nestBase = normHq(alliance.nest);
    const nest: AllianceNestDTO | null = nestBase ? { ...nestBase, fieldSize: 0, level: Math.max(1, Math.min(DODO_NEST_MAX_LEVEL, Math.floor(Number(alliance.nest?.level) || 1))) } : null;

    const totems: AllianceTotemDTO[] = Array.isArray(alliance.totems)
      ? alliance.totems
          .filter(
            (t): t is AllianceTotemDTO =>
              Boolean(t) &&
              typeof t.totemId === 'string' &&
              typeof t.tileX === 'number' &&
              typeof t.tileY === 'number'
          )
          .map((t) => ({
            totemId: t.totemId,
            tileX: Math.floor(t.tileX),
            tileY: Math.floor(t.tileY),
            fieldSize: ALLIANCE_TERRITORY_FIELD_SIZE,
            builtAt: Number(t.builtAt || Date.now()),
            builtByUid: String(t.builtByUid || alliance.leaderUid || ''),
            builtByTribeName: String(t.builtByTribeName || alliance.leaderTribeName || 'Anführer'),
            ...garrisonFields(t),
            ...hpFields(t),
          }))
      : [];

    // Totems ohne Verbindung zu HQ oder zweitem HQ ruhen
    const activeSet = new Set<AllianceTotemDTO>(activeTotems({ hq, hq2, totems }));
    for (const t of totems) if (!activeSet.has(t)) t.inactive = true;

    let capturedNodeCount = 0;
    for (const node of this.allianceNodes.values()) {
      if (node.ownerAllianceId === alliance.allianceId) {
        capturedNodeCount++;
      }
    }

    const rawActivity = Array.isArray(alliance.activityLog) ? alliance.activityLog : [];
    const validCategories = new Set<AllianceActivityCategory>(['donation', 'member', 'project', 'territory']);
    let activityLog: AllianceActivityDTO[] = rawActivity
      .filter(
        (entry): entry is AllianceActivityDTO =>
          Boolean(entry) &&
          typeof entry.activityId === 'string' &&
          typeof entry.title === 'string' &&
          typeof entry.detail === 'string'
      )
      .map((entry) => ({
        activityId: entry.activityId,
        category: validCategories.has(entry.category) ? entry.category : 'project',
        actorUid: typeof entry.actorUid === 'string' ? entry.actorUid : undefined,
        actorName: String(entry.actorName || alliance.leaderTribeName || 'Allianz'),
        title: String(entry.title).slice(0, 80),
        detail: String(entry.detail).slice(0, 260),
        createdAt: Number(entry.createdAt || alliance.createdAt || Date.now()),
      }))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 80);

    if (activityLog.length === 0) {
      const synthesized: AllianceActivityDTO[] = [
        {
          activityId: `act_init_${alliance.allianceId}`,
          category: 'member',
          actorUid: leader ? leader.uid : alliance.leaderUid,
          actorName: leader ? leader.tribeName : alliance.leaderTribeName,
          title: 'Allianz gegründet',
          detail: `${leader ? leader.tribeName : alliance.leaderTribeName} hat [${alliance.tag}] ${alliance.name} gegründet.`,
          createdAt: Number(alliance.createdAt || Date.now()),
        },
      ];
      if (hq) {
        synthesized.push({
          activityId: `act_hq_${alliance.allianceId}`,
          category: 'territory',
          actorUid: hq.builtByUid,
          actorName: hq.builtByTribeName,
          title: 'Hauptstützpunkt errichtet',
          detail: `${hq.builtByTribeName} errichtete den Allianz-Hauptstützpunkt bei (${hq.tileX} | ${hq.tileY}).`,
          createdAt: hq.builtAt,
        });
      }
      for (let i = 0; i < totems.length; i++) {
        const t = totems[i];
        synthesized.push({
          activityId: `act_totem_${t.totemId}`,
          category: 'territory',
          actorUid: t.builtByUid,
          actorName: t.builtByTribeName,
          title: `Totempfahl #${i + 1} errichtet`,
          detail: `${t.builtByTribeName} errichtete einen 25×25 Allianz-Totempfahl bei (${t.tileX} | ${t.tileY}).`,
          createdAt: t.builtAt,
        });
      }
      activityLog = synthesized.sort((a, b) => b.createdAt - a.createdAt);
    }

    const validResources = new Set<ResourceKey>(['meat', 'wood', 'stone', 'fur']);
    const rawTradePosts = Array.isArray(alliance.tradePosts) ? alliance.tradePosts : [];
    const tradePosts: AllianceTradePostDTO[] = rawTradePosts
      .filter(
        (post): post is AllianceTradePostDTO =>
          Boolean(post) &&
          typeof post.postId === 'string' &&
          validResources.has(post.requestResource) &&
          validResources.has(post.offerResource) &&
          Number(post.requestAmount) > 0 &&
          Number(post.offerAmount) > 0 &&
          // Frühere Beispiel-Händler und offene Anfragen ohne hinterlegte Ware entfallen
          !post.postId.startsWith('tpost_seed_') &&
          (post.escrowed === true || post.status === 'completed' || post.status === 'cancelled')
      )
      .map((post) => ({
        postId: post.postId,
        allianceId: alliance.allianceId,
        creatorUid: String(post.creatorUid || alliance.leaderUid || ''),
        creatorTribeName: String(post.creatorTribeName || alliance.leaderTribeName || 'Stammesmitglied'),
        creatorRank: ([1, 2, 3, 4, 5].includes(Number(post.creatorRank)) ? Number(post.creatorRank) : 2) as 1 | 2 | 3 | 4 | 5,
        requestResource: post.requestResource,
        requestAmount: Math.max(10, Math.min(50000, Math.floor(Number(post.requestAmount)))),
        offerResource: post.offerResource,
        offerAmount: Math.max(10, Math.min(50000, Math.floor(Number(post.offerAmount)))),
        note: typeof post.note === 'string' ? post.note.slice(0, 140) : undefined,
        status:
          post.status === 'completed' || post.status === 'cancelled'
            ? post.status
            : ('open' as const),
        escrowed: post.escrowed === true,
        acceptedByUid: typeof post.acceptedByUid === 'string' ? post.acceptedByUid : undefined,
        acceptedByTribeName:
          typeof post.acceptedByTribeName === 'string' ? post.acceptedByTribeName : undefined,
        createdAt: Number(post.createdAt || alliance.createdAt || Date.now()),
        completedAt: typeof post.completedAt === 'number' ? post.completedAt : undefined,
      }))
      .sort((a, b) => {
        if (a.status === 'open' && b.status !== 'open') return -1;
        if (a.status !== 'open' && b.status === 'open') return 1;
        return (b.createdAt || 0) - (a.createdAt || 0);
      })
      .slice(0, 50);


    return {
      ...alliance,
      serverId: normalizeAllianceServerId(alliance.serverId),
      minBonfire: sanitizeMinBonfire(alliance.minBonfire),
      minPower: sanitizeMinPower(alliance.minPower),
      leaderUid: leader ? leader.uid : alliance.leaderUid,
      leaderTribeName: leader ? leader.tribeName : alliance.leaderTribeName,
      memberCount: members.length,
      memberLimit: stats.memberLimit,
      memberUids: members.map((m) => m.uid),
      totalPower,
      territoryCenter: hq ? { tileX: hq.tileX, tileY: hq.tileY } : alliance.territoryCenter,
      territoryRadius: stats.territoryRadius,
      totalSkillLevels: stats.totalSkillLevels,
      hq,
      hq2,
      nest,
      dodo: cleanDodoState(alliance.dodo),
      dodoPlan: cleanDodoPlan(alliance.dodoPlan),
      totems,
      maxTotems: stats.maxTotems,
      hqMinMembers: hqMinMembers(),
      hq2MinMembers: hqMinMembers('hq2'),
      hqUnlocked: stats.hqUnlocked,
      totemUnlocked: stats.totemUnlocked,
      capturedNodeCount,
      warehouse,
      warehouseCapacity: cap,
      warehouseTotalDonated: Math.max(0, Math.floor(Number(alliance.warehouseTotalDonated || 0))),
      ep,
      allianceLevel: allianceLevelForEp(ep),
      lastWarehouseHarvestAt: Number(alliance.lastWarehouseHarvestAt || alliance.updatedAt || Date.now()),
      members,
      skills: alliance.skills || {},
      activityLog,
      tradePosts,
    };
  }

  toAllianceSummary(alliance: AllianceDTO): AllianceSummaryDTO {
    const norm = this.normalizeAlliance(alliance);
    return {
      allianceId: norm.allianceId,
      serverId: normalizeAllianceServerId(norm.serverId),
      name: norm.name,
      tag: norm.tag,
      description: norm.description,
      emblemColor: norm.emblemColor,
      emblemSymbol: sanitizeEmblemSymbol(norm.emblemSymbol),
      openJoin: norm.openJoin,
      minBonfire: norm.minBonfire,
      minPower: norm.minPower,
      leaderUid: norm.leaderUid,
      leaderTribeName: norm.leaderTribeName,
      memberCount: norm.memberCount,
      memberLimit: norm.memberLimit,
      memberUids: norm.members.map((m) => m.uid),
      totalPower: norm.totalPower,
      territoryCenter: norm.territoryCenter,
      territoryRadius: norm.territoryRadius,
      totalSkillLevels: norm.totalSkillLevels,
      allianceLevel: norm.allianceLevel,
      hq: norm.hq,
      hq2: norm.hq2,
      nest: norm.nest ?? null,
      dodo: norm.dodo ?? null,
      construction: norm.construction ?? null,
      // Heimkehrende Trupps (für die Anzeige der Märsche auf der Karte)
      constructionReturns: (norm.constructionReturns ?? []).filter((r) => r.freeAt > Date.now()),
      totems: norm.totems,
      maxTotems: norm.maxTotems,
      hqMinMembers: norm.hqMinMembers,
      hq2MinMembers: norm.hq2MinMembers,
      hqUnlocked: norm.hqUnlocked,
      totemUnlocked: norm.totemUnlocked,
      capturedNodeCount: norm.capturedNodeCount,
      createdAt: norm.createdAt,
      updatedAt: norm.updatedAt,
    };
  }

  getAllianceSummaries(serverId?: string): AllianceSummaryDTO[] {
    const targetServerId = serverId ? normalizeAllianceServerId(serverId) : null;
    return Array.from(this.alliances.values())
      .filter((a) => !targetServerId || normalizeAllianceServerId(a.serverId) === targetServerId)
      .map((a) => this.toAllianceSummary(a))
      .sort((a, b) => b.totalPower - a.totalPower || b.memberCount - a.memberCount || a.createdAt - b.createdAt);
  }

  findDuplicateAllianceOnServer(
    serverId: string,
    name: string,
    tag: string
  ): { nameTaken: boolean; tagTaken: boolean } {
    const targetServerId = normalizeAllianceServerId(serverId);
    const nameLower = name.trim().toLowerCase();
    const tagUpper = tag.trim().toUpperCase();
    let nameTaken = false;
    let tagTaken = false;
    for (const existing of this.alliances.values()) {
      if (normalizeAllianceServerId(existing.serverId) !== targetServerId) continue;
      if (existing.name.trim().toLowerCase() === nameLower) {
        nameTaken = true;
      }
      if (existing.tag.trim().toUpperCase() === tagUpper) {
        tagTaken = true;
      }
      if (nameTaken && tagTaken) break;
    }
    return { nameTaken, tagTaken };
  }

  getAllianceNodes(): WorldAllianceNodeDTO[] {
    return Array.from(this.allianceNodes.values());
  }

  /**
   * Ordnet jede Allianz-Sammelstelle auf der Karte automatisch der Allianz zu,
   * deren Totempfahl-Gebiet (25×25) den Sammelpunkt umschließt (ältester Totempfahl gewinnt).
   */
  recomputeAllianceNodeOwnership(nowMs: number): {
    changed: boolean;
    newlyCapturedByAlliance: Map<string, WorldAllianceNodeDTO[]>;
    affectedAllianceIds: Set<string>;
  } {
    const totemEntries: Array<{
      alliance: AllianceDTO;
      totem: AllianceTotemDTO;
    }> = [];
    for (const ali of this.alliances.values()) {
      if (!Array.isArray(ali.totems)) continue;
      for (const totem of activeTotems(ali)) {
        totemEntries.push({ alliance: ali, totem });
      }
    }
    totemEntries.sort((a, b) => a.totem.builtAt - b.totem.builtAt);

    let changed = false;
    const newlyCapturedByAlliance = new Map<string, WorldAllianceNodeDTO[]>();
    const affectedAllianceIds = new Set<string>();

    for (const node of this.allianceNodes.values()) {
      const match = totemEntries.find((entry) =>
        isTileInside15x15Field(node.tileX, node.tileY, entry.totem.tileX, entry.totem.tileY)
      );
      const prevOwner = node.ownerAllianceId;
      const nextOwner = match ? match.alliance.allianceId : null;
      const nextTag = match ? match.alliance.tag : null;
      const nextName = match ? match.alliance.name : null;
      const nextColor = match ? match.alliance.emblemColor : null;
      const nextStruct = match ? match.totem.totemId : null;

      if (
        prevOwner !== nextOwner ||
        node.ownerAllianceTag !== nextTag ||
        node.ownerAllianceName !== nextName ||
        node.ownerEmblemColor !== nextColor ||
        node.capturedByStructureId !== nextStruct
      ) {
        if (prevOwner) affectedAllianceIds.add(prevOwner);
        if (nextOwner) affectedAllianceIds.add(nextOwner);
        node.ownerAllianceId = nextOwner;
        node.ownerAllianceTag = nextTag;
        node.ownerAllianceName = nextName;
        node.ownerEmblemColor = nextColor;
        node.capturedByStructureId = nextStruct;
        if (prevOwner !== nextOwner) {
          node.lastHarvestAt = nowMs;
          if (nextOwner) {
            const list = newlyCapturedByAlliance.get(nextOwner) || [];
            list.push(node);
            newlyCapturedByAlliance.set(nextOwner, list);
          }
        }
        changed = true;
      }
    }

    // Aktualisiere capturedNodeCount für alle Allianzen
    for (const [aid, ali] of this.alliances.entries()) {
      const normalized = this.normalizeAlliance(ali);
      if (normalized.capturedNodeCount !== ali.capturedNodeCount) {
        affectedAllianceIds.add(aid);
      }
      this.alliances.set(aid, normalized);
    }

    if (changed) {
      this.schedulePersist();
    }
    return { changed, newlyCapturedByAlliance, affectedAllianceIds };
  }

  /**
   * Sammelt automatisch Ressourcen von allen durch Totem-Gebiete angeschlossenen
   * Allianz-Sammelstellen direkt ins gemeinsame Allianz-Lager.
   */
  harvestAllianceNodes(nowMs: number): {
    changedAllianceIds: string[];
    nodesUpdated: boolean;
  } {
    const changedSet = new Set<string>();
    let nodesUpdated = false;

    for (const node of this.allianceNodes.values()) {
      if (!node.ownerAllianceId) continue;
      const ali = this.alliances.get(node.ownerAllianceId);
      if (!ali) {
        node.ownerAllianceId = null;
        node.ownerAllianceTag = null;
        node.ownerAllianceName = null;
        node.ownerEmblemColor = null;
        node.capturedByStructureId = null;
        nodesUpdated = true;
        continue;
      }
      const elapsedMs = Math.max(0, nowMs - (node.lastHarvestAt || nowMs));
      if (elapsedMs < 10_000) continue;

      const stats = computeAllianceStatsWithLevel(ali.skills, ali.ep);
      const yieldMult = 1 + stats.allianceNodeYieldBonusPct / 100;
      const effectivePerMin = node.ratePerMin * yieldMult;
      const exactUnits = (elapsedMs / 60_000) * effectivePerMin;
      const wholeUnits = Math.floor(exactUnits);
      if (wholeUnits < 1) continue;

      const currentStock = ali.warehouse?.[node.resource] || 0;
      const cap = stats.warehouseCapacity;
      const added = Math.max(0, Math.min(wholeUnits, cap - currentStock));
      const consumedMs = Math.floor((wholeUnits / effectivePerMin) * 60_000);
      node.lastHarvestAt = Math.min(nowMs, (node.lastHarvestAt || nowMs) + Math.max(1000, consumedMs));

      if (added > 0) {
        if (!ali.warehouse) ali.warehouse = createEmptyWarehouse();
        ali.warehouse[node.resource] = currentStock + added;
        ali.lastWarehouseHarvestAt = nowMs;
        ali.updatedAt = nowMs;
        node.totalHarvested = (node.totalHarvested || 0) + added;
        changedSet.add(ali.allianceId);
        nodesUpdated = true;
      }
    }

    if (changedSet.size > 0 || nodesUpdated) {
      for (const aid of changedSet) {
        const ali = this.alliances.get(aid);
        if (ali) {
          this.alliances.set(aid, this.normalizeAlliance(ali));
        }
      }
      this.schedulePersist();
    }

    return {
      changedAllianceIds: Array.from(changedSet),
      nodesUpdated,
    };
  }

  getAllianceByUid(uid: string, serverId?: string): AllianceDTO | null {
    const targetServerId = serverId ? normalizeAllianceServerId(serverId) : null;
    for (const a of this.alliances.values()) {
      if (targetServerId && normalizeAllianceServerId(a.serverId) !== targetServerId) {
        continue;
      }
      if (a.members.some((m) => m.uid === uid)) {
        return this.normalizeAlliance(a);
      }
    }
    return null;
  }

  upsertAlliance(alliance: AllianceDTO): AllianceDTO {
    const normalized = this.normalizeAlliance({ ...alliance, updatedAt: Date.now() });
    this.alliances.set(normalized.allianceId, normalized);
    this.schedulePersist();
    return normalized;
  }

  /**
   * Entfernt Spieler samt Dorf, Wirtschaftsbuch, Spielstand, Angriffen, Märschen, Sammelstellen-Belegung und Allianz-Mitgliedschaft.
   * Gedacht für Test-Bots (siehe botGuard); die Aufrufer prüfen, dass es nur Bots sind. Echte Mitglieder gemischter Allianzen bleiben,
   * der höchste Rang rückt zum Anführer auf; Allianzen ohne Mitglieder werden aufgelöst.
   */
  removePlayers(uids: ReadonlySet<string>): {
    removed: string[];
    releasedNodeIds: string[];
    volcanoChanged: boolean;
    affectedAlliances: AllianceDTO[];
    removedAllianceIds: string[];
  } {
    const nowMs = Date.now();
    const removed: string[] = [];
    const releasedNodeIds: string[] = [];
    let volcanoChanged = false;
    for (const uid of uids) {
      const known = this.settlements.has(uid) || this.economyLedgers.has(uid) || this.playerSaves.has(uid);
      this.settlements.delete(uid);
      this.playerSaves.delete(uid);
      this.economyLedgers.delete(uid);
      this.avatars.delete(uid);
      this.characters.delete(uid);
      delete this.resetMarks[uid];
      if (known) removed.push(uid);
      for (const [marchId, march] of this.activeMarches.entries()) if (march.uid === uid) this.activeMarches.delete(marchId);
      for (const [nodeId, occ] of this.nodeOccupants.entries()) {
        if (occ.uid === uid) {
          this.nodeOccupants.delete(nodeId);
          releasedNodeIds.push(nodeId);
        }
      }
      for (const n of Object.values(this.nests)) {
        if (n.holderUid === uid) n.holderUid = null;
        n.contributions = n.contributions.filter((c) => c.uid !== uid);
      }
      if (this.volcanoState.holderUid === uid) {
        this.volcanoState = createInitialVolcanoState(nowMs);
        volcanoChanged = true;
      } else if (this.volcanoState.contributions?.some((c) => c.uid === uid)) {
        this.volcanoState.contributions = this.volcanoState.contributions.filter((c) => c.uid !== uid);
        volcanoChanged = true;
      }
    }
    evictFromCaves(this.caves, (uid) => uids.has(uid), nowMs);
    for (const uid of uids) dropPlayerRequests(this.joinRequests, uid);
    this.joinRequests.rejected = this.joinRequests.rejected.filter((r) => !uids.has(r.uid));
    for (const uid of uids) delete this.pvpScores.scores[uid];
    this.dropFromWorldBoss(uids);
    for (const [id, a] of this.pvpAttacks) if (uids.has(a.attackerUid) || uids.has(a.defenderUid)) this.pvpAttacks.delete(id);
    for (const [id, r] of this.rallies) if (uids.has(r.leaderId)) this.rallies.delete(id);
    this.marketPosts = this.marketPosts.filter((p) => !(uids.has(p.creatorUid) && (!p.acceptedByUid || uids.has(p.acceptedByUid))));
    for (const node of Object.values(this.nodeWorld) as Array<{ holder?: { uid: string }; pending?: Array<{ uid: string }> }>) {
      if (node.holder && uids.has(node.holder.uid)) delete node.holder;
      if (node.pending) {
        node.pending = node.pending.filter((p) => !uids.has(p.uid));
        if (!node.pending.length) delete node.pending;
      }
    }
    for (const d of Object.values(this.dinoWorld) as Array<{ engagedBy?: { uid: string } }>) {
      if (d.engagedBy && uids.has(d.engagedBy.uid)) delete d.engagedBy;
    }

    const affectedAlliances: AllianceDTO[] = [];
    const removedAllianceIds: string[] = [];
    for (const ali of [...this.alliances.values()]) {
      if (!ali.members.some((m) => uids.has(m.uid))) continue;
      const remaining = ali.members.filter((m) => !uids.has(m.uid));
      if (remaining.length === 0) {
        this.alliances.delete(ali.allianceId);
        this.allianceChats.delete(ali.allianceId);
        dropAllianceRequests(this.joinRequests, ali.allianceId);
        removedAllianceIds.push(ali.allianceId);
        continue;
      }
      if (uids.has(ali.leaderUid) || !remaining.some((m) => m.rank === 5)) {
        remaining.sort((x, y) => y.rank - x.rank || y.power - x.power || x.joinedAt - y.joinedAt);
        remaining[0].rank = 5;
        ali.leaderUid = remaining[0].uid;
        ali.leaderTribeName = remaining[0].tribeName;
      }
      ali.members = remaining;
      affectedAlliances.push(this.upsertAlliance(ali));
    }
    if (removedAllianceIds.length) this.recomputeAllianceNodeOwnership(nowMs);
    this.schedulePersist();
    return { removed, releasedNodeIds, volcanoChanged, affectedAlliances, removedAllianceIds };
  }

  /**
   * Setzt ein Dorf für die Verwaltung zurück: Es verschwindet mit allem, was dazugehört. Der Spieler fängt mit demselben Konto neu an.
   * Der andere Charakter des Kontos bleibt. Aus der Allianz ist der Aufrufer vorher ausgetreten.
   */
  resetVillage(uid: string, nowMs: number): ReturnType<PersistentWorldStore['removePlayers']> & { changedRallies: string[]; cancelledTrades: WorldTradeDTO[] } {
    // Fremde Rallyes: Vor dem Kampf fällt der Trupp raus, danach gibt es für ihn nichts mehr abzurechnen
    const changedRallies: string[] = [];
    for (const [id, r] of this.rallies) {
      const mine = r.participants.filter((p) => p.playerId === uid);
      if (r.leaderId === uid || !mine.length) continue;
      this.rallies.set(id, r.battleResult
        ? { ...r, participants: r.participants.map((p) => (p.playerId === uid ? { ...p, claimed: true } : p)) }
        : { ...r, participants: r.participants.filter((p) => p.playerId !== uid), currentTroopCount: Math.max(0, r.currentTroopCount - mine.reduce((sum, p) => sum + (p.kickedAt === undefined ? p.totalTroops : 0), 0)) });
      changedRallies.push(id);
    }
    const cancelledTrades: WorldTradeDTO[] = [];
    for (const [id, t] of this.trades) {
      if (t.status !== 'pending' || (t.fromUid !== uid && t.toUid !== uid)) continue;
      const closed: WorldTradeDTO = { ...t, status: 'cancelled', updatedAt: nowMs };
      this.trades.set(id, closed);
      cancelledTrades.push(closed);
    }
    const second = this.characters.get(uid);
    const result = this.removePlayers(new Set([uid]));
    if (second) this.characters.set(uid, second);
    this.resetMarks[uid] = newResetMark();
    this.schedulePersist();
    return { ...result, changedRallies, cancelledTrades };
  }

  deleteAlliance(allianceId: string): void {
    this.alliances.delete(allianceId);
    this.allianceChats.delete(allianceId);
    dropAllianceRequests(this.joinRequests, allianceId);
    this.recomputeAllianceNodeOwnership(Date.now());
    this.schedulePersist();
  }

  getAllianceChat(allianceId: string): AllianceChatMessageDTO[] {
    return (this.allianceChats.get(allianceId) || []).slice(-80);
  }

  appendAllianceChat(msg: AllianceChatMessageDTO): boolean {
    const list = this.allianceChats.get(msg.allianceId) || [];
    if (list.some((m) => m.messageId === msg.messageId)) {
      return false;
    }
    list.push(msg);
    if (list.length > 100) {
      list.shift();
    }
    this.allianceChats.set(msg.allianceId, list);
    this.schedulePersist();
    return true;
  }

  appendAllianceActivity(
    allianceId: string,
    entry: Omit<AllianceActivityDTO, 'activityId'> & { activityId?: string }
  ): AllianceDTO | null {
    const existing = this.alliances.get(allianceId);
    if (!existing) return null;
    const norm = this.normalizeAlliance(existing);
    const nextEntry: AllianceActivityDTO = {
      activityId:
        entry.activityId ||
        `act_${(entry.createdAt || Date.now()).toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      category: entry.category,
      actorUid: entry.actorUid,
      actorName: entry.actorName,
      title: entry.title,
      detail: entry.detail,
      createdAt: entry.createdAt || Date.now(),
    };
    const nextLog = [nextEntry, ...(norm.activityLog || [])].slice(0, 80);
    return this.upsertAlliance({
      ...norm,
      activityLog: nextLog,
    });
  }
}
