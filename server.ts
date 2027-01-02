/**
 * Dinosaur Survival (Glut & Basalt) — Zentraler Spielserver (Node.js + Express + WebSockets)
 * Einheitliche, dokumentierte API (/api/v1/...) für den Web-Client (React/Three.js) und die späteren Android-, iOS- und Steam-Clients.
 * Verbindet kryptographisch geprüfte Firebase Auth ID-Tokens, signierte Gast-Sessions,
 * dauerhafte Welt-Speicherung und Echtzeit-WebSockets auf Port 3000.
 */

import { SHOP_FREE, isShopOpen } from './src/shared/offersCatalog';
import { skillMarchCut } from './src/shared/heroSkills.ts';
import { researchBonus } from './src/shared/researchTree.ts';
import { weeklyBump, weeklyView } from './src/shared/weeklyRules.ts';
import http from 'http';
import { AsyncLocalStorage } from 'node:async_hooks';
import path from 'path';
import fs from 'node:fs';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  ConnectionCounter,
  buildAllowedOrigins,
  createCorsMiddleware,
  createMessageBudget,
  createRateLimiter,
  getClientIp,
  getClientIpFromRaw,
  ipKey,
  isWebSocketOriginAllowed,
  onlyPost,
  parseTrustProxyHops,
  tokenOrIpKey,
} from './src/server/requestGuards.ts';
import {
  CLEAN_START_RESET_VERSION,
  type AllianceChatMessageDTO,
  type AllianceDTO,
  type JoinRequestViewDTO,
  type AllianceMemberDTO,
  type AllianceRank,
  type AllianceTotemDTO,
  type BuildValidationRequest,
  type DinoHuntCombatRequest,
  type NodeOccupyRequest,
  type RealtimeEvent,
  type ResourceKey,
  type TeleportRequest,
  type VolcanoAttackRequest,
  type WorldChatMessageDTO,
  type WorldDynamicSpawnDTO,
  type WorldMarchDTO,
  type WorldNodeContestResultDTO,
  type WorldNodeOccupantDTO,
  type WorldSettlementDTO,
  type WorldTradeDTO,
  type WorldVolcanoBattleLogDTO,
  type WorldVolcanoStateDTO,
} from './src/shared/apiTypes.ts';
import {
  canPlayerClaimRally,
  computeRallyTroopPower,
  DEFAULT_ACTIVE_SERVER_ID,
  DEFAULT_RALLY_MAX_CAPACITY,
  evaluateRallyCombat,
  isRallyDueForResolution,
  sanitizeRallyTroops,
  sumRallyTroops,
  type RallyDTO,
  type RallyParticipantDTO,
} from './src/shared/rallyEngine.ts';
import {
  ALLIANCE_CONTRIBUTION_PACKS,
  ALLIANCE_EMBLEM_COLORS,
  sanitizeEmblemSymbol,
  ALLIANCE_HQ_BUILD_COST,
  ALLIANCE_HQ2_BUILD_COST,
  ALLIANCE_HQ_FIELD_SIZE,
  ALLIANCE_TOTEM_FIELD_SIZE,
  connectedTotems,
  activeTotems,
  fieldsConnected,
  fieldsOverlap,
  structureFields,
  ALLIANCE_HQ_MIN_MEMBERS,
  ALLIANCE_RANKS,
  ALLIANCE_RESOURCE_LABELS,
  ALLIANCE_SKILL_MAP,
  ALLIANCE_STRUCTURE_MIN_SPACING,
  ALLIANCE_TAG_FORMAT_ERROR,
  ALLIANCE_TAG_REGEX,
  ALLIANCE_TERRITORY_FIELD_SIZE,
  ALLIANCE_TOTEM_BUILD_COST,
  ALLIANCE_WAREHOUSE_XP_PER_UNIT,
  are15x15FieldsConnected,
  canAssignRank,
  canBuildAllianceStructure,
  canEditAllianceSettings,
  canKickMember,
  canSetPrioritySkill,
  canSpendAllianceWarehouse,
  canUpgradeAllianceSkill,
  computeAllianceTerritoryStats,
  createEmptyWarehouse,
  getSkillXpRequiredForNextLevel,
  hasWarehouseResources,
  isSkillPrerequisiteMet,
  isValidAllianceRank,
  normalizeAllianceServerId,
} from './src/shared/allianceConfig.ts';
import { DODO_NEST_BUILD_COST, applyNestUpgrade, checkDodoNestPlacement } from './src/shared/dodoNest.ts';
import { canDonateToAllianceSkill, donationPackCount, startAllianceResearch } from './src/shared/allianceResearch.ts';
import { addAllianceEp, computeAllianceStatsWithLevel, epForEvent } from './src/shared/allianceLevel.ts';
import { allianceEconomyBonusFor } from './src/shared/allianceEconomy.ts';
import { getPublicGameConfig } from './src/shared/gameConfig.ts';
import { GiftCodeRegistry, trimPendingGifts } from './src/server/giftCodeRegistry.ts';
import { createAdminApp } from './src/server/adminApi.ts';
import { mountWiki } from './wiki/wiki.ts';
import { injectWorldIntoHtml, parseWorldsRegistry, readWorldConfig } from './src/server/worldConfig.ts';
import { DINO_SPECIES } from './src/shared/dinoRules.ts';
import { evaluateHuntSquad } from './src/server/economyCombat.ts';
import { heroRoleLabel } from './src/shared/combatPower.ts';
import {
  createStaticWorldGrid,
  getChunkKey,
  getStaticWorldTileState,
  resolveAuthoritativeDinoHunt,
  TILE_FREE,
  validateBuildingUpgrade,
} from './src/shared/gameEngine.ts';
import {
  FIREBASE_PROJECT_ID,
  issueGuestSessionToken,
  verifyBearerHeader as verifyAccountHeader,
  verifyGuestSessionToken,
} from './src/server/firebaseTokenVerifier.ts';
import { PersistentWorldStore } from './src/server/worldStore.ts';
import { OWN_CHARACTER_TRADE, accountUidOf, parseCharacterSlot, characterUid, isSameAccount, type CharacterSlot } from './src/shared/characterRules.ts';
import { createCharacter, listCharacters, resolveCharacterIdentity } from './src/server/characters.ts';
import type { WorldDinoDTO } from './src/shared/worldDinos.ts';
import { overlayLedgerOnState, saveForClient } from './src/server/saveOverlay.ts';
import { checkFreshImport, importMode } from './src/server/economyImport.ts';
import { OTHER_PLACE_CODE, isPlayedElsewhere, pageIdOf } from './src/server/onePlace.ts';
import { guestKeptMail } from './src/server/accountMails.ts';
import { joinAcceptedMail, joinRejectedMail } from './src/server/allianceMails.ts';
import { REQUIREMENTS_ERROR, dropPlayerRequests, isOpen, joinViewFor, pruneJoinRequests, rejectJoinRequest, sendJoinRequest, withdrawJoinRequest } from './src/server/joinRequests.ts';
import { JOIN_RULES, sanitizeMinBonfire, sanitizeMinPower, unmetRequirements } from './src/shared/joinRules.ts';
import { ledgerVillage, reportedVillage } from './src/server/villageValues.ts';
import { COMPANION_ITEM_NAMES, activeCompanion, dodoSupply, withCompanionCapacity, type CompanionItem } from './src/shared/companionRules.ts';
import { stableSupply } from './src/server/economyCompanions.ts';
import { bookVolcanoLoot, evaluateVolcanoSquad, volcanoReservation } from './src/server/economyVolcano.ts';
import { takeHold, volcanoSide } from './src/shared/volcanoControl.ts';
import { applyGarrisonLosses, garrisonContributions, garrisonTroopsOf, mergeContribution, type VolcanoContribution } from './src/shared/volcanoGarrison.ts';
import { fortressLossFactor, garrisonContribution } from './src/server/economyCombat.ts';
import { computeVolcanoAllianceBuffs } from './src/shared/volcanoBuffs.ts';
import { chooseLord, setLordSkin } from './src/shared/volcanoLord.ts';
import { applyGarrison } from './src/server/volcanoApply.ts';
import { ledgerMarchCapacity, ledgerRallyCapacity, marchSizeError } from './src/shared/marchSize.ts';
import { queueCasualties } from './src/server/economyTroops.ts';
import { bossMarchMs } from './src/shared/bossRules.ts';
import { hqMinMembers } from './src/server/allianceTest.ts';
import { CONSTRUCTION_WORK, advanceConstruction, builderReservation, cancelConstruction, createConstruction, finishToGarrison, pruneReturns, recallBuilder, recallFromGarrison, remainingMs, sendBuilders, sendToGarrison, soldierCount, type BuilderReturn, type BuilderTroops, type ConstructionBuilder, type ConstructionDTO, type GarrisonOwner } from './src/shared/allianceConstruction.ts';
import { awayHeroes, awayTroops, marchCount } from './src/server/economyGather.ts';
import { MAX_FODDER_PER_ACTION } from './src/shared/gearRules.ts';
import { MAX_HUNT_MARCHES } from './src/shared/huntRules.ts';
import { homeTroops } from './src/server/economyCombat.ts';
import { checkAllianceField, isPointOpen, testPhaseFrom, zoneStatus } from './src/shared/worldZones.ts';
import { heroMarchPct } from './src/shared/marchRules.ts';
import { boostAttack, boostJointMarch, boostRallyMarch, MARCH_BOOSTS } from './src/server/marchBoost.ts';
import { canJoinRally, canSeeRally, rallyStartAllianceId, ralliesForAlliance } from './src/server/rallyAccess.ts';
import { bossRallyBattle, rallyRanking, fortressBattle, withBattle, type BattleLookup } from './src/server/battleFighters.ts';
import { type BattleReport } from './src/shared/battleReport.ts';
import { splitFallen } from './src/server/caveReports.ts';
import { returnOutcome, settleReturns } from './src/server/rallyReturns.ts';
import { canAddMarch,
  canProposeTrade, clampMarchTimes, createHitLimiter, createTtlMemo, limitSharedReport } from './src/server/abuseLimits.ts';
import { obsidianAuraPct, wornSkins } from './src/shared/skinRules.ts';
import { serverMarchSec, volcanoSpeedPct } from './src/server/marchTime.ts';
import { rallyMarches } from './src/shared/rallyJoin.ts';
import { INITIAL_SETTLEMENT_TILE_X, INITIAL_SETTLEMENT_TILE_Y } from './src/shared/apiTypes.ts';
import { checkDodoPlan, checkNestDismantle, dodoPlanAction, nestDismantleRefund, planAfterStart } from './src/shared/dodoPlan.ts';
import { canSettleDodo, settleDodo, canStartDodo, dodoActive, dodoJoinCheck, dodoTarget, injuriesOnly, ownDodoRally, recordDodoDamage, registerDodoRally, startDodo } from './src/shared/dodoEvent.ts';
import { SPEEDUP_KINDS } from './src/shared/speedupPlan.ts';
import { getMaxMarchQueuesForBonfire } from './src/shared/gameEngine.ts';
import { getVipRule } from './src/shared/vipRules.ts';
import { checkTeleportTarget, relocateFromFog, settlementPosition } from './src/server/settlementPlacement.ts';
import { bossRallyTarget, cancelLoneRallies, resolveBossRallies, visibleBosses } from './src/server/bossWorld.ts';
import { describeEvent, EVENT_KINDS, plannedForCalendar, plannedWorldBoss } from './src/server/eventPlan.ts';
import { fireRainStartMessage, fireRainView } from './src/server/fireRain.ts';
import { canKickFromRally, kickFromRally, onTimeParticipants } from './src/shared/rallyJoin.ts';
import { rallyKickMail } from './src/shared/rallyReport.ts';
import { assaultNest, currentGuardianPower, nestReservation, refillNest } from './src/server/nests.ts';
import { SWARM_INTERVAL_MS, swarmStrike, tickSwarms } from './src/server/swarms.ts';
import { queueSwarmCasualties } from './src/server/economyTroops.ts';
import { WORLD_GRID_COLS, WORLD_GRID_ROWS } from './src/shared/gameConfig.ts';
import { caveTarget, nestTarget } from './src/shared/volcanoRallyTarget.ts';
import type { NestDTO, ServerEventCategory } from './src/shared/apiTypes.ts';
import { volcanoRallyTarget } from './src/server/volcanoRally.ts';
import { assaultVolcano, refillVolcano } from './src/server/volcanoAssault.ts';
import { nextBossUnlockAt } from './src/shared/bossRules.ts';
import type { RallyTargetDTO, RallyTroopsDTO } from './src/shared/rallyEngine.ts';
import { boundRallies, evaluateRallySquad, fortressOutcomes, mergeReservations, rallyReservation } from './src/server/rallyTroops.ts';
import { newRallyId } from './src/server/rallyStore.ts';
import { alreadyAfterBoss, countAutoSquads, planAutoJoins } from './src/server/rallyAuto.ts';
import { rallyAutoKind, rallyAutoOn } from './src/shared/rallyAuto.ts';
import { cavePoint, isCaveId } from './src/shared/caveSpots.ts';
import { caveGarrisonsOf, caveSwitches } from './src/server/caves.ts';
import { caveArrivals, caveCheck, startCaveAttack, type CaveContext } from './src/server/caveAttacks.ts';
import { caveEventTexts } from './src/server/caveReports.ts';
import { caveAccess, openCaves } from './src/server/economyCaves.ts';
import { PVP_MIN_BONFIRE } from './src/shared/pvpRules.ts';
import { dropShieldForAttack, effectiveShieldUntil } from './src/shared/shieldRules.ts';
import { assetCacheControl } from './src/shared/assetVersions.ts';
import { readAssetVersions } from './src/server/assetHashes.ts';
import { WORLD_BOSS } from './src/shared/worldBossRules.ts';
import { recordPvpBattle, scoresOfSeason } from './src/shared/pvpRanking.ts';
import { startWorldBossAttack, tickWorldBoss, worldBossReservation, worldBossSwitch, worldBossView, type WorldBossAttack, type WorldBossContext } from './src/server/worldBoss.ts';
import { pvpOverview, pvpReservation, recallAttack, startPvpAttack, startPvpScout, tickPvp, type PvpContext } from './src/server/pvpAttacks.ts';
import { sendMarchEmote } from './src/server/marchEmotes';
import { removeDestroyedStructure } from './src/shared/structureSiege.ts';
import { startStructureAttack, structureArrives, type StructureContext } from './src/server/structureAttacks.ts';
import { villagePoint } from './src/shared/marchRules.ts';
import type { EconomyCommandRequest, EconomyLedgerDTO, PvpAttackDTO } from './src/shared/apiTypes.ts';
import { HERO_NAMES } from './src/shared/heroRules.ts';
import { isSettlementRallyTarget, SETTLEMENT_RALLY_BLOCKED } from './src/shared/settlementActions.ts';
import type { WorldNodeDTO } from './src/shared/worldNodes.ts';
import { EconomyShadowTracker, createFileLogSink } from './src/server/economyShadowTracker.ts';
import { createClientReportSink, sanitizeClientReport } from './src/server/clientReports';
import { createPanelApi, PANEL_API_DEFAULT_PORT, panelApiToken } from './src/server/panelApi.ts';
import { BANNED_CODE, Moderation } from './src/server/moderation.ts';
import { resetWholeWorld, restoreWholeWorld, unseenReset, writeResetBackup } from './src/server/villageReset.ts';
import { RESET_CODE, RESET_HEADER } from './src/shared/villageReset.ts';
import { loadPatchNotes } from './src/server/patchnotes.ts';
import { buildCalendar } from './src/shared/eventCalendar.ts';
import { hourlyProduction } from './src/server/economyShadow.ts';
import { sanitizeAvatar } from './src/shared/avatarRules.ts';
import { chatAvatars, chatVipLevels } from './src/server/chatAuthors.ts';
import { checkRename, cleanName } from './src/shared/renameRules.ts';
import { volcanoAttackMail, volcanoDefenseMail } from './src/server/serverReports.ts';
import { fightCompanions, mailCompanions } from './src/shared/companionReport.ts';
import { gatherFightMails, type FightParty } from './src/server/gatherReports.ts';
import { MailboxFiles } from './src/server/mailboxFiles.ts';
import { reconcileEconomy } from './src/server/economyAuthority.ts';
import { buildRankings, rankingAvatars, type RankingPlayer } from './src/server/rankings.ts';
import { buildPlayerProfile } from './src/server/playerProfile.ts';
import { executeEconomyCommand } from './src/server/economyCommands.ts';
import { settleTradeLedgers } from './src/server/economyTrade.ts';
import type { AllianceTradePostDTO } from './src/shared/apiTypes.ts';
import { chargeLedger, closeOpenPosts, creditLedger, type ResourceAmounts } from './src/server/allianceEconomy.ts';
import { cancelMarketPost, completeMarketPost, createMarketPost, expireMarketPosts, peekAccept, pruneMarketPosts } from './src/server/marketPosts.ts';
import { TRADE_MIN_BONFIRE } from './src/shared/marketRules.ts';
import { botKeyValid, botSlotsLeft, createBotGuard, isReservedBotName, removableBotUids, resolveBotConfig } from './src/server/botGuard.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
// Diese Welt: Kennung, Name, Pfad und Datenordner (siehe docs/hosting.md, Abschnitt Mehrere Welten)
const WORLD = readWorldConfig(process.env, path.resolve(__dirname, 'data'));
const isProd = process.env.NODE_ENV === 'production';

// Grundschutz: Anzahl vorgeschalteter Proxys (0 = lokal/direkt, 1 = z. B. Cloud Run) und erlaubte Webseiten
const TRUST_PROXY_HOPS = parseTrustProxyHops(process.env.TRUST_PROXY);
const ALLOWED_ORIGINS = buildAllowedOrigins(process.env.ALLOWED_ORIGINS);
const MAX_WS_CONNECTIONS_PER_IP = 20;

// Dauerhafter, autoritativer Multiplayer-Weltzustand (überlebt Server-Neustarts)
const staticWorldGrid = createStaticWorldGrid();
const worldStore = new PersistentWorldStore();

/** Wochenziel "Rallye": zählt eine gestartete oder beigetretene Rallye im Buch des Spielers. */
function bumpWeeklyRally(uid: string, nowMs: number): void {
  try {
    const prev = worldStore.getEconomyLedger(uid);
    if (!prev) return;
    const next = structuredClone(prev);
    next.weekly = weeklyBump(next.weekly, 'rallies', 1, nowMs);
    worldStore.setEconomyLedger(uid, next);
  } catch (err) {
    console.warn('[weekly] counter update failed:', err);
  }
}
// Charaktere (zwei je Welt, unabhängig): Der Browser nennt den Platz im Kopf X-Character-Slot. Der Server macht daraus
// an EINER Stelle die Kennung des Charakters. Alle Schnittstellen arbeiten danach wie bisher mit identity.uid.
const characterContext = new AsyncLocalStorage<{ slot: CharacterSlot }>();
async function verifyBearerHeader(authHeader: string | undefined) {
  const account = await verifyAccountHeader(authHeader);
  return resolveCharacterIdentity(account, characterContext.getStore()?.slot ?? 1, worldStore.characters);
}
// Schattenrechnung der Wirtschaft (nur Messen und Protokollieren, siehe src/server/economyShadow.ts)
const economyLog = createFileLogSink(WORLD.dataDir);
const clientReportLog = createClientReportSink(WORLD.dataDir);
const mailboxes = new MailboxFiles(path.join(WORLD.dataDir, 'mail'));
// Zur Laufzeit angelegte Geschenkcodes (z. B. vom Discord-Bot), getrennt von der Weltdatenbank
const giftRegistry = new GiftCodeRegistry(path.join(WORLD.dataDir, 'gift-codes.json'));
const moderation = new Moderation(path.join(WORLD.dataDir, 'moderation.json'));
const economyShadow = new EconomyShadowTracker({ log: economyLog });
// Feuerschalter für die Server-Wirtschaft (M2b): auf "false" setzen, dann protokolliert der Server nur und überschreibt nichts.
const ECONOMY_AUTHORITY = process.env.ECONOMY_AUTHORITY !== 'false';
/** Stufe und Kampfkraft eines Dorfs, wie andere sie sehen: aus dem Server-Buch. Die Meldung des Browsers zählt nur ohne Buchführung. */
const villageOf = (uid: string, body: { bonfireLevel?: unknown; power?: unknown }) =>
  ECONOMY_AUTHORITY ? ledgerVillage(worldStore.getEconomyLedger(uid)) : reportedVillage(body);

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function isValidId(raw: unknown): raw is string {
  return (
    typeof raw === 'string' &&
    raw.length >= 2 &&
    raw.length <= 128 &&
    /^[a-zA-Z0-9_\-]+$/.test(raw)
  );
}

process.on('SIGTERM', () => {
  worldStore.flushSync();
  process.exit(0);
});

process.on('SIGINT', () => {
  worldStore.flushSync();
  process.exit(0);
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));
  // Test-Bots: Der Namensanfang "[Bot]" ist nur mit dem geheimen Bot-Schlüssel erlaubt (siehe docs/testbots.md)
  const BOT_CONFIG = resolveBotConfig(process.env);
  app.use('/api/v1', createBotGuard(BOT_CONFIG));
  // Test-Bots entfernen: nur mit Bot-Schlüssel, nur Dörfer mit Bot-Namen (siehe docs/testbots.md)
  app.use('/api/v1/bots/remove', createRateLimiter({ windowMs: 60_000, max: 10, keyFn: (req) => ipKey(req, TRUST_PROXY_HOPS) }));
  app.post('/api/v1/bots/remove', (req, res) => {
    if (!botKeyValid(BOT_CONFIG, req.headers['x-bot-key'])) {
      res.status(403).json({ ok: false, error: 'Nicht erlaubt.' });
      return;
    }
    const uids = removableBotUids((req.body as { uids?: unknown } | undefined)?.uids, (u) => worldStore.settlements.get(u)?.tribeName);
    const result = worldStore.removePlayers(new Set(uids));
    for (const nodeId of result.releasedNodeIds) broadcast({ type: 'world:node_occupant', payload: { nodeId, occupant: null } });
    for (const allianceId of result.removedAllianceIds) broadcast({ type: 'alliance:removed', payload: { allianceId } });
    for (const a of result.affectedAlliances) publishAllianceUpdate(a);
    if (result.removedAllianceIds.length) broadcast({ type: 'world:alliance_nodes', payload: worldStore.getAllianceNodes() });
    if (result.volcanoChanged) {
      worldStore.enrichVolcanoState(worldStore.volcanoState);
      broadcast({ type: 'world:volcano', payload: worldStore.volcanoState });
    }
    console.log(`[Bots] removed ${result.removed.length} bot village(s).`);
    res.json({ ok: true, requested: uids.length, removed: result.removed.length });
  });

  // Zugriffsbeschränkung: Nur bekannte Webseiten dürfen die API aus dem Browser ansprechen
  // (lokal, die Live-Seite und alles, was in ALLOWED_ORIGINS steht).
  app.use('/api', createCorsMiddleware(ALLOWED_ORIGINS));

  // Gewählter Charakter-Platz (1 oder 2) gilt für die ganze Anfrage
  app.use('/api', (req, res, next) => {
    const slot = parseCharacterSlot(req.header('x-character-slot'));
    if (slot === null) {
      res.status(400).json({ ok: false, code: 'bad_slot', error: 'Ungültiger Charakter-Platz.' });
      return;
    }
    characterContext.run({ slot }, next);
  });

  // Anfragelimits (großzügig gewählt, damit normales Spielen nie betroffen ist)
  app.use(
    '/api',
    createRateLimiter({ windowMs: 60_000, max: 600, keyFn: (req) => ipKey(req, TRUST_PROXY_HOPS) })
  );
  app.use(
    '/api',
    onlyPost(
      createRateLimiter({
        windowMs: 60_000,
        max: 120,
        keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS),
      })
    )
  );
  app.use(
    '/api/v1/auth/guest',
    createRateLimiter({
      windowMs: 10 * 60_000,
      max: 30,
      keyFn: (req) => ipKey(req, TRUST_PROXY_HOPS),
    })
  );
  const chatLimiter = onlyPost(
    createRateLimiter({
      windowMs: 60_000,
      max: 20,
      keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS),
    })
  );
  app.use('/api/v1/chat', chatLimiter);
  app.use('/api/v1/world/pvp', createRateLimiter({ windowMs: 60_000, max: 30, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/world/march/emote', createRateLimiter({ windowMs: 60_000, max: 20, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/world/caves', createRateLimiter({ windowMs: 60_000, max: 30, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/mailbox', createRateLimiter({ windowMs: 60_000, max: 60, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/world/boss', createRateLimiter({ windowMs: 60_000, max: 30, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/rallies/kick', createRateLimiter({ windowMs: 60_000, max: 30, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/rankings', createRateLimiter({ windowMs: 60_000, max: 30, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/alliances/chat', chatLimiter);
  app.use('/api/v1/alliances/requests', createRateLimiter({ windowMs: 60_000, max: 30, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/client/report', createRateLimiter({ windowMs: 60_000, max: 10, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/characters', createRateLimiter({ windowMs: 60_000, max: 30, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/market', createRateLimiter({ windowMs: 60_000, max: 60, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  // Trupps an Bauwerken (entsenden, zurückrufen, ausweisen, abbrechen): höchstens 20 Anfragen pro Minute je Spieler
  app.use('/api/v1/alliances/construction', onlyPost(createRateLimiter({ windowMs: 60_000, max: 20, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) })));
  app.use('/api/v1/avatars/player', createRateLimiter({ windowMs: 60_000, max: 30, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/profile', createRateLimiter({ windowMs: 60_000, max: 30, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));
  app.use('/api/v1/avatars/chat', createRateLimiter({ windowMs: 60_000, max: 30, keyFn: (req) => tokenOrIpKey(req, TRUST_PROXY_HOPS) }));

  // Gesperrte Konten: Jede angemeldete Anfrage wird abgewiesen, egal an welche Schnittstelle
  const bannedReply = (ban: { until: number | null; reason: string }) => ({ ok: false, code: BANNED_CODE, error: 'Dein Konto ist gesperrt.', until: ban.until, reason: ban.reason });
  app.use('/api/v1', (req, res, next) => {
    if (!req.headers.authorization || !moderation.anyBan(Date.now())) return next();
    void verifyAccountHeader(req.headers.authorization).then((account) => {
      const ban = account && moderation.ban(account.uid, Date.now());
      if (ban) res.status(403).json(bannedReply(ban));
      else next();
    }, next);
  });
  // Nach dem Zurücksetzen der Welt endet dieser Prozess, bis dahin nimmt er nichts mehr an
  let worldClosing = false;
  app.use('/api', (_req, res, next) => {
    if (worldClosing) res.status(503).json({ ok: false, code: 'restarting' });
    else next();
  });
  // Von der Verwaltung zurückgesetzte Dörfer: Ein Gerät mit dem alten Stand darf nichts melden, sonst käme das alte Dorf zurück
  const RESET_FREE = ['/world/migrate-guest', '/client/report', '/characters'];
  app.use('/api/v1', (req, res, next) => {
    if (!req.headers.authorization || !Object.keys(worldStore.resetMarks).length || RESET_FREE.includes(req.path)) return next();
    void verifyBearerHeader(req.headers.authorization).then((identity) => {
      const mark = identity && unseenReset(worldStore.resetMarks, identity.uid, req.header(RESET_HEADER));
      if (!mark) return next();
      // started: Auf einem anderen Gerät hat der Spieler schon neu angefangen, dann gilt dieses Dorf
      const started = Boolean(worldStore.getPlayerSave(identity.uid) || worldStore.getEconomyLedger(identity.uid));
      res.status(409).json({ ok: false, code: RESET_CODE, error: 'Dein Dorf wurde zurückgesetzt', mark, started });
    }, next);
  });
  const MUTED = { ok: false, code: 'muted', error: 'Du bist im Chat stummgeschaltet.' };

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  const wsConnections = new ConnectionCounter();
  // Sicherheit (Fund M3): Neue Verbindungen je Adresse begrenzen (jede kostet einen Weltschnappschuss und eine Meldung an alle)
  const wsConnectAllowed = createHitLimiter(60_000, 30);
  // Geschenkcodes: höchstens 15 Einlöse-Versuche je Adresse in 10 Minuten (gegen Durchprobieren)
  const giftAttemptAllowed = createHitLimiter(10 * 60_000, 15);
  // Sicherheit (Fund M2): Neue Gast-Identitäten je Adresse und Tag begrenzen
  const newGuestAllowed = createHitLimiter(24 * 60 * 60_000, 60);

  server.on('upgrade', (request, socket, head) => {
    const pathname = (request.url || '').split('?')[0];
    if (pathname === '/ws') {
      // Sicherheit (Fund N): Fremde Webseiten dürfen im Browser eines Spielers keine Verbindung öffnen
      if (!isWebSocketOriginAllowed(request.headers.origin, request.headers.host, ALLOWED_ORIGINS)) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      // Begrenzung gleichzeitiger Verbindungen pro Adresse (mehrere Browser-Tabs bleiben möglich)
      const clientIp = getClientIpFromRaw(
        request.socket.remoteAddress,
        request.headers['x-forwarded-for'],
        TRUST_PROXY_HOPS
      );
      if (!wsConnectAllowed(clientIp)) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      if (!wsConnections.tryAcquire(clientIp, MAX_WS_CONNECTIONS_PER_IP)) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      let released = false;
      socket.once('close', () => {
        if (!released) {
          released = true;
          wsConnections.release(clientIp);
        }
      });
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  const socketUidMap = new WeakMap<WebSocket, string>();

  function getOnlineCount(): number {
    let count = 0;
    wss.clients.forEach((c) => {
      if (c.readyState === WebSocket.OPEN) count++;
    });
    return count;
  }

  function broadcast(event: RealtimeEvent) {
    const raw = JSON.stringify(event);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    });
  }

  function sendToUid(uid: string, event: RealtimeEvent) {
    const raw = JSON.stringify(event);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN && socketUidMap.get(client) === uid) {
        client.send(raw);
      }
    });
  }

  function sendToAllianceMembers(allianceId: string, event: RealtimeEvent) {
    const alliance = worldStore.alliances.get(allianceId);
    if (!alliance) return;
    const memberUids = new Set(alliance.members.map((m) => m.uid));
    const raw = JSON.stringify(event);
    wss.clients.forEach((client) => {
      if (client.readyState !== WebSocket.OPEN) return;
      const clientUid = socketUidMap.get(client);
      if (clientUid && memberUids.has(clientUid)) {
        client.send(raw);
      }
    });
  }

  function publishAllianceUpdate(alliance: AllianceDTO) {
    broadcast({ type: 'alliance:summary', payload: worldStore.toAllianceSummary(alliance) });
    sendToAllianceMembers(alliance.allianceId, { type: 'alliance:detail', payload: alliance });
  }

  /** Beitrittsanfragen aus Sicht eines Spielers. Fremde Anfragen sehen nur R4 und R5 der betroffenen Allianz. */
  function joinRequestView(uid: string, nowMs = Date.now()): JoinRequestViewDTO {
    const alliance = worldStore.getAllianceByUid(uid);
    const rank = alliance?.members.find((m) => m.uid === uid)?.rank ?? 1;
    const incoming = !alliance || !canEditAllianceSettings(rank) ? [] : worldStore.joinRequests.open
      .filter((r) => r.allianceId === alliance.allianceId && isOpen(r, nowMs))
      .map((r) => {
        const settlement = worldStore.settlements.get(r.uid);
        return {
          uid: r.uid,
          tribeName: settlement?.tribeName || 'Glutstamm',
          ...villageOf(r.uid, settlement ?? {}),
          createdAt: r.createdAt,
          expiresAt: r.createdAt + JOIN_RULES.lifetimeMs,
        };
      });
    return { ...joinViewFor(worldStore.joinRequests, uid, nowMs), incoming };
  }

  const publishJoinRequests = (uids: Iterable<string>) => {
    for (const uid of new Set(uids)) sendToUid(uid, { type: 'alliance:requests', payload: joinRequestView(uid) });
  };
  const allianceLeaderUids = (allianceId: string): string[] =>
    (worldStore.alliances.get(allianceId)?.members ?? []).filter((m) => canEditAllianceSettings(m.rank)).map((m) => m.uid);

  setInterval(() => {
    const expired = pruneJoinRequests(worldStore.joinRequests, Date.now());
    if (!expired.length) return;
    worldStore.schedulePersist();
    publishJoinRequests(expired.flatMap((r) => [r.uid, ...allianceLeaderUids(r.allianceId)]));
  }, 5 * 60_000).unref?.();

  function appendAllianceSystemNotice(allianceId: string, text: string, nowMs: number) {
    const msg: AllianceChatMessageDTO = {
      messageId: `alisys_${nowMs}_${Math.floor(Math.random() * 9999)}`,
      allianceId,
      uid: 'system_alliance',
      tribeName: 'Allianz-Chronik',
      rank: 5,
      text: sanitizeText(text, 240),
      isSystem: true,
      createdAt: nowMs,
    };
    worldStore.appendAllianceChat(msg);
    sendToAllianceMembers(allianceId, { type: 'alliance:chat', payload: msg });
  }

  // Gemeinsame Dino-Welt (Aufgabe 10 C): Jagden, die angekommen sind, abschließen und Änderungen an alle melden.
  const dinoToSpawn = (d: WorldDinoDTO): WorldDynamicSpawnDTO => ({
    key: `dino:${d.id}`, kind: 'dino', id: d.id, xPct: d.xPct, yPct: d.yPct, speciesId: d.speciesId, level: d.level,
    spawnVersion: d.spawnVersion, updatedAt: d.updatedAt, busy: !!d.engagedBy,
  });
  // Gemeinsame Sammelstellen-Welt (Aufgabe 10 D): Vorrat, leere Stellen neu setzen, Änderungen an alle melden.
  const nodeToSpawn = (x: WorldNodeDTO): WorldDynamicSpawnDTO => ({
    key: `node:${x.id}`, kind: 'node', id: x.id, xPct: x.xPct, yPct: x.yPct, resource: x.resource, level: x.level,
    capacity: x.capacity, remaining: x.remaining, spawnVersion: x.spawnVersion, updatedAt: x.updatedAt,
  });
  /** Rallye speichern und melden. Truppen und Stärke der Teilnehmer gehen nur die eigene Allianz etwas an. */
  function publishRally(rally: RallyDTO) {
    worldStore.saveRally(rally);
    sendToAllianceMembers(rally.allianceId, { type: 'rally:update', payload: rally });
  }

  const battleLookup: BattleLookup = {
    ledger: (uid) => worldStore.getEconomyLedger(uid),
    tag: (uid) => worldStore.getAllianceByUid(uid)?.tag,
    fallenOf: splitFallen,
  };
  /** Kämpfe von Rallyes am Vulkan, bis die Berichte geschrieben sind (gleich beim nächsten Durchgang). Nach einem Neustart bleibt der kurze Bericht. */
  const volcanoBattles = new Map<string, BattleReport>();
  const rallyBattle = (rally: RallyDTO) => volcanoBattles.get(rally.rallyId) ?? bossRallyBattle(rally, battleLookup);
  const tileOf = (xPct: number, yPct: number) => ({ x: Math.round((xPct / 100) * WORLD_GRID_COLS), y: Math.round((yPct / 100) * WORLD_GRID_ROWS) });

  /** Trupps, die zu Hause sind: Der Server bucht und berichtet selbst, auch wenn der Spieler gerade nicht da ist. */
  function settleRallyReturns(rally: RallyDTO, nowMs: number): RallyDTO {
    const settled = ECONOMY_AUTHORITY ? settleReturns(rally, nowMs, (uid) => worldStore.getEconomyLedger(uid), (uid, ledger) => worldStore.setEconomyLedger(uid, ledger), rallyBattle) : null;
    if (!settled) return rally;
    publishRally(settled.rally);
    for (const { uid, mail } of settled.mails) mailboxes.deliver(uid, mail);
    if (settled.rally.participants.every((p) => p.claimed)) volcanoBattles.delete(rally.rallyId);
    return settled.rally;
  }

  // Atomar im Node-Event-Loop: erst evaluating, dann resolved
  function resolveRally(rally: RallyDTO, nowMs: number): RallyDTO {
    const evaluating: RallyDTO = { ...rally, status: 'evaluating' };
    worldStore.saveRally(evaluating);
    const { battleResult, updatedTarget } = evaluateRallyCombat(evaluating, nowMs);
    const resolved: RallyDTO = { ...evaluating, status: 'resolved', battleResult, target: updatedTarget };
    publishRally(resolved);
    return resolved;
  }

  // Boss-Dinos: auch wenn niemand zuschaut, werden fällige Rallyes ausgewertet und die Bosse aktualisiert
  const BOSS_UNLOCK_ALL = process.env.BOSS_UNLOCK_ALL === 'true';
  // Nur zum Testen: Rallyes ohne Mitstreiter werden nicht storniert
  const RALLY_ALLOW_SOLO = process.env.RALLY_ALLOW_SOLO === 'true';
  const bossPayload = (nowMs: number) => ({
    bosses: visibleBosses(worldStore.bossWorld),
    nextUnlockAt: BOSS_UNLOCK_ALL ? null : nextBossUnlockAt(worldStore.bossWorld.startedAt, nowMs),
  });
  const fireRainPayload = (nowMs: number) => fireRainView(worldStore.fireRain, worldStore.fireRainWindow(nowMs));
  const fireChunkById = (id: unknown) => worldStore.fireRain.chunks.find((c) => c.id === id);
  /** Die für andere sichtbare Marschlinie einer Jagd oder eines Sammelzugs mit verkürzen. */
  function shortenPublicMarch(uid: string, marchId: string, pct: number) {
    const march = worldStore.activeMarches.get(marchId);
    const nowMs = Date.now();
    if (!march || march.uid !== uid || march.kind === 'rally' || march.endsAt <= nowMs) return;
    const next = { ...march, endsAt: march.endsAt - Math.floor((march.endsAt - nowMs) * pct) };
    worldStore.upsertMarch(next);
    broadcast({ type: 'world:march', payload: next });
  }

  /** Rallye-Märsche (hin zum Starter, zurück) für alle auf der Karte sichtbar halten. */
  function syncRallyMarches(nowMs: number) {
    const tribes = new Map([...worldStore.settlements.values()].map((x) => [x.uid, x.tribeName] as const));
    const wanted = new Map(rallyMarches(worldStore.rallies.values(), nowMs, tribes).map((m) => [m.marchId, m]));
    for (const m of worldStore.activeMarches.values()) {
      if (m.kind !== 'rally' || wanted.has(m.marchId)) continue;
      worldStore.upsertMarch({ ...m, status: 'completed' });
      broadcast({ type: 'world:march', payload: { ...m, status: 'completed' } });
    }
    for (const m of wanted.values()) {
      if (worldStore.activeMarches.get(m.marchId)?.endsAt === m.endsAt) continue;
      worldStore.upsertMarch(m);
      broadcast({ type: 'world:march', payload: m });
    }
  }

  function updateBossesAndBroadcast(nowMs: number) {
    syncRallyMarches(nowMs);
    const cancelled = RALLY_ALLOW_SOLO ? [] : cancelLoneRallies(worldStore.rallies.values(), nowMs);
    for (const rally of cancelled) publishRally(rally);
    for (const rally of [...worldStore.rallies.values()]) {
      if (rally.target.type === 'volcano' && !isCaveId(rally.target.targetId) && isRallyDueForResolution(rally, nowMs)) resolveVolcanoRally(rally, nowMs);
      if (rally.target.type === 'dodo' && isRallyDueForResolution(rally, nowMs)) resolveDodoRally(rally, nowMs);
    }
    // Boss-Rallyes nur hier auswerten, damit die Reihenfolge der Ankunft gilt
    const fought = resolveBossRallies(worldStore.bossWorld, worldStore.rallies.values(), nowMs, evaluateRallyCombat);
    for (const rally of fought) publishRally(rally);
    if (worldStore.updateBossWorld(nowMs, BOSS_UNLOCK_ALL) || fought.length > 0) broadcast({ type: 'world:bosses', payload: bossPayload(nowMs) });
    for (const rally of [...worldStore.rallies.values()]) settleRallyReturns(rally, nowMs);
  }

  function settleDinosAndBroadcast(nowMs: number) {
    const newRain = worldStore.settleFireRainWorld(nowMs) && fireRainPayload(nowMs);
    if (newRain) {
      broadcast({ type: 'world:fire_rain', payload: newRain });
      publishServerEvent(fireRainStartMessage(newRain), 'world', nowMs);
    }
    for (const d of worldStore.settleDinoWorld(nowMs)) broadcast({ type: 'world:spawn_update', payload: dinoToSpawn(d) });
    const nodes = worldStore.settleNodeWorld(nowMs, Math.random, (fight) => {
      for (const { uid, mail } of gatherFightMails(fight, fightParty)) mailboxes.deliver(uid, mail);
    });
    for (const x of nodes) {
      broadcast({ type: 'world:spawn_update', payload: nodeToSpawn(x) });
      syncNodeOccupant(x, nowMs);
    }
    // Beim Kampf um eine Stelle kann der Ring des Angreifers erloschen sein
    if (nodes.length > 0) for (const uid of worldStore.settlements.keys()) broadcastShield(uid);
    // Die Welt wächst mit der Zahl der aktiven Spieler (neue Dinos und Stellen im Startgebiet)
    const grown = worldStore.growWorld(nowMs);
    for (const d of grown.dinos) broadcast({ type: 'world:spawn_update', payload: dinoToSpawn(d) });
    for (const x of grown.nodes) broadcast({ type: 'world:spawn_update', payload: nodeToSpawn(x) });
  }
  /** Name, Allianz und Dorf eines Spielers für einen Kampfbericht. */
  function fightParty(uid: string): FightParty {
    const s = worldStore.settlements.get(uid);
    return { name: s?.tribeName || 'Fremdstamm', tag: worldStore.getAllianceByUid(uid)?.tag, tile: { x: s?.tileX ?? INITIAL_SETTLEMENT_TILE_X, y: s?.tileY ?? INITIAL_SETTLEMENT_TILE_Y } };
  }
  // Besetzer der Sammelstellen kommen aus der Server-Rechnung (nicht mehr aus Browser-Meldungen)
  function syncNodeOccupant(x: WorldNodeDTO, nowMs: number) {
    const h = x.holder && x.holder.gatherEndsAt > nowMs ? x.holder : null;
    const job = h ? worldStore.getEconomyLedger(h.uid)?.world?.gathers?.find((g) => g.id === h.marchId) : undefined;
    const prev = worldStore.nodeOccupants.get(x.id);
    if (!h || !job || !job.resolved) {
      if (prev) {
        worldStore.nodeOccupants.delete(x.id);
        broadcast({ type: 'world:node_occupant', payload: { nodeId: x.id, occupant: null } });
      }
      return;
    }
    // Nach einem abgewehrten Angriff ist es derselbe Trupp, aber mit weniger Soldaten
    if (prev && prev.marchId === h.marchId && prev.squadPower === job.squadPower) return;
    const occ: WorldNodeOccupantDTO = {
      nodeId: x.id, uid: h.uid, tribeName: worldStore.settlements.get(h.uid)?.tribeName || 'Urzeit-Stamm', marchId: h.marchId,
      squadPower: job.squadPower, heroIds: [...job.heroIds], heroNames: [], troops: { ...job.troops },
      startedAt: h.arriveAt, endsAt: h.gatherEndsAt, targetAmount: job.amount, resource: x.resource,
    };
    worldStore.nodeOccupants.set(x.id, occ);
    broadcast({ type: 'world:node_occupant', payload: { nodeId: x.id, occupant: occ } });
  }

  // Sicherheit (Fund M3): Der Weltschnappschuss wird höchstens alle 2 Sekunden neu gebaut; Uhr und Online-Zahl sind immer aktuell.
  const worldSnapshotMemo = createTtlMemo<ReturnType<typeof buildWorldSnapshotFresh>>(2000);
  function buildWorldSnapshot() {
    return { ...worldSnapshotMemo(buildWorldSnapshotFresh), serverTimeMs: Date.now(), onlinePlayers: getOnlineCount() };
  }

  function buildWorldSnapshotFresh() {
    const nowMs = Date.now();
    settleDinosAndBroadcast(nowMs);
    updateBossesAndBroadcast(nowMs);
    worldStore.pruneExpiredMarches(nowMs);
    const volcanoSync = worldStore.syncVolcanoCycle(nowMs);
    return {
      serverTimeMs: nowMs,
      worldStartedAt: worldStore.bossWorld.startedAt,
      onlinePlayers: getOnlineCount(),
      settlements: Array.from(worldStore.settlements.values()),
      marches: Array.from(worldStore.activeMarches.values()),
      chat: worldStore.chatHistory.slice(-120),
      trades: worldStore.getRecentTrades(),
      nodeOccupants: Array.from(worldStore.nodeOccupants.values()),
      dynamicSpawns: [...Array.from(worldStore.dynamicSpawns.values()), ...Object.values(worldStore.dinoWorld).map(dinoToSpawn), ...Object.values(worldStore.nodeWorld).map(nodeToSpawn)],
      volcano: volcanoSync.state,
      nests: Object.values(worldStore.nests),
      alliances: worldStore.getAllianceSummaries(DEFAULT_ACTIVE_SERVER_ID),
      allianceNodes: worldStore.getAllianceNodes(),
      ...bossPayload(nowMs),
      fireRain: fireRainPayload(nowMs),
      caves: worldStore.cavesDTO(nowMs) ?? undefined,
      plannedEvents: plannedForCalendar(worldStore.eventPlan, worldStore.eventClock(), nowMs),
    };
  }

  function publishServerEvent(
    text: string,
    eventCategory: ServerEventCategory,
    nowMs = Date.now()
  ) {
    const clean = sanitizeText(text, 280);
    if (!clean) return;
    const sysMsg: WorldChatMessageDTO = {
      messageId: `srv_evt_${eventCategory}_${nowMs}_${Math.floor(Math.random() * 9999)}`,
      uid: 'system_caldera',
      tribeName: 'Server Ereignisse',
      bonfireLevel: 25,
      text: clean,
      channel: 'server_events',
      isSystem: true,
      eventCategory,
      createdAt: nowMs,
    };
    worldStore.appendChat(sysMsg);
    broadcast({ type: 'chat:message', payload: sysMsg });
  }

  setInterval(() => {
    settleDinosAndBroadcast(Date.now());
    updateBossesAndBroadcast(Date.now());
  }, 3000);

  // Dinoschwärme: Nester einer anderen Seite verwunden alle 30 Sekunden die Vulkan-Besatzung
  let nextSwarmAt = 0;
  const gridPct = (value: number, max: number) => (value / max) * 100;
  function runSwarms(nowMs: number) {
    const v = worldStore.volcanoState;
    const flying = nextSwarmAt > 0;
    const tick = tickSwarms(v, worldStore.nests, nextSwarmAt, nowMs);
    nextSwarmAt = tick.nextAt;

    if (tick.arrived > 0) {
      const { next, lost } = swarmStrike(garrisonContributions(v), v.garrisonCapacity ?? 0, tick.arrived);
      for (const [uid, troops] of Object.entries(lost)) {
        const ledger = ECONOMY_AUTHORITY ? worldStore.getEconomyLedger(uid) : undefined;
        if (!ledger?.troops || troops.slinger + troops.clubman + troops.dinorider === 0) continue;
        queueSwarmCasualties(ledger, troops, nowMs);
        worldStore.setEconomyLedger(uid, ledger);
      }
      applyGarrison(v, next);
      v.updatedAt = nowMs;
      worldStore.setVolcanoState(v);
      broadcast({ type: 'world:volcano', payload: v });
    }

    for (const nest of tick.launched) {
      const march: WorldMarchDTO = {
        marchId: `swarm_${nest.id}`,
        uid: 'swarm',
        tribeName: 'Dinoschwarm',
        kind: 'swarm',
        fromX: gridPct(nest.x, WORLD_GRID_COLS),
        fromY: gridPct(nest.y, WORLD_GRID_ROWS),
        toX: 50,
        toY: 50,
        targetLabel: 'Dinoschwarm',
        startedAt: nowMs,
        endsAt: nowMs + SWARM_INTERVAL_MS,
        status: 'active',
      };
      worldStore.upsertMarch(march);
      broadcast({ type: 'world:march', payload: march });
    }
    if (!flying && tick.launched.length > 0) publishServerEvent('🦖 Dinoschwärme greifen die Besatzung der Vulkan-Zitadelle an!', 'volcano', nowMs);
  }

  setInterval(() => runSwarms(Date.now()), 3000);

  // Automatische 4-Wochen-Zyklus-Überwachung (Vulkan) & Allianz-Sammelstellen-Ernte
  function syncVolcanoAndBroadcast(nowMs: number) {
    const synced = worldStore.syncVolcanoCycle(nowMs);
    if (synced.changed) {
      broadcast({ type: 'world:volcano', payload: synced.state });
      broadcast({ type: 'world:nests', payload: Object.values(worldStore.nests) });
      if (synced.announcement) {
        publishServerEvent(synced.announcement, 'volcano', nowMs);
      }
    }
  }
  setInterval(() => {
    const nowMs = Date.now();
    syncVolcanoAndBroadcast(nowMs);

    const harvested = worldStore.harvestAllianceNodes(nowMs);
    if (harvested.nodesUpdated) {
      broadcast({ type: 'world:alliance_nodes', payload: worldStore.getAllianceNodes() });
    }
    for (const aid of harvested.changedAllianceIds) {
      const ali = worldStore.alliances.get(aid);
      if (ali) {
        publishAllianceUpdate(ali);
      }
    }
  }, 15000);

  wss.on('connection', (ws) => {
    // Fehlerhafte Verbindungen (z. B. Scanner mit ungültigen Frames) dürfen den Server nie abstürzen lassen
    ws.on('error', (err) => console.warn('[ws] Verbindungsfehler:', (err as Error).message));
    const messageBudget = createMessageBudget(30, 10_000);
    const initEvent: RealtimeEvent = { type: 'world:init', payload: buildWorldSnapshot() };
    ws.send(JSON.stringify(initEvent));
    broadcast({
      type: 'world:presence',
      payload: { onlinePlayers: getOnlineCount(), serverTimeMs: Date.now() },
    });

    ws.on('message', async (raw) => {
      if (!messageBudget()) {
        ws.close(1008, 'Zu viele Nachrichten');
        return;
      }
      try {
        const text = typeof raw === 'string' ? raw : raw.toString('utf8');
        if (text.length > 8192) return;
        const parsed = JSON.parse(text) as { type?: string; token?: string };
        if (parsed?.type === 'auth' && typeof parsed.token === 'string' && parsed.token.trim().length > 8) {
          const wsSlot = parseCharacterSlot((parsed as { slot?: unknown }).slot) ?? 1;
          const identity = await characterContext.run({ slot: wsSlot }, () => verifyBearerHeader(`Bearer ${parsed.token!.trim()}`));
          if (identity && moderation.ban(identity.uid, Date.now())) {
            ws.close(4003, BANNED_CODE);
            return;
          }
          if (identity && ws.readyState === WebSocket.OPEN) {
            socketUidMap.set(ws, identity.uid);
            const myAlliance = worldStore.getAllianceByUid(identity.uid);
            if (myAlliance) {
              ws.send(JSON.stringify({ type: 'alliance:detail', payload: myAlliance } satisfies RealtimeEvent));
            }
            ws.send(JSON.stringify({ type: 'alliance:requests', payload: joinRequestView(identity.uid) } satisfies RealtimeEvent));
          }
        }
      } catch {
        // ignore malformed client socket messages
      }
    });

    ws.on('close', () => {
      socketUidMap.delete(ws);
      broadcast({
        type: 'world:presence',
        payload: { onlinePlayers: getOnlineCount(), serverTimeMs: Date.now() },
      });
    });
  });

  // ==================== DOKUMENTIERTE SPIEL-API (/api/v1/...) ====================

  // 1. Server-Status & autoritative Server-Uhr
  // Serverzeit: Alle Spieler richten ihre Spieluhr nach dieser Zeit (Aufgabe 7), nicht nach der Geräteuhr.
  // Absturz- und Verbindungsmeldungen der Geräte (nur mit Anmeldung, landen in data/client-reports.log)
  app.post('/api/v1/client/report', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Nicht angemeldet.' });
      return;
    }
    const report = sanitizeClientReport(req.body);
    if (!report) {
      res.status(400).json({ ok: false, error: 'Ungültige Meldung.' });
      return;
    }
    clientReportLog({
      at: new Date().toISOString(),
      uid: identity.uid,
      agent: sanitizeText(req.headers['user-agent'], 200),
      ...report,
    });
    res.json({ ok: true });
  });

  app.get('/api/v1/time', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, serverTimeMs: Date.now() });
  });

  // Gebiete der Weltkarte: welche Phase läuft (Serverzeit seit Serverstart)
  const testPhase = testPhaseFrom(process.env.WORLD_PHASE, isProd);
  if (testPhase) console.warn(`[zones] TEST MODE: world phase is fixed to ${testPhase} (WORLD_PHASE).`);
  const currentPhase = () => zoneStatus(worldStore.bossWorld.startedAt, Date.now(), testPhase).phase;
  // Nichts Neues erscheint im Nebel, und dort lässt sich nichts angreifen
  const isOpenAt = (xPct: number, yPct: number) => isPointOpen(xPct * 12, yPct * 12, currentPhase());
  worldStore.spawnAllowed = (gx, gy) => isPointOpen(gx, gy, currentPhase());
  const FOG_ERROR = 'Dieses Gebiet liegt noch im Nebel.';

  // Mehrere Welten: öffentliche Kurzinfo dieser Welt und die Liste aller Welten (Datei WORLDS_FILE)
  app.get('/api/v1/world/info', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      id: WORLD.id,
      name: WORLD.name,
      path: WORLD.basePath,
      players: worldStore.settlements.size,
      online: getOnlineCount(),
      phase: currentPhase(),
      startedAt: worldStore.bossWorld.startedAt,
      serverTimeMs: Date.now(),
    });
  });
  let worldsCache: { at: number; list: ReturnType<typeof parseWorldsRegistry> } = { at: 0, list: [] };
  const readWorlds = () => {
    const now = Date.now();
    if (now - worldsCache.at < 10_000) return worldsCache.list;
    let list: ReturnType<typeof parseWorldsRegistry> = [];
    const file = process.env.WORLDS_FILE;
    if (file) {
      try {
        list = parseWorldsRegistry(JSON.parse(fs.readFileSync(file, 'utf8')));
      } catch (err) {
        console.warn('[worlds] Welten-Liste unlesbar:', (err as Error).message);
      }
    }
    if (!list.some((w) => w.id === WORLD.id)) list.unshift({ id: WORLD.id, name: WORLD.name, path: WORLD.basePath });
    worldsCache = { at: now, list };
    return list;
  };
  app.get('/api/v1/worlds', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, current: WORLD.id, worlds: readWorlds() });
  });
  app.get('/api/v1/world/zones', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, ...zoneStatus(worldStore.bossWorld.startedAt, Date.now(), testPhase) });
  });

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'dinosaur-survival-server',
      apiVersion: 'v1',
      firebaseProjectLinked: Boolean(FIREBASE_PROJECT_ID),
      persistentStoreActive: true,
      serverTimeMs: Date.now(),
      onlinePlayers: getOnlineCount(),
      settlementsCount: worldStore.settlements.size,
      savesCount: worldStore.playerSaves.size,
    });
  });

  // 2. Zentrale Spielkonfiguration (Single Source of Truth für alle Clients)
  app.get('/api/v1/config', (_req, res) => {
    res.json({
      serverTimeMs: Date.now(),
      config: getPublicGameConfig(),
    });
  });

  // 3. Signierte Gast-Sitzung anfordern (sofort online spielbar ohne Account-Zwang)
  app.post('/api/v1/auth/guest', (req, res) => {
    const body = (req.body || {}) as { existingGuestUid?: string; recoveryKey?: string };
    if (!body.existingGuestUid && !newGuestAllowed(getClientIp(req, TRUST_PROXY_HOPS))) {
      res.status(429).json({ ok: false, error: 'Von dieser Adresse wurden heute zu viele neue Konten angelegt. Bitte morgen erneut versuchen.' });
      return;
    }
    const issued = issueGuestSessionToken(body.existingGuestUid, body.recoveryKey);
    res.json({
      ok: true,
      uid: issued.uid,
      token: issued.token,
      expiresAtMs: issued.expiresAtMs,
      recoveryKey: issued.recoveryKey,
      isNewIdentity: issued.isNewIdentity,
      serverTimeMs: Date.now(),
    });
  });

  // 4. Serverseitiger Spielstand (Lesen & Speichern — geschützt durch Firebase ID-Token oder Gast-Token)
  app.get('/api/v1/player/save', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const rawSave = worldStore.getPlayerSave(identity.uid);
    // M6a: Wirtschaftswerte im Spielstand kommen aus dem Server-Buch
    const save = ECONOMY_AUTHORITY
      ? saveForClient(identity.uid, rawSave, worldStore.getEconomyLedger(identity.uid), worldStore.settlements.get(identity.uid))
      : rawSave;
    res.json({
      ok: true,
      uid: identity.uid,
      provider: identity.provider,
      save,
      serverTimeMs: Date.now(),
    });
  });

  app.post('/api/v1/player/save', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const body = (req.body || {}) as {
      schemaVersion?: number;
      tribeName?: string;
      state?: unknown;
      reset?: boolean;
      page?: unknown;
      takeOver?: unknown;
    };
    if (!body.state || typeof body.state !== 'object' || Array.isArray(body.state)) {
      res.status(400).json({ ok: false, error: 'Ungültiger Spielstand.' });
      return;
    }
    const stateObj = body.state as Record<string, unknown>;
    if (stateObj.resetVersion !== CLEAN_START_RESET_VERSION) {
      res.status(409).json({
        ok: false,
        error: 'Veraltete Spielstand-Version abgelehnt.',
        serverTimeMs: Date.now(),
      });
      return;
    }
    // Eine Seite, die nicht mehr dran ist, überschreibt den Spielstand nicht mit ihrem alten
    if (isPlayedElsewhere(worldStore.getEconomyLedger(identity.uid), pageIdOf(body.page), body.takeOver === true || body.reset === true)) {
      res.status(409).json({ ok: false, code: OTHER_PLACE_CODE, error: 'Dein Dorf ist gerade woanders offen' });
      return;
    }
    // Ohne Buch gilt dieselbe Grenze wie beim ersten Abgleich, sonst rutscht hier ein fremder oder erfundener Spielstand hinein
    if (ECONOMY_AUTHORITY && importMode() === 'fresh' && (body.reset || !worldStore.getEconomyLedger(identity.uid))) {
      const fresh = checkFreshImport(stateObj);
      if (!fresh.ok) {
        res.status(403).json({ ok: false, code: 'import_rejected', error: fresh.reason });
        return;
      }
    }
    const schemaVersion = Math.max(1, Math.min(50, Math.floor(Number(body.schemaVersion || 1))));
    // Der Name des Dorfs steht fest und ändert sich nur über den Befehl `rename`
    const tribeName = worldStore.settlements.get(identity.uid)?.tribeName || cleanName(body.tribeName) || 'Glutstamm';
    const nowMs = Date.now();
    if (body.reset) {
      const resetRes = worldStore.resetPlayerWorldState(identity.uid, { tribeName });
      for (const nodeId of resetRes.releasedNodeIds) {
        broadcast({ type: 'world:node_occupant', payload: { nodeId, occupant: null } });
      }
      if (resetRes.volcanoChanged) {
        broadcast({ type: 'world:volcano', payload: worldStore.volcanoState });
      }
      if (resetRes.settlement) {
        broadcast({ type: 'world:settlement', payload: resetRes.settlement });
      }
      if (resetRes.affectedAlliance) {
        publishAllianceUpdate(resetRes.affectedAlliance);
      }
    }
    const record = {
      uid: identity.uid,
      schemaVersion,
      tribeName,
      // M6a: Wirtschaftswerte im gespeicherten Spielstand kommen aus dem Server-Buch, nicht aus dem Browser
      state: ECONOMY_AUTHORITY ? overlayLedgerOnState(stateObj, worldStore.getEconomyLedger(identity.uid)) : stateObj,
      updatedAt: nowMs,
    };
    const saved = worldStore.upsertPlayerSave(record);
    if (saved) {
      // Vergleich mit der Vorausrechnung (verändert nichts, fängt Fehler selbst ab)
      economyShadow.observe(identity.uid, stateObj, nowMs, { reset: Boolean(body.reset) });
    }
    res.json({
      ok: true,
      uid: identity.uid,
      updatedAt: nowMs,
      serverTimeMs: nowMs,
    });
  });

  // 4.5 Serverseitige Wirtschaftsdaten lesen (nur eigene, aus Anmelde-Token)
  app.get('/api/v1/economy/state', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const uid = identity.uid;
    const economy = worldStore.getPlayerEconomy(uid);
    // Hat der Server ein Wirtschaftsbuch, liefert er den maßgeblichen Rohstoffbestand daraus.
    const ledger = worldStore.getEconomyLedger(uid);
    res.json({
      ok: true,
      economy: ledger ? { ...economy, resources: { ...ledger.resources }, lastUpdatedAt: ledger.atMs } : economy,
      serverTimeMs: Date.now(),
    });
  });

  // Wochenziele: Zähler zählt der Server, hier nur Lesen (Spieler nur aus dem Token)
  app.get('/api/v1/weekly', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const now = Date.now();
    const ledger = worldStore.getEconomyLedger(identity.uid);
    const hourly = ledger
      ? hourlyProduction({ resources: ledger.resources, ember: ledger.ember, morale: ledger.morale, pop: ledger.pop, buildings: ledger.buildings }, ledger.inputs)
      : undefined;
    res.json({ ok: true, weekly: weeklyView(ledger?.weekly, now, hourly), serverTimeMs: now });
  });

  // 4.6 Wirtschafts-Abgleich (M2b): Server führt den Rohstoffbestand, Browser meldet Stand und Gutschriften
  app.post('/api/v1/economy/sync', async (req, res) => {
    try {
      const identity = await verifyBearerHeader(req.headers.authorization);
      if (!identity) {
        res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
        return;
      }
      const body = (req.body || {}) as { state?: unknown; claims?: unknown; page?: unknown; takeOver?: unknown };
      const nowMs = Date.now();
      const result = reconcileEconomy(
        worldStore.getEconomyLedger(identity.uid),
        body.state,
        body.claims,
        identity.uid,
        nowMs,
        { authoritative: ECONOMY_AUTHORITY, importMode: importMode(), claimsClosed: true, allianceBonus: allianceEconomyBonusFor(worldStore.getAllianceByUid(identity.uid)), page: pageIdOf(body.page), takeOver: body.takeOver === true }
      );
      if (!result.ok) {
        res.status(result.code === OTHER_PLACE_CODE ? 409 : result.code === 'import_rejected' ? 403 : 400).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      worldStore.setEconomyLedger(identity.uid, result.ledger);
      const d = result.diagnostics;
      if (Object.keys(d.surplus).length > 0 || d.claimIssues.length > 0 || d.mode === 'offline') {
        economyLog(
          JSON.stringify({
            t: new Date(nowMs).toISOString(),
            sync: true,
            uid: identity.uid,
            mode: d.mode,
            authoritative: ECONOMY_AUTHORITY,
            surplus: d.surplus,
            spends: d.spends,
            claimIssues: d.claimIssues,
          })
        );
      }
      // Sagt dem Shop-Fenster, ob Kaufen (ohne Bezahlung, nur Testbetrieb) erlaubt ist
      res.json({ ...result.response, rallies: boundRallies(worldStore.rallies.values(), identity.uid), shopEnabled: testShopAllowed() });
    } catch (err) {
      console.error('[economy/sync] Fehler:', err);
      res.status(500).json({ ok: false, error: 'Wirtschafts-Abgleich fehlgeschlagen.' });
    }
  });

  // 4.7 Wirtschafts-Befehle (M3a): Der Browser schickt eine Absicht, der Server prüft und führt aus
  app.post('/api/v1/economy/command', async (req, res) => {
    try {
      const identity = await verifyBearerHeader(req.headers.authorization);
      if (!identity) {
        res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
        return;
      }
      if (!ECONOMY_AUTHORITY) {
        res.status(409).json({ ok: false, code: 'disabled', error: 'Server-Befehle sind abgeschaltet.' });
        return;
      }
      const body = (req.body || {}) as { type?: unknown; tier?: unknown; buildingId?: unknown; itemId?: unknown; count?: unknown; points?: unknown; techId?: unknown; code?: unknown; targetId?: unknown; expeditionId?: unknown; squadPower?: unknown; heroes?: unknown; banner?: unknown; heroId?: unknown; smallAmethyst?: unknown; largeAmethyst?: unknown; itemIds?: unknown; slot?: unknown; branch?: unknown; idx?: unknown; generalShards?: unknown; injured?: unknown; revive?: unknown; troopType?: unknown; fromTier?: unknown; heroResearchPct?: unknown; vipBuildSpeedPct?: unknown; freeFinishSec?: unknown; speciesId?: unknown; dinoLevel?: unknown; huntTroops?: unknown; depth?: unknown; companionId?: unknown; companionSkill?: unknown };
      const COMMAND_TYPES = [
        'build_start',
        'build_finish_free',
        'build_speedup_item',
        'build_speedup_sapphires',
        'build_unlock_second_queue',
        'build_activate_permanent_queue',
        'open_crate',
        'vip_use_token',
        'vip_buy_points',
        'vip_claim_daily',
        'claim_daily_login',
        'research_start',
        'research_finish_free',
        'research_speedup_item',
        'research_speedup_sapphires',
        'troop_train',
        'troop_upgrade',
        'troop_speedup_item',
        'troop_speedup_sapphires',
        'troop_heal_start',
        'troop_heal_finish_free',
        'troop_heal_speedup_item',
        'troop_heal_speedup_sapphires',
        'speedup_all',
        'troop_revive',
      'teleport',
      'rename',
      'march_boost',
      'rally_boost',
      'attack_recall',
      'shield_buy',
      'shield_use',
      'shield_spy',
      'shop_buy',
      'trader_open',
      'trader_refresh',
      'trader_buy',
      'sapphire_shop_buy',
      'vip_shop_buy',
      'roulette_spin',
      'ruler_shop_buy',
      'ruler_skin_buy',
      'skin_select',
      'support_bonfire',
        'gift_redeem',
        'expedition_start',
        'expedition_collect',
        'exploration_fight',
        'exploration_claim_idle',
        'hunt_start',
        'hunt_recall',
        'hunt_collect',
        'stamina_claim',
        'weekly_claim',
        'gather_start',
        'gather_recall',
        'gather_collect',
        'delve_start',
        'delve_collect',
        'cave_free_bone',
        'cave_summon',
        'hero_level_up',
        'hero_ascend',
        'hero_convert_shards',
        'hero_skill_up',
        'profile_hero',
        'rally_auto',
        'gear_open_chest',
        'gear_dismantle',
        'gear_equip',
        'gear_unequip',
        'gear_unequip_all',
        'gear_enhance',
        'gear_mastery',
        'gear_reforge',
        'companion_ration',
        'companion_parcel',
        'companion_exchange',
        'companion_recruit',
        'companion_unlock',
        'companion_train',
        'companion_star',
        'companion_skin',
        'companion_active',
        'companion_skill',
        'companion_gear_craft',
        'companion_gear_improve',
        'companion_gear_reroll',
      ] as const;
      const type = COMMAND_TYPES.find((t) => t === body.type) ?? null;
      if (!type) {
        res.status(400).json({ ok: false, code: 'unknown_command', error: 'Unbekannter Befehl.' });
        return;
      }
      const buildingId = typeof body.buildingId === 'string' ? body.buildingId.slice(0, 40) : undefined;
      const itemId = typeof body.itemId === 'string' ? body.itemId.slice(0, 40) : undefined;
      // Vor dem Lesen des Buchs: Fällige Höhlenkämpfe buchen Verluste und entscheiden, wem eine Höhle gehört
      if (type === 'delve_start') settleCavesAndBroadcast(Date.now());
      const ledger = worldStore.getEconomyLedger(identity.uid);
      if (!ledger) {
        res.status(409).json({ ok: false, code: 'no_ledger', error: 'Wirtschaft noch nicht abgeglichen.' });
        return;
      }
      if (type === 'gift_redeem' && !giftAttemptAllowed(getClientIp(req, TRUST_PROXY_HOPS))) {
        res.status(429).json({ ok: false, code: 'too_many', error: 'Zu viele Code-Versuche. Bitte später erneut versuchen.' });
        return;
      }
      settleDinosAndBroadcast(Date.now());
      const target = { tileX: Number((req.body as { tileX?: unknown }).tileX), tileY: Number((req.body as { tileY?: unknown }).tileY) };
      if (type === 'teleport') {
        const check = worldStore.settlements.has(identity.uid)
          ? checkTeleportTarget({ uid: identity.uid, settlements: worldStore.settlements.values(), alliances: worldStore.alliances.values(), phase: currentPhase(), ...target })
          : ({ ok: false, code: 'occupied', error: 'Dein Dorf ist noch nicht auf der Karte.' } as const);
        if (!check.ok) {
          res.status(422).json({ ok: false, code: check.code, error: check.error, serverTimeMs: Date.now() });
          return;
        }
      }
      const rename = type === 'rename' ? checkRename((req.body as { tribeName?: unknown }).tribeName, worldStore.settlements.get(identity.uid)?.tribeName, (req.body as { payment?: unknown }).payment) : null;
      if (rename?.ok === false) {
        res.status(422).json({ ok: false, code: rename.code, error: rename.error, serverTimeMs: Date.now() });
        return;
      }
      // Marsch-Tempo und -Zeit bestimmt allein der Server (Dorfplatz, Ziel, Held, VIP, Forschung, Vulkan)
      const volcanoMarchPct = areaSpeedPct(identity.uid);
      const marchTarget =
        typeof body.targetId !== 'string' ? undefined
          : type === 'hunt_start' ? worldStore.dinoWorld[body.targetId.slice(0, 40)]
          : type === 'gather_start' ? worldStore.nodeWorld[body.targetId.slice(0, 40)] ?? fireChunkById(body.targetId)
          : type === 'delve_start' ? cavePoint(body.targetId)
          : undefined;
      if (marchTarget && !isOpenAt(marchTarget.xPct, marchTarget.yPct)) {
        res.status(422).json({ ok: false, code: 'locked', error: FOG_ERROR, serverTimeMs: Date.now() });
        return;
      }
      const itemIds = Array.isArray(body.itemIds) ? body.itemIds.slice(0, type === 'gear_enhance' ? MAX_FODDER_PER_ACTION : 60).filter((x: unknown): x is string => typeof x === 'string').map((x: string) => x.slice(0, 64)) : undefined;
      const skillCut = skillMarchCut(itemIds ?? [], ledger.heroes, type === 'hunt_start' ? 'hunt' : 'gather');
      const travelSec = marchTarget ? serverMarchSec(ledger, villageTile(identity.uid), marchTarget, volcanoMarchPct, skillCut) : undefined;
      const result = executeEconomyCommand(
        ledger,
        identity.uid,
        { type, buildingId, itemId, payment: (req.body as { payment?: EconomyCommandRequest['payment'] }).payment, rallyAuto: (req.body as { rallyAuto?: EconomyCommandRequest['rallyAuto'] }).rallyAuto, companionId: typeof body.companionId === 'string' ? body.companionId.slice(0, 20) : undefined, tier: Number.isInteger(body.tier) ? Number(body.tier) : undefined, depth: Number.isInteger(body.depth) ? Number(body.depth) : undefined, count: Number(body.count) || undefined, points: Number(body.points) || undefined, techId: typeof body.techId === 'string' ? body.techId.slice(0, 40) : undefined, troopType: typeof body.troopType === 'string' ? body.troopType.slice(0, 20) : undefined, fromTier: Number(body.fromTier) || undefined, injured: body.injured && typeof body.injured === 'object' ? (body.injured as Record<string, number>) : undefined, revive: body.revive && typeof body.revive === 'object' ? (body.revive as Record<string, number>) : undefined, code: typeof body.code === 'string' ? body.code.slice(0, 60) : undefined, targetId: typeof body.targetId === 'string' ? body.targetId.slice(0, 40) : undefined, expeditionId: typeof body.expeditionId === 'string' ? body.expeditionId.slice(0, 120) : undefined, squadPower: Number(body.squadPower) || undefined, heroes: Array.isArray(body.heroes) ? (body.heroes.slice(0, 3) as any) : undefined, banner: body.banner === 'golden' ? 'golden' : body.banner === 'normal' ? 'normal' : undefined, heroId: typeof body.heroId === 'string' ? body.heroId.slice(0, 20) : undefined, slot: typeof body.slot === 'string' ? body.slot.slice(0, 12) : undefined, smallAmethyst: Number(body.smallAmethyst) || undefined, largeAmethyst: Number(body.largeAmethyst) || undefined, itemIds, branch: body.branch === 'pvp' ? 'pvp' : body.branch === 'pve' ? 'pve' : undefined, idx: Number.isFinite(Number(body.idx)) ? Number(body.idx) : undefined, generalShards: body.generalShards === undefined ? undefined : Number(body.generalShards) || 0, speciesId: typeof body.speciesId === 'string' ? body.speciesId.slice(0, 32) : undefined, dinoLevel: Number(body.dinoLevel) || undefined, huntTroops: body.huntTroops && typeof body.huntTroops === 'object' ? (body.huntTroops as Record<string, number>) : undefined, travelSec, acceptShieldLoss: (req.body as { acceptShieldLoss?: unknown }).acceptShieldLoss === true, speedupKind: SPEEDUP_KINDS.find((k) => k === (req.body as { speedupKind?: unknown }).speedupKind), allowGeneral: (req.body as { allowGeneral?: unknown }).allowGeneral === true },
        {
          vipBuildSpeedPct: Number(body.vipBuildSpeedPct) || 0,
          freeFinishSec: Number(body.freeFinishSec) || 0,
          heroResearchPct: Number(body.heroResearchPct) || 0,
          heroMarchPct: heroMarchPct(ledger.heroes),
          volcanoMarchPct,
          auraPct: auraPctOf(identity.uid),
          allianceBonus: allianceEconomyBonusFor(worldStore.getAllianceByUid(identity.uid)),
          reserved: troopReservation(identity.uid),
          fireRain: worldStore.fireRain,
          cave: type === 'delve_start' ? caveAccess(caveContext, identity.uid, body.targetId) : undefined,
          // Weg zum Rallye-Starter: liegt in der Rallye, nicht im Wirtschaftsbuch
          boostJoin: (marchId: string, pct: number) => {
            for (const rally of worldStore.rallies.values()) {
              const next = boostRallyMarch(rally, identity.uid, marchId, Date.now(), pct);
              if (!next) continue;
              publishRally(next);
              return true;
            }
            return false;
          },
          boostAttack: (attackId: string, pct: number) => {
            const attack = worldStore.pvpAttacks.get(attackId);
            if (!attack || !boostAttack(attack, identity.uid, Date.now(), pct)) return false;
            publishPvpMarch(attack, attack.status === 'returning');
            return true;
          },
          recallAttack: (attackId: string) => {
            const attack = worldStore.pvpAttacks.get(attackId);
            const turned = attack && recallAttack(worldStore.pvpAttacks, identity.uid, attackId, villagePoint(villageTile(identity.uid)), villagePoint(attack.targetTile), Date.now());
            if (!turned) return false;
            worldStore.schedulePersist();
            const out = worldStore.activeMarches.get(attackId);
            if (out) {
              worldStore.upsertMarch({ ...out, status: 'completed' });
              broadcast({ type: 'world:march', payload: { ...out, status: 'completed' } });
            }
            publishPvpMarch(turned, true);
            return true;
          },
          boostRally: (rallyId: string, pct: number) => {
            const rally = worldStore.rallies.get(rallyId);
            // Fehlt ein Mitstreiter, wird die Rallye gleich storniert: dann kein Item verbrauchen
            if (!rally || (!RALLY_ALLOW_SOLO && cancelLoneRallies([rally], Date.now()).length > 0)) return { code: 'no_march', error: 'Diese Rallye ist gerade nicht unterwegs.' };
            const next = boostJointMarch(rally, identity.uid, Date.now(), pct);
            if ('code' in next) return next;
            publishRally(next.rally);
            return null;
          },
          targetShieldUntil: type === 'shield_spy' ? worldStore.settlements.get(String(body.targetId ?? '').slice(0, 128))?.shieldUntil : undefined,
          allowTestShop: testShopAllowed(),
          allowAdminGiftCodes: process.env.NODE_ENV !== 'production' || process.env.ENABLE_ADMIN_GIFT_CODES === 'true',
          lookupGiftCode: (c: string) => giftRegistry.get(c),
        },
        Date.now(),
        worldStore.dinoWorld,
        worldStore.nodeWorld
      );
      worldStore.setEconomyLedger(identity.uid, result.ledger);
      if (type === 'rally_boost' && result.response.ok) {
        worldStore.schedulePersist();
        syncRallyMarches(Date.now());
      }
      if (type === 'march_boost' && result.response.ok) {
        worldStore.schedulePersist();
        syncRallyMarches(Date.now());
        // Angriffe hat boostAttack oben schon mit den neuen Zeiten gemeldet
        const marchId = String(body.expeditionId ?? '').slice(0, 120);
        if (!worldStore.pvpAttacks.has(marchId)) shortenPublicMarch(identity.uid, marchId, MARCH_BOOSTS[String(body.itemId)] ?? 0);
      }
      // Feuerring und Skin auf der Karte für alle aktualisieren
      if (result.response.ok) broadcastShield(identity.uid);
      if (type === 'teleport' && result.response.ok) {
        const settlement = worldStore.upsertSettlement({ ...worldStore.settlements.get(identity.uid)!, ...target, chunkKey: getChunkKey(target.tileX, target.tileY), updatedAt: Date.now() });
        broadcast({ type: 'world:settlement', payload: settlement });
        res.json({ ...result.response, settlement });
        return;
      }
      if (rename?.ok && result.response.ok) {
        res.json({ ...result.response, settlement: renameSettlement(identity.uid, rename.name) });
        return;
      }
      const huntedDino = type === 'hunt_start' ? body.targetId : type === 'hunt_recall' ? result.ledger.world?.hunts.find((h) => h.id === body.expeditionId)?.dinoId : undefined;
      if (result.response.ok && typeof huntedDino === 'string') {
        const d = worldStore.dinoWorld[huntedDino.slice(0, 40)];
        if (d) {
          worldStore.schedulePersist();
          broadcast({ type: 'world:spawn_update', payload: dinoToSpawn(d) });
        }
      }
      const gatheredNode = type === 'gather_start' ? body.targetId : type === 'gather_recall' ? result.ledger.world?.gathers?.find((g) => g.id === body.expeditionId)?.nodeId : undefined;
      if (result.response.ok && typeof gatheredNode === 'string') {
        const x = worldStore.nodeWorld[gatheredNode.slice(0, 40)];
        if (x) {
          worldStore.schedulePersist();
          broadcast({ type: 'world:spawn_update', payload: nodeToSpawn(x) });
          syncNodeOccupant(x, Date.now());
        }
      }
      // Glutbrocken: Alle sehen, dass er vergeben ist und wie lange noch
      if ((type === 'gather_start' || type === 'march_boost') && result.response.ok) {
        const chunk = fireChunkById(result.ledger.world?.gathers?.find((g) => g.id === body.expeditionId)?.nodeId);
        if (chunk) broadcast({ type: 'world:fire_chunk', payload: chunk });
      }
      res.status(result.response.ok ? 200 : 422).json(result.response);
    } catch (err) {
      console.error('[economy/command] Fehler:', err);
      res.status(500).json({ ok: false, error: 'Befehl fehlgeschlagen.' });
    }
  });

  /** Neuen Namen überall eintragen und allen auf der Karte zeigen. */
  function renameSettlement(uid: string, tribeName: string): WorldSettlementDTO {
    const settlement = worldStore.upsertSettlement({ ...worldStore.settlements.get(uid)!, tribeName, updatedAt: Date.now() });
    broadcast({ type: 'world:settlement', payload: settlement });
    const alliance = worldStore.getAllianceByUid(uid);
    if (alliance) publishAllianceUpdate(worldStore.upsertAlliance(alliance));
    return settlement;
  }

  // 4b. Charaktere dieser Welt (Konto-Ebene: gilt unabhängig vom gewählten Platz)
  const characterList = (accountUid: string) =>
    listCharacters(worldStore.characters, accountUid, (uid) => worldStore.settlements.get(uid));
  app.get('/api/v1/characters', async (req, res) => {
    const account = await verifyAccountHeader(req.headers.authorization);
    if (!account) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    res.json({ ok: true, characters: characterList(account.uid), serverTimeMs: Date.now() });
  });
  app.post('/api/v1/characters', async (req, res) => {
    const account = await verifyAccountHeader(req.headers.authorization);
    if (!account) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const slot = parseCharacterSlot((req.body as { slot?: unknown } | undefined)?.slot);
    if (slot === null) {
      res.status(400).json({ ok: false, code: 'bad_slot', error: 'Ungültiger Charakter-Platz.' });
      return;
    }
    const r = createCharacter(worldStore.characters, account.uid, slot, Date.now());
    if (!r.ok) {
      res.status(r.status).json({ ok: false, code: r.code, error: r.error });
      return;
    }
    worldStore.schedulePersist();
    res.json({ ok: true, characters: characterList(account.uid), serverTimeMs: Date.now() });
  });

  // 5. Gast-Siedlung & Spielstand atomar auf verifiziertes Google/Firebase-Konto übertragen
  app.post('/api/v1/world/migrate-guest', async (req, res) => {
    const identity = await verifyAccountHeader(req.headers.authorization); // Konto-Ebene, nicht Charakter
    if (!identity || identity.provider !== 'firebase') {
      res.status(401).json({ ok: false, error: 'Verifiziertes Firebase-Konto erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { guestToken?: string };
    const guestIdentity =
      typeof body.guestToken === 'string' ? verifyGuestSessionToken(body.guestToken) : null;
    if (!guestIdentity) {
      res.json({
        ok: true,
        removedGuestUid: null,
        settlement: worldStore.settlements.get(identity.uid) || null,
        serverTimeMs: Date.now(),
      });
      return;
    }

    // Eine Sperre lässt sich nicht abschütteln, indem der Gast sich mit Google anmeldet
    const guestBan = moderation.ban(guestIdentity.uid, Date.now());
    if (guestBan) {
      res.status(403).json(bannedReply(guestBan));
      return;
    }
    moderation.move(guestIdentity.uid, identity.uid, Date.now());

    const guestVillage = worldStore.settlements.get(guestIdentity.uid);
    const migrated = worldStore.migrateGuestToVerifiedUid(guestIdentity.uid, identity.uid);
    if (migrated.move === 'keep') {
      const { bonfireLevel } = villageOf(guestIdentity.uid, guestVillage ?? {});
      mailboxes.deliverOnce(identity.uid, guestKeptMail(guestIdentity.uid, guestVillage?.tribeName ?? 'Urzeit-Stamm', bonfireLevel, Date.now()));
    } else {
      mailboxes.move(guestIdentity.uid, identity.uid);
      mailboxes.move(characterUid(guestIdentity.uid, 2), characterUid(identity.uid, 2));
    }
    for (const nodeId of migrated.releasedNodeIds) broadcast({ type: 'world:node_occupant', payload: { nodeId, occupant: null } });
    if (migrated.removedGuestUid) {
      broadcast({ type: 'world:settlement_removed', payload: { uid: migrated.removedGuestUid } });
    }
    if (migrated.migratedSettlement) {
      broadcast({ type: 'world:settlement', payload: migrated.migratedSettlement });
    }
    const migratedAlliance = worldStore.getAllianceByUid(identity.uid);
    if (migratedAlliance) {
      publishAllianceUpdate(migratedAlliance);
    }
    res.json({
      ok: true,
      removedGuestUid: migrated.removedGuestUid,
      settlement: migrated.migratedSettlement || worldStore.settlements.get(identity.uid) || null,
      serverTimeMs: Date.now(),
    });
  });

  // 6. Serverseitige Bauzeit- & Kostenprüfung
  app.post('/api/v1/economy/validate-build', (req, res) => {
    const body = req.body as Partial<BuildValidationRequest>;
    if (!body || typeof body.buildingId !== 'string' || typeof body.currentLevel !== 'number') {
      res.status(400).json({ ok: false, error: 'Ungültige Bauanfrage.' });
      return;
    }
    const result = validateBuildingUpgrade(
      {
        buildingId: body.buildingId,
        currentLevel: body.currentLevel,
        bonfireLevel: Number(body.bonfireLevel || 1),
        resources: body.resources || { meat: 0, wood: 0, stone: 0, fur: 0 },
        techBuildSpeedBonus: Number(body.techBuildSpeedBonus || 0),
      },
      Date.now()
    );
    res.json(result);
  });

  // 7. Serverseitige Dino-Jagd Kampfberechnung (Anti-Cheat, Runden-Log + Beute)
  // Aufgabe 10 (A): Anmeldung ist Pflicht; Helden, Truppen und Kampfkraft kommen aus dem Server-Buch, nicht aus der Anfrage.
  app.post('/api/v1/combat/dino-hunt', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const body = req.body as Partial<DinoHuntCombatRequest>;
    if (!body || typeof body.speciesId !== 'string') {
      res.status(400).json({ ok: false, error: 'Ungültige Kampfanfrage.' });
      return;
    }
    const ledger = ECONOMY_AUTHORITY ? worldStore.getEconomyLedger(identity.uid) : undefined;
    if (!ledger) {
      res.status(409).json({ ok: false, code: 'no_ledger', error: 'Wirtschaft noch nicht abgeglichen.' });
      return;
    }
    // Die Arten (Gegen-Rolle, Stärke-Faktor) kommen aus der gemeinsamen Liste, dieselbe wie im Browser.
    const species = DINO_SPECIES.find((s) => s.id === body.speciesId) ?? null;
    const shownHeroes = Array.isArray(body.heroes) ? body.heroes.slice(0, 3) : [];
    const check = evaluateHuntSquad(
      ledger,
      shownHeroes.map((h) => (h && typeof h.id === 'string' ? h.id : '')),
      body.troops,
      species ? { id: species.id, counterRole: species.counterRole } : null
    );
    if (!check.ok) {
      res.status(422).json({ ok: false, code: check.code, error: check.error });
      return;
    }
    if (check.power.total < 1) {
      res.status(422).json({ ok: false, code: 'no_squad', error: 'Kein Trupp.' });
      return;
    }
    const result = resolveAuthoritativeDinoHunt(
      {
        dinoId: sanitizeText(body.dinoId || 'dino_unknown', 64),
        speciesId: sanitizeText(String(body.speciesId), 32),
        dinoLevel: Number(body.dinoLevel || 1),
        squadPower: check.power.total,
        heroes: check.heroIds.map((hid) => {
          const shown = shownHeroes.find((h) => h && h.id === hid);
          return {
            id: hid,
            name: sanitizeText(String(shown?.name ?? hid), 60),
            shortName: sanitizeText(String(shown?.shortName ?? hid), 30),
            role: heroRoleLabel(hid)!,
            rarity: sanitizeText(String(shown?.rarity ?? 'rare'), 12),
            color: sanitizeText(String(shown?.color ?? '#f59e0b'), 12),
            level: ledger.heroes?.[hid]?.level ?? 1,
            skillName: sanitizeText(String(shown?.skillName ?? 'Sturmangriff'), 40),
          };
        }),
        troops: check.troops,
      },
      Date.now()
    );
    res.json(result);
  });

  // 8. Gemeinsamer Multiplayer-Weltkarten-Zustand
  app.get('/api/v1/world/state', (_req, res) => {
    res.json(buildWorldSnapshot());
  });

  // 9. Spielerdorf auf der gemeinsamen 1200x1200-Weltkarte registrieren oder atomar teleportieren
  /** Stellen, auf die kein neues Dorf gesetzt wird: Dinos, Sammelstellen, Bosse, Glutbrocken. */
  const spawnAvoidPoints = () =>
    [...Object.values(worldStore.dinoWorld), ...Object.values(worldStore.nodeWorld), ...Object.values(worldStore.bossWorld.bosses), ...worldStore.fireRain.chunks].map((p) => ({
      gx: (p.xPct / 100) * 1200,
      gy: (p.yPct / 100) * 1200,
      minDist: 14,
    }));

  // Dörfer, die in einem gesperrten Gebiet stehen, ziehen beim Start ins Startgebiet um (Besitz bleibt)
  const fogMoves = relocateFromFog({
    settlements: worldStore.settlements.values(),
    alliances: worldStore.alliances.values(),
    avoid: spawnAvoidPoints(),
    rand: Math.random,
    phase: currentPhase(),
  });
  for (const moved of fogMoves) {
    worldStore.upsertSettlement({ ...moved, chunkKey: getChunkKey(moved.tileX, moved.tileY), updatedAt: Date.now() });
    const alliance = worldStore.getAllianceByUid(moved.uid);
    if (alliance) worldStore.upsertAlliance(alliance);
  }
  if (fogMoves.length) console.log(`[zones] ${fogMoves.length} settlement(s) moved out of the fog or off a cave into the start area.`);

  app.post('/api/v1/world/settlement', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res
        .status(401)
        .json({ ok: false, reason: 'Sitzungstoken erforderlich.', serverTimeMs: Date.now() });
      return;
    }

    const body = (req.body || {}) as Partial<TeleportRequest> & { autoAssignIfOccupied?: boolean };
    const verifiedUid = identity.uid;
    // Nur ein neues Dorf bringt seinen Namen mit, danach gilt der gespeicherte (ändern: Befehl `rename`)
    const tribeName = worldStore.settlements.get(verifiedUid)?.tribeName || cleanName(body.tribeName) || 'Urzeit-Stamm';
    const isResetReq = Boolean(body.reset);
    if (isReservedBotName(tribeName) && !isReservedBotName(worldStore.settlements.get(verifiedUid)?.tribeName) && botSlotsLeft(BOT_CONFIG, [...worldStore.settlements.values()].map((x) => x.tribeName)) <= 0) {
      res.status(403).json({ ok: false, code: 'bot_limit', reason: 'Die Obergrenze für Test-Bots ist erreicht.', serverTimeMs: Date.now() });
      return;
    }
    // Nur Test-Bots (mit Bot-Schlüssel) dürfen in die Nähe einer Allianz, damit sie deren Rallyes erreichen
    const nearTag = (body as { nearAlliance?: unknown }).nearAlliance;
    const nearAlliance = typeof nearTag === 'string' && isReservedBotName(tribeName) && botKeyValid(BOT_CONFIG, req.headers['x-bot-key'])
      ? [...worldStore.alliances.values()].find((a) => a.tag.toLowerCase() === nearTag.toLowerCase())
      : undefined;
    // Die Position bestimmt der Server, die Zahlen des Browsers zählen nicht
    const { tileX, tileY } = settlementPosition({
      uid: verifiedUid,
      settlements: worldStore.settlements.values(),
      alliances: worldStore.alliances.values(),
      avoid: spawnAvoidPoints(),
      rand: Math.random,
      existing: worldStore.settlements.get(verifiedUid),
      reset: isResetReq,
      phase: currentPhase(),
      near: nearAlliance && worldStore.settlements.get(nearAlliance.leaderUid),
    });

    if (isResetReq) {
      const resetRes = worldStore.resetPlayerWorldState(verifiedUid, {
        tribeName,
        tileX,
        tileY,
      });
      for (const nodeId of resetRes.releasedNodeIds) {
        broadcast({ type: 'world:node_occupant', payload: { nodeId, occupant: null } });
      }
      if (resetRes.volcanoChanged) {
        broadcast({ type: 'world:volcano', payload: worldStore.volcanoState });
      }
    }

    const dto: WorldSettlementDTO = {
      uid: verifiedUid,
      tribeName,
      ...villageOf(verifiedUid, body),
      tileX,
      tileY,
      chunkKey: getChunkKey(tileX, tileY),
      updatedAt: Date.now(),
      resetVersion: CLEAN_START_RESET_VERSION,
    };
    // Gespeicherte Fassung senden und zurückgeben: dort steht der Feuerring (shieldUntil) mit drin
    const settlement = worldStore.upsertSettlement(dto);
    broadcast({ type: 'world:settlement', payload: settlement });
    const memberAlliance = worldStore.getAllianceByUid(verifiedUid);
    if (memberAlliance) {
      const updatedAli = worldStore.upsertAlliance(memberAlliance);
      publishAllianceUpdate(updatedAli);
    }
    res.json({ ok: true, settlement, serverTimeMs: settlement.updatedAt });
  });

  // 10. Aktiven Marsch für alle Spieler auf der Weltkarte sichtbar machen / beenden
  app.post('/api/v1/world/march', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as Partial<WorldMarchDTO>;
    if (!isValidId(body.marchId)) {
      res.status(400).json({ ok: false, error: 'Ungültige Marsch-ID.' });
      return;
    }
    const existing = worldStore.activeMarches.get(body.marchId);
    if (existing && existing.uid !== identity.uid) {
      res.status(403).json({ ok: false, error: 'Keine Berechtigung für diesen Marsch.' });
      return;
    }

    const nowMs = Date.now();
    // Sicherheit (Fund M2): höchstens 20 Märsche je Spieler, Zeiten höchstens 24 Stunden um "jetzt"
    if (!existing && !canAddMarch(worldStore.activeMarches.values(), identity.uid)) {
      res.status(429).json({ ok: false, error: 'Zu viele gleichzeitige Märsche.' });
      return;
    }
    const times = clampMarchTimes(
      Number(body.startedAt || existing?.startedAt || nowMs),
      Number(body.endsAt || existing?.endsAt || nowMs + 15000),
      nowMs
    );
    const dto: WorldMarchDTO = {
      marchId: body.marchId,
      uid: identity.uid,
      tribeName: sanitizeText(existing?.tribeName || body.tribeName || 'Urzeit-Stamm', 28) || 'Urzeit-Stamm',
      kind: body.kind === 'hunt' ? 'hunt' : body.kind === 'volcano' ? 'volcano' : 'gather',
      fromX: Math.max(0, Math.min(100, Number(body.fromX ?? existing?.fromX ?? 0))),
      fromY: Math.max(0, Math.min(100, Number(body.fromY ?? existing?.fromY ?? 0))),
      toX: Math.max(0, Math.min(100, Number(body.toX ?? existing?.toX ?? 0))),
      toY: Math.max(0, Math.min(100, Number(body.toY ?? existing?.toY ?? 0))),
      targetLabel: sanitizeText(body.targetLabel || existing?.targetLabel || 'Ziel', 64) || 'Ziel',
      startedAt: times.startedAt,
      endsAt: times.endsAt,
      status: body.status === 'completed' ? 'completed' : 'active',
    };
    worldStore.upsertMarch(dto);
    broadcast({ type: 'world:march', payload: dto });
    res.json({ ok: true, march: dto, serverTimeMs: nowMs });
  });

  // Emote über dem eigenen Trupp, für alle auf der Karte sichtbar
  const lastEmoteAt = new Map<string, number>();
  app.post('/api/v1/world/march/emote', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const result = sendMarchEmote(
      lastEmoteAt,
      { uid: identity.uid, marchId: req.body?.marchId, emote: req.body?.emote },
      worldStore.activeMarches,
      worldStore.alliances.values(),
      Date.now()
    );
    if (!result.ok) {
      res.status(result.code === 'wait' ? 429 : 400).json(result);
      return;
    }
    broadcast({ type: 'world:march_emote', payload: result.event });
    res.json({ ok: true });
  });

  // 11. Globaler Welt-Chat & Server-Ereignisse (Lesen & authentifiziertes Senden)
  app.get('/api/v1/chat', (_req, res) => {
    res.json({ serverTimeMs: Date.now(), messages: worldStore.chatHistory.slice(-120) });
  });

  // Profilbild eines Spielers (für die Ansicht dieser Welt von einer anderen Welt aus; nur mit gültigem Zugang)
  app.get('/api/v1/avatars/player', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const uid = typeof req.query.uid === 'string' ? req.query.uid.slice(0, 80) : '';
    res.json({ ok: true, avatar: uid && worldStore.settlements.has(uid) ? worldStore.getAvatar(uid) ?? null : null });
  });

  // Öffentliches Profil eines Spielers (Profilheld, gewählter Begleiter, Kampfkraft, Allianz)
  app.get('/api/v1/profile', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const uid = typeof req.query.uid === 'string' && req.query.uid ? req.query.uid.slice(0, 80) : identity.uid;
    const settlement = worldStore.settlements.get(uid);
    if (!settlement) {
      res.status(404).json({ ok: false, code: 'unknown_player', error: 'Diesen Spieler gibt es hier nicht.' });
      return;
    }
    res.json({
      ok: true,
      profile: buildPlayerProfile({
        uid,
        name: settlement.tribeName,
        fallback: { power: settlement.power, bonfireLevel: settlement.bonfireLevel },
        ledger: worldStore.getEconomyLedger(uid),
        avatar: worldStore.getAvatar(uid),
        alliance: worldStore.getAllianceByUid(uid),
        world: WORLD.name,
      }),
    });
  });

  // Profilbilder zu den Chat-Nachrichten, die der Anfragende sehen darf (Allianzchat nur der eigene).
  app.get('/api/v1/avatars/chat', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    const messages = [
      ...worldStore.chatHistory.slice(-120),
      ...(alliance ? worldStore.getAllianceChat(alliance.allianceId) : []),
    ];
    const vipPoints = (uid: string) => {
      const ledger = worldStore.economyLedgers.get(uid);
      return ledger ? ledger.vip?.points ?? 0 : undefined;
    };
    // Ausblenden ist eine Anzeige-Einstellung des Spielers, sie steht in seinem Spielstand.
    const vipHidden = (uid: string) => (worldStore.getPlayerSave(uid)?.state as { hideOwnVip?: boolean } | undefined)?.hideOwnVip === true;
    res.json({ ok: true, avatars: chatAvatars(messages, (uid) => worldStore.getAvatar(uid)), vip: chatVipLevels(messages, vipPoints, vipHidden) });
  });

  app.post('/api/v1/chat', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    if (moderation.mute(identity.uid, Date.now())) {
      res.status(409).json(MUTED);
      return;
    }
    const body = (req.body || {}) as Partial<WorldChatMessageDTO>;
    const text = sanitizeText(body.text, 240);
    if (!text) {
      res.status(400).json({ ok: false, error: 'Nachricht darf nicht leer sein.' });
      return;
    }
    const nowMs = Date.now();
    const msg: WorldChatMessageDTO = {
      messageId: isValidId(body.messageId)
        ? body.messageId
        : `msg_${nowMs}_${Math.floor(Math.random() * 9999)}`,
      uid: identity.uid,
      // Der Name kommt vom Server, damit niemand unter fremdem Namen schreiben kann.
      tribeName: worldStore.settlements.get(identity.uid)?.tribeName || sanitizeText(body.tribeName || 'Urzeit-Stamm', 28) || 'Urzeit-Stamm',
      bonfireLevel: villageOf(identity.uid, body).bonfireLevel,
      text,
      channel: 'world',
      isSystem: false,
      ...(limitSharedReport<WorldChatMessageDTO['sharedReport']>(body.sharedReport)
        ? { sharedReport: limitSharedReport<WorldChatMessageDTO['sharedReport']>(body.sharedReport) }
        : {}),
      createdAt: nowMs,
    };
    worldStore.appendChat(msg);
    broadcast({ type: 'chat:message', payload: msg });
    res.json({ ok: true, message: msg, serverTimeMs: nowMs });
  });

  // 12. Zweiseitiger Ressourcen-Handel (Beide Teilnehmer müssen bestätigen)
  const VALID_TRADE_RESOURCES: ReadonlySet<string> = new Set(['meat', 'wood', 'stone', 'fur']);

  app.post('/api/v1/world/trade/propose', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as Partial<WorldTradeDTO>;
    const toUid = typeof body.toUid === 'string' ? body.toUid.trim() : '';
    if (!isValidId(toUid) || toUid === identity.uid) {
      res.status(400).json({ ok: false, error: 'Ungültiger Handelspartner.' });
      return;
    }
    if (isSameAccount(toUid, identity.uid)) {
      res.status(409).json({ ok: false, code: 'own_character', error: OWN_CHARACTER_TRADE });
      return;
    }
    if (
      typeof body.offerResource !== 'string' ||
      typeof body.requestResource !== 'string' ||
      !VALID_TRADE_RESOURCES.has(body.offerResource) ||
      !VALID_TRADE_RESOURCES.has(body.requestResource) ||
      body.offerResource === body.requestResource
    ) {
      res.status(400).json({ ok: false, error: 'Ungültige Ressourcenauswahl.' });
      return;
    }
    const offerAmount = Math.floor(Number(body.offerAmount || 0));
    const requestAmount = Math.floor(Number(body.requestAmount || 0));
    if (
      !Number.isFinite(offerAmount) ||
      !Number.isFinite(requestAmount) ||
      offerAmount < 1 ||
      offerAmount > 5000 ||
      requestAmount < 1 ||
      requestAmount > 5000
    ) {
      res.status(400).json({ ok: false, error: 'Ungültige Handelsmenge (1–5000).' });
      return;
    }

    // Sicherheit: nur an echte Spieler, und nicht beliebig viele offene Angebote
    if (!worldStore.settlements.has(toUid)) {
      res.status(404).json({ ok: false, error: 'Handelspartner nicht gefunden.' });
      return;
    }
    if (!canProposeTrade(worldStore.trades.values(), identity.uid, toUid)) {
      res.status(429).json({ ok: false, error: 'Zu viele offene Handelsangebote.' });
      return;
    }

    const nowMs = Date.now();
    const tradeId = isValidId(body.tradeId)
      ? body.tradeId.slice(0, 96)
      : `trd_${nowMs}_${Math.floor(Math.random() * 99999)}`;

    if (worldStore.trades.has(tradeId)) {
      res.status(409).json({ ok: false, error: 'Tausch-ID existiert bereits.' });
      return;
    }

    const fromTribeName =
      sanitizeText(
        worldStore.settlements.get(identity.uid)?.tribeName || body.fromTribeName || 'Urzeit-Stamm',
        28
      ) || 'Urzeit-Stamm';
    const toTribeName =
      sanitizeText(
        worldStore.settlements.get(toUid)?.tribeName || body.toTribeName || 'Nachbar-Stamm',
        28
      ) || 'Nachbar-Stamm';

    const trade: WorldTradeDTO = {
      tradeId,
      fromUid: identity.uid,
      fromTribeName,
      toUid,
      toTribeName,
      offerResource: body.offerResource as ResourceKey,
      offerAmount,
      requestResource: body.requestResource as ResourceKey,
      requestAmount,
      fromConfirmed: false,
      toConfirmed: false,
      status: 'pending',
      createdAt: nowMs,
      updatedAt: nowMs,
    };

    worldStore.upsertTrade(trade);
    broadcast({ type: 'world:trade', payload: trade });
    res.json({ ok: true, trade, serverTimeMs: nowMs });
  });

  app.post('/api/v1/world/trade/respond', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { tradeId?: string; action?: string };
    if (!isValidId(body.tradeId) || (body.action !== 'confirm' && body.action !== 'cancel')) {
      res.status(400).json({ ok: false, error: 'Ungültige Tausch-Antwort.' });
      return;
    }
    const existing = worldStore.trades.get(body.tradeId);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Tauschangebot nicht gefunden.' });
      return;
    }
    const isSender = existing.fromUid === identity.uid;
    const isRecipient = existing.toUid === identity.uid;
    if (!isSender && !isRecipient) {
      res.status(403).json({ ok: false, error: 'Keine Berechtigung für dieses Tauschangebot.' });
      return;
    }
    if (existing.status !== 'pending') {
      res.status(409).json({
        ok: false,
        error: 'Dieser Tausch ist bereits abgeschlossen oder abgebrochen.',
        trade: existing,
      });
      return;
    }

    const nowMs = Date.now();
    let updated: WorldTradeDTO;
    // Angebot zwischen den eigenen zwei Charakteren (aus der Zeit vor der Sperre): Bestätigen schließt es, ohne umzubuchen
    if (body.action === 'confirm' && isSameAccount(existing.fromUid, existing.toUid)) {
      const closed: WorldTradeDTO = { ...existing, status: 'cancelled', updatedAt: nowMs };
      worldStore.upsertTrade(closed);
      broadcast({ type: 'world:trade', payload: closed });
      res.status(409).json({ ok: false, code: 'own_character', error: OWN_CHARACTER_TRADE, trade: closed });
      return;
    }
    if (body.action === 'cancel') {
      updated = {
        ...existing,
        status: 'cancelled',
        updatedAt: nowMs,
      };
    } else {
      const nextFromConfirmed = isSender ? true : existing.fromConfirmed;
      const nextToConfirmed = isRecipient ? true : existing.toConfirmed;
      const bothConfirmed = nextFromConfirmed && nextToConfirmed;
      updated = {
        ...existing,
        fromConfirmed: nextFromConfirmed,
        toConfirmed: nextToConfirmed,
        status: bothConfirmed ? 'completed' : 'pending',
        updatedAt: nowMs,
      };
    }

    // M5: Sind beide Wirtschaftsbücher beim Server, bucht der Server den Tausch selbst um.
    if (updated.status === 'completed' && ECONOMY_AUTHORITY) {
      const lf = worldStore.getEconomyLedger(updated.fromUid);
      const lt = worldStore.getEconomyLedger(updated.toUid);
      const bothManaged = Boolean(lf && lt && lf.build && lt.build);
      const settled = bothManaged ? settleTradeLedgers(lf!, lt!, updated) : ({ ok: false, who: 'unmanaged' } as const);
      {
        if (!settled.ok) {
          const cancelled: WorldTradeDTO = { ...updated, status: 'cancelled', settledByServer: false };
          worldStore.upsertTrade(cancelled);
          broadcast({ type: 'world:trade', payload: cancelled });
          const who = settled.who === 'from' ? updated.fromTribeName : settled.who === 'to' ? updated.toTribeName : 'Ein Partner';
          res.status(409).json({
            ok: false,
            error:
              settled.who === 'invalid'
                ? 'Ungültiger Tausch.'
                : settled.who === 'unmanaged'
                  ? 'Ein Handelspartner ist noch nicht mit dem Server abgeglichen. Bitte später erneut versuchen.'
                  : `${who} hat nicht genug Ressourcen. Tausch abgebrochen.`,
            trade: cancelled,
          });
          return;
        }
        worldStore.setEconomyLedger(updated.fromUid, settled.from);
        worldStore.setEconomyLedger(updated.toUid, settled.to);
        updated = { ...updated, settledByServer: true };
      }
    }

    worldStore.upsertTrade(updated);
    broadcast({ type: 'world:trade', payload: updated });
    res.json({ ok: true, trade: updated, serverTimeMs: nowMs });
  });

  // 13. Sammelstelle besetzen oder besetzte Sammelstelle per PvP angreifen & erobern
  app.post('/api/v1/world/node/occupy', async (_req, res) => {
    // Sammelstellen besetzt und bekämpft nur noch der Server (gather_start, Auswertung bei Ankunft in nodeArrivals.ts)
    res.status(403).json({ ok: false, occupied: false, occupant: null, code: 'server_managed', error: 'Sammelstellen werden vom Server verwaltet.', serverTimeMs: Date.now() });
  });

  // 14. Sammelstelle nach Abschluss oder Rückzug wieder freigeben
  app.post('/api/v1/world/node/release', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { nodeId?: string; marchId?: string };
    if (!isValidId(body.nodeId)) {
      res.status(400).json({ ok: false, error: 'Ungültige Sammelstellen-ID.' });
      return;
    }
    const existing = worldStore.nodeOccupants.get(body.nodeId);
    if (existing && existing.uid === identity.uid && (!body.marchId || existing.marchId === body.marchId)) {
      worldStore.nodeOccupants.delete(body.nodeId);
      broadcast({ type: 'world:node_occupant', payload: { nodeId: body.nodeId, occupant: null } });
    }
    res.json({ ok: true, serverTimeMs: Date.now() });
  });

  // 15. Dynamischer Neu-Spawn für abgebaute Sammelstellen & besiegte Dinos auf der gesamten 1200×1200-Karte
  app.post('/api/v1/world/spawn/relocate', async (_req, res) => {
    // Dinos und Sammelstellen setzt nur noch der Server (gemeinsame Welt)
    res.status(403).json({ ok: false, code: 'server_managed', error: 'Dinos und Sammelstellen werden vom Server gesetzt.' });
  });

  // 16. Zentrale Vulkan-Zitadelle: Status & 4-Wochen-Server-Schlacht
  app.get('/api/v1/world/volcano', (_req, res) => {
    const nowMs = Date.now();
    const synced = worldStore.syncVolcanoCycle(nowMs);
    res.json({
      ok: true,
      volcano: synced.state,
      serverTimeMs: nowMs,
    });
  });

  // Der Anführer der Siegerallianz bestimmt einmal den Feuerfürsten (Kennung nur aus dem Token)
  app.post('/api/v1/world/volcano/lord', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = Date.now();
    const v = worldStore.syncVolcanoCycle(nowMs).state;
    const uid = String((req.body as { uid?: unknown } | undefined)?.uid ?? '');
    const result = chooseLord(v, identity.uid, worldStore.getAllianceByUid(identity.uid), uid);
    if (result.ok === false) {
      res.status(409).json({ ok: false, error: result.error, volcano: v, serverTimeMs: nowMs });
      return;
    }
    v.updatedAt = nowMs;
    worldStore.setVolcanoState(v);
    broadcast({ type: 'world:volcano', payload: v });
    publishServerEvent(`🔥 „${v.lordName}“ ist der neue Feuerfürst!`, 'volcano', nowMs);
    res.json({ ok: true, volcano: v, serverTimeMs: nowMs });
  });

  // Der Feuerfürst wählt seinen Marschskin (mit +1,5 % Tödlichkeit) oder Siedlungsskin an oder ab
  app.post('/api/v1/world/volcano/lord-skin', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = Date.now();
    const v = worldStore.syncVolcanoCycle(nowMs).state;
    const body = req.body as { active?: unknown; kind?: unknown } | undefined;
    const result = setLordSkin(v, identity.uid, body?.active === true, body?.kind === 'settlement' ? 'settlement' : 'march');
    if (result.ok === false) {
      res.status(403).json({ ok: false, error: result.error, volcano: v, serverTimeMs: nowMs });
      return;
    }
    v.updatedAt = nowMs;
    worldStore.setVolcanoState(v);
    broadcast({ type: 'world:volcano', payload: v });
    res.json({ ok: true, volcano: v, serverTimeMs: nowMs });
  });

  /** Verluste vormerken: abgebucht werden sie beim nächsten Abgleich des jeweiligen Spielers, auch wenn er gerade offline ist. */
  function bookCasualties(uid: string, id: string, mode: 'infirmary' | 'split' | 'capacity', lost: { slinger: number; clubman: number; dinorider: number }): boolean {
    const ledger = ECONOMY_AUTHORITY ? worldStore.getEconomyLedger(uid) : undefined;
    if (!ledger?.troops) return false;
    queueCasualties(ledger, { id, mode, troops: lost });
    worldStore.setEconomyLedger(uid, ledger);
    return true;
  }

  function announceVolcanoCapture(v: WorldVolcanoStateDTO, uid: string, tribeName: string, power: number, defenderName: string, nowMs: number) {
    if (v.holderAllianceId && v.activeBuffs) {
      const buffSummary = `+${v.activeBuffs.resourceProdPct}% Produktion · +${v.activeBuffs.troopSpeedPct}% Truppentempo (${v.activeBuffs.tierLabel})`;
      const aliAfter = worldStore.appendAllianceActivity(v.holderAllianceId, {
        category: 'territory',
        actorUid: uid,
        actorName: tribeName,
        title: 'Vulkan-Zitadelle erobert',
        detail: `${tribeName} eroberte den Vulkan! Alle Allianzmitglieder erhalten ${buffSummary}.`,
        createdAt: nowMs,
      });
      if (aliAfter) {
        appendAllianceSystemNotice(
          aliAfter.allianceId,
          `🌋 Sieg an der Vulkan-Zitadelle durch ${tribeName}! Temporäre Allianz-Buffs aktiviert: ${buffSummary}.`,
          nowMs
        );
        publishAllianceUpdate(aliAfter);
      }
    }
    publishServerEvent(
      `🌋 Stamm „${tribeName}“ (KK ${power}) hat ${defenderName} besiegt und die zentrale Vulkan-Zitadelle erobert!`,
      'volcano',
      nowMs
    );
  }

  type Squad = { slinger: number; clubman: number; dinorider: number };
  const noTroops = (): Squad => ({ slinger: 0, clubman: 0, dinorider: 0 });

  /** Beitrag eines Spielers zur Besatzung; Kraft und Fähigkeiten kommen aus seinem Buch. */
  function contributionOf(uid: string, name: string, heroIds: string[], heroNames: string[], troops: Squad, fallbackPower: number): VolcanoContribution {
    return garrisonContribution(worldStore.getEconomyLedger(uid), { uid, name, heroIds, heroNames, troops }, fallbackPower, true);
  }

  /**
   * Angreifer kommen am Vulkan (nest = null) oder an einem Nest an: eigene Seite drin → nachfüllen, sonst Kampf.
   * Bucht Verluste, Beute (nur Vulkan) und Postfach-Berichte und meldet den neuen Stand an alle.
   */
  /** Feuerring auf der Karte für alle aktualisieren. */
  function broadcastShield(uid: string) {
    const own = worldStore.settlements.get(uid);
    const until = effectiveShieldUntil(worldStore.getEconomyLedger(uid)?.shieldUntil, own);
    const worn = wornSkins(worldStore.getEconomyLedger(uid)?.roulette);
    if (!own || ((own.shieldUntil ?? 0) === until && own.skin === worn.skin && own.marchSkin === worn.marchSkin)) return;
    broadcast({ type: 'world:settlement', payload: worldStore.upsertSettlement(own) });
  }

  /** Vulkankampf (Zitadelle, Nest, auch als Rallye): Ein brennender Ring erlischt. */
  function dropShieldOf(uid: string) {
    const ledger = worldStore.getEconomyLedger(uid);
    if (!ledger) return;
    const paid = { ...ledger };
    if (!dropShieldForAttack(paid, Date.now())) return;
    worldStore.setEconomyLedger(uid, paid);
    worldStore.schedulePersist();
    broadcastShield(uid);
  }

  /** Verluste an Vulkan und Nest: Forschung „Schildwall“ und die Helden im Trupp. */
  const lossFactorAt = (uid: string, heroIds: readonly string[]) => fortressLossFactor(worldStore.getEconomyLedger(uid), heroIds);

  function settleFortress(nest: NestDTO | null, attackers: VolcanoContribution[], leaderUid: string, leaderName: string, capacity: number, nowMs: number) {
    const v = worldStore.volcanoState;
    const fortress = nest ?? v;
    const side = volcanoSide(leaderUid, leaderName, worldStore.getAllianceByUid(leaderUid));
    const reinforce = Boolean(fortress.holderUid) && (fortress.holderUid === leaderUid || fortress.holderSide === side.key);
    let fight: ReturnType<typeof assaultVolcano> | null = null;
    if (reinforce) {
      if (nest) refillNest(nest, attackers);
      else refillVolcano(v, attackers);
    } else if (attackers.length > 0) {
      for (const a of attackers) dropShieldOf(a.uid);
      const options = {
        leaderUid,
        side,
        capacity,
        lossFactorOf: lossFactorAt,
        rand: Math.random,
        nowMs,
      };
      fight = nest ? assaultNest(nest, attackers, options) : assaultVolcano(v, attackers, options);
    }

    let battle: WorldVolcanoBattleLogDTO | null = null;
    const report = fight ? fortressBattle(battleLookup, fight, attackers, fight.garrison, { uid: leaderUid, name: leaderName }, nest ? tileOf(nest.x, nest.y) : tileOf(50, 50)) : undefined;
    if (fight) {
      battle = {
        battleId: `${nest ? 'nest' : 'volc'}_${nowMs}_${Math.floor(Math.random() * 9999)}`,
        cycleNumber: v.cycleNumber,
        attackerUid: leaderUid,
        attackerTribeName: leaderName,
        attackerPower: fight.attackerPower,
        defenderUid: fight.defenderUid,
        defenderTribeName: fight.defenderName,
        defenderPower: fight.defenderPower,
        attackerWon: fight.won,
        evicted: Boolean(fight.won && fight.defenderUid),
        attackerLossRate: fight.attackerLossRate,
        defenderLossRate: fight.defenderLossRate,
        defenderWounded: (fight.defenderUid && fight.defenderLost[fight.defenderUid]) || noTroops(),
        defenders: fight.defenderLost,
        timestamp: nowMs,
      };
      for (const [uid, lost] of Object.entries(fight.attackerLost)) bookCasualties(uid, `${battle.battleId}:a:${uid}`.slice(0, 80), fight.won ? 'capacity' : 'split', lost);
      for (const [uid, lost] of Object.entries(fight.defenderLost)) {
        const booked = bookCasualties(uid, `${battle.battleId}:d`, fight.won ? 'capacity' : 'infirmary', lost);
        if (uid === fight.defenderUid) battle.defenderBooked = booked;
        mailboxes.deliver(uid, withBattle({ ...volcanoDefenseMail({ ...battle, defenderUid: uid, defenderWounded: lost }, Boolean(nest)), ...mailCompanions(fight.companions, uid) }, report, uid, 'defender'));
      }
    }

    if (nest) {
      nest.updatedAt = nowMs;
      worldStore.saveNests();
      broadcast({ type: 'world:nests', payload: Object.values(worldStore.nests) });
      if (fight?.won) publishServerEvent(`🥚 Stamm „${leaderName}“ hat das ${nest.name} eingenommen!`, 'volcano', nowMs);
    } else {
      if (battle) v.recentBattles = [battle, ...(v.recentBattles || [])].slice(0, 24);
      v.updatedAt = nowMs;
      worldStore.setVolcanoState(v);
      broadcast({ type: 'world:volcano', payload: v });
      if (battle?.attackerWon) announceVolcanoCapture(v, leaderUid, leaderName, battle.attackerPower, battle.defenderTribeName, nowMs);
    }
    return { reinforce, fight, report, battleId: battle?.battleId };
  }

  /** Marschgröße mit dem gewählten Begleiter. */
  const withCompanion = (ledger: EconomyLedgerDTO | undefined, limit: number) => withCompanionCapacity(limit, activeCompanion(ledger?.companions, Date.now())?.bonus);
  const squadCapacity = (leaderUid: string, heroIds: string[]) => {
    const ledger = worldStore.getEconomyLedger(leaderUid);
    return worldStore.getAllianceByUid(leaderUid) ? ledgerRallyCapacity(ledger) : withCompanion(ledger, ledgerMarchCapacity(ledger, heroIds));
  };

  /** Allianz-Rally am Vulkan oder an einem Nest. Der Starter ist der Eroberer. */
  function resolveVolcanoRally(rally: RallyDTO, nowMs: number) {
    const v = worldStore.syncVolcanoCycle(nowMs).state;
    const onTime = onTimeParticipants(rally);
    const nameOf = (uid: string, fallback: string) => worldStore.settlements.get(uid)?.tribeName || fallback;
    const open = v.phase === 'battle';
    const nest = worldStore.nests[rally.target.targetId] ?? null;
    const attackers = onTime.map((p) => {
      const troops = { slinger: p.troops.slinger, clubman: p.troops.clubber, dinorider: p.troops.rider };
      const heroIds = p.heroIds ?? [];
      return contributionOf(p.playerId, nameOf(p.playerId, p.name), heroIds, p.heroNames ?? heroIds, troops, p.power);
    });
    const settled = open
      ? settleFortress(nest, attackers, rally.leaderId, nameOf(rally.leaderId, rally.leaderName), ledgerRallyCapacity(worldStore.getEconomyLedger(rally.leaderId)), nowMs)
      : null;
    const fight = settled?.fight ?? null;
    if (settled?.report) volcanoBattles.set(rally.rallyId, settled.report);

    // Jeder Mitkämpfer bekommt bei einem Sieg am Vulkan die Beute
    const outcomes = fortressOutcomes(onTime, fight);
    if (!nest && fight?.won && ECONOMY_AUTHORITY) {
      for (const p of onTime) {
        const ledger = worldStore.getEconomyLedger(p.playerId);
        if (!ledger) continue;
        const loot = bookVolcanoLoot(ledger, rally.rallyId, nowMs, true);
        worldStore.setEconomyLedger(p.playerId, ledger);
        outcomes[p.playerId] = { ...outcomes[p.playerId], loot: { ...loot.resources, fur: 0 }, items: loot.items };
      }
    }

    const resolved: RallyDTO = {
      ...rally,
      status: 'resolved',
      volcanoBooked: true,
      battleResult: {
        victory: Boolean(settled?.reinforce || fight?.won),
        ...(open ? {} : { missed: true }),
        ...(settled?.reinforce ? { reinforced: true } : {}),
        totalRallyPower: fight?.attackerPower ?? onTime.reduce((a, p) => a + p.power, 0),
        targetPower: fight?.defenderPower ?? rally.target.power,
        lossRate: fight?.attackerLossRate ?? 0,
        battleTimestamp: nowMs,
        returnEndsAt: nowMs,
        ...(fight?.companions.length ? { companions: fight.companions } : {}),
        participantOutcomes: outcomes,
      },
    };
    publishRally(resolved);
  }

  // Einzelangriff auf ein Dinonest (oder Nachfüllen der eigenen Besatzung)
  app.post('/api/v1/world/nest/attack', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = Date.now();
    const v = worldStore.syncVolcanoCycle(nowMs).state;
    const body = (req.body || {}) as { nestId?: string; heroIds?: unknown; heroNames?: unknown; troops?: unknown };
    const nest = typeof body.nestId === 'string' && Object.hasOwn(worldStore.nests, body.nestId) ? worldStore.nests[body.nestId] : null;
    const fail = (status: number, code: string, error: string) => {
      res.status(status).json({ ok: false, won: false, code, error, serverTimeMs: nowMs });
    };
    if (!nest) return fail(404, 'no_nest', 'Dieses Dinonest gibt es nicht.');
    if (v.phase !== 'battle') return fail(409, 'volcano_shield', 'Der Vulkan-Schild ist aktiv.');
    const ledger = ECONOMY_AUTHORITY ? worldStore.getEconomyLedger(identity.uid) : undefined;
    if (!ledger) return fail(409, 'no_ledger', 'Wirtschaft noch nicht abgeglichen.');
    const squad = evaluateVolcanoSquad(ledger, body.heroIds, body.troops, troopReservation(identity.uid), false);
    if (!squad.ok) return fail(409, squad.code, squad.error);

    const names = Array.isArray(body.heroNames) ? body.heroNames : [];
    const tribeName = worldStore.settlements.get(identity.uid)?.tribeName || 'Glutstamm';
    const mine = contributionOf(identity.uid, tribeName, squad.heroIds, squad.heroIds.map((id, i) => sanitizeText(names[i], 28) || id), squad.troops, squad.power);
    const side = volcanoSide(identity.uid, tribeName, worldStore.getAllianceByUid(identity.uid));
    if (nest.holderUid && (nest.holderUid === identity.uid || nest.holderSide === side.key)) {
      const inside = nest.garrisonTroops;
      const free = Math.max(0, nest.garrisonCapacity - inside.slinger - inside.clubman - inside.dinorider);
      const sent = squad.troops.slinger + squad.troops.clubman + squad.troops.dinorider;
      if (sent > free) return fail(409, 'garrison_full', `Die Besatzung ist voll (noch ${free} Plätze frei).`);
      if ((nest.contributions.find((c) => c.uid === identity.uid)?.heroIds.length ?? 0) + squad.heroIds.length > 3) {
        return fail(409, 'invalid_heroes', 'Höchstens 3 Helden je Spieler in der Besatzung.');
      }
    }
    const { reinforce, fight, report, battleId } = settleFortress(nest, [mine], identity.uid, tribeName, squadCapacity(identity.uid, squad.heroIds), nowMs);
    if (fight && battleId) mailboxes.deliver(identity.uid, withBattle(volcanoAttackMail(battleId, fight, fight.attackerLost[identity.uid] ?? noTroops(), nowMs, true), report, identity.uid, 'attacker'));
    res.json({ ok: true, won: reinforce || Boolean(fight?.won), reinforced: reinforce, attackerLossRate: fight?.attackerLossRate ?? 0, nest, serverTimeMs: nowMs });
  });

  app.post('/api/v1/world/volcano/attack', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }

    const nowMs = Date.now();
    const synced = worldStore.syncVolcanoCycle(nowMs);
    const v = synced.state;

    if (v.phase !== 'battle') {
      res.status(409).json({
        ok: false,
        won: false,
        attackerLossRate: 0,
        defenderLossRate: 0,
        defenderName: v.holderTribeName || 'Vulkan-Wächter',
        defenderPower: v.garrisonPower,
        volcano: v,
        serverTimeMs: nowMs,
        error: 'Der Vulkan-Schild ist aktiv! Kämpfe sind erst beim nächsten 4-Wochen-Event wieder möglich.',
      });
      return;
    }

    const body = (req.body || {}) as Partial<VolcanoAttackRequest>;
    const settlement = worldStore.settlements.get(identity.uid);
    const tribeName =
      sanitizeText(settlement?.tribeName || body.tribeName || 'Glutstamm', 28) || 'Glutstamm';
    // Kampfkraft und Trupp kommen aus dem Buch; die Zahlen der Anfrage zählen nur bei abgeschalteter Server-Wirtschaft
    let checked: { heroIds: string[]; troops: { slinger: number; clubman: number; dinorider: number }; power: number } | null = null;
    if (ECONOMY_AUTHORITY) {
      const ledger = worldStore.getEconomyLedger(identity.uid);
      const squad = ledger
        ? evaluateVolcanoSquad(ledger, body.heroIds, body.troops, troopReservation(identity.uid), v.lordUid === identity.uid)
        : ({ ok: false, code: 'no_ledger', error: 'Wirtschaft noch nicht abgeglichen.' } as const);
      if (!squad.ok) {
        // 409 wie beim Schild: der Browser zeigt die Meldung an und schickt den Trupp zurück
        res.status(409).json({ ok: false, won: false, code: squad.code, error: squad.error, attackerLossRate: 0, defenderLossRate: 0, volcano: v, serverTimeMs: nowMs });
        return;
      }
      checked = squad;
    }
    const rawPower = checked ? checked.power : Math.floor(Number(body.squadPower || 0));
    if (!Number.isFinite(rawPower) || rawPower < 10) {
      res.status(400).json({ ok: false, error: 'Mindestens ein gültiger Kampftrupp erforderlich.' });
      return;
    }
    // Aus dem Buch gerechnet zählt die Kraft voll, begrenzt ist nur eine vom Browser gemeldete (ECONOMY_AUTHORITY=false)
    const squadPower = checked ? checked.power : Math.max(10, Math.min(250000, rawPower));
    const heroIds = checked
      ? checked.heroIds
      : Array.isArray(body.heroIds)
      ? body.heroIds
          .slice(0, 3)
          .filter((id): id is string => isValidId(id))
      : [];
    const heroNames = Array.isArray(body.heroNames)
      ? body.heroNames
          .slice(0, 3)
          .map((n) => sanitizeText(n, 28))
          .filter(Boolean)
      : [];
    const troops = checked?.troops ?? {
      slinger: Math.max(0, Math.min(20000, Math.floor(Number(body.troops?.slinger || 0)))),
      clubman: Math.max(0, Math.min(20000, Math.floor(Number(body.troops?.clubman || 0)))),
      dinorider: Math.max(0, Math.min(20000, Math.floor(Number(body.troops?.dinorider || 0)))),
    };

    const computeUnitCasualties = (
      source: { slinger: number; clubman: number; dinorider: number },
      rate: number,
      guaranteeOne: boolean
    ) => {
      const out = { slinger: 0, clubman: 0, dinorider: 0 };
      const clampedRate = Math.max(0, Math.min(0.9, rate));
      if (clampedRate <= 0) return out;
      const keys: Array<'slinger' | 'clubman' | 'dinorider'> = ['slinger', 'clubman', 'dinorider'];
      let totalLost = 0;
      for (const k of keys) {
        const count = Math.max(0, Math.floor(Number(source[k] || 0)));
        if (count <= 0) continue;
        let lost = Math.min(count, Math.round(count * clampedRate));
        if (lost === 0 && clampedRate >= 0.08 && count >= 2) lost = 1;
        out[k] = lost;
        totalLost += lost;
      }
      if (guaranteeOne && totalLost === 0) {
        const largestKey = keys.reduce((best, k) => ((source[k] || 0) > (source[best] || 0) ? k : best), 'slinger' as 'slinger' | 'clubman' | 'dinorider');
        if ((source[largestKey] || 0) > 0) {
          out[largestKey] = 1;
        }
      }
      return out;
    };

    const attackerLedger = ECONOMY_AUTHORITY ? worldStore.getEconomyLedger(identity.uid) : undefined;
    const attackerAlliance = worldStore.getAllianceByUid(identity.uid);
    const mine: VolcanoContribution = garrisonContribution(
      attackerLedger,
      { uid: identity.uid, name: tribeName, heroIds, heroNames: heroIds.map((id, i) => heroNames[i] || id), troops },
      squadPower,
      true
    );
    const garrison = garrisonContributions(v);
    const mySide = volcanoSide(identity.uid, tribeName, attackerAlliance);
    const holderSide = v.holderSide ?? (v.holderUid ? `u:${v.holderUid}` : null);

    // Eigene Seite im Vulkan → nachfüllen statt angreifen
    if (v.holderUid && (v.holderUid === identity.uid || mySide.key === holderSide)) {
      const present = garrisonTroopsOf(garrison);
      const free = Math.max(0, (v.garrisonCapacity ?? 0) - (present.slinger + present.clubman + present.dinorider));
      const sent = troops.slinger + troops.clubman + troops.dinorider;
      const ownHeroes = garrison.find((c) => c.uid === identity.uid)?.heroIds.length ?? 0;
      const problem = v.garrisonCapacity && sent > free
        ? { code: 'garrison_full', error: `Die Besatzung ist voll (noch ${free} Plätze frei).` }
        : ownHeroes + heroIds.length > 3
        ? { code: 'invalid_heroes', error: 'Höchstens 3 Helden je Spieler in der Besatzung.' }
        : null;
      if (problem) {
        res.status(409).json({ ok: false, won: false, ...problem, attackerLossRate: 0, defenderLossRate: 0, volcano: v, serverTimeMs: nowMs });
        return;
      }
      applyGarrison(v, mergeContribution(garrison, mine));
      v.updatedAt = nowMs;

      const reinforceLog: WorldVolcanoBattleLogDTO = {
        battleId: `volc_${nowMs}_${Math.floor(Math.random() * 9999)}`,
        cycleNumber: v.cycleNumber,
        attackerUid: identity.uid,
        attackerTribeName: tribeName,
        attackerPower: squadPower,
        defenderUid: identity.uid,
        defenderTribeName: tribeName,
        defenderPower: v.garrisonPower,
        attackerWon: true,
        reinforced: true,
        attackerLossRate: 0,
        defenderLossRate: 0,
        timestamp: nowMs,
      };
      v.recentBattles = [reinforceLog, ...(v.recentBattles || [])].slice(0, 24);
      worldStore.setVolcanoState(v);
      broadcast({ type: 'world:volcano', payload: v });
      if (v.holderAllianceId && v.activeBuffs) {
        const buffSummary = `+${v.activeBuffs.resourceProdPct}% Produktion · +${v.activeBuffs.troopSpeedPct}% Truppentempo (${v.activeBuffs.tierLabel})`;
        const aliAfter = worldStore.appendAllianceActivity(v.holderAllianceId, {
          category: 'territory',
          actorUid: identity.uid,
          actorName: tribeName,
          title: 'Vulkan-Garnison verstärkt',
          detail: `${tribeName} verstärkte die Vulkan-Zitadelle. Temporäre Allianz-Buffs: ${buffSummary}.`,
          createdAt: nowMs,
        });
        if (aliAfter) {
          appendAllianceSystemNotice(
            aliAfter.allianceId,
            `🌋 ${tribeName} hat die Vulkan-Garnison verstärkt! Alle Mitglieder erhalten jetzt ${buffSummary}.`,
            nowMs
          );
          publishAllianceUpdate(aliAfter);
        }
      }
      res.json({
        ok: true,
        won: true,
        reinforced: true,
        attackerLossRate: 0,
        defenderLossRate: 0,
        attackerSurvivingTroops: troops,
        defenderName: tribeName,
        defenderPower: v.garrisonPower,
        battle: reinforceLog,
        volcano: v,
        serverTimeMs: nowMs,
      });
      return;
    }

    // Serverseitige Belagerungsschlacht um die Vulkan-Zitadelle
    dropShieldOf(identity.uid);
    const defenderUid = v.holderUid || null;
    const defenderName = v.holderTribeName || 'Vulkan-Wächter';
    const defenderPower = Math.max(80, v.garrisonPower || currentGuardianPower('volcano'));
    const prevGarrisonTroops = {
      slinger: Math.max(0, Math.floor(Number(v.garrisonTroops?.slinger || 0))),
      clubman: Math.max(0, Math.floor(Number(v.garrisonTroops?.clubman || 0))),
      dinorider: Math.max(0, Math.floor(Number(v.garrisonTroops?.dinorider || 0))),
    };

    const atkRoll = 0.9 + Math.random() * 0.2; // ±10% Schlachtglück
    const defRoll = 0.9 + Math.random() * 0.2;
    const attackerWon = squadPower * atkRoll >= defenderPower * defRoll;

    const ratio = attackerWon
      ? squadPower / Math.max(1, defenderPower)
      : defenderPower / Math.max(1, squadPower);
    const winnerLossRate = Number(Math.max(0.06, Math.min(0.2, 0.18 - (ratio - 1) * 0.08)).toFixed(3));
    const loserLossRate = Number(Math.max(0.16, Math.min(0.32, 0.24 + (ratio - 1) * 0.08)).toFixed(3));
    const attackerLossRate = attackerWon ? winnerLossRate : loserLossRate;
    const defenderLossRate = attackerWon ? loserLossRate : winnerLossRate;

    // Jede Seite verliert nach ihren eigenen Forschungen und Helden weniger
    const attackerLosses = computeUnitCasualties(troops, attackerLossRate * lossFactorAt(identity.uid, heroIds), false);
    const attackerSurvivingTroops = {
      slinger: Math.max(0, troops.slinger - attackerLosses.slinger),
      clubman: Math.max(0, troops.clubman - attackerLosses.clubman),
      dinorider: Math.max(0, troops.dinorider - attackerLosses.dinorider),
    };

    // Verluste der Besatzung: bei Abwehr Krankenzelt, bei Eroberung kehrt der Rest heim
    const defence = applyGarrisonLosses(
      garrison,
      (uid, ids) => (attackerWon ? defenderLossRate : Math.max(0.08, defenderLossRate * 0.85)) * lossFactorAt(uid, ids),
      true,
    );
    const defenderWounded = (defenderUid && defence.lost[defenderUid]) || { slinger: 0, clubman: 0, dinorider: 0 };

    const battle: WorldVolcanoBattleLogDTO = {
      battleId: `volc_${nowMs}_${Math.floor(Math.random() * 9999)}`,
      cycleNumber: v.cycleNumber,
      attackerUid: identity.uid,
      attackerTribeName: tribeName,
      attackerPower: squadPower,
      defenderUid,
      defenderTribeName: defenderName,
      defenderPower,
      attackerWon,
      evicted: Boolean(attackerWon && defenderUid),
      attackerLossRate,
      defenderLossRate,
      defenderWounded,
      defenders: defence.lost,
      timestamp: nowMs,
    };

    const casualtiesBooked = bookCasualties(identity.uid, `${battle.battleId}:a`, attackerWon ? 'capacity' : 'split', attackerLosses);
    const companions = fightCompanions([mine], garrison);
    const report = fortressBattle(
      battleLookup,
      { won: attackerWon, attackerPower: squadPower, defenderPower, defenderUid, defenderName, attackerLost: { [identity.uid]: attackerLosses }, defenderLost: defence.lost },
      [mine], garrison, { uid: identity.uid, name: tribeName }, tileOf(50, 50),
    );
    for (const [uid, lost] of Object.entries(defence.lost)) {
      const booked = bookCasualties(uid, `${battle.battleId}:d`, attackerWon ? 'capacity' : 'infirmary', lost);
      if (uid === defenderUid) battle.defenderBooked = booked;
      if (uid !== identity.uid) mailboxes.deliver(uid, withBattle({ ...volcanoDefenseMail({ ...battle, defenderUid: uid, defenderWounded: lost }), ...mailCompanions(companions, uid) }, report, uid, 'defender'));
    }

    mailboxes.deliver(identity.uid, withBattle(volcanoAttackMail(battle.battleId, { won: attackerWon, attackerPower: squadPower, defenderPower, defenderName }, attackerLosses, nowMs, false), report, identity.uid, 'attacker'));

    // Die Beute bucht der Server, der Browser zeigt sie nur an
    let loot: ReturnType<typeof bookVolcanoLoot> | undefined;
    const winner = attackerWon && ECONOMY_AUTHORITY ? worldStore.getEconomyLedger(identity.uid) : undefined;
    if (winner) {
      loot = bookVolcanoLoot(winner, battle.battleId, nowMs);
      worldStore.setEconomyLedger(identity.uid, winner);
    }

    if (attackerWon) {
      // Eroberer-Soldaten & Helden bleiben im Vulkan stationiert, bis ein anderer Stamm sie vertreibt
      v.holderUid = identity.uid;
      v.holderTribeName = tribeName;
      v.holderSince = nowMs;
      takeHold(v, volcanoSide(identity.uid, tribeName, worldStore.getAllianceByUid(identity.uid)), nowMs);
      const survivors = { ...mine, troops: attackerSurvivingTroops, troopBase: mine.troopBase * (1 - attackerLossRate * 0.45) };
      v.garrisonCapacity = attackerAlliance
        ? ledgerRallyCapacity(attackerLedger)
        : withCompanion(attackerLedger, ledgerMarchCapacity(attackerLedger, heroIds));
      applyGarrison(v, [survivors]);
    } else if (defenderUid) {
      applyGarrison(v, defence.next);
    }

    v.recentBattles = [battle, ...(v.recentBattles || [])].slice(0, 24);
    v.updatedAt = nowMs;
    worldStore.setVolcanoState(v);
    broadcast({ type: 'world:volcano', payload: v });

    // Server-Chronik im Welt-Chat & Allianz-Aktivitäten bei Machtwechsel
    if (attackerWon) announceVolcanoCapture(v, identity.uid, tribeName, squadPower, defenderName, nowMs);

    res.json({
      ok: true,
      won: attackerWon,
      attackerLossRate,
      defenderLossRate,
      attackerSurvivingTroops,
      defenderWounded,
      defenderName,
      defenderPower,
      battle,
      casualtiesBooked,
      loot,
      volcano: v,
      serverTimeMs: nowMs,
    });
  });

  // ==================== 17. ALLIANZSYSTEM (SUCHE, GRÜNDUNG, 5 RÄNGE, SKILLBAUM, CHAT) ====================

  const VALID_EMBLEM_HEXES = new Set(ALLIANCE_EMBLEM_COLORS.map((c) => c.hex.toLowerCase()));
  const CONTRIBUTION_PACK_MAP = new Map(ALLIANCE_CONTRIBUTION_PACKS.map((p) => [p.resource, p]));

  // Ranglisten: nur lesen. Alle Werte rechnet der Server aus seinen Büchern, aus der Anfrage zählt nur die Server-Kennung.
  app.get('/api/v1/rankings', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const serverId = normalizeAllianceServerId(
      typeof req.query.serverId === 'string' ? req.query.serverId : DEFAULT_ACTIVE_SERVER_ID
    );
    const players: RankingPlayer[] = [];
    for (const settlement of worldStore.settlements.values()) {
      const ledger = worldStore.getEconomyLedger(settlement.uid);
      if (ledger) players.push({ uid: settlement.uid, name: settlement.tribeName, ledger, avatar: worldStore.getAvatar(settlement.uid) });
    }
    const alliances = Array.from(worldStore.alliances.values())
      .filter((a) => normalizeAllianceServerId(a.serverId) === serverId)
      .map((a) => ({ id: a.allianceId, name: a.name, tag: a.tag, emblemSymbol: a.emblemSymbol, emblemColor: a.emblemColor, memberUids: a.members.map((m) => m.uid) }));
    const pvp = scoresOfSeason(worldStore.pvpScores, Date.now());
    const lists = buildRankings({ players, alliances, viewerUid: identity.uid, pvpScores: pvp.scores });
    const names = new Map(players.map((p) => [p.uid, p.name]));
    const pvpPrevious = pvp.previous && {
      season: pvp.previous.season,
      top: pvp.previous.top.map((e) => ({ name: names.get(e.uid) ?? '—', points: e.points })),
    };
    res.json({ ok: true, serverTimeMs: Date.now(), lists, avatars: rankingAvatars(lists, players), pvpPrevious });
  });

  // Eigenes Profilbild für andere sichtbar machen. null entfernt es; die Kennung kommt nur aus dem Token.
  app.post('/api/v1/player/avatar', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const raw = (req.body as { avatar?: unknown } | undefined)?.avatar ?? null;
    const avatar = sanitizeAvatar(raw);
    if (raw !== null && !avatar) {
      res.status(400).json({ ok: false, error: 'Ungültiges Profilbild.' });
      return;
    }
    worldStore.setAvatar(identity.uid, avatar);
    res.json({ ok: true });
  });

  // Postfach: Änderungen melden und den Stand holen. Jeder erreicht nur sein eigenes (Kennung aus dem Token).
  app.post('/api/v1/mailbox/sync', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Authentifizierung erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { upsert?: unknown; remove?: unknown; rev?: unknown };
    const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 500) : []);
    const box = mailboxes.sync(identity.uid, { upsert: list(body.upsert), remove: list(body.remove) });
    res.json({ ok: true, rev: box.rev, entries: box.rev === Number(body.rev) ? undefined : box.entries });
  });

  // 17a. Allianz-Verzeichnis & Such-Tool (Name, [TAG], Anführer, Filter, Sortierung)
  app.get('/api/v1/alliances', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const serverId = normalizeAllianceServerId(
      typeof req.query.serverId === 'string' ? req.query.serverId : DEFAULT_ACTIVE_SERVER_ID
    );
    const q = sanitizeText(typeof req.query.q === 'string' ? req.query.q : '', 40).toLowerCase();
    const onlyOpen = req.query.onlyOpen === '1' || req.query.onlyOpen === 'true';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'power';

    let list = worldStore.getAllianceSummaries(serverId);
    if (onlyOpen) {
      list = list.filter((a) => a.openJoin && a.memberCount < a.memberLimit);
    }
    if (q) {
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.tag.toLowerCase().includes(q) ||
          a.leaderTribeName.toLowerCase().includes(q)
      );
    }
    if (sort === 'members') {
      list.sort((a, b) => b.memberCount - a.memberCount || b.totalPower - a.totalPower);
    } else if (sort === 'newest') {
      list.sort((a, b) => b.createdAt - a.createdAt);
    } else {
      list.sort((a, b) => b.totalPower - a.totalPower || b.memberCount - a.memberCount);
    }

    res.json({
      ok: true,
      alliances: list,
      serverTimeMs: Date.now(),
    });
  });

  // 17b. Eigene Allianz & privater Allianzchat (nur für Mitglieder)
  app.get('/api/v1/alliances/mine', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const serverId =
      typeof req.query.serverId === 'string' ? normalizeAllianceServerId(req.query.serverId) : undefined;
    const alliance = worldStore.getAllianceByUid(identity.uid, serverId);
    const chat = alliance ? worldStore.getAllianceChat(alliance.allianceId) : [];
    res.json({
      ok: true,
      alliance,
      chat,
      requests: joinRequestView(identity.uid),
      serverTimeMs: Date.now(),
    });
  });

  // 17c. Neue Allianz gründen (Gründer erhält automatisch Rang 5: Anführer)
  app.post('/api/v1/alliances/create', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }

    const body = (req.body || {}) as {
      serverId?: string;
      name?: string;
      tag?: string;
      description?: string;
      emblemSymbol?: string;
      emblemColor?: string;
      openJoin?: boolean;
      minBonfire?: unknown;
      minPower?: unknown;
      tribeName?: string;
      bonfireLevel?: number;
      power?: number;
      tileX?: number;
      tileY?: number;
    };

    const serverId = normalizeAllianceServerId(body.serverId ?? DEFAULT_ACTIVE_SERVER_ID);

    if (worldStore.getAllianceByUid(identity.uid, serverId)) {
      res.status(409).json({ ok: false, error: 'Du bist bereits Mitglied einer Allianz.' });
      return;
    }

    const name = sanitizeText(body.name, 32);
    if (name.length < 3) {
      res.status(400).json({ ok: false, error: 'Allianzname muss zwischen 3 und 32 Zeichen lang sein.' });
      return;
    }
    const rawTag = sanitizeText(body.tag, 20).toUpperCase();
    if (!ALLIANCE_TAG_REGEX.test(rawTag)) {
      res.status(400).json({ ok: false, error: ALLIANCE_TAG_FORMAT_ERROR });
      return;
    }
    const description =
      sanitizeText(body.description, 160) || 'Gemeinsam stark in der vulkanischen Urzeit.';

    const dup = worldStore.findDuplicateAllianceOnServer(serverId, name, rawTag);
    if (dup.nameTaken) {
      res.status(409).json({
        ok: false,
        error: 'Bereits vergeben: Dieser Allianzname existiert auf diesem Server bereits.',
      });
      return;
    }
    if (dup.tagTaken) {
      res.status(409).json({
        ok: false,
        error: `Bereits vergeben: Das Kürzel [${rawTag}] existiert auf diesem Server bereits.`,
      });
      return;
    }

    const rawColor = typeof body.emblemColor === 'string' ? body.emblemColor.trim().toLowerCase() : '';
    const emblemColor = VALID_EMBLEM_HEXES.has(rawColor) ? rawColor : '#ea580c';
    const openJoin = body.openJoin !== false;

    const nowMs = Date.now();
    const settlement = worldStore.settlements.get(identity.uid);
    const tribeName =
      sanitizeText(settlement?.tribeName || body.tribeName || 'Glutstamm', 28) || 'Glutstamm';
    const { bonfireLevel, power } = villageOf(identity.uid, body);
    const tileX = Math.max(
      10,
      Math.min(1190, Math.floor(Number(settlement?.tileX ?? body.tileX ?? 240)))
    );
    const tileY = Math.max(
      10,
      Math.min(1190, Math.floor(Number(settlement?.tileY ?? body.tileY ?? 940)))
    );

    const allianceId = `ali_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const baseStats = computeAllianceTerritoryStats({});
    const founder: AllianceMemberDTO = {
      uid: identity.uid,
      tribeName,
      rank: 5,
      bonfireLevel,
      power,
      contributionXp: 0,
      joinedAt: nowMs,
    };

    const created = worldStore.upsertAlliance({
      allianceId,
      serverId,
      name,
      tag: rawTag,
      description,
      notice: 'Willkommen! Spendet Rohstoffe ins Allianz-Lager, schaltet den Hauptstützpunkt (ab 10 Mitgliedern) und 25×25 Totempfähle frei!',
      emblemColor,
      emblemSymbol: sanitizeEmblemSymbol(body.emblemSymbol),
      openJoin,
      minBonfire: sanitizeMinBonfire(body.minBonfire),
      minPower: sanitizeMinPower(body.minPower),
      leaderUid: identity.uid,
      leaderTribeName: tribeName,
      memberCount: 1,
      memberLimit: baseStats.memberLimit,
      totalPower: power,
      territoryCenter: { tileX, tileY },
      territoryRadius: baseStats.territoryRadius,
      totalSkillLevels: 0,
      hq: null,
      totems: [],
      maxTotems: 0,
      hqUnlocked: false,
      totemUnlocked: false,
      capturedNodeCount: 0,
      prioritySkillId: 'territory_capacity',
      warehouse: createEmptyWarehouse(),
      warehouseCapacity: baseStats.warehouseCapacity,
      warehouseTotalDonated: 0,
      ep: 0,
      lastWarehouseHarvestAt: nowMs,
      members: [founder],
      skills: {},
      activityLog: [
        {
          activityId: `act_create_${nowMs.toString(36)}`,
          category: 'member',
          actorUid: identity.uid,
          actorName: tribeName,
          title: 'Allianz gegründet',
          detail: `${tribeName} hat [${rawTag}] ${name} gegründet (R5: Anführer).`,
          createdAt: nowMs,
        },
      ],
      createdAt: nowMs,
      updatedAt: nowMs,
    });

    appendAllianceSystemNotice(
      created.allianceId,
      `${tribeName} hat die Allianz [${created.tag}] ${created.name} gegründet (Rang 5: Anführer).`,
      nowMs
    );
    publishServerEvent(
      `🛡️ Neue Allianz gegründet: [${created.tag}] ${created.name} unter Führung von ${tribeName}!`,
      'alliance',
      nowMs
    );
    publishAllianceUpdate(created);
    const askedBefore = dropPlayerRequests(worldStore.joinRequests, identity.uid);
    publishJoinRequests([identity.uid, ...askedBefore.flatMap(allianceLeaderUids)]);
    if (worldStore.volcanoState.holderUid === identity.uid) {
      worldStore.enrichVolcanoState(worldStore.volcanoState);
      broadcast({ type: 'world:volcano', payload: worldStore.volcanoState });
    }

    res.json({
      ok: true,
      alliance: created,
      chat: worldStore.getAllianceChat(created.allianceId),
      serverTimeMs: nowMs,
    });
  });

  // 17d. Offener Allianz beitreten (Beitritt als Rang 1: Rekrut)
  /** Nimmt einen Spieler als Rekrut auf (freier Beitritt oder angenommene Anfrage). Geprüft hat der Aufrufer. */
  function addAllianceMember(alliance: AllianceDTO, uid: string, tribeName: string, village: { bonfireLevel: number; power: number }, nowMs: number): AllianceDTO {
    if (!alliance.members.some((m) => m.uid === uid)) {
      alliance.members.push({ uid, tribeName, rank: 1, ...village, contributionXp: 0, joinedAt: nowMs });
    }
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'member',
        actorUid: uid,
        actorName: tribeName,
        title: 'Neues Mitglied beigetreten',
        detail: `${tribeName} ist der Allianz als Rekrut (R1) beigetreten.`,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    appendAllianceSystemNotice(updated.allianceId, `${tribeName} ist der Allianz als Rekrut (R1) beigetreten.`, nowMs);
    publishAllianceUpdate(updated);
    // Wer eine Allianz hat, braucht seine übrigen Anfragen nicht mehr
    const asked = dropPlayerRequests(worldStore.joinRequests, uid);
    publishJoinRequests([uid, ...asked.flatMap(allianceLeaderUids)]);
    if (worldStore.volcanoState.holderUid === uid) {
      worldStore.enrichVolcanoState(worldStore.volcanoState);
      broadcast({ type: 'world:volcano', payload: worldStore.volcanoState });
    }
    return updated;
  }

  app.post('/api/v1/alliances/join', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as {
      serverId?: string;
      allianceId?: string;
      tribeName?: string;
      bonfireLevel?: number;
      power?: number;
    };
    const requestedServerId = body.serverId ? normalizeAllianceServerId(body.serverId) : null;
    if (!isValidId(body.allianceId)) {
      res.status(400).json({ ok: false, error: 'Ungültige Allianz-ID.' });
      return;
    }
    const existingMembership = worldStore.getAllianceByUid(identity.uid, requestedServerId ?? undefined);
    if (existingMembership) {
      if (existingMembership.allianceId === body.allianceId) {
        res.json({
          ok: true,
          alliance: existingMembership,
          chat: worldStore.getAllianceChat(existingMembership.allianceId),
          serverTimeMs: Date.now(),
        });
        return;
      }
      res.status(409).json({
        ok: false,
        error: `Du bist bereits Mitglied von [${existingMembership.tag}] ${existingMembership.name}.`,
        alliance: existingMembership,
        chat: worldStore.getAllianceChat(existingMembership.allianceId),
        serverTimeMs: Date.now(),
      });
      return;
    }
    const target = worldStore.alliances.get(body.allianceId);
    if (
      !target ||
      (requestedServerId && normalizeAllianceServerId(target.serverId) !== requestedServerId)
    ) {
      res.status(404).json({ ok: false, error: 'Allianz nicht gefunden oder bereits aufgelöst.' });
      return;
    }
    const normalized = worldStore.normalizeAlliance(target);
    if (!normalized.openJoin) {
      res.status(403).json({ ok: false, error: 'Diese Allianz nimmt aktuell keine freien Beitritte an.' });
      return;
    }
    const village = villageOf(identity.uid, body);
    if (unmetRequirements(normalized, village).length) {
      res.status(403).json({ ok: false, code: 'requirements', error: REQUIREMENTS_ERROR });
      return;
    }
    if (normalized.members.length >= normalized.memberLimit) {
      res.status(409).json({ ok: false, error: 'Allianz ist voll. Erweitert zuerst „Stammes-Versammlung“.' });
      return;
    }

    const nowMs = Date.now();
    const settlement = worldStore.settlements.get(identity.uid);
    const tribeName =
      sanitizeText(settlement?.tribeName || body.tribeName || 'Glutstamm', 28) || 'Glutstamm';
    const updated = addAllianceMember(normalized, identity.uid, tribeName, village, nowMs);

    res.json({
      ok: true,
      alliance: updated,
      chat: worldStore.getAllianceChat(updated.allianceId),
      serverTimeMs: nowMs,
    });
  });

  // 17d-2. Beitrittsanfragen an geschlossene Allianzen (Regeln: src/shared/joinRules.ts, Logik: src/server/joinRequests.ts)
  app.post('/api/v1/alliances/requests/send', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { allianceId?: unknown; bonfireLevel?: unknown; power?: unknown };
    if (worldStore.getAllianceByUid(identity.uid)) {
      res.status(409).json({ ok: false, error: 'Du bist bereits Mitglied einer Allianz.' });
      return;
    }
    const target = isValidId(body.allianceId) ? worldStore.alliances.get(body.allianceId) : undefined;
    if (!target) {
      res.status(404).json({ ok: false, error: 'Allianz nicht gefunden oder bereits aufgelöst.' });
      return;
    }
    const nowMs = Date.now();
    const result = sendJoinRequest(worldStore.joinRequests, target, identity.uid, villageOf(identity.uid, body), nowMs);
    if (result.ok === false) {
      res.status(result.status).json({ ok: false, code: result.code, error: result.error, requests: joinRequestView(identity.uid, nowMs) });
      return;
    }
    worldStore.schedulePersist();
    publishJoinRequests([identity.uid, ...allianceLeaderUids(target.allianceId)]);
    res.json({ ok: true, requests: joinRequestView(identity.uid, nowMs), serverTimeMs: nowMs });
  });

  app.post('/api/v1/alliances/requests/withdraw', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const allianceId = (req.body as { allianceId?: unknown } | undefined)?.allianceId;
    if (isValidId(allianceId) && withdrawJoinRequest(worldStore.joinRequests, allianceId, identity.uid)) {
      worldStore.schedulePersist();
      publishJoinRequests([identity.uid, ...allianceLeaderUids(allianceId)]);
    }
    res.json({ ok: true, requests: joinRequestView(identity.uid), serverTimeMs: Date.now() });
  });

  app.post('/api/v1/alliances/requests/decide', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { uid?: unknown; accept?: unknown };
    const alliance = worldStore.getAllianceByUid(identity.uid);
    const actor = alliance?.members.find((m) => m.uid === identity.uid);
    if (!alliance || !actor) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    if (!canEditAllianceSettings(actor.rank)) {
      res.status(403).json({ ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Anfragen beantworten.' });
      return;
    }
    if (!isValidId(body.uid) || typeof body.accept !== 'boolean') {
      res.status(400).json({ ok: false, error: 'Ungültige Ziel-ID.' });
      return;
    }
    const uid = body.uid;
    const nowMs = Date.now();
    const refuse = (status: number, error: string) => {
      res.status(status).json({ ok: false, error, requests: joinRequestView(identity.uid, nowMs) });
    };
    if (!worldStore.joinRequests.open.some((r) => r.uid === uid && r.allianceId === alliance.allianceId && isOpen(r, nowMs))) {
      refuse(404, 'Diese Anfrage gibt es nicht mehr.');
      return;
    }
    if (!body.accept) {
      rejectJoinRequest(worldStore.joinRequests, alliance.allianceId, uid, nowMs);
      worldStore.schedulePersist();
      mailboxes.deliverOnce(uid, joinRejectedMail(alliance, nowMs));
      publishJoinRequests([uid, ...allianceLeaderUids(alliance.allianceId)]);
      res.json({ ok: true, alliance, requests: joinRequestView(identity.uid, nowMs), serverTimeMs: nowMs });
      return;
    }
    if (worldStore.getAllianceByUid(uid)) {
      dropPlayerRequests(worldStore.joinRequests, uid);
      worldStore.schedulePersist();
      refuse(409, 'Der Spieler ist inzwischen in einer anderen Allianz.');
      return;
    }
    if (alliance.members.length >= alliance.memberLimit) {
      refuse(409, 'Allianz ist voll. Erweitert zuerst „Stammes-Versammlung“.');
      return;
    }
    const settlement = worldStore.settlements.get(uid);
    const tribeName = sanitizeText(settlement?.tribeName || 'Glutstamm', 28) || 'Glutstamm';
    const updated = addAllianceMember(alliance, uid, tribeName, villageOf(uid, settlement ?? {}), nowMs);
    mailboxes.deliverOnce(uid, joinAcceptedMail(updated, nowMs));
    res.json({ ok: true, alliance: updated, requests: joinRequestView(identity.uid, nowMs), serverTimeMs: nowMs });
  });

  // 17e. Allianz verlassen (bei R5-Austritt rückt höchster Rang nach; bei 0 Mitgliedern Auflösung)
  /** Austritt mit allem, was dazugehört (Trupps heim, Handel zurück, Führungswechsel). true = die Allianz ist damit aufgelöst. */
  function leaveAlliance(current: AllianceDTO, uid: string, nowMs: number): boolean {
    const leavingMember = current.members.find((m) => m.uid === uid);
    const remaining = current.members.filter((m) => m.uid !== uid);

    refundTradePosts(current, uid);
    releaseMemberSquads(current, uid, nowMs);
    if (remaining.length === 0) {
      const applicants = worldStore.joinRequests.open.filter((r) => r.allianceId === current.allianceId).map((r) => r.uid);
      worldStore.deleteAlliance(current.allianceId);
      publishJoinRequests(applicants);
      broadcast({ type: 'alliance:removed', payload: { allianceId: current.allianceId } });
      broadcast({ type: 'world:alliance_nodes', payload: worldStore.getAllianceNodes() });
      if (worldStore.volcanoState.holderAllianceId === current.allianceId) {
        worldStore.enrichVolcanoState(worldStore.volcanoState);
        broadcast({ type: 'world:volcano', payload: worldStore.volcanoState });
      }
      return true;
    }

    let promotedName: string | null = null;
    if (leavingMember?.rank === 5) {
      remaining.sort((a, b) => b.rank - a.rank || b.power - a.power || a.joinedAt - b.joinedAt);
      remaining[0].rank = 5;
      promotedName = remaining[0].tribeName;
    }

    current.members = remaining;
    const leaveNotice = promotedName
      ? `${leavingMember?.tribeName || 'Ein Mitglied'} hat die Allianz verlassen. ${promotedName} übernimmt als neuer Anführer (R5).`
      : `${leavingMember?.tribeName || 'Ein Mitglied'} hat die Allianz verlassen.`;
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(current).allianceId, {
        category: 'member',
        actorUid: uid,
        actorName: leavingMember?.tribeName || 'Mitglied',
        title: promotedName ? 'Austritt & Führungswechsel' : 'Mitglied ausgetreten',
        detail: leaveNotice,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(current);
    appendAllianceSystemNotice(updated.allianceId, leaveNotice, nowMs);
    publishAllianceUpdate(updated);
    publishJoinRequests([uid, ...allianceLeaderUids(updated.allianceId)]);
    if (worldStore.volcanoState.holderUid === uid) {
      worldStore.enrichVolcanoState(worldStore.volcanoState);
      broadcast({ type: 'world:volcano', payload: worldStore.volcanoState });
    }

    return false;
  }

  app.post('/api/v1/alliances/leave', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const current = worldStore.getAllianceByUid(identity.uid);
    if (!current) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }

    const nowMs = Date.now();
    res.json({ ok: true, dissolved: leaveAlliance(current, identity.uid, nowMs), serverTimeMs: nowMs });
  });

  // 17f. Mitgliederrang ändern (5 Ränge: R5 Anführer, R4 Vize-Anführer, R3 Kriegsherr, R2 Jäger, R1 Rekrut)
  app.post('/api/v1/alliances/rank', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { targetUid?: string; nextRank?: number };
    if (!isValidId(body.targetUid) || !isValidAllianceRank(Number(body.nextRank))) {
      res.status(400).json({ ok: false, error: 'Ungültige Ziel-ID oder ungültiger Rang (1–5).' });
      return;
    }
    const nextRank = Number(body.nextRank) as AllianceRank;
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    const target = alliance.members.find((m) => m.uid === body.targetUid);
    if (!actor || !target || actor.uid === target.uid) {
      res.status(400).json({ ok: false, error: 'Zielmitglied nicht gefunden.' });
      return;
    }
    if (!canAssignRank(actor.rank, target.rank, nextRank)) {
      res.status(403).json({ ok: false, error: 'Dein Rang reicht für diese Beförderung/Degradierung nicht aus.' });
      return;
    }

    const nowMs = Date.now();
    let noticeText: string;
    if (actor.rank === 5 && nextRank === 5) {
      target.rank = 5;
      actor.rank = 4;
      noticeText = `${actor.tribeName} hat die Führung an ${target.tribeName} (R5: Anführer) übergeben und ist nun Vize-Anführer (R4).`;
    } else {
      target.rank = nextRank;
      const meta = ALLIANCE_RANKS[nextRank];
      noticeText = `${actor.tribeName} hat ${target.tribeName} auf ${meta.code}: ${meta.name} gesetzt.`;
    }

    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'member',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: actor.rank === 4 && target.rank === 5 ? 'Führung übergeben' : 'Rang geändert',
        detail: noticeText,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    appendAllianceSystemNotice(updated.allianceId, noticeText, nowMs);
    publishAllianceUpdate(updated);
    publishJoinRequests([actor.uid, target.uid]);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  // 17g. Mitglied entfernen (nur Anführer R5 & Vize-Anführer R4 mit strenger Hierarchie-Prüfung)
  app.post('/api/v1/alliances/kick', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { targetUid?: string };
    if (!isValidId(body.targetUid)) {
      res.status(400).json({ ok: false, error: 'Ungültige Ziel-ID.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    const target = alliance.members.find((m) => m.uid === body.targetUid);
    if (!actor || !target || actor.uid === target.uid) {
      res.status(400).json({ ok: false, error: 'Mitglied nicht gefunden.' });
      return;
    }
    if (!canKickMember(actor.rank, target.rank)) {
      res.status(403).json({ ok: false, error: 'Keine Berechtigung, dieses Mitglied zu entfernen.' });
      return;
    }

    const nowMs = Date.now();
    const kickedUid = target.uid;
    alliance.members = alliance.members.filter((m) => m.uid !== kickedUid);
    refundTradePosts(alliance, kickedUid);
    releaseMemberSquads(alliance, kickedUid, nowMs);
    const kickNotice = `${target.tribeName} wurde von ${actor.tribeName} (${ALLIANCE_RANKS[actor.rank].name}) aus der Allianz entfernt.`;
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'member',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: 'Mitglied entfernt',
        detail: kickNotice,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    appendAllianceSystemNotice(updated.allianceId, kickNotice, nowMs);
    publishAllianceUpdate(updated);
    // Informiere den entfernten Client, damit dessen Allianz-Ansicht sofort geleert wird
    sendToUid(kickedUid, { type: 'alliance:detail', payload: updated });
    publishJoinRequests([kickedUid]);
    if (worldStore.volcanoState.holderUid === kickedUid) {
      worldStore.enrichVolcanoState(worldStore.volcanoState);
      broadcast({ type: 'world:volcano', payload: worldStore.volcanoState });
    }

    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  // 17h. Allianz-Einstellungen, Bekanntmachung & Fokus-Skill
  app.post('/api/v1/alliances/settings', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor) {
      res.status(403).json({ ok: false, error: 'Kein Mitglied dieser Allianz.' });
      return;
    }

    const body = (req.body || {}) as {
      description?: string;
      notice?: string;
      openJoin?: boolean;
      minBonfire?: unknown;
      minPower?: unknown;
      emblemColor?: string;
      emblemSymbol?: string;
      prioritySkillId?: string | null;
    };

    const editingGeneral =
      body.description !== undefined ||
      body.notice !== undefined ||
      body.openJoin !== undefined ||
      body.minBonfire !== undefined ||
      body.minPower !== undefined ||
      body.emblemColor !== undefined ||
      body.emblemSymbol !== undefined;

    if (editingGeneral && !canEditAllianceSettings(actor.rank)) {
      res.status(403).json({ ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Einstellungen ändern.' });
      return;
    }
    if (body.prioritySkillId !== undefined && !canSetPrioritySkill(actor.rank)) {
      res.status(403).json({ ok: false, error: 'Mindestens Rang 3 (Kriegsherr) erforderlich, um den Fokus-Skill zu wählen.' });
      return;
    }

    if (typeof body.description === 'string') {
      alliance.description = sanitizeText(body.description, 160);
    }
    if (typeof body.notice === 'string') {
      alliance.notice = sanitizeText(body.notice, 240);
    }
    if (typeof body.openJoin === 'boolean') {
      alliance.openJoin = body.openJoin;
    }
    if (body.minBonfire !== undefined) alliance.minBonfire = sanitizeMinBonfire(body.minBonfire);
    if (body.minPower !== undefined) alliance.minPower = sanitizeMinPower(body.minPower);
    if (typeof body.emblemSymbol === 'string') {
      alliance.emblemSymbol = sanitizeEmblemSymbol(body.emblemSymbol);
    }
    if (typeof body.emblemColor === 'string') {
      const hex = body.emblemColor.trim().toLowerCase();
      if (VALID_EMBLEM_HEXES.has(hex)) {
        alliance.emblemColor = hex;
      }
    }
    if (body.prioritySkillId !== undefined) {
      if (body.prioritySkillId === null || body.prioritySkillId === '') {
        alliance.prioritySkillId = null;
      } else if (typeof body.prioritySkillId === 'string' && ALLIANCE_SKILL_MAP[body.prioritySkillId]) {
        alliance.prioritySkillId = body.prioritySkillId;
      } else {
        res.status(400).json({ ok: false, error: 'Unbekannter Allianz-Skill.' });
        return;
      }
    }

    const updated = worldStore.upsertAlliance(alliance);
    publishAllianceUpdate(updated);
    res.json({ ok: true, alliance: updated, serverTimeMs: Date.now() });
  });

  // 17i. Privater Allianzchat (Echtzeit-Zustellung ausschließlich an Mitglieder derselben Allianz)
  app.post('/api/v1/alliances/chat', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(403).json({ ok: false, error: 'Nur Allianzmitglieder können den Allianzchat nutzen.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor) {
      res.status(403).json({ ok: false, error: 'Kein Mitglied dieser Allianz.' });
      return;
    }
    if (moderation.mute(identity.uid, Date.now())) {
      res.status(409).json(MUTED);
      return;
    }
    const body = (req.body || {}) as {
      text?: string;
      messageId?: string;
      sharedReport?: AllianceChatMessageDTO['sharedReport'];
    };
    const text = sanitizeText(body.text, 240);
    if (!text) {
      res.status(400).json({ ok: false, error: 'Nachricht darf nicht leer sein.' });
      return;
    }

    const nowMs = Date.now();
    const msg: AllianceChatMessageDTO = {
      messageId: isValidId(body.messageId)
        ? body.messageId
        : `alimsg_${nowMs}_${Math.floor(Math.random() * 9999)}`,
      allianceId: alliance.allianceId,
      uid: identity.uid,
      tribeName: actor.tribeName,
      rank: actor.rank,
      text,
      ...(limitSharedReport<AllianceChatMessageDTO['sharedReport']>(body.sharedReport)
        ? { sharedReport: limitSharedReport<AllianceChatMessageDTO['sharedReport']>(body.sharedReport) }
        : {}),
      createdAt: nowMs,
    };
    worldStore.appendAllianceChat(msg);
    sendToAllianceMembers(alliance.allianceId, { type: 'alliance:chat', payload: msg });
    res.json({ ok: true, message: msg, serverTimeMs: nowMs });
  });

  // 17j. Allianz-Skillbaum: Rohstoffe in einen Gebiets-Skill spenden
  app.post('/api/v1/alliances/skill/contribute', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor) {
      res.status(403).json({ ok: false, error: 'Kein Mitglied dieser Allianz.' });
      return;
    }

    const body = (req.body || {}) as { skillId?: string; resource?: ResourceKey; packs?: number };
    const skillId = typeof body.skillId === 'string' ? body.skillId.trim() : '';
    const skillDef = ALLIANCE_SKILL_MAP[skillId];
    if (!skillDef) {
      res.status(400).json({ ok: false, error: 'Unbekannter Allianz-Skill.' });
      return;
    }
    const pack = typeof body.resource === 'string' ? CONTRIBUTION_PACK_MAP.get(body.resource as ResourceKey) : undefined;
    if (!pack) {
      res.status(400).json({ ok: false, error: 'Ungültige Spenden-Ressource.' });
      return;
    }

    const pre = isSkillPrerequisiteMet(skillId, alliance.skills);
    if (!pre.met) {
      res.status(409).json({
        ok: false,
        error: `Voraussetzung fehlt: ${pre.requiredSkillName} Stufe ${pre.requiredLevel} benötigt.`,
      });
      return;
    }

    const cur = alliance.skills[skillId] || { level: 0, xp: 0 };
    if (cur.level >= skillDef.maxLevel) {
      res.status(409).json({ ok: false, error: `${skillDef.name} hat bereits die Maximalstufe erreicht.` });
      return;
    }
    if (!canDonateToAllianceSkill(alliance.activeResearch, skillId)) {
      res.status(409).json({ ok: false, error: `${skillDef.name} wird gerade erforscht. Spenden sind erst danach wieder möglich.` });
      return;
    }
    const reqXp = getSkillXpRequiredForNextLevel(skillId, cur.level);
    if (cur.xp >= reqXp) {
      res.status(409).json({
        ok: false,
        error: `${skillDef.name} ist bereit zum Ausbau! Ein Anführer (R5) oder Vize-Anführer (R4) kann die Forschung starten.`,
      });
      return;
    }

    // Mehrere Pakete auf einmal (1–100), aber nicht mehr, als bis zur vollen Leiste nötig ist
    const packCount = donationPackCount(body.packs, reqXp - cur.xp, pack.xpGain);
    const xpGain = pack.xpGain * packCount;
    const charged: ResourceAmounts = { [pack.resource]: pack.amount * packCount };
    const refused = chargePlayer(identity.uid, charged);
    if (refused) {
      res.status(409).json({ ok: false, error: refused });
      return;
    }
    alliance.skills[skillId] = {
      level: cur.level,
      xp: Math.min(reqXp, cur.xp + xpGain),
    };
    actor.contributionXp = (actor.contributionXp || 0) + xpGain;

    const nowMs = Date.now();
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'donation',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: `Skill-Spende: ${skillDef.name}`,
        detail: `${actor.tribeName} spendete ${pack.amount * packCount} ${ALLIANCE_RESOURCE_LABELS[pack.resource]} für „${skillDef.name}“ (+${xpGain} XP).`,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    publishAllianceUpdate(updated);

    res.json({
      ok: true,
      alliance: updated,
      xpGained: xpGain,
      charged,
      serverTimeMs: nowMs,
    });
  });

  // 17k. Allianz-Skillbaum: Gebiets-Skill freischalten / ausbauen (nur R5 Anführer & R4 Vize-Anführer)
  app.post('/api/v1/alliances/skill/upgrade', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor || !canUpgradeAllianceSkill(actor.rank)) {
      res.status(403).json({
        ok: false,
        error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Allianz-Skills freischalten oder ausbauen.',
      });
      return;
    }

    const body = (req.body || {}) as { skillId?: string };
    const skillId = typeof body.skillId === 'string' ? body.skillId.trim() : '';
    const skillDef = ALLIANCE_SKILL_MAP[skillId];
    if (!skillDef) {
      res.status(400).json({ ok: false, error: 'Unbekannter Allianz-Skill.' });
      return;
    }
    const pre = isSkillPrerequisiteMet(skillId, alliance.skills);
    if (!pre.met) {
      res.status(409).json({
        ok: false,
        error: `Voraussetzung fehlt: ${pre.requiredSkillName} Stufe ${pre.requiredLevel} benötigt.`,
      });
      return;
    }

    const cur = alliance.skills[skillId] || { level: 0, xp: 0 };
    if (cur.level >= skillDef.maxLevel) {
      res.status(409).json({ ok: false, error: `${skillDef.name} ist bereits vollständig ausgebaut.` });
      return;
    }
    const reqXp = getSkillXpRequiredForNextLevel(skillId, cur.level);
    if (cur.xp < reqXp) {
      res.status(409).json({
        ok: false,
        error: `Noch nicht genug Allianz-XP (${cur.xp}/${reqXp}). Mitglieder können Rohstoffe spenden.`,
      });
      return;
    }

    const nowMs = Date.now();
    const started = startAllianceResearch(alliance, skillId, nowMs);
    if (!started.ok) {
      res.status(409).json({ ok: false, code: started.code, error: started.error });
      return;
    }
    alliance.skills = started.skills;
    alliance.activeResearch = started.activeResearch;
    const nextLevel = started.activeResearch.targetLevel;

    const startNotice = `${actor.tribeName} (${ALLIANCE_RANKS[actor.rank].name}) hat die Forschung „${skillDef.name}“ auf Stufe ${nextLevel} gestartet.`;
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'project',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: `Forschung gestartet: ${skillDef.name} St.${nextLevel}`,
        detail: startNotice,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    appendAllianceSystemNotice(updated.allianceId, startNotice, nowMs);
    publishAllianceUpdate(updated);

    res.json({
      ok: true,
      alliance: updated,
      researchStarted: true,
      endsAt: started.activeResearch.endsAt,
      targetLevel: nextLevel,
      serverTimeMs: nowMs,
    });
  });

  // 17l. Gemeinsames Allianz-Lager: Ressourcen aus eigenem Dorf spenden (alle Ränge R1–R5)
  app.post('/api/v1/alliances/warehouse/donate', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor) {
      res.status(403).json({ ok: false, error: 'Kein Mitglied dieser Allianz.' });
      return;
    }
    const body = (req.body || {}) as { resource?: string; amount?: number };
    const resource = body.resource as ResourceKey;
    if (!VALID_TRADE_RESOURCES.has(resource)) {
      res.status(400).json({ ok: false, error: 'Ungültige Ressource (meat, wood, stone, fur).' });
      return;
    }
    const rawAmount = Math.floor(Number(body.amount || 0));
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 50000) {
      res.status(400).json({ ok: false, error: 'Spendenmenge muss zwischen 1 und 50.000 liegen.' });
      return;
    }

    const stats = computeAllianceStatsWithLevel(alliance.skills, alliance.ep);
    const currentStock = alliance.warehouse?.[resource] || 0;
    const freeSpace = Math.max(0, stats.warehouseCapacity - currentStock);
    if (freeSpace <= 0) {
      res.status(409).json({
        ok: false,
        error: `Allianz-Lager für ${ALLIANCE_RESOURCE_LABELS[resource]} ist voll (${stats.warehouseCapacity}). Baut „Allianz-Lagerhaus“ aus.`,
      });
      return;
    }

    const donatedAmount = Math.min(rawAmount, freeSpace);
    const charged: ResourceAmounts = { [resource]: donatedAmount };
    const refused = chargePlayer(identity.uid, charged);
    if (refused) {
      res.status(409).json({ ok: false, error: refused });
      return;
    }
    const xpEarned = Math.max(1, Math.round(donatedAmount * 0.5));
    if (!alliance.warehouse) alliance.warehouse = createEmptyWarehouse();
    alliance.warehouse[resource] = currentStock + donatedAmount;
    alliance.warehouseTotalDonated = (alliance.warehouseTotalDonated || 0) + donatedAmount;
    actor.contributionXp = (actor.contributionXp || 0) + xpEarned;
    alliance.ep = addAllianceEp(alliance.ep, epForEvent('donation', xpEarned)); // Allianz-Level

    const nowMs = Date.now();
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'donation',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: `Lager-Spende (+${donatedAmount} ${ALLIANCE_RESOURCE_LABELS[resource]})`,
        detail: `${actor.tribeName} spendete ${donatedAmount} ${ALLIANCE_RESOURCE_LABELS[resource]} ins gemeinsame Allianz-Lager (+${xpEarned} XP).`,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    publishAllianceUpdate(updated);
    res.json({
      ok: true,
      alliance: updated,
      donatedAmount,
      charged,
      xpEarned,
      serverTimeMs: nowMs,
    });
  });

  // 17m. Allianz-Skill aus dem gemeinsamen Allianz-Lager fördern (R4/R5, Einzel-Ressource oder Auto-Fill)
  app.post('/api/v1/alliances/skill/fund-warehouse', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor || !canSpendAllianceWarehouse(actor.rank)) {
      res.status(403).json({
        ok: false,
        error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Ressourcen aus dem Allianz-Lager einsetzen.',
      });
      return;
    }

    const body = (req.body || {}) as {
      skillId?: string;
      resource?: string;
      amount?: number;
      autoFill?: boolean;
    };
    const skillId = typeof body.skillId === 'string' ? body.skillId.trim() : '';
    const skillDef = ALLIANCE_SKILL_MAP[skillId];
    if (!skillDef) {
      res.status(400).json({ ok: false, error: 'Unbekannter Allianz-Skill.' });
      return;
    }
    const pre = isSkillPrerequisiteMet(skillId, alliance.skills);
    if (!pre.met) {
      res.status(409).json({
        ok: false,
        error: `Voraussetzung fehlt: ${pre.requiredSkillName} Stufe ${pre.requiredLevel} benötigt.`,
      });
      return;
    }
    const cur = alliance.skills[skillId] || { level: 0, xp: 0 };
    if (cur.level >= skillDef.maxLevel) {
      res.status(409).json({ ok: false, error: `${skillDef.name} hat bereits die Maximalstufe erreicht.` });
      return;
    }
    if (!canDonateToAllianceSkill(alliance.activeResearch, skillId)) {
      res.status(409).json({ ok: false, error: `${skillDef.name} wird gerade erforscht. Spenden sind erst danach wieder möglich.` });
      return;
    }
    const reqXp = getSkillXpRequiredForNextLevel(skillId, cur.level);
    const neededXp = Math.max(0, reqXp - cur.xp);
    if (neededXp <= 0) {
      res.status(409).json({
        ok: false,
        error: `${skillDef.name} hat bereits 100 % XP und kann sofort ausgebaut werden.`,
      });
      return;
    }

    if (!alliance.warehouse) alliance.warehouse = createEmptyWarehouse();
    const spent: Partial<Record<ResourceKey, number>> = {};
    let xpGained = 0;

    if (body.autoFill) {
      const order: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];
      let remXp = neededXp;
      for (const resKey of order) {
        if (remXp <= 0) break;
        const available = Math.max(0, Math.floor(alliance.warehouse[resKey] || 0));
        if (available <= 0) continue;
        const rate = ALLIANCE_WAREHOUSE_XP_PER_UNIT[resKey];
        const unitsForRem = Math.ceil(remXp / rate);
        const toSpend = Math.min(available, unitsForRem);
        if (toSpend <= 0) continue;
        alliance.warehouse[resKey] = available - toSpend;
        spent[resKey] = toSpend;
        const gained = Math.min(remXp, Math.round(toSpend * rate));
        xpGained += gained;
        remXp = Math.max(0, remXp - gained);
      }
      if (xpGained <= 0) {
        res.status(409).json({ ok: false, error: 'Das Allianz-Lager ist leer. Mitglieder müssen zuerst Rohstoffe spenden.' });
        return;
      }
    } else {
      const resKey = body.resource as ResourceKey;
      if (!VALID_TRADE_RESOURCES.has(resKey)) {
        res.status(400).json({ ok: false, error: 'Ungültige Lager-Ressource.' });
        return;
      }
      const reqAmount = Math.floor(Number(body.amount || 0));
      if (!Number.isFinite(reqAmount) || reqAmount < 1 || reqAmount > 50000) {
        res.status(400).json({ ok: false, error: 'Ungültige Einsatzmenge (1–50.000).' });
        return;
      }
      const available = Math.max(0, Math.floor(alliance.warehouse[resKey] || 0));
      if (available < 1) {
        res.status(409).json({ ok: false, error: `Kein ${ALLIANCE_RESOURCE_LABELS[resKey]} im Allianz-Lager vorhanden.` });
        return;
      }
      const rate = ALLIANCE_WAREHOUSE_XP_PER_UNIT[resKey];
      const maxUsefulUnits = Math.ceil(neededXp / rate);
      const toSpend = Math.min(available, reqAmount, maxUsefulUnits);
      alliance.warehouse[resKey] = available - toSpend;
      spent[resKey] = toSpend;
      xpGained = Math.min(neededXp, Math.max(1, Math.round(toSpend * rate)));
    }

    const nextXp = Math.min(reqXp, cur.xp + xpGained);
    alliance.skills[skillId] = { level: cur.level, xp: nextXp };

    const nowMs = Date.now();
    const spentSummary = Object.entries(spent)
      .filter(([, amt]) => (amt || 0) > 0)
      .map(([k, amt]) => `${amt} ${ALLIANCE_RESOURCE_LABELS[k as ResourceKey]}`)
      .join(', ');
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: nextXp >= reqXp ? 'project' : 'donation',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title:
          nextXp >= reqXp
            ? `Projekt bereit: ${skillDef.name}`
            : `Lager-Förderung: ${skillDef.name}`,
        detail: `${actor.tribeName} investierte ${spentSummary || 'Lager-Ressourcen'} in „${skillDef.name}“ (+${xpGained} XP).`,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    if (nextXp >= reqXp) {
      appendAllianceSystemNotice(
        updated.allianceId,
        `${actor.tribeName} hat „${skillDef.name}“ mit Mitteln aus dem Allianz-Lager vollständig gefüllt (${reqXp} XP)!`,
        nowMs
      );
    }
    publishAllianceUpdate(updated);
    res.json({
      ok: true,
      alliance: updated,
      xpGained,
      spent,
      serverTimeMs: nowMs,
    });
  });

  // ===== Allianz-Baustelle: Hauptstützpunkt, zweites HQ und Totempfähle entstehen erst, wenn Soldaten sie gebaut haben =====
  const buildSpeed = () => (process.env.NODE_ENV === 'production' ? 1 : Math.max(1, Number(process.env.ALLIANCE_BUILD_SPEED) || 1));
  const constructionTravelMs = (uid: string, c: { tileX: number; tileY: number }) =>
    Math.round(
      serverMarchSec(worldStore.getEconomyLedger(uid), villageTile(uid), villagePoint({ tileX: c.tileX, tileY: c.tileY }), areaSpeedPct(uid)) * 1000
    );
  const addReturns = (alliance: AllianceDTO, list: BuilderReturn[], nowMs: number) => {
    if (list.length) alliance.constructionReturns = [...pruneReturns(alliance.constructionReturns, nowMs), ...list];
  };
  /** Alle Trupps eines Gebäudes laufen heim (Abbau, Abbruch). */
  const releaseGarrison = (alliance: AllianceDTO, owner: { tileX: number; tileY: number } & GarrisonOwner, nowMs: number) => {
    const out: BuilderReturn[] = [];
    for (const uid of [...new Set((owner.garrison ?? []).map((q) => q.uid))]) {
      let back = recallFromGarrison(owner, uid, nowMs, constructionTravelMs(uid, owner));
      while (back) {
        out.push(back);
        back = recallFromGarrison(owner, uid, nowMs, constructionTravelMs(uid, owner));
      }
    }
    addReturns(alliance, out, nowMs);
  };
  /** Ein Mitglied verlässt die Allianz: seine Trupps (Baustelle und Besatzungen) laufen heim. */
  const releaseMemberSquads = (alliance: AllianceDTO, uid: string, nowMs: number) => {
    const out: BuilderReturn[] = [];
    const c = alliance.construction;
    if (c) {
      advanceConstruction(c, nowMs, buildSpeed());
      const back = recallBuilder(c, uid, nowMs, constructionTravelMs(uid, c));
      if (back) out.push(back);
    }
    for (const owner of [alliance.hq, alliance.hq2, alliance.nest, ...alliance.totems]) {
      if (!owner) continue;
      const back = recallFromGarrison(owner, uid, nowMs, constructionTravelMs(uid, owner));
      if (back) out.push(back);
    }
    addReturns(alliance, out, nowMs);
  };
  const COST_OF = { hq: ALLIANCE_HQ_BUILD_COST, hq2: ALLIANCE_HQ2_BUILD_COST, totem: ALLIANCE_TOTEM_BUILD_COST, nest: DODO_NEST_BUILD_COST };

  function startConstructionSite(alliance: AllianceDTO, kind: 'hq' | 'hq2' | 'totem' | 'nest', tileX: number, tileY: number, actor: { uid: string; tribeName: string }, nowMs: number): AllianceDTO {
    alliance.construction = { ...createConstruction({ id: `con_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`, kind, tileX, tileY, startedAt: nowMs, startedByUid: actor.uid }), speed: buildSpeed() };
    const notice =
      kind === 'hq'
        ? `${actor.tribeName} hat eine Baustelle für den Hauptstützpunkt bei (${tileX} | ${tileY}) angelegt. Schickt Soldaten, damit sie schneller fertig wird!`
        : kind === 'nest'
        ? `${actor.tribeName} hat eine Baustelle für das Dodonest bei (${tileX} | ${tileY}) angelegt. Schickt Soldaten, damit sie schneller fertig wird!`
        : kind === 'hq2'
        ? `${actor.tribeName} hat eine Baustelle für das zweite Hauptquartier bei (${tileX} | ${tileY}) angelegt. Schickt Soldaten, damit sie schneller fertig wird!`
        : `${actor.tribeName} hat eine Baustelle für einen Totempfahl bei (${tileX} | ${tileY}) angelegt. Schickt Soldaten, damit sie schneller fertig wird!`;
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'territory',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: 'Baustelle angelegt',
        detail: notice,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    appendAllianceSystemNotice(updated.allianceId, `🏗️ ${notice}`, nowMs);
    publishAllianceUpdate(updated);
    return updated;
  }

  /** Die Soldaten verlassen die Baustelle und sind erst nach der Heimreise wieder frei. */
  function releaseBuilders(alliance: AllianceDTO, nowMs: number) {
    const c = alliance.construction;
    if (!c) return;
    alliance.constructionReturns = [...pruneReturns(alliance.constructionReturns, nowMs), ...cancelConstruction(c, nowMs, (uid) => constructionTravelMs(uid, c))];
    alliance.construction = null;
  }

  /** Bau fertig: Das Gebäude steht jetzt, Gebiet und Sammelstellen werden zugeordnet. */
  function finishConstruction(alliance: AllianceDTO, nowMs: number): AllianceDTO {
    const c = alliance.construction!;
    const starter = alliance.members.find((m) => m.uid === c.startedByUid);
    const actor = { uid: c.startedByUid, tribeName: starter?.tribeName || alliance.leaderTribeName || 'Anführer' };
    const { tileX, tileY, kind } = c;
    if (kind === 'totem' && !alliance.hq && !alliance.hq2) {
      // Der Hauptstützpunkt wurde inzwischen abgebaut: nichts zu bauen, Lagerkosten zur Hälfte zurück, Trupps laufen heim
      releaseBuilders(alliance, nowMs);
      refundHalf(alliance, COST_OF.totem);
      return worldStore.upsertAlliance(alliance);
    }
    // Die Trupps bleiben als Besatzung im fertigen Gebäude, bis sie zurückgerufen werden.
    const garrisonInfo = finishToGarrison(c);
    alliance.construction = null;
    alliance.ep = addAllianceEp(alliance.ep, epForEvent('structure', 1)); // Allianz-Level: Bauwerk fertig
    if (kind === 'totem') {
      const newTotem: AllianceTotemDTO = {
        totemId: `totem_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        tileX,
        tileY,
        fieldSize: ALLIANCE_TOTEM_FIELD_SIZE,
        builtAt: nowMs,
        builtByUid: actor.uid,
        builtByTribeName: actor.tribeName,
        garrison: garrisonInfo.squads,
        garrisonCapacity: garrisonInfo.capacity,
      };
      alliance.totems.push(newTotem);
      worldStore.upsertAlliance(alliance);
      const recomputed = worldStore.recomputeAllianceNodeOwnership(nowMs);
      const capturedNow = recomputed.newlyCapturedByAlliance.get(alliance.allianceId) || [];
      const baseTotemCount = (worldStore.alliances.get(alliance.allianceId) || alliance).totems.length;
      const captureSummary =
        capturedNow.length > 0
          ? ` Angeschlossene Allianz-Sammelstellen: ${capturedNow.map((n) => n.name).join(', ')} (sammeln jetzt automatisch fürs Allianz-Lager!).`
          : '';
      const totemDetail = `${actor.tribeName} hat Totempfahl #${baseTotemCount} bei (${tileX} | ${tileY}) errichtet (25×25 Gebietsfeld).${captureSummary}`;
      const finalAlliance =
        worldStore.appendAllianceActivity(alliance.allianceId, {
          category: 'territory',
          actorUid: actor.uid,
          actorName: actor.tribeName,
          title:
            capturedNow.length > 0
              ? `Totempfahl #${baseTotemCount} & ${capturedNow.length} Sammelstelle${capturedNow.length > 1 ? 'n' : ''}`
              : `Totempfahl #${baseTotemCount} errichtet`,
          detail: totemDetail,
          createdAt: nowMs,
        }) ||
        worldStore.alliances.get(alliance.allianceId) ||
        alliance;
      appendAllianceSystemNotice(finalAlliance.allianceId, `🗿 ${totemDetail}`, nowMs);
      if (recomputed.changed) broadcast({ type: 'world:alliance_nodes', payload: worldStore.getAllianceNodes() });
      for (const aid of recomputed.affectedAllianceIds) {
        if (aid !== finalAlliance.allianceId) {
          const other = worldStore.alliances.get(aid);
          if (other) publishAllianceUpdate(other);
        }
      }
      publishAllianceUpdate(finalAlliance);
      return finalAlliance;
    }
    if (kind === 'nest') {
      alliance.nest = { tileX, tileY, fieldSize: 0, level: 1, builtAt: nowMs, builtByUid: actor.uid, builtByTribeName: actor.tribeName, garrison: garrisonInfo.squads, garrisonCapacity: garrisonInfo.capacity };
      const nestDetail = `${actor.tribeName} hat das Dodonest bei (${tileX} | ${tileY}) errichtet!`;
      const nestDone =
        worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
          category: 'territory',
          actorUid: actor.uid,
          actorName: actor.tribeName,
          title: 'Dodonest errichtet',
          detail: nestDetail,
          createdAt: nowMs,
        }) || worldStore.upsertAlliance(alliance);
      appendAllianceSystemNotice(nestDone.allianceId, `🪺 ${nestDetail}`, nowMs);
      publishAllianceUpdate(nestDone);
      return nestDone;
    }
    const newHq = { tileX, tileY, fieldSize: ALLIANCE_HQ_FIELD_SIZE, builtAt: nowMs, builtByUid: actor.uid, builtByTribeName: actor.tribeName, garrison: garrisonInfo.squads, garrisonCapacity: garrisonInfo.capacity };
    if (kind === 'hq2') {
      alliance.hq2 = newHq;
    } else {
      alliance.hq = newHq;
      alliance.territoryCenter = { tileX, tileY };
    }
    const hqNotice =
      kind === 'hq2'
        ? `${actor.tribeName} hat das zweite Hauptquartier im toten Land bei (${tileX} | ${tileY}) errichtet! Von hier aus können Allianz-Totempfähle (25×25) weiterwachsen.`
        : `${actor.tribeName} hat den Allianz-Hauptstützpunkt bei (${tileX} | ${tileY}) errichtet! Von hier aus können nun Allianz-Totempfähle (25×25) gebaut werden.`;
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'territory',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: kind === 'hq2' ? 'Zweites Hauptquartier errichtet' : 'Hauptstützpunkt errichtet',
        detail: hqNotice,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    appendAllianceSystemNotice(updated.allianceId, `🏰 ${hqNotice}`, nowMs);
    publishServerEvent(`🏰 Allianz [${updated.tag}] ${updated.name} hat ihren Hauptstützpunkt bei (${tileX} | ${tileY}) errichtet!`, 'alliance', nowMs);
    publishAllianceUpdate(updated);
    return updated;
  }

  function refundHalf(alliance: AllianceDTO, cost: Record<'meat' | 'wood' | 'stone' | 'fur', number>) {
    const cap = computeAllianceStatsWithLevel(alliance.skills, alliance.ep).warehouseCapacity;
    for (const k of ['meat', 'wood', 'stone', 'fur'] as const) alliance.warehouse[k] = Math.min(cap, (alliance.warehouse[k] || 0) + Math.floor(cost[k] * 0.5));
  }

  /** Alle paar Sekunden: Arbeit nachrechnen, fertige Baustellen aufstellen, heimgekehrte Soldaten freigeben. */
  function tickConstructions(nowMs: number) {
    for (const alliance of [...worldStore.alliances.values()]) {
      let changed = false;
      if (alliance.constructionReturns?.length) {
        const kept = pruneReturns(alliance.constructionReturns, nowMs);
        if (kept.length !== alliance.constructionReturns.length) {
          alliance.constructionReturns = kept;
          changed = true;
        }
      }
      if (alliance.construction && advanceConstruction(alliance.construction, nowMs, buildSpeed())) {
        finishConstruction(alliance, nowMs);
        changed = true;
      }
      if (changed) worldStore.schedulePersist();
    }
  }
  setInterval(() => tickConstructions(Date.now()), 3000);

  // Soldaten zur Baustelle schicken (jedes Mitglied)
  app.post('/api/v1/alliances/construction/send', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    const member = alliance?.members.find((m) => m.uid === identity.uid);
    if (!alliance || !member) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const nowMs = Date.now();
    // Ziel: die Baustelle (Standard) oder ein fertiges Gebäude ("hq", "hq2" oder Totem-Kennung)
    const sendTarget = squadTarget(alliance, ((req.body || {}) as { target?: unknown }).target);
    if (!sendTarget) {
      const wantsSite = ((req.body || {}) as { target?: unknown }).target === undefined || ((req.body || {}) as { target?: unknown }).target === 'site';
      res.status(409).json({ ok: false, error: wantsSite ? 'Es gibt aktuell keine Baustelle.' : 'Dieses Bauwerk gibt es nicht mehr.' });
      return;
    }
    if ('site' in sendTarget) advanceConstruction(sendTarget.site, nowMs, buildSpeed());
    const ledger = ECONOMY_AUTHORITY ? worldStore.getEconomyLedger(identity.uid) : undefined;
    if (!ledger || !ledger.troops) {
      res.status(409).json({ ok: false, error: 'Deine Truppen sind noch nicht abgeglichen.' });
      return;
    }
    const body = (req.body || {}) as { troops?: Record<string, unknown>; heroIds?: unknown };
    const raw = body.troops || {};
    const wanted: BuilderTroops = { slinger: 0, clubman: 0, dinorider: 0 };
    for (const k of ['slinger', 'clubman', 'dinorider'] as const) wanted[k] = Math.max(0, Math.min(10_000_000, Math.floor(Number(raw[k]) || 0)));
    const reserved = troopReservation(identity.uid);
    // Helden: freigeschaltet, höchstens 3, keiner doppelt, keiner schon unterwegs
    const heroIds = Array.isArray(body.heroIds) ? body.heroIds.filter((x): x is string => typeof x === 'string') : [];
    if (heroIds.length > 3 || new Set(heroIds).size !== heroIds.length) {
      res.status(409).json({ ok: false, error: 'Ungültige Heldenauswahl.' });
      return;
    }
    const busyHeroes = awayHeroes(ledger, reserved);
    for (const id of heroIds) {
      const h = ledger.heroes?.[id];
      if (!h || !h.unlocked || !heroRoleLabel(id) || busyHeroes.has(id)) {
        res.status(409).json({ ok: false, error: 'Ungültige Heldenauswahl.' });
        return;
      }
    }
    if (marchCount(ledger) + (reserved.marches ?? 0) >= MAX_HUNT_MARCHES) {
      res.status(409).json({ ok: false, error: 'Zu viele Trupps unterwegs.' });
      return;
    }
    const home = homeTroops(ledger);
    const away = awayTroops(ledger, reserved);
    for (const k of ['slinger', 'clubman', 'dinorider'] as const) {
      if (wanted[k] > Math.max(0, home[k] - away[k])) {
        res.status(409).json({ ok: false, error: 'Mehr Soldaten als verfügbar.' });
        return;
      }
    }
    const squadLimit = withCompanion(ledger, ledgerMarchCapacity(ledger, heroIds));
    if (soldierCount(wanted) > squadLimit) {
      res.status(409).json({ ok: false, error: marchSizeError(squadLimit) });
      return;
    }
    const squadInfo = {
      uid: identity.uid,
      name: member.tribeName,
      troops: wanted,
      heroIds,
      sentAt: nowMs,
      arriveAt: nowMs + constructionTravelMs(identity.uid, 'site' in sendTarget ? sendTarget.site : sendTarget.owner),
      capacity: ledgerRallyCapacity(ledger),
    };
    const result = 'site' in sendTarget ? sendBuilders(sendTarget.site, squadInfo) : sendToGarrison(sendTarget.owner, squadInfo);
    if (!result.ok) {
      res.status(409).json({ ok: false, error: result.error });
      return;
    }
    const updated = worldStore.upsertAlliance(alliance);
    publishAllianceUpdate(updated);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  /** Baustelle ("site"), Hauptstützpunkt ("hq"), zweites HQ ("hq2"), Dodonest ("nest") oder Totempfahl (Kennung) einer Allianz finden. */
  const squadTarget = (alliance: AllianceDTO, target: unknown): { site: ConstructionDTO } | { owner: { tileX: number; tileY: number } & GarrisonOwner } | null => {
    if (target === 'site' || target === undefined) return alliance.construction ? { site: alliance.construction } : null;
    if (target === 'hq') return alliance.hq ? { owner: alliance.hq } : null;
    if (target === 'hq2') return alliance.hq2 ? { owner: alliance.hq2 } : null;
    if (target === 'nest') return alliance.nest ? { owner: alliance.nest } : null;
    const totem = typeof target === 'string' ? alliance.totems.find((t) => t.totemId === target) : undefined;
    return totem ? { owner: totem } : null;
  };

  // Eigenen Trupp zurückrufen (Baustelle oder Besatzung): Soldaten und Helden laufen heim und sind erst danach wieder frei
  app.post('/api/v1/alliances/construction/recall', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const nowMs = Date.now();
    const t = squadTarget(alliance, (req.body || {}).target);
    if (!t) {
      res.status(409).json({ ok: false, error: 'Dieses Bauwerk gibt es nicht mehr.' });
      return;
    }
    let back: BuilderReturn | null;
    if ('site' in t) {
      advanceConstruction(t.site, nowMs, buildSpeed());
      back = recallBuilder(t.site, identity.uid, nowMs, constructionTravelMs(identity.uid, t.site));
    } else {
      back = recallFromGarrison(t.owner, identity.uid, nowMs, constructionTravelMs(identity.uid, t.owner));
    }
    if (!back) {
      res.status(409).json({ ok: false, error: 'Du hast hier keinen Trupp.' });
      return;
    }
    addReturns(alliance, [back], nowMs);
    const updated = worldStore.upsertAlliance(alliance);
    publishAllianceUpdate(updated);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  // Trupps ausweisen (R4/R5): alle oder nur der eines Mitglieds (uid) verlassen das Bauwerk
  app.post('/api/v1/alliances/construction/dismiss', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    const actor = alliance?.members.find((m) => m.uid === identity.uid);
    if (!alliance || !actor || !canBuildAllianceStructure(actor.rank)) {
      res.status(403).json({ ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Trupps ausweisen.' });
      return;
    }
    const body = (req.body || {}) as { target?: unknown; uid?: unknown };
    const t = squadTarget(alliance, body.target);
    if (!t) {
      res.status(409).json({ ok: false, error: 'Dieses Bauwerk gibt es nicht mehr.' });
      return;
    }
    const nowMs = Date.now();
    const only = typeof body.uid === 'string' ? body.uid : null;
    const list: ConstructionBuilder[] = 'site' in t ? t.site.builders : t.owner.garrison ?? [];
    if ('site' in t) advanceConstruction(t.site, nowMs, buildSpeed());
    const uids = [...new Set(list.map((q) => q.uid))].filter((u) => !only || u === only);
    const out: BuilderReturn[] = [];
    for (const uid of uids) {
      const tile = 'site' in t ? t.site : t.owner;
      let back = 'site' in t ? recallBuilder(t.site, uid, nowMs, constructionTravelMs(uid, tile)) : recallFromGarrison(t.owner, uid, nowMs, constructionTravelMs(uid, tile));
      while (back) {
        out.push(back);
        back = 'site' in t ? recallBuilder(t.site, uid, nowMs, constructionTravelMs(uid, tile)) : recallFromGarrison(t.owner, uid, nowMs, constructionTravelMs(uid, tile));
      }
    }
    if (out.length === 0) {
      res.status(409).json({ ok: false, error: 'Es sind keine Trupps da.' });
      return;
    }
    addReturns(alliance, out, nowMs);
    const notice = `${actor.tribeName} hat ${only ? 'einen Trupp' : 'alle Trupps'} aus dem Bauwerk ausgewiesen.`;
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'territory',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: 'Trupps ausgewiesen',
        detail: notice,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    publishAllianceUpdate(updated);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  // Baustelle abbrechen (R4/R5): Hälfte der Kosten zurück, Soldaten wandern heim
  app.post('/api/v1/alliances/construction/cancel', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    const actor = alliance?.members.find((m) => m.uid === identity.uid);
    if (!alliance || !actor || !canBuildAllianceStructure(actor.rank)) {
      res.status(403).json({ ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können die Baustelle abbrechen.' });
      return;
    }
    const c = alliance.construction;
    if (!c) {
      res.status(409).json({ ok: false, error: 'Es gibt aktuell keine Baustelle.' });
      return;
    }
    const nowMs = Date.now();
    refundHalf(alliance, COST_OF[c.kind]);
    releaseBuilders(alliance, nowMs);
    const notice = `${actor.tribeName} hat die Baustelle abgebrochen (50 % der Kosten ins Allianz-Lager erstattet, die Soldaten wandern heim).`;
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'territory',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: 'Baustelle abgebrochen',
        detail: notice,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    appendAllianceSystemNotice(updated.allianceId, notice, nowMs);
    publishAllianceUpdate(updated);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  // 17n. Allianz-Hauptstützpunkt (HQ) auf der Weltkarte bauen (Skill + mind. 10 Mitglieder erforderlich!)
  app.post('/api/v1/alliances/hq/build', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor || !canBuildAllianceStructure(actor.rank)) {
      res.status(403).json({
        ok: false,
        error: 'Nur Anführer (R5) und Vize-Anführer (R4) können den Allianz-Hauptstützpunkt bauen.',
      });
      return;
    }

    if (alliance.construction) {
      res.status(409).json({ ok: false, code: 'construction_busy', error: 'Es wird bereits gebaut. Erst wenn die Baustelle fertig ist, kann die nächste beginnen.' });
      return;
    }
    const hqKind: 'hq' | 'hq2' = (req.body || {}).kind === 'hq2' ? 'hq2' : 'hq';
    const hqCost = hqKind === 'hq2' ? ALLIANCE_HQ2_BUILD_COST : ALLIANCE_HQ_BUILD_COST;
    const stats = computeAllianceStatsWithLevel(alliance.skills, alliance.ep);
    if (!stats.hqUnlocked) {
      res.status(409).json({
        ok: false,
        error: 'Schaltet zuerst den Skill „Allianz-Hauptstützpunkt“ (Stufe 1) im Allianz-Skillbaum frei.',
      });
      return;
    }
    const minMembers = hqMinMembers(hqKind);
    if (alliance.members.length < minMembers) {
      res.status(409).json({
        ok: false,
        error: `Mindestens ${minMembers} Allianz-Mitglieder erforderlich (aktuell ${alliance.members.length}/${minMembers}).`,
      });
      return;
    }
    if (hqKind === 'hq' && alliance.hq) {
      res.status(409).json({
        ok: false,
        error: `Euer Hauptstützpunkt steht bereits bei (${alliance.hq.tileX} | ${alliance.hq.tileY}).`,
      });
      return;
    }
    if (hqKind === 'hq2') {
      if (stats.deadLandLevel < 1) {
        res.status(409).json({ ok: false, code: 'dead_land', error: 'Für das zweite Hauptquartier fehlt die Allianz-Forschung „Totes Land“.' });
        return;
      }
      if (alliance.hq2) {
        res.status(409).json({ ok: false, error: `Euer zweites Hauptquartier steht bereits bei (${alliance.hq2.tileX} | ${alliance.hq2.tileY}).` });
        return;
      }
    }

    const body = (req.body || {}) as { tileX?: number; tileY?: number };
    const tileX = Math.floor(Number(body.tileX));
    const tileY = Math.floor(Number(body.tileY));
    if (!Number.isFinite(tileX) || !Number.isFinite(tileY) || tileX < 12 || tileY < 12 || tileX > 1188 || tileY > 1188) {
      res.status(400).json({ ok: false, error: 'Koordinaten liegen zu nah am Kartenrand.' });
      return;
    }
    const zoneCheck = checkAllianceField(tileX, tileY, stats.deadLandLevel, currentPhase(), hqKind);
    if (!zoneCheck.ok) {
      res.status(409).json({ ok: false, code: zoneCheck.code, error: zoneCheck.error });
      return;
    }
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (getStaticWorldTileState(tileX + dx, tileY + dy) !== TILE_FREE) {
          res.status(409).json({
            ok: false,
            error: 'Bauplatz blockiert (Vulkan-Caldera, Klippe oder NPC-Lager). Bitte freies Terrain wählen.',
          });
          return;
        }
      }
    }
    // Das Feld darf kein fremdes Allianzgebiet überlappen
    for (const other of worldStore.alliances.values()) {
      if (other.allianceId === alliance.allianceId) continue;
      const clash = structureFields(other).some((o) => fieldsOverlap(tileX, tileY, ALLIANCE_HQ_FIELD_SIZE, o.tileX, o.tileY, o.size));
      if (clash) {
        res.status(409).json({ ok: false, error: `Zu nah am Gebiet von [${other.tag}] ${other.name}.` });
        return;
      }
    }

    if (!hasWarehouseResources(alliance.warehouse, hqCost)) {
      res.status(409).json({
        ok: false,
        error: `Nicht genug Rohstoffe im Allianz-Lager (benötigt: ${hqCost.meat} Fleisch, ${hqCost.wood} Holz, ${hqCost.stone} Stein, ${hqCost.fur} Fell).`,
      });
      return;
    }

    const nowMs = Date.now();
    alliance.warehouse.meat -= hqCost.meat;
    alliance.warehouse.wood -= hqCost.wood;
    alliance.warehouse.stone -= hqCost.stone;
    alliance.warehouse.fur -= hqCost.fur;

    const updated = startConstructionSite(alliance, hqKind, tileX, tileY, actor, nowMs);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  // 17o. Allianz-Hauptstützpunkt abbauen (nur Anführer R5; entfernt auch angeschlossene Totems, 50% Lager-Rückerstattung)
  app.post('/api/v1/alliances/hq/dismantle', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor || actor.rank !== 5) {
      res.status(403).json({ ok: false, error: 'Nur der Anführer (R5) kann den Hauptstützpunkt abbauen.' });
      return;
    }
    const dismantleKind: 'hq' | 'hq2' = (req.body || {}).kind === 'hq2' ? 'hq2' : 'hq';
    if (dismantleKind === 'hq2' ? !alliance.hq2 : !alliance.hq) {
      res.status(409).json({ ok: false, error: dismantleKind === 'hq2' ? 'Es steht aktuell kein zweites Hauptquartier.' : 'Es steht aktuell kein Allianz-Hauptstützpunkt.' });
      return;
    }

    const nowMs = Date.now();
    const stats = computeAllianceStatsWithLevel(alliance.skills, alliance.ep);
    const cap = stats.warehouseCapacity;
    // Wie bei der Zerstörung verschwindet nur das gewählte Gebäude; Totems bleiben stehen und ruhen, wenn sie keine Verbindung mehr haben.
    const refundCosts = [dismantleKind === 'hq2' ? ALLIANCE_HQ2_BUILD_COST : ALLIANCE_HQ_BUILD_COST];
    for (const cost of refundCosts) {
      alliance.warehouse.meat = Math.min(cap, (alliance.warehouse.meat || 0) + Math.floor(cost.meat * 0.5));
      alliance.warehouse.wood = Math.min(cap, (alliance.warehouse.wood || 0) + Math.floor(cost.wood * 0.5));
      alliance.warehouse.stone = Math.min(cap, (alliance.warehouse.stone || 0) + Math.floor(cost.stone * 0.5));
      alliance.warehouse.fur = Math.min(cap, (alliance.warehouse.fur || 0) + Math.floor(cost.fur * 0.5));
    }
    // Trupps im abgebauten Gebäude laufen heim
    for (const o of removeDestroyedStructure(alliance, dismantleKind)) releaseGarrison(alliance, o as NonNullable<typeof alliance.hq>, nowMs);

    worldStore.upsertAlliance(alliance);
    const recomputed = worldStore.recomputeAllianceNodeOwnership(nowMs);
    const hqDismantleNotice = `${actor.tribeName} hat den Allianz-Hauptstützpunkt abgebaut (50 % Baukosten ins Allianz-Lager erstattet).`;
    const finalAlliance =
      worldStore.appendAllianceActivity(alliance.allianceId, {
        category: 'territory',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: 'Hauptstützpunkt abgebaut',
        detail: hqDismantleNotice,
        createdAt: nowMs,
      }) ||
      worldStore.alliances.get(alliance.allianceId) ||
      alliance;

    appendAllianceSystemNotice(finalAlliance.allianceId, hqDismantleNotice, nowMs);
    if (recomputed.changed) {
      broadcast({ type: 'world:alliance_nodes', payload: worldStore.getAllianceNodes() });
    }
    publishAllianceUpdate(finalAlliance);
    res.json({ ok: true, alliance: finalAlliance, serverTimeMs: nowMs });
  });

  // 17p-2. Dodonest (Allianz-Gebäude für die Dodo-Jagd) im eigenen Allianzgebiet bauen
  app.post('/api/v1/alliances/nest/build', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor || !canBuildAllianceStructure(actor.rank)) {
      res.status(403).json({ ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können das Dodonest errichten.' });
      return;
    }
    const body = (req.body || {}) as { tileX?: number; tileY?: number };
    const tileX = Math.floor(Number(body.tileX));
    const tileY = Math.floor(Number(body.tileY));
    if (!Number.isFinite(tileX) || !Number.isFinite(tileY) || tileX < 10 || tileY < 10 || tileX > 1190 || tileY > 1190) {
      res.status(400).json({ ok: false, error: 'Koordinaten liegen zu nah am Kartenrand.' });
      return;
    }
    const placement = checkDodoNestPlacement(alliance, tileX, tileY);
    if (!placement.ok) {
      res.status(409).json({ ok: false, code: placement.code, error: placement.error });
      return;
    }
    if (getStaticWorldTileState(tileX, tileY) !== TILE_FREE) {
      res.status(409).json({ ok: false, error: 'Bauplatz ist durch Terrain blockiert.' });
      return;
    }
    if (!hasWarehouseResources(alliance.warehouse, DODO_NEST_BUILD_COST)) {
      res.status(409).json({ ok: false, code: 'no_resources', error: 'Nicht genug Rohstoffe im Allianz-Lager.' });
      return;
    }
    const nowMs = Date.now();
    for (const k of ['meat', 'wood', 'stone', 'fur'] as const) alliance.warehouse[k] -= DODO_NEST_BUILD_COST[k];
    const updated = startConstructionSite(alliance, 'nest', tileX, tileY, actor, nowMs);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  // 17p-3. Dodonest ausbauen (Stufe 1 bis 5, Kosten aus dem Allianz-Lager)
  app.post('/api/v1/alliances/nest/upgrade', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor || !canBuildAllianceStructure(actor.rank)) {
      res.status(403).json({ ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können das Dodonest ausbauen.' });
      return;
    }
    const result = applyNestUpgrade(alliance);
    if (!result.ok) {
      res.status(409).json({ ok: false, code: result.code, error: result.error });
      return;
    }
    const nowMs = Date.now();
    const detail = `${actor.tribeName} hat das Dodonest auf Stufe ${result.level} ausgebaut.`;
    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'territory',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: 'Dodonest ausgebaut',
        detail,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);
    appendAllianceSystemNotice(updated.allianceId, `🪺 ${detail}`, nowMs);
    publishAllianceUpdate(updated);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  /** Ereignis rund ums Dodonest speichern, in Chronik und Chat schreiben und an alle Mitglieder schicken. */
  function noteDodo(alliance: AllianceDTO, actor: { uid: string; name: string }, title: string, detail: string, nowMs: number): AllianceDTO {
    const saved = worldStore.upsertAlliance(alliance);
    const updated =
      worldStore.appendAllianceActivity(saved.allianceId, { category: 'territory', actorUid: actor.uid, actorName: actor.name, title, detail, createdAt: nowMs }) || saved;
    appendAllianceSystemNotice(updated.allianceId, `🦤 ${detail}`, nowMs);
    publishAllianceUpdate(updated);
    return updated;
  }
  const DODO_SYSTEM = { uid: 'system_alliance', name: 'Allianz-Chronik' };
  const utcLabel = (ms: number) => {
    const iso = new Date(ms).toISOString();
    return `${iso.slice(8, 10)}.${iso.slice(5, 7)}. ${iso.slice(11, 16)}`;
  };

  /** Jagd eröffnen, von Hand oder nach Termin. Ein Termin mit Wiederholung rückt auf den nächsten freien Platz. */
  function beginDodoHunt(alliance: AllianceDTO, actor: { uid: string; name: string } | null, nowMs: number): AllianceDTO {
    alliance.dodo = startDodo({ nest: alliance.nest!, dodo: alliance.dodo }, nowMs);
    alliance.dodoPlan = planAfterStart(alliance.dodoPlan, alliance, nowMs);
    const level = alliance.dodo.level;
    const detail = actor ? `${actor.name} hat die Dodo-Jagd gestartet (Dodo-Stufe ${level}).` : `Die geplante Dodo-Jagd hat begonnen (Dodo-Stufe ${level}).`;
    return noteDodo(alliance, actor ?? DODO_SYSTEM, 'Dodo-Jagd gestartet', detail, nowMs);
  }

  /** Geplante Jagden starten, sobald ihr Termin erreicht ist. Läuft auch, wenn niemand online ist. */
  function runDodoPlans(nowMs: number) {
    for (const alliance of [...worldStore.alliances.values()]) {
      const action = dodoPlanAction(alliance, nowMs);
      if (action === 'start') beginDodoHunt(alliance, null, nowMs);
      else if (action === 'skip') {
        alliance.dodoPlan = alliance.nest ? planAfterStart(alliance.dodoPlan, alliance, nowMs) : null;
        noteDodo(alliance, DODO_SYSTEM, 'Dodo-Jagd ausgefallen', 'Die geplante Dodo-Jagd ist ausgefallen.', nowMs);
      }
    }
  }

  // Dodo-Jagd starten (R4/R5): 30 Minuten Fenster, danach Wartezeit. Regeln in src/shared/dodoEvent.ts
  app.post('/api/v1/alliances/dodo/start', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    const actor = alliance?.members.find((m) => m.uid === identity.uid);
    if (!alliance || !actor) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const nowMs = Date.now();
    const check = canStartDodo(alliance, actor.rank, nowMs);
    if (!check.ok) {
      res.status(check.code === 'no_rank' ? 403 : 409).json({ ok: false, code: check.code, error: check.error, serverTimeMs: nowMs });
      return;
    }
    const updated = beginDodoHunt(alliance, { uid: actor.uid, name: actor.tribeName }, nowMs);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  // Startzeit der Dodo-Jagd vormerken (R4/R5), startAt null löscht den Termin. Regeln in src/shared/dodoPlan.ts
  app.post('/api/v1/alliances/dodo/plan', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    const actor = alliance?.members.find((m) => m.uid === identity.uid);
    if (!alliance || !actor) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const nowMs = Date.now();
    const body = (req.body || {}) as { startAt?: unknown; repeat?: unknown };
    if (body.startAt === null) {
      if (!canBuildAllianceStructure(actor.rank)) {
        res.status(403).json({ ok: false, code: 'no_rank', error: 'Nur Anführer (R5) und Vize-Anführer (R4) können die Dodo-Jagd planen.', serverTimeMs: nowMs });
        return;
      }
      const had = Boolean(alliance.dodoPlan);
      alliance.dodoPlan = null;
      const cleared = had ? noteDodo(alliance, { uid: actor.uid, name: actor.tribeName }, 'Dodo-Jagd abgesagt', `${actor.tribeName} hat die geplante Dodo-Jagd abgesagt.`, nowMs) : alliance;
      res.json({ ok: true, alliance: cleared, serverTimeMs: nowMs });
      return;
    }
    const check = checkDodoPlan(alliance, actor.rank, body.startAt, nowMs);
    if (!check.ok) {
      res.status(check.code === 'no_rank' ? 403 : check.code === 'bad_time' ? 400 : 409).json({ ok: false, code: check.code, error: check.error, serverTimeMs: nowMs });
      return;
    }
    const startAt = body.startAt as number;
    alliance.dodoPlan = { startAt, repeat: body.repeat === true };
    const updated = noteDodo(alliance, { uid: actor.uid, name: actor.tribeName }, 'Dodo-Jagd geplant', `${actor.tribeName} hat die Dodo-Jagd geplant: ${utcLabel(startAt)} (UTC)`, nowMs);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  // Dodonest abbauen (nur R5): halbe Baukosten zurück. Wartezeit und Dodo-Stufe bleiben, damit sich nichts umgehen lässt.
  app.post('/api/v1/alliances/nest/dismantle', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    const actor = alliance?.members.find((m) => m.uid === identity.uid);
    if (!alliance || !actor) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const nowMs = Date.now();
    const check = checkNestDismantle(alliance, actor.rank, nowMs);
    if (!check.ok) {
      res.status(check.code === 'no_rank' ? 403 : 409).json({ ok: false, code: check.code, error: check.error, serverTimeMs: nowMs });
      return;
    }
    const cap = computeAllianceStatsWithLevel(alliance.skills, alliance.ep).warehouseCapacity;
    const refund = nestDismantleRefund();
    // Ein schon übervolles Lager verliert durch die Erstattung nichts
    for (const k of ['meat', 'wood', 'stone', 'fur'] as const) {
      const have = alliance.warehouse[k] || 0;
      alliance.warehouse[k] = Math.max(have, Math.min(cap, have + refund[k]));
    }
    for (const o of removeDestroyedStructure(alliance, 'nest')) releaseGarrison(alliance, o as NonNullable<typeof alliance.nest>, nowMs);
    alliance.dodoPlan = null;
    const updated = noteDodo(alliance, { uid: actor.uid, name: actor.tribeName }, 'Dodonest abgebaut', `${actor.tribeName} hat das Dodonest abgebaut (50 % der Baukosten ins Allianz-Lager erstattet).`, nowMs);
    res.json({ ok: true, alliance: updated, serverTimeMs: nowMs });
  });

  // 17p. Allianz-Totempfahl (25×25 Gebietsfeld) vom HQ oder bestehenden Totempfahl aus bauen
  app.post('/api/v1/alliances/totem/build', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor || !canBuildAllianceStructure(actor.rank)) {
      res.status(403).json({
        ok: false,
        error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Allianz-Totempfähle errichten.',
      });
      return;
    }
    if (alliance.construction) {
      res.status(409).json({ ok: false, code: 'construction_busy', error: 'Es wird bereits gebaut. Erst wenn die Baustelle fertig ist, kann die nächste beginnen.' });
      return;
    }
    if (!alliance.hq && !alliance.hq2) {
      res.status(409).json({
        ok: false,
        error: 'Errichtet zuerst den Allianz-Hauptstützpunkt (ab 10 Mitgliedern), bevor Totempfähle gebaut werden können.',
      });
      return;
    }

    const stats = computeAllianceStatsWithLevel(alliance.skills, alliance.ep);
    if (!stats.totemUnlocked || stats.maxTotems <= 0) {
      res.status(409).json({
        ok: false,
        error: 'Schaltet zuerst den Skill „Allianz-Totempfähle“ im Allianz-Skillbaum frei.',
      });
      return;
    }
    if (alliance.totems.length >= stats.maxTotems) {
      res.status(409).json({
        ok: false,
        error: `Totempfahl-Limit erreicht (${alliance.totems.length}/${stats.maxTotems}). Baut „Allianz-Totempfähle“ weiter aus.`,
      });
      return;
    }

    const body = (req.body || {}) as { tileX?: number; tileY?: number };
    const tileX = Math.floor(Number(body.tileX));
    const tileY = Math.floor(Number(body.tileY));
    if (!Number.isFinite(tileX) || !Number.isFinite(tileY) || tileX < 10 || tileY < 10 || tileX > 1190 || tileY > 1190) {
      res.status(400).json({ ok: false, error: 'Koordinaten liegen zu nah am Kartenrand.' });
      return;
    }
    const zoneCheck = checkAllianceField(tileX, tileY, stats.deadLandLevel, currentPhase(), 'totem');
    if (!zoneCheck.ok) {
      res.status(409).json({ ok: false, code: zoneCheck.code, error: zoneCheck.error });
      return;
    }
    if (getStaticWorldTileState(tileX, tileY) !== TILE_FREE) {
      res.status(409).json({ ok: false, error: 'Bauplatz ist durch Terrain blockiert.' });
      return;
    }

    // Muss vom Hauptstützpunkt, vom zweiten HQ oder einem bestehenden Totempfahl derselben Allianz ausgehen
    // Neue Totems schließen nur an das aktive Gebiet an (inaktive Totems zählen nicht als Anker)
    const ownFields = structureFields({ hq: alliance.hq, hq2: alliance.hq2, totems: activeTotems(alliance) });
    const connected = ownFields.some((o) => fieldsConnected(tileX, tileY, o.tileX, o.tileY, ALLIANCE_TOTEM_FIELD_SIZE, o.size));
    if (!connected) {
      res.status(409).json({
        ok: false,
        error: 'Totempfahl muss an das Gebiet eures Hauptstützpunkts, des zweiten HQ oder eines bestehenden Totempfahls anschließen.',
      });
      return;
    }

    // Mindestabstand zu eigenen Bauwerken & fremden Bauwerken
    for (const h of [alliance.hq, alliance.hq2, alliance.nest]) {
      if (h && Math.max(Math.abs(h.tileX - tileX), Math.abs(h.tileY - tileY)) < ALLIANCE_STRUCTURE_MIN_SPACING) {
        res.status(409).json({ ok: false, error: 'Zu nah am eigenen Hauptstützpunkt (mind. 3 Kacheln Abstand).' });
        return;
      }
    }
    for (const t of alliance.totems) {
      if (Math.max(Math.abs(t.tileX - tileX), Math.abs(t.tileY - tileY)) < ALLIANCE_STRUCTURE_MIN_SPACING) {
        res.status(409).json({ ok: false, error: 'Zu nah an einem eigenen Totempfahl (mind. 3 Kacheln Abstand).' });
        return;
      }
    }
    for (const other of worldStore.alliances.values()) {
      if (other.allianceId === alliance.allianceId) continue;
      const clash = structureFields(other).some((o) => fieldsOverlap(tileX, tileY, ALLIANCE_TOTEM_FIELD_SIZE, o.tileX, o.tileY, o.size));
      if (clash) {
        res.status(409).json({ ok: false, error: `Zu nah am Gebiet von [${other.tag}] ${other.name}.` });
        return;
      }
    }

    if (!hasWarehouseResources(alliance.warehouse, ALLIANCE_TOTEM_BUILD_COST)) {
      res.status(409).json({
        ok: false,
        error: `Nicht genug Rohstoffe im Allianz-Lager (benötigt: ${ALLIANCE_TOTEM_BUILD_COST.meat} Fleisch, ${ALLIANCE_TOTEM_BUILD_COST.wood} Holz, ${ALLIANCE_TOTEM_BUILD_COST.stone} Stein, ${ALLIANCE_TOTEM_BUILD_COST.fur} Fell).`,
      });
      return;
    }

    const nowMs = Date.now();
    alliance.warehouse.meat -= ALLIANCE_TOTEM_BUILD_COST.meat;
    alliance.warehouse.wood -= ALLIANCE_TOTEM_BUILD_COST.wood;
    alliance.warehouse.stone -= ALLIANCE_TOTEM_BUILD_COST.stone;
    alliance.warehouse.fur -= ALLIANCE_TOTEM_BUILD_COST.fur;

    const updated = startConstructionSite(alliance, 'totem', tileX, tileY, actor, nowMs);
    res.json({ ok: true, alliance: updated, capturedNodes: 0, serverTimeMs: nowMs });
  });

  // 17q. Allianz-Totempfahl abbauen (R4/R5)
  app.post('/api/v1/alliances/totem/dismantle', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor || !canBuildAllianceStructure(actor.rank)) {
      res.status(403).json({
        ok: false,
        error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Totempfähle abbauen.',
      });
      return;
    }
    const body = (req.body || {}) as { totemId?: string };
    if (!isValidId(body.totemId)) {
      res.status(400).json({ ok: false, error: 'Ungültige Totempfahl-ID.' });
      return;
    }
    const idx = alliance.totems.findIndex((t) => t.totemId === body.totemId);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'Totempfahl nicht gefunden.' });
      return;
    }

    const nowMs = Date.now();
    const removed = alliance.totems[idx];
    alliance.totems.splice(idx, 1);
    releaseGarrison(alliance, removed, nowMs);

    worldStore.upsertAlliance(alliance);
    const recomputed = worldStore.recomputeAllianceNodeOwnership(nowMs);
    const totemDismantleDetail = `${actor.tribeName} hat den Totempfahl bei (${removed.tileX} | ${removed.tileY}) abgebaut.`;
    const finalAlliance =
      worldStore.appendAllianceActivity(alliance.allianceId, {
        category: 'territory',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: 'Totempfahl abgebaut',
        detail: totemDismantleDetail,
        createdAt: nowMs,
      }) ||
      worldStore.alliances.get(alliance.allianceId) ||
      alliance;

    appendAllianceSystemNotice(finalAlliance.allianceId, totemDismantleDetail, nowMs);
    if (recomputed.changed) {
      broadcast({ type: 'world:alliance_nodes', payload: worldStore.getAllianceNodes() });
    }
    publishAllianceUpdate(finalAlliance);
    res.json({ ok: true, alliance: finalAlliance, serverTimeMs: nowMs });
  });

  // 17r. Allianz-Handelsforum: Neue Tauschanfrage posten (z. B. "Suche 500 Stein, biete 500 Holz")
  app.post('/api/v1/alliances/trade-forum/post', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor) {
      res.status(403).json({ ok: false, error: 'Kein Mitglied dieser Allianz.' });
      return;
    }

    const body = (req.body || {}) as {
      requestResource?: string;
      requestAmount?: number;
      offerResource?: string;
      offerAmount?: number;
      note?: string;
    };
    const requestResource = body.requestResource as ResourceKey;
    const offerResource = body.offerResource as ResourceKey;
    if (!VALID_TRADE_RESOURCES.has(requestResource) || !VALID_TRADE_RESOURCES.has(offerResource)) {
      res.status(400).json({ ok: false, error: 'Ungültige Ressource gewählt.' });
      return;
    }
    if (requestResource === offerResource) {
      res.status(400).json({
        ok: false,
        error: 'Gesuchte und angebotene Ressource müssen sich unterscheiden.',
      });
      return;
    }
    const requestAmount = Math.floor(Number(body.requestAmount || 0));
    const offerAmount = Math.floor(Number(body.offerAmount || 0));
    if (
      !Number.isFinite(requestAmount) ||
      requestAmount < 10 ||
      requestAmount > 25000 ||
      !Number.isFinite(offerAmount) ||
      offerAmount < 10 ||
      offerAmount > 25000
    ) {
      res.status(400).json({
        ok: false,
        error: 'Tauschmengen müssen zwischen 10 und 25.000 Einheiten liegen.',
      });
      return;
    }
    const cleanNote =
      typeof body.note === 'string' && body.note.trim()
        ? sanitizeText(body.note, 140)
        : undefined;

    const nowMs = Date.now();
    const post = {
      postId: `tpost_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      allianceId: alliance.allianceId,
      creatorUid: actor.uid,
      creatorTribeName: actor.tribeName,
      creatorRank: actor.rank,
      requestResource,
      requestAmount,
      offerResource,
      offerAmount,
      note: cleanNote,
      status: 'open' as const,
      createdAt: nowMs,
      escrowed: true,
    };

    const existingPosts = Array.isArray(alliance.tradePosts) ? alliance.tradePosts : [];
    const open = existingPosts.filter((p) => p.status === 'open');
    if (open.length >= 40 || open.filter((p) => p.creatorUid === actor.uid).length >= 5) {
      res.status(409).json({ ok: false, error: 'Zu viele offene Anfragen. Ziehe zuerst eine zurück.' });
      return;
    }
    const charged: ResourceAmounts = { [offerResource]: offerAmount };
    const refused = chargePlayer(identity.uid, charged);
    if (refused) {
      res.status(409).json({ ok: false, error: refused });
      return;
    }
    alliance.tradePosts = [post, ...existingPosts].slice(0, 50);

    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'donation',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: `Handelsforum: Suche ${requestAmount} ${ALLIANCE_RESOURCE_LABELS[requestResource]}`,
        detail: `${actor.tribeName} sucht ${requestAmount} ${ALLIANCE_RESOURCE_LABELS[requestResource]} und bietet ${offerAmount} ${ALLIANCE_RESOURCE_LABELS[offerResource]}.`,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);

    publishAllianceUpdate(updated);
    res.json({
      ok: true,
      alliance: updated,
      post,
      charged,
      serverTimeMs: nowMs,
    });
  });

  // 17s. Allianz-Handelsforum: Offene Anfrage direkt per Klick aus dem Lagerraum tauschen
  app.post('/api/v1/alliances/trade-forum/accept', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor) {
      res.status(403).json({ ok: false, error: 'Kein Mitglied dieser Allianz.' });
      return;
    }

    const body = (req.body || {}) as { postId?: string };
    const postId = typeof body.postId === 'string' ? body.postId.trim() : '';
    if (!postId) {
      res.status(400).json({ ok: false, error: 'Ungültige Handelsanfrage-ID.' });
      return;
    }

    const posts = Array.isArray(alliance.tradePosts) ? [...alliance.tradePosts] : [];
    const idx = posts.findIndex((p) => p.postId === postId);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'Handelsanfrage nicht gefunden.' });
      return;
    }
    const target = posts[idx];
    if (target.status !== 'open') {
      res.status(409).json({
        ok: false,
        error: 'Diese Handelsanfrage wurde bereits abgeschlossen oder zurückgezogen.',
      });
      return;
    }

    if (target.creatorUid === actor.uid) {
      res.status(409).json({ ok: false, error: 'Die eigene Anfrage kannst du nicht annehmen.' });
      return;
    }
    if (isSameAccount(target.creatorUid, actor.uid)) {
      res.status(409).json({ ok: false, code: 'own_character', error: OWN_CHARACTER_TRADE });
      return;
    }
    const charged: ResourceAmounts = { [target.requestResource]: target.requestAmount };
    const refused = chargePlayer(identity.uid, charged);
    if (refused) {
      res.status(409).json({ ok: false, error: refused });
      return;
    }
    // Beide erhalten ihre Ware mit dem nächsten Abgleich
    creditPlayer(identity.uid, { [target.offerResource]: target.offerAmount });
    creditPlayer(target.creatorUid, { [target.requestResource]: target.requestAmount });

    const nowMs = Date.now();
    const completedPost = {
      ...target,
      status: 'completed' as const,
      acceptedByUid: actor.uid,
      acceptedByTribeName: actor.tribeName,
      completedAt: nowMs,
    };
    posts[idx] = completedPost;
    alliance.tradePosts = posts;
    actor.contributionXp = (actor.contributionXp || 0) + 15;

    const updated =
      worldStore.appendAllianceActivity(worldStore.upsertAlliance(alliance).allianceId, {
        category: 'donation',
        actorUid: actor.uid,
        actorName: actor.tribeName,
        title: `Handel abgeschlossen (${completedPost.requestAmount} ${ALLIANCE_RESOURCE_LABELS[completedPost.requestResource]} ⇄ ${completedPost.offerAmount} ${ALLIANCE_RESOURCE_LABELS[completedPost.offerResource]})`,
        detail: `${actor.tribeName} hat die Anfrage von ${completedPost.creatorTribeName} direkt aus dem Lagerraum erfüllt (+${completedPost.offerAmount} ${ALLIANCE_RESOURCE_LABELS[completedPost.offerResource]}).`,
        createdAt: nowMs,
      }) || worldStore.upsertAlliance(alliance);

    publishAllianceUpdate(updated);
    res.json({
      ok: true,
      alliance: updated,
      post: completedPost,
      charged,
      serverTimeMs: nowMs,
    });
  });

  // 17t. Allianz-Handelsforum: Eigene offene Anfrage zurückziehen (Erstattung ans Lager)
  app.post('/api/v1/alliances/trade-forum/cancel', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const alliance = worldStore.getAllianceByUid(identity.uid);
    if (!alliance) {
      res.status(404).json({ ok: false, error: 'Du bist in keiner Allianz.' });
      return;
    }
    const actor = alliance.members.find((m) => m.uid === identity.uid);
    if (!actor) {
      res.status(403).json({ ok: false, error: 'Kein Mitglied dieser Allianz.' });
      return;
    }

    const body = (req.body || {}) as { postId?: string };
    const postId = typeof body.postId === 'string' ? body.postId.trim() : '';
    const posts = Array.isArray(alliance.tradePosts) ? [...alliance.tradePosts] : [];
    const idx = posts.findIndex((p) => p.postId === postId);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'Handelsanfrage nicht gefunden.' });
      return;
    }
    const target = posts[idx];
    if (target.status !== 'open') {
      res.status(409).json({ ok: false, error: 'Anfrage ist nicht mehr offen.' });
      return;
    }
    if (target.creatorUid !== actor.uid && actor.rank < 4) {
      res.status(403).json({
        ok: false,
        error: 'Nur der Ersteller oder die Allianzführung (R4/R5) kann diese Anfrage zurückziehen.',
      });
      return;
    }

    const nowMs = Date.now();
    const cancelledPost = {
      ...target,
      status: 'cancelled' as const,
      completedAt: nowMs,
    };
    posts[idx] = cancelledPost;
    alliance.tradePosts = posts;
    creditPlayer(target.creatorUid, { [target.offerResource]: target.offerAmount });

    const updated = worldStore.upsertAlliance(alliance);
    publishAllianceUpdate(updated);
    res.json({
      ok: true,
      alliance: updated,
      post: cancelledPost,
      serverTimeMs: nowMs,
    });
  });

  // ==================== 17u. HANDELSPOSTEN (offener Marktstand für alle Spieler, ab Signalfeuer ${TRADE_MIN_BONFIRE}) ====================
  const marketNow = () => Date.now();
  /** Abgelaufene Angebote schließen und die hinterlegte Ware zurückgeben. */
  const runMarketExpiry = (nowMs: number) => {
    const refunds = expireMarketPosts(worldStore.marketPosts, nowMs);
    for (const r of refunds) creditPlayer(r.uid, r.refund);
    const pruned = pruneMarketPosts(worldStore.marketPosts, nowMs);
    const changed = refunds.length > 0 || pruned.length !== worldStore.marketPosts.length;
    if (changed) {
      worldStore.marketPosts = pruned;
      worldStore.schedulePersist();
    }
  };
  setInterval(() => runMarketExpiry(marketNow()), 5 * 60_000).unref?.();
  /** Wer handeln will: angemeldet, mit Stammesnamen und freigeschaltetem Handel. */
  const marketPlayer = async (req: express.Request, res: express.Response) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return null;
    }
    const settlement = worldStore.settlements.get(identity.uid);
    const bonfire = worldStore.getEconomyLedger(identity.uid)?.buildings?.bonfire?.level ?? settlement?.bonfireLevel ?? 0;
    if (bonfire < TRADE_MIN_BONFIRE) {
      res.status(403).json({ ok: false, code: 'locked', error: `Der Handel wird mit Signalfeuer Stufe ${TRADE_MIN_BONFIRE} freigeschaltet.` });
      return null;
    }
    return { uid: identity.uid, tribeName: settlement?.tribeName || 'Stamm' };
  };

  app.get('/api/v1/market/posts', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = marketNow();
    runMarketExpiry(nowMs);
    const posts = worldStore.marketPosts.filter((p) => p.status === 'open' || p.creatorUid === identity.uid || p.acceptedByUid === identity.uid);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, posts, serverTimeMs: nowMs });
  });

  app.post('/api/v1/market/post', async (req, res) => {
    const me = await marketPlayer(req, res);
    if (!me) return;
    const nowMs = marketNow();
    runMarketExpiry(nowMs);
    const created = createMarketPost(worldStore.marketPosts, me, (req.body || {}) as Record<string, unknown> as never, nowMs, `mpost_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`);
    if (!created.ok) {
      res.status(created.status).json({ ok: false, code: created.code, error: created.error });
      return;
    }
    const charged: ResourceAmounts = { [created.post.offerResource]: created.post.offerAmount };
    const refused = chargePlayer(me.uid, charged);
    if (refused) {
      worldStore.marketPosts = worldStore.marketPosts.filter((p) => p.postId !== created.post.postId);
      res.status(409).json({ ok: false, code: 'cost', error: refused });
      return;
    }
    worldStore.schedulePersist();
    res.json({ ok: true, post: created.post, charged, serverTimeMs: nowMs });
  });

  app.post('/api/v1/market/accept', async (req, res) => {
    const me = await marketPlayer(req, res);
    if (!me) return;
    const nowMs = marketNow();
    runMarketExpiry(nowMs);
    const postId = typeof req.body?.postId === 'string' ? req.body.postId.trim() : '';
    const peek = peekAccept(worldStore.marketPosts, postId, me.uid, nowMs);
    if (!peek.ok) {
      res.status(peek.status).json({ ok: false, code: peek.code, error: peek.error });
      return;
    }
    const refused = chargePlayer(me.uid, peek.charge);
    if (refused) {
      res.status(409).json({ ok: false, code: 'cost', error: refused });
      return;
    }
    creditPlayer(me.uid, peek.creditAcceptor);
    creditPlayer(peek.post.creatorUid, peek.creditCreator);
    const done = completeMarketPost(peek.post, me, nowMs);
    worldStore.schedulePersist();
    res.json({ ok: true, post: done, charged: peek.charge, serverTimeMs: nowMs });
  });

  app.post('/api/v1/market/cancel', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = marketNow();
    runMarketExpiry(nowMs);
    const postId = typeof req.body?.postId === 'string' ? req.body.postId.trim() : '';
    const cancelled = cancelMarketPost(worldStore.marketPosts, postId, identity.uid, nowMs);
    if (!cancelled.ok) {
      res.status(cancelled.status).json({ ok: false, code: cancelled.code, error: cancelled.error });
      return;
    }
    creditPlayer(identity.uid, cancelled.refund);
    worldStore.schedulePersist();
    res.json({ ok: true, post: cancelled.post, serverTimeMs: nowMs });
  });

  // ==================== 18. ALLIANZ-RALLIES (gespeichert in der Weltdatei) ====================
  app.get('/api/v1/rallies', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const serverId =
      typeof req.query.serverId === 'string' && req.query.serverId.trim()
        ? req.query.serverId.trim().slice(0, 64)
        : DEFAULT_ACTIVE_SERVER_ID;
    // Sicherheit (Fund M4): Es zählt nur die Allianz des angemeldeten Spielers, nie eine Kennung aus der Anfrage.
    const myAllianceId = worldStore.getAllianceByUid(identity.uid)?.allianceId;
    const list = ralliesForAlliance(worldStore.rallies.values(), myAllianceId, serverId);
    res.json({ ok: true, rallies: list, serverTimeMs: Date.now() });
  });

  /** Alles, was außer Jagd und Sammeln gebunden ist: Vulkan-Besatzung und Rallye-Truppen. */
  /** Bezahlt aus dem Server-Buch und liefert sonst den Ablehnungsgrund. Ohne Server-Wirtschaft zieht nur der Browser ab. */
  const chargePlayer = (uid: string, cost: ResourceAmounts): string | null => {
    if (!ECONOMY_AUTHORITY) return null;
    const ledger = worldStore.getEconomyLedger(uid);
    if (!ledger?.build) return 'Dein Konto ist noch nicht mit dem Server abgeglichen. Bitte kurz warten.';
    const next = chargeLedger(ledger, cost);
    if (!next) return 'Nicht genug Rohstoffe.';
    worldStore.setEconomyLedger(uid, next);
    return null;
  };
  /** Gutschrift ins Server-Buch; kommt beim nächsten Abgleich an, auch wenn der Spieler gerade offline ist. */
  const creditPlayer = (uid: string, gain: ResourceAmounts) => {
    if (!ECONOMY_AUTHORITY) return;
    const ledger = worldStore.getEconomyLedger(uid);
    if (ledger) worldStore.setEconomyLedger(uid, creditLedger(ledger, gain));
  };
  /** Wer die Allianz verlässt, bekommt die hinterlegte Ware seiner offenen Anfragen zurück. */
  const refundTradePosts = (alliance: { tradePosts?: AllianceTradePostDTO[] }, uid: string) => {
    const closed = closeOpenPosts(alliance.tradePosts ?? [], uid, Date.now());
    alliance.tradePosts = closed.posts;
    creditPlayer(uid, closed.refund);
  };
  const testShopAllowed = () => isShopOpen(SHOP_FREE, isProd, process.env.ENABLE_TEST_SHOP === 'true');
  if (isProd && SHOP_FREE) console.warn('[shop] All offers are free of charge (SHOP_FREE). Switch this off before taking real payments.');
  const villageTile = (uid: string) => {
    const s = worldStore.settlements.get(uid);
    return { tileX: s?.tileX ?? INITIAL_SETTLEMENT_TILE_X, tileY: s?.tileY ?? INITIAL_SETTLEMENT_TILE_Y };
  };
  /** Vorteil im Umkreis eines Obsidianvulkans, in Prozent. */
  const auraPctOf = (uid: string) => obsidianAuraPct(villageTile(uid), worldStore.settlements.values());
  /** Marschtempo, das am Ort und an der Allianz hängt: Vulkan-Herrschaft und Obsidianvulkan. */
  const areaSpeedPct = (uid: string) =>
    volcanoSpeedPct(worldStore.volcanoState, uid, worldStore.getAllianceByUid(uid)?.allianceId ?? null) + auraPctOf(uid) / 100;
  const troopReservation = (uid: string) =>
    [
      volcanoReservation(worldStore.volcanoState, uid),
      nestReservation(worldStore.nests, uid),
      nestReservation(worldStore.caves.caves, uid),
      rallyReservation(worldStore.rallies.values(), uid),
      pvpReservation(worldStore.pvpAttacks.values(), uid),
      worldBossReservation(worldStore.worldBoss, uid),
      builderReservation(worldStore.alliances.values(), uid, Date.now()),
    ].reduce(mergeReservations);

  // Angriffe auf Spieler-Siedlungen (docs/pvp.md): Regeln in pvpAttacks.ts, hier nur die Anbindung
  const allianceIdOf = (uid: string) => worldStore.getAllianceByUid(uid)?.allianceId;
  // Testschalter: Anfängerschutz abschalten, damit man allein mit zwei Browsern probieren kann. Nie im Produktivbetrieb.
  const pvpMinBonfire = !isProd && process.env.PVP_TEST_NO_PROTECTION === 'true' ? 0 : PVP_MIN_BONFIRE;
  if (pvpMinBonfire === 0) console.warn('[pvp] TEST MODE: beginner protection is off (PVP_TEST_NO_PROTECTION).');
  // Angriffe auf Allianz-Bauwerke (HQ, zweites HQ, Totem): Regeln in structureAttacks.ts, hier die Anbindung an die Allianzdaten
  const siegeContext: StructureContext = {
    allianceOfPlayer: (uid) => worldStore.getAllianceByUid(uid) ?? undefined,
    find: (allianceId, ref) => {
      const al = worldStore.alliances.get(allianceId);
      if (!al) return undefined;
      const base = { allianceId, allianceName: al.name, defensePct: computeAllianceStatsWithLevel(al.skills, al.ep).defenseBonusPct };
      if (ref.kind === 'totem') {
        const t = al.totems.find((x) => x.totemId === ref.totemId);
        return t ? { ...base, kind: 'totem' as const, totemId: t.totemId, tileX: t.tileX, tileY: t.tileY, owner: t } : undefined;
      }
      const o = ref.kind === 'nest' ? al.nest : ref.kind === 'hq2' ? al.hq2 : al.hq;
      return o ? { ...base, kind: ref.kind, tileX: o.tileX, tileY: o.tileY, owner: o } : undefined;
    },
    save: (view, hp, nowMs) => {
      const al = worldStore.alliances.get(view.allianceId);
      if (!al) return;
      view.owner.hp = hp;
      view.owner.hpAt = nowMs;
      worldStore.upsertAlliance(al);
      publishAllianceUpdate(al);
    },
    destroy: (view, nowMs) => {
      const al = worldStore.alliances.get(view.allianceId);
      if (!al) return;
      // Nur das zerstörte Bauwerk verschwindet. Totems ohne Verbindung zum HQ bleiben stehen und ruhen (siehe normalizeAlliance).
      for (const o of removeDestroyedStructure(al, view.kind, view.totemId)) releaseGarrison(al, o as typeof al.hq & {}, nowMs);
      worldStore.upsertAlliance(al);
      if (worldStore.recomputeAllianceNodeOwnership(nowMs).changed) broadcast({ type: 'world:alliance_nodes', payload: worldStore.getAllianceNodes() });
      publishAllianceUpdate(al);
    },
    announce: (allianceId, text, nowMs) => {
      const al =
        worldStore.appendAllianceActivity(allianceId, {
          category: 'territory',
          actorUid: 'system_alliance',
          actorName: 'Allianz-Chronik',
          title: 'Bauwerk angegriffen',
          detail: text,
          createdAt: nowMs,
        }) || worldStore.alliances.get(allianceId);
      appendAllianceSystemNotice(allianceId, text, nowMs);
      if (al) publishAllianceUpdate(al);
    },
  };
  const pvpContext: PvpContext = {
    structureArrive: (attack) => structureArrives(pvpContext, siegeContext, attack),
    minBonfire: pvpMinBonfire,
    allianceTag: (uid) => worldStore.getAllianceByUid(uid)?.tag,
    attacks: worldStore.pvpAttacks,
    ledger: (uid) => worldStore.getEconomyLedger(uid),
    putLedger: (uid, ledger) => worldStore.setEconomyLedger(uid, ledger),
    settlement: (uid) => worldStore.settlements.get(uid),
    sameAlliance: (a, b) => Boolean(allianceIdOf(a)) && allianceIdOf(a) === allianceIdOf(b),
    reserved: troopReservation,
    travelSec: (uid, tile) =>
      serverMarchSec(worldStore.getEconomyLedger(uid), villageTile(uid), villagePoint(tile), areaSpeedPct(uid)),
    mail: (uid, mail) => void mailboxes.deliver(uid, mail),
    rand: Math.random,
    battle: (b) => {
      worldStore.pvpScores = recordPvpBattle(worldStore.pvpScores, b);
    },
  };
  /** Trupp auf der Karte: hin zum Ziel oder zurück nach Hause, für alle sichtbar. */
  const publishPvpMarch = (attack: PvpAttackDTO, back: boolean) => {
    // Spähtrupps sehen andere Spieler nicht auf der Karte
    if (attack.scout) return;
    const home = villagePoint(villageTile(attack.attackerUid));
    const target = attack.turned ?? villagePoint(attack.targetTile);
    const [from, to] = back ? [target, home] : [home, target];
    const march: WorldMarchDTO = {
      marchId: back ? `${attack.attackId}_back` : attack.attackId,
      uid: attack.attackerUid,
      tribeName: attack.attackerName,
      kind: 'attack',
      fromX: from.xPct,
      fromY: from.yPct,
      toX: to.xPct,
      toY: to.yPct,
      targetLabel: back && attack.turned ? 'Umkehrpunkt' : attack.defenderName,
      startedAt: back ? attack.arrivesAt : attack.startedAt,
      endsAt: back ? attack.returnsAt : attack.arrivesAt,
      status: 'active',
    };
    worldStore.upsertMarch(march);
    broadcast({ type: 'world:march', payload: march });
  };
  if (ECONOMY_AUTHORITY) {
    setInterval(() => {
      const now = Date.now();
      const tick = tickPvp(pvpContext, now);
      if (tick.changed) worldStore.schedulePersist();
      tick.shielded.forEach(broadcastShield);
      for (const a of tick.arrived) if (a.returnsAt > now) publishPvpMarch(a, true);
    }, 3000);
  }

  // Weltboss (docs/api.md): Regeln in worldBoss.ts, hier nur die Anbindung
  const worldBoss = worldBossSwitch(process.env.WORLD_BOSS, isProd, Date.now(), (nowMs) => plannedWorldBoss(worldStore.eventPlan, worldStore.eventClock(), nowMs));
  if (worldBoss.test) console.warn('[worldboss] TEST MODE: the world boss is here now (WORLD_BOSS).');
  const worldBossContext: WorldBossContext = {
    get store() {
      return worldStore.worldBoss;
    },
    ledger: (uid) => worldStore.getEconomyLedger(uid),
    putLedger: (uid, ledger) => worldStore.setEconomyLedger(uid, ledger),
    reserved: troopReservation,
    allianceId: allianceIdOf,
    actives: (nowMs) =>
      [...worldStore.playerSaves.values()]
        .filter((s) => nowMs - s.updatedAt <= WORLD_BOSS.activeMs && !isReservedBotName(worldStore.settlements.get(s.uid)?.tribeName))
        .map((s) => s.uid),
    bedsPct: (uid) => {
      const al = worldStore.getAllianceByUid(uid);
      return al ? computeAllianceStatsWithLevel(al.skills, al.ep).infirmaryBedsBonusPct : 0;
    },
    hourly: (l) => hourlyProduction({ resources: l.resources, ember: l.ember, morale: l.morale, pop: l.pop, buildings: l.buildings }, l.inputs),
    gift: (uid, gift) => {
      const ledger = worldStore.getEconomyLedger(uid);
      if (!ledger) return;
      const next = structuredClone(ledger);
      next.pendingGifts = trimPendingGifts([...(next.pendingGifts ?? []), gift], gift.grantedAt);
      worldStore.setEconomyLedger(uid, next);
    },
    announce: (text, nowMs) => publishServerEvent(text, 'combat', nowMs),
    name: (uid) => worldStore.settlements.get(uid)?.tribeName || 'Unbekannter Stamm',
    window: worldBoss.window,
    marchMs: worldBoss.marchMs,
    rand: Math.random,
  };
  function settleWorldBoss(nowMs: number) {
    const tick = tickWorldBoss(worldBossContext, nowMs);
    if (tick.changed) worldStore.schedulePersist();
    for (const a of tick.arrived) if (a.returnsAt > nowMs) publishWorldBossMarch(a, true);
  }
  /** Trupp auf der Karte: hin zum Weltboss oder zurück, für alle sichtbar. */
  const publishWorldBossMarch = (a: WorldBossAttack, back: boolean) => {
    const home = villagePoint(villageTile(a.uid));
    const target = { xPct: WORLD_BOSS.xPct, yPct: WORLD_BOSS.yPct };
    const [from, to] = back ? [target, home] : [home, target];
    const march: WorldMarchDTO = {
      marchId: back ? `${a.id}_back` : a.id,
      uid: a.uid,
      tribeName: worldStore.settlements.get(a.uid)?.tribeName || 'Unbekannter Stamm',
      kind: 'attack',
      fromX: from.xPct,
      fromY: from.yPct,
      toX: to.xPct,
      toY: to.yPct,
      targetLabel: 'Weltboss',
      startedAt: back ? a.arrivesAt : a.startedAt,
      endsAt: back ? a.returnsAt : a.arrivesAt,
      status: 'active',
    };
    worldStore.upsertMarch(march);
    broadcast({ type: 'world:march', payload: march });
  };
  if (ECONOMY_AUTHORITY) {
    setInterval(() => settleWorldBoss(Date.now()), 3000);
  }

  app.get('/api/v1/world/boss', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = Date.now();
    res.json({ ok: true, ...worldBossView(worldBossContext, identity.uid, nowMs), serverTimeMs: nowMs });
  });

  app.post('/api/v1/world/boss/attack', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = Date.now();
    if (!ECONOMY_AUTHORITY) {
      res.status(409).json({ ok: false, code: 'no_ledger', error: 'Wirtschaft noch nicht abgeglichen.', serverTimeMs: nowMs });
      return;
    }
    const body = (req.body || {}) as { heroIds?: unknown; troops?: unknown };
    const result = startWorldBossAttack(worldBossContext, { uid: identity.uid, heroIds: body.heroIds, troops: body.troops }, nowMs);
    if (result.ok) publishWorldBossMarch(result.attack, false);
    if (!result.ok) {
      res.status(409).json({ ok: false, code: result.code, error: result.error, serverTimeMs: nowMs });
      return;
    }
    worldStore.schedulePersist();
    res.json({ ok: true, ...worldBossView(worldBossContext, identity.uid, nowMs), serverTimeMs: nowMs });
  });

  // Kampf um die Dino-Höhlen (docs/api.md): Regeln in caves.ts und caveAttacks.ts, hier die Anbindung
  const caveTest = caveSwitches(process.env);
  if (caveTest.testFight) console.warn('[caves] TEST MODE: a battle starts now (CAVE_BATTLE).');
  if (caveTest.easy) console.warn('[caves] TEST MODE: weak guardians (CAVE_EASY).');
  const caveContext: CaveContext = {
    ...pvpContext,
    caves: worldStore.caves,
    cavesOn: () => caveSwitches(process.env).enabled,
    caveOpen: (cave) => isPointOpen(cave.x, cave.y, currentPhase()),
    allianceOf: (uid) => worldStore.getAllianceByUid(uid) ?? undefined,
    shieldDropped: broadcastShield,
    easy: caveTest.easy,
  };
  /** Erst die fälligen Ankünfte, dann Auswertung, Ankündigung und Beginn. Neuer Stand, Märsche und Meldungen gehen an alle. */
  function settleCavesAndBroadcast(nowMs: number) {
    const arrived = caveArrivals(caveContext, nowMs, worldStore.rallies.values());
    for (const rally of arrived.rallies) publishRally(rally);
    for (const a of arrived.back) if (a.returnsAt > nowMs) publishPvpMarch(a, true);
    if (arrived.changed) worldStore.schedulePersist();
    const plan = worldStore.settleCaveWorld(nowMs);
    const caves = (arrived.changed || plan.changed) && worldStore.cavesDTO(nowMs);
    if (caves) broadcast({ type: 'world:caves', payload: caves });
    const allianceName = (id: string) => volcanoSide('', id, worldStore.alliances.get(id)).name;
    // Jede Nachricht braucht ihre eigene Zeit, sonst könnten zwei dieselbe Kennung bekommen
    plan.events.flatMap((e) => caveEventTexts(e, nowMs, allianceName)).forEach((text, i) => publishServerEvent(text, 'combat', nowMs + i));
  }
  setInterval(() => settleCavesAndBroadcast(Date.now()), 3000);

  // Einzelner Trupp auf eine Dino-Höhle: Angriff oder Nachfüllen der eigenen Besatzung
  app.post('/api/v1/world/caves/attack', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = Date.now();
    const body = (req.body || {}) as { caveId?: unknown; heroIds?: unknown; troops?: unknown; acceptShieldLoss?: unknown };
    settleCavesAndBroadcast(nowMs);
    const result = startCaveAttack(caveContext, { attackerUid: identity.uid, caveId: body.caveId, heroIds: body.heroIds, troops: body.troops, acceptShieldLoss: body.acceptShieldLoss === true }, nowMs);
    if (!result.ok) {
      res.status(409).json({ ok: false, code: result.code, error: result.error, serverTimeMs: nowMs });
      return;
    }
    worldStore.schedulePersist();
    broadcastShield(identity.uid);
    publishPvpMarch(result.attack, false);
    const { attackId, arrivesAt, returnsAt, defenderName } = result.attack;
    res.json({ ok: true, attack: { attackId, arrivesAt, returnsAt, defenderName }, serverTimeMs: nowMs });
  });

  app.get('/api/v1/world/pvp', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    res.json({
      ok: true,
      ...pvpOverview(worldStore.pvpAttacks.values(), identity.uid, allianceIdOf(identity.uid)),
      garrisons: caveGarrisonsOf(worldStore.caves, identity.uid),
      openCaves: openCaves(caveContext, identity.uid),
      minBonfire: pvpMinBonfire,
      serverTimeMs: Date.now(),
    });
  });

  app.post('/api/v1/world/pvp/attack', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = Date.now();
    if (!ECONOMY_AUTHORITY) {
      res.status(409).json({ ok: false, code: 'no_ledger', error: 'Wirtschaft noch nicht abgeglichen.', serverTimeMs: nowMs });
      return;
    }
    const body = (req.body || {}) as { targetUid?: unknown; heroIds?: unknown; troops?: unknown; acceptShieldLoss?: unknown };
    const targetUid = String(body.targetUid ?? '').slice(0, 128);
    const result = startPvpAttack(pvpContext, { attackerUid: identity.uid, targetUid, heroIds: body.heroIds, troops: body.troops, acceptShieldLoss: body.acceptShieldLoss === true }, nowMs);
    if (!result.ok) {
      res.status(409).json({ ok: false, code: result.code, error: result.error, serverTimeMs: nowMs });
      return;
    }
    worldStore.schedulePersist();
    broadcastShield(identity.uid);
    publishPvpMarch(result.attack, false);
    const { attackId, arrivesAt, returnsAt, defenderName } = result.attack;
    res.json({ ok: true, attack: { attackId, arrivesAt, returnsAt, defenderName }, serverTimeMs: nowMs });
  });

  app.post('/api/v1/world/pvp/structure-attack', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = Date.now();
    if (!ECONOMY_AUTHORITY) {
      res.status(409).json({ ok: false, code: 'no_ledger', error: 'Wirtschaft noch nicht abgeglichen.', serverTimeMs: nowMs });
      return;
    }
    const body = (req.body || {}) as { allianceId?: unknown; target?: unknown; totemId?: unknown; heroIds?: unknown; troops?: unknown; acceptShieldLoss?: unknown };
    const kind = body.target === 'hq' || body.target === 'hq2' || body.target === 'totem' || body.target === 'nest' ? body.target : null;
    if (!kind) {
      res.status(400).json({ ok: false, code: 'bad_target', error: 'Ungültiges Ziel.', serverTimeMs: nowMs });
      return;
    }
    const result = startStructureAttack(
      pvpContext,
      siegeContext,
      {
        attackerUid: identity.uid,
        allianceId: String(body.allianceId ?? '').slice(0, 128),
        ref: { kind, totemId: typeof body.totemId === 'string' ? body.totemId.slice(0, 128) : undefined },
        heroIds: body.heroIds,
        troops: body.troops,
        acceptShieldLoss: body.acceptShieldLoss === true,
      },
      nowMs
    );
    if (!result.ok) {
      res.status(409).json({ ok: false, code: result.code, error: result.error, serverTimeMs: nowMs });
      return;
    }
    worldStore.schedulePersist();
    broadcastShield(identity.uid);
    publishPvpMarch(result.attack, false);
    const { attackId, arrivesAt, returnsAt, defenderName } = result.attack;
    res.json({ ok: true, attack: { attackId, arrivesAt, returnsAt, defenderName }, serverTimeMs: nowMs });
  });

  app.post('/api/v1/world/pvp/scout', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const nowMs = Date.now();
    if (!ECONOMY_AUTHORITY) {
      res.status(409).json({ ok: false, code: 'no_ledger', error: 'Wirtschaft noch nicht abgeglichen.', serverTimeMs: nowMs });
      return;
    }
    const targetUid = String((req.body as { targetUid?: unknown })?.targetUid ?? '').slice(0, 128);
    const acceptShieldLoss = (req.body as { acceptShieldLoss?: unknown })?.acceptShieldLoss === true;
    const result = startPvpScout(pvpContext, { attackerUid: identity.uid, targetUid, acceptShieldLoss }, nowMs);
    if (!result.ok) {
      res.status(409).json({ ok: false, code: result.code, error: result.error, serverTimeMs: nowMs });
      return;
    }
    worldStore.schedulePersist();
    broadcastShield(identity.uid);
    const { attackId, arrivesAt, returnsAt, defenderName } = result.attack;
    res.json({ ok: true, attack: { attackId, arrivesAt, returnsAt, defenderName }, serverTimeMs: nowMs });
  });

  /** null = Server-Wirtschaft abgeschaltet (dann zählen die Angaben des Browsers). */
  /** Rallyes: Forschung „Eilmarsch“ und der gewählte Begleiter (1.3 = 30 % schneller). */
  const marchSpeedFactor = (uid: string) => {
    const ledger = worldStore.getEconomyLedger(uid);
    const done = ledger?.inputs.completedTechs ?? [];
    return (1 + researchBonus((id) => done.includes(id)).marchSpeed + auraPctOf(uid) / 100) * (1 + (activeCompanion(ledger?.companions, Date.now())?.bonus.march ?? 0) / 100);
  };

  /** Helden-Angaben eines Teilnehmers aus dem geprüften Trupp; Namen nur zur Anzeige. */
  const rallyHeroFields = (squad: { ok: boolean } | null, names: unknown) =>
    squad && squad.ok
      ? (() => {
          const s = squad as Extract<ReturnType<typeof evaluateRallySquad>, { ok: true }>;
          return {
            heroIds: s.heroIds,
            heroNames: s.heroIds.map((id, i) => sanitizeText(Array.isArray(names) ? names[i] : '', 28) || id),
            skillPct: s.skillPct,
            leadSkillPct: s.leadSkillPct,
            leadHeroPower: s.leadHeroPower,
            heroBase: s.heroBase,
            auraPct: s.auraPct,
            leadAuraPct: s.leadAuraPct,
            vipPct: s.vipPct,
            lossFactor: s.lossFactor,
            ...(s.companion ? { companion: s.companion } : {}),
          };
        })()
      : {};

  /** Marschschlangen eines Spielers: erlaubte Zahl nach Signalfeuer, belegt durch Jagd/Sammeln und nicht abgeholte Rallyes. */
  const dodoQueues = (uid: string) => {
    const ledger = worldStore.getEconomyLedger(uid);
    const inRallies = [...worldStore.rallies.values()].filter((r) => r.participants.some((p) => p.playerId === uid && !p.claimed && p.reserved)).length;
    return { usedQueues: (ledger ? marchCount(ledger) : 0) + inRallies, maxQueues: getMaxMarchQueuesForBonfire(ledger?.buildings.bonfire?.level ?? 1) + getVipRule(ledger?.vip?.points ?? 0).extraMarchSlot };
  };

  /** Dodo-Rallye auswerten: Schaden je Teilnehmer ins Event, Truppen werden nur verletzt, keine Beute (Belohnung kommt später). */
  function resolveDodoRally(rally: RallyDTO, nowMs: number) {
    const onTime = onTimeParticipants(rally);
    const { battleResult } = evaluateRallyCombat({ ...rally, participants: onTime }, nowMs);
    const outcomes: typeof battleResult.participantOutcomes = {};
    for (const p of onTime) if (battleResult.participantOutcomes[p.playerId]) outcomes[p.playerId] = injuriesOnly(battleResult.participantOutcomes[p.playerId]);
    const resolved: RallyDTO = { ...rally, status: 'resolved', battleResult: { ...battleResult, victory: true, participantOutcomes: outcomes } };
    resolved.battleResult!.ranking = rallyRanking(resolved, battleLookup);
    publishRally(resolved);
    // Schaden zählt nur, wenn die Rallye zum aktuellen Event gehört
    const alliance = worldStore.alliances.get(rally.allianceId);
    if (alliance?.dodo && alliance.dodo.rallies[rally.leaderId] === rally.rallyId) {
      let state = alliance.dodo;
      for (const p of onTime) state = recordDodoDamage(state, p.playerId, p.power);
      alliance.dodo = state;
      publishAllianceUpdate(worldStore.upsertAlliance(alliance));
    }
  }

  /** Dodo-Jagd abrechnen, sobald das Fenster zu ist und alle Rallyes des Events ausgewertet sind: Geschenke, Lager, EP, nächste Dodo-Stufe. */
  function settleDodoEvents(nowMs: number) {
    for (const alliance of [...worldStore.alliances.values()]) {
      const state = alliance.dodo;
      const rallyState = (id: string) => {
        const r = worldStore.rallies.get(id);
        return !r ? ('gone' as const) : r.status === 'resolved' ? ('resolved' as const) : ('open' as const);
      };
      if (!state || !canSettleDodo(state, nowMs, rallyState)) continue;
      const norm = worldStore.upsertAlliance(alliance);
      const warehouse = { ...norm.warehouse };
      const result = settleDodo(state, alliance.nest ?? null, warehouse, norm.warehouseCapacity);
      // Zuerst als abgerechnet markieren, damit nichts doppelt gezahlt wird, auch wenn unten etwas schiefgeht
      alliance.dodo = result.state;
      alliance.warehouse = { ...warehouse };
      for (const [k, n] of Object.entries(result.allianceResources)) alliance.warehouse[k as 'meat'] += n ?? 0;
      if (result.ep > 0) alliance.ep = addAllianceEp(alliance.ep, result.ep);
      worldStore.upsertAlliance(alliance);
      const giftCode = `DODO-${state.lastStartAt.toString(36)}-${alliance.allianceId.slice(-8)}`.toUpperCase();
      let paid = 0;
      if (ECONOMY_AUTHORITY) {
        for (const [uid, reward] of Object.entries(result.players)) {
          const ledger = worldStore.getEconomyLedger(uid);
          if (!ledger) continue;
          const damage = state.damage[uid] ?? 0;
          const gift = {
            code: giftCode,
            title: 'Dodo-Jagd: Belohnung',
            summary: `Stufe ${reward.tier} mit ${damage} Schaden`,
            body: `Deine Allianz hat die Dodo-Jagd beendet. Du hast ${damage} Schaden gemacht und Stufe ${reward.tier} erreicht.`,
            sender: 'Allianz-Chronik',
            rewards: {
              resources: reward.resources,
              sapphires: 0,
              items: Object.entries({ ...reward.items, ...stableSupply(ledger, dodoSupply(reward.tier) as Record<string, number>) }).map(([id, quantity]) => ({ id, label: COMPANION_ITEM_NAMES[id as CompanionItem] ?? (id === 'goldenBones' ? 'Goldene Knochen' : id === 'dodoEssence' ? 'Riesen-Dodo-Runenstein' : 'Helden-XP'), quantity })),
            },
            grantedAt: nowMs,
          };
          const next = structuredClone(ledger);
          next.pendingGifts = trimPendingGifts([...(next.pendingGifts ?? []), gift], nowMs);
          worldStore.setEconomyLedger(uid, next);
          paid++;
        }
      }
      const parts = [`Die Dodo-Jagd ist beendet: ${result.total} Schaden gesamt, ${paid} Belohnungen verteilt.`];
      if (result.allianceReached) parts.push(`Die Allianz bekommt eine Belohnung. Nächste Dodo-Stufe: ${result.state.level}.`);
      else parts.push('Die Mindest-Schadenssumme wurde nicht erreicht.');
      const detail = parts.join(' ');
      const updated =
        worldStore.appendAllianceActivity(alliance.allianceId, {
          category: 'territory',
          actorUid: 'system_alliance',
          actorName: 'Allianz-Chronik',
          title: 'Dodo-Jagd beendet',
          detail,
          createdAt: nowMs,
        }) || alliance;
      appendAllianceSystemNotice(alliance.allianceId, `🦤 ${detail}`, nowMs);
      publishAllianceUpdate(updated);
    }
  }
  setInterval(() => {
    settleDodoEvents(Date.now());
    runDodoPlans(Date.now());
  }, 5000).unref?.();

  const checkRallySquad = (uid: string, troops: unknown, target: RallyTargetDTO, heroIds?: unknown) => {
    if (!ECONOMY_AUTHORITY) return null;
    const ledger = worldStore.getEconomyLedger(uid);
    return ledger
      ? evaluateRallySquad(ledger, troops, troopReservation(uid), target, heroIds)
      : ({ ok: false, code: 'no_ledger', error: 'Wirtschaft noch nicht abgeglichen.' } as const);
  };

  /** Weg eines Mitstreiters zum Starter. Alte Rallyes ohne Sammelpunkt haben keinen. */
  const rallyTravel = (rally: RallyDTO, uid: string): { from?: { tileX: number; tileY: number }; travelMs?: number } => {
    if (!rally.gatherTile) return {};
    const from = villageTile(uid);
    return { from, travelMs: Math.round(bossMarchMs(from, { x: rally.gatherTile.tileX, y: rally.gatherTile.tileY }) / marchSpeedFactor(uid)) };
  };

  /** Ein geprüfter Trupp tritt bei, von Hand oder automatisch: speichern, melden, für das Wochenziel zählen. */
  function addToRally(rally: RallyDTO, uid: string, squad: ReturnType<typeof checkRallySquad>, member: { name?: unknown; troops: RallyTroopsDTO; power: number; heroNames?: unknown; auto?: true }, nowMs: number): RallyDTO {
    const totalTroops = sumRallyTroops(member.troops);
    const participant: RallyParticipantDTO = {
      playerId: uid,
      name: String(worldStore.settlements.get(uid)?.tribeName || member.name || 'Stamm').trim().slice(0, 32) || 'Stamm',
      troops: member.troops,
      totalTroops,
      power: member.power,
      reserved: true,
      ...rallyHeroFields(squad, member.heroNames),
      joinedAt: nowMs,
      claimed: false,
      ...(member.auto ? { auto: true } : {}),
      // Erst zum Starter laufen; wer nach Ablauf der Sammelzeit ankommt, wird heimgeschickt
      ...rallyTravel(rally, uid),
    };
    const updated: RallyDTO = { ...rally, currentTroopCount: rally.currentTroopCount + totalTroops, participants: [...rally.participants, participant] };
    publishRally(updated);
    bumpWeeklyRally(uid, nowMs);
    return updated;
  }

  /** Autobeitritt: Der Server schickt die Trupps aller Mitglieder, die ihn eingeschaltet haben (rallyAuto.ts). */
  function autoJoinRallies(nowMs: number) {
    if (!ECONOMY_AUTHORITY) return;
    let joined = false;
    for (const rally of [...worldStore.rallies.values()]) {
      const kind = rallyAutoKind(rally.target);
      const alliance = worldStore.alliances.get(rally.allianceId);
      if (!kind || !alliance || rally.status !== 'gathering') continue;
      if (kind === 'boss') {
        // Hat eine andere Rallye den Boss schon besiegt, wäre der Weg umsonst
        const boss = bossRallyTarget(worldStore.bossWorld, rally.target);
        if (!boss.ok || boss.spawnVersion !== rally.bossSpawn) continue;
      }
      const candidates = alliance.members.flatMap(({ uid }) => {
        const ledger = worldStore.getEconomyLedger(uid);
        if (!ledger || !rallyAutoOn(ledger.rallyAuto, nowMs) || rally.participants.some((p) => p.playerId === uid)) return [];
        if (kind === 'boss' && alreadyAfterBoss(worldStore.rallies.values(), rally, uid)) return [];
        const queues = dodoQueues(uid);
        if (kind === 'dodo' && !dodoJoinCheck(alliance.dodo, nowMs, queues).ok) return [];
        return [{ uid, ledger, reserved: troopReservation(uid), travelMs: rallyTravel(rally, uid).travelMs ?? 0, autoSquads: countAutoSquads(worldStore.rallies.values(), uid), ...queues }];
      });
      let current = rally;
      for (const { uid, squad } of planAutoJoins(rally, candidates, nowMs)) {
        current = addToRally(current, uid, squad, { troops: squad.troops, power: squad.power, heroNames: squad.heroIds.map((id) => HERO_NAMES[id]), auto: true }, nowMs);
        joined = true;
      }
    }
    if (joined) syncRallyMarches(nowMs);
  }
  setInterval(() => autoJoinRallies(Date.now()), 3000).unref?.();

  app.post('/api/v1/rallies/start', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as Partial<RallyDTO>;
    const alliance = worldStore.getAllianceByUid(identity.uid);
    // Sicherheit (Fund M4): Die Allianz kommt vom Server, nie aus der Anfrage (sonst Rallyes unter fremder Allianz).
    const allianceId = rallyStartAllianceId(alliance?.allianceId);
    if (!allianceId) {
      res.status(403).json({ ok: false, error: 'Du musst Mitglied einer Allianz sein, um eine Rally zu starten.' });
      return;
    }
    if (isSettlementRallyTarget(body.target)) {
      res.status(409).json({ ok: false, error: SETTLEMENT_RALLY_BLOCKED });
      return;
    }
    const firstPart = Array.isArray(body.participants) ? body.participants[0] : null;
    if (!firstPart || !body.target) {
      res.status(400).json({ ok: false, error: 'Unvollständige Rally-Daten.' });
      return;
    }
    const cleanTroops = sanitizeRallyTroops(firstPart.troops);
    const totalTroops = sumRallyTroops(cleanTroops);
    if (totalTroops <= 0) {
      res.status(400).json({ ok: false, error: 'Mindestens 1 Einheit erforderlich.' });
      return;
    }
    const nowMs = Date.now();
    // Stärke, Belohnung, Zeiten und Kapazität legt der Server fest; vom Browser zählt nur, welches Ziel gemeint ist
    updateBossesAndBroadcast(nowMs);
    let target: RallyTargetDTO;
    let bossSpawn: number | undefined;
    if (typeof body.target.targetId === 'string' && body.target.targetId.startsWith('dodo_')) {
      if (!alliance || body.target.targetId !== `dodo_${alliance.allianceId}` || !alliance.nest) {
        res.status(403).json({ ok: false, code: 'no_nest', error: 'Die Dodo-Jagd gehört zu deiner Allianz und ihrem Dodonest.' });
        return;
      }
      const ok = dodoJoinCheck(alliance.dodo, nowMs, dodoQueues(identity.uid), ownDodoRally(worldStore.rallies.values(), identity.uid, nowMs) !== null);
      if (!ok.ok) {
        res.status(409).json({ ok: false, code: ok.code, error: ok.error });
        return;
      }
      target = dodoTarget(alliance.allianceId, alliance.dodo!.level, alliance.nest);
    } else if (isCaveId(body.target.targetId)) {
      settleCavesAndBroadcast(nowMs);
      const goal = caveCheck(caveContext, identity.uid, body.target.targetId, nowMs);
      if (!goal.ok) {
        res.status(409).json({ ok: false, code: goal.code, error: goal.error });
        return;
      }
      target = caveTarget(goal.cave);
    } else if (body.target.targetId === 'volcano' || Object.hasOwn(worldStore.nests, body.target.targetId)) {
      if (!alliance) {
        res.status(403).json({ ok: false, error: 'Du musst Mitglied einer Allianz sein, um eine Rally zu starten.' });
        return;
      }
      const open = volcanoRallyTarget(worldStore.syncVolcanoCycle(nowMs).state);
      const nest = worldStore.nests[body.target.targetId];
      const volcano = open && nest ? nestTarget(nest) : open;
      if (!volcano) {
        res.status(409).json({ ok: false, code: 'volcano_shield', error: 'Der Vulkan-Schild ist aktiv.' });
        return;
      }
      target = volcano;
    } else {
      const boss = bossRallyTarget(worldStore.bossWorld, body.target);
      const spot = boss.ok ? worldStore.bossWorld.bosses[boss.target.targetId] : undefined;
      if (spot && !isOpenAt(spot.xPct, spot.yPct)) {
        res.status(409).json({ ok: false, code: 'locked', error: FOG_ERROR });
        return;
      }
      if (!boss.ok) {
        res.status(409).json({ ok: false, code: boss.code, error: boss.error });
        return;
      }
      target = boss.target;
      bossSpawn = boss.spawnVersion;
    }
    // Größe der Rallye aus Taverne und Forschung des Anführers
    const maxCap = ECONOMY_AUTHORITY ? ledgerRallyCapacity(worldStore.getEconomyLedger(identity.uid)) : DEFAULT_RALLY_MAX_CAPACITY;
    if (totalTroops > maxCap) {
      res.status(400).json({ ok: false, error: 'Truppenanzahl überschreitet Rally-Kapazität.' });
      return;
    }
    const rallyId = newRallyId(worldStore.rallies, nowMs);
    const gatherEndsAt = Math.max(
      nowMs + 15000,
      Math.min(nowMs + 30 * 60 * 1000, Math.floor(Number(body.gatherEndsAt || nowMs + 180000)))
    );
    const squad = checkRallySquad(identity.uid, cleanTroops, target, firstPart.heroIds);
    if (squad && !squad.ok) {
      res.status(409).json({ ok: false, code: squad.code, error: squad.error });
      return;
    }
    // Näher dran = früher da: Marschzeit vom Dorf des Anführers (Serverstand) zum Boss
    const marchMs = Math.round(bossMarchMs(worldStore.settlements.get(identity.uid), target) / marchSpeedFactor(identity.uid));
    if (isCaveId(target.targetId) && gatherEndsAt + marchMs >= worldStore.caves.endsAt) {
      res.status(409).json({ ok: false, code: 'too_late', error: 'Die Rallye käme erst nach dem Kampfende an. Wähle eine kürzere Sammelzeit.' });
      return;
    }
    const leaderParticipant: RallyParticipantDTO = {
      playerId: identity.uid,
      name: String(worldStore.settlements.get(identity.uid)?.tribeName || firstPart.name || body.leaderName || 'Stamm').trim().slice(0, 32) || 'Stamm',
      troops: cleanTroops,
      totalTroops,
      // Stärke aus dem Buch; die Zahl des Browsers zählt nur bei abgeschalteter Server-Wirtschaft
      power: squad ? squad.power : Math.max(1, Math.round(Number(firstPart.power || computeRallyTroopPower(cleanTroops)))),
      joinedAt: nowMs,
      claimed: false,
      reserved: true,
      ...rallyHeroFields(squad, firstPart.heroNames),
    };
    const rally: RallyDTO = {
      rallyId,
      serverId:
        typeof body.serverId === 'string' && /^[a-zA-Z0-9_-]{2,64}$/.test(body.serverId)
          ? body.serverId
          : DEFAULT_ACTIVE_SERVER_ID,
      allianceId,
      leaderId: identity.uid,
      leaderName: leaderParticipant.name,
      target,
      bossSpawn,
      gatherTile: villageTile(identity.uid),
      status: 'gathering',
      createdAt: nowMs,
      gatherEndsAt,
      marchDurationMs: marchMs,
      returnDurationMs: marchMs,
      maxTroopCapacity: maxCap,
      currentTroopCount: totalTroops,
      participants: [leaderParticipant],
      battleResult: null,
    };
    publishRally(rally);
    bumpWeeklyRally(identity.uid, nowMs);
    if (target.type === 'dodo' && alliance?.dodo) {
      alliance.dodo = registerDodoRally(alliance.dodo, identity.uid, rallyId);
      publishAllianceUpdate(worldStore.upsertAlliance(alliance));
    }
    res.json({ ok: true, rally, serverTimeMs: nowMs });
  });

  app.post('/api/v1/rallies/join', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { rallyId?: string; participant?: Partial<RallyParticipantDTO> };
    const rally = typeof body.rallyId === 'string' ? worldStore.rallies.get(body.rallyId) : undefined;
    if (!rally) {
      res.status(404).json({ ok: false, error: 'Rally nicht gefunden.' });
      return;
    }
    const nowMs = Date.now();
    if (isSettlementRallyTarget(rally.target)) {
      res.status(409).json({ ok: false, error: SETTLEMENT_RALLY_BLOCKED });
      return;
    }
    // Sicherheit (Fund M4): Beitreten darf nur, wer zur Allianz der Rally gehört (jedes Ziel, nicht nur Dodo und Vulkan).
    if (!canJoinRally(rally, worldStore.getAllianceByUid(identity.uid)?.allianceId)) {
      res.status(403).json({ ok: false, error: 'Diese Rally gehört zu einer anderen Allianz.' });
      return;
    }
    if (rally.status !== 'gathering' || nowMs >= rally.gatherEndsAt) {
      res.status(409).json({ ok: false, error: 'Die Sammelphase ist bereits beendet.' });
      return;
    }
    if (rally.target.type === 'dodo') {
      const mine = worldStore.getAllianceByUid(identity.uid);
      if (mine?.allianceId !== rally.allianceId) {
        res.status(403).json({ ok: false, error: 'Diese Rally gehört zu einer anderen Allianz.' });
        return;
      }
      const ok = dodoJoinCheck(mine.dodo, nowMs, dodoQueues(identity.uid));
      if (!ok.ok) {
        res.status(409).json({ ok: false, code: ok.code, error: ok.error });
        return;
      }
    }
    if (rally.target.type === 'volcano' && worldStore.getAllianceByUid(identity.uid)?.allianceId !== rally.allianceId) {
      res.status(403).json({ ok: false, error: 'Diese Rally gehört zu einer anderen Allianz.' });
      return;
    }
    if (isCaveId(rally.target.targetId)) {
      settleCavesAndBroadcast(nowMs);
      const goal = caveCheck(caveContext, identity.uid, rally.target.targetId, nowMs);
      if (!goal.ok) {
        res.status(409).json({ ok: false, code: goal.code, error: goal.error });
        return;
      }
    }
    if (rally.participants.some((p) => p.playerId === identity.uid)) {
      const kicked = rally.participants.some((p) => p.playerId === identity.uid && p.kickedAt !== undefined);
      res.status(409).json({ ok: false, error: kicked ? 'Du wurdest aus dieser Rallye entfernt.' : 'Du bist dieser Rally bereits beigetreten.' });
      return;
    }
    const cleanTroops = sanitizeRallyTroops(body.participant?.troops);
    const joinCount = sumRallyTroops(cleanTroops);
    if (joinCount <= 0) {
      res.status(400).json({ ok: false, error: 'Mindestens 1 Einheit erforderlich.' });
      return;
    }
    if (rally.currentTroopCount + joinCount > rally.maxTroopCapacity) {
      res.status(409).json({ ok: false, error: 'Maximale Rally-Kapazität überschritten.' });
      return;
    }
    const squad = checkRallySquad(identity.uid, cleanTroops, rally.target, body.participant?.heroIds);
    if (squad && !squad.ok) {
      res.status(409).json({ ok: false, code: squad.code, error: squad.error });
      return;
    }
    const updated = addToRally(rally, identity.uid, squad, {
      name: body.participant?.name,
      troops: cleanTroops,
      power: squad ? squad.power : Math.max(1, Math.round(Number(body.participant?.power || computeRallyTroopPower(cleanTroops)))),
      heroNames: body.participant?.heroNames,
    }, nowMs);
    syncRallyMarches(nowMs);
    res.json({ ok: true, rally: updated, serverTimeMs: nowMs });
  });

  // Aus einer sammelnden Rallye entfernen: Starter, R4 und R5. Der Trupp läuft ohne Verluste heim.
  app.post('/api/v1/rallies/kick', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { rallyId?: unknown; uid?: unknown };
    const rally = typeof body.rallyId === 'string' ? worldStore.rallies.get(body.rallyId) : undefined;
    const alliance = worldStore.getAllianceByUid(identity.uid);
    const actor = alliance?.members.find((m) => m.uid === identity.uid);
    if (!rally || !actor || !canJoinRally(rally, alliance?.allianceId)) {
      res.status(404).json({ ok: false, error: 'Rally nicht gefunden.' });
      return;
    }
    const nowMs = Date.now();
    if (typeof body.uid !== 'string' || !canKickFromRally(rally, identity.uid, actor.rank, body.uid, nowMs)) {
      res.status(403).json({ ok: false, error: 'Du kannst dieses Mitglied nicht aus der Rallye entfernen.' });
      return;
    }
    const updated = kickFromRally(rally, body.uid, nowMs);
    publishRally(updated);
    syncRallyMarches(nowMs);
    mailboxes.deliver(body.uid, rallyKickMail(updated, actor.tribeName, nowMs));
    res.json({ ok: true, rally: updated, serverTimeMs: nowMs });
  });

  app.post('/api/v1/rallies/resolve', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { rallyId?: string };
    const rally = typeof body.rallyId === 'string' ? worldStore.rallies.get(body.rallyId) : undefined;
    if (!rally) {
      res.status(404).json({ ok: false, error: 'Rally nicht gefunden.' });
      return;
    }
    if (!canSeeRally(rally, identity.uid, worldStore.getAllianceByUid(identity.uid)?.allianceId)) {
      res.status(403).json({ ok: false, error: 'Diese Rally gehört zu einer anderen Allianz.' });
      return;
    }
    const nowMs = Date.now();
    if (!isRallyDueForResolution(rally, nowMs)) {
      res.json({ ok: true, rally, alreadyHandled: true, serverTimeMs: nowMs });
      return;
    }
    let resolved = rally;
    if (rally.bossSpawn !== undefined || rally.target.type === 'volcano' || rally.target.type === 'dodo') {
      if (isCaveId(rally.target.targetId)) settleCavesAndBroadcast(nowMs);
      else updateBossesAndBroadcast(nowMs);
      resolved = worldStore.rallies.get(rally.rallyId) ?? rally;
    } else {
      resolved = resolveRally(rally, nowMs);
    }
    res.json({ ok: true, rally: resolved, serverTimeMs: nowMs });
  });

  app.post('/api/v1/rallies/claim', async (req, res) => {
    const identity = await verifyBearerHeader(req.headers.authorization);
    if (!identity) {
      res.status(401).json({ ok: false, error: 'Sitzungstoken erforderlich.' });
      return;
    }
    const body = (req.body || {}) as { rallyId?: string };
    const rally = typeof body.rallyId === 'string' ? worldStore.rallies.get(body.rallyId) : undefined;
    if (!rally) {
      res.status(404).json({ ok: false, error: 'Rally nicht gefunden.' });
      return;
    }
    if (!canSeeRally(rally, identity.uid, worldStore.getAllianceByUid(identity.uid)?.allianceId)) {
      res.status(403).json({ ok: false, error: 'Diese Rally gehört zu einer anderen Allianz.' });
      return;
    }
    const nowMs = Date.now();
    if (!canPlayerClaimRally(rally, identity.uid, nowMs)) {
      res.json({ ok: true, rally, alreadyHandled: true, serverTimeMs: nowMs });
      return;
    }
    const mine = rally.participants.find((p) => p.playerId === identity.uid)!;
    const outcome = returnOutcome(rally, mine);
    // Normalfall: Der Server bucht und schreibt den Bericht, derselbe Weg wie beim Zeitgeber
    if (ECONOMY_AUTHORITY && mine.reserved) {
      res.json({ ok: true, rally: settleRallyReturns(rally, nowMs), outcome: { ...outcome, serverBooked: true, reported: true }, serverTimeMs: nowMs });
      return;
    }
    // Notschalter oder ganz alte Rallye (Soldaten schon abgezogen): Der Browser rechnet ab
    const updated: RallyDTO = { ...rally, participants: rally.participants.map((p) => (p === mine ? { ...p, claimed: true } : p)) };
    publishRally(updated);
    res.json({ ok: true, rally: updated, outcome, serverTimeMs: nowMs });
  });

  // Strukturierte JSON-404-Antwort für unbekannte API-Routen (verhindert HTML-Fallback auf /api/*)
  app.use('/api', (req, res) => {
    res.status(404).json({
      ok: false,
      error: `API-Endpunkt nicht gefunden (${req.method} ${req.originalUrl}).`,
    });
  });

  // Spieler-Wiki: vor dem Spiel einhängen, das alle übrigen Adressen beantwortet
  mountWiki(app, WORLD.basePath);

  // ==================== FRONTEND AUSLIEFERUNG (VITE DEV ODER PROD DIST) ====================
  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });

    // Im Preview-Modus (HMR deaktiviert) verhindert dieser leichtgewichtige @vite/client-Stub
    // fehlerhafte WebSocket-Verbindungsversuche zu Port 24678, während CSS-Imports weiter funktionieren.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {}
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    // Die Startseite bekommt Welt-Kennung und Pfad eingetragen (Mehrere Welten), deshalb nicht von static ausliefern
    const assetVersions = readAssetVersions(distDir);
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, file) => {
          const cache = assetCacheControl(path.relative(distDir, file).replaceAll('\\', '/'), (res as express.Response).req.query.v, assetVersions);
          if (cache) res.setHeader('Cache-Control', cache);
        },
      })
    );
    const indexHtml = injectWorldIntoHtml(fs.readFileSync(path.join(distDir, 'index.html'), 'utf8'), WORLD);
    app.get('*', (_req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(indexHtml);
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Dinosaur Survival Server] Läuft auf http://0.0.0.0:${PORT} (API v1 + WebSocket /ws + Persistent Store)`
    );
  });

  // Interne Schnittstelle für den Discord-Bot: nur mit ADMIN_API_TOKEN, nur auf 127.0.0.1 (nicht aus dem Internet erreichbar)
  const adminToken = process.env.ADMIN_API_TOKEN ?? '';
  if (adminToken) {
    try {
      const adminPort = Number(process.env.ADMIN_API_PORT || 3001);
      const adminServer = http.createServer(createAdminApp({ token: adminToken, registry: giftRegistry, worldStore }));
      adminServer.on('error', (err) => console.error('[AdminAPI] Fehler:', (err as Error).message));
      adminServer.listen(adminPort, '127.0.0.1', () => {
        console.log(`[AdminAPI] Läuft intern auf http://127.0.0.1:${adminPort} (nur für den Bot)`);
      });
    } catch (err) {
      console.error('[AdminAPI] Nicht gestartet:', (err as Error).message);
    }
  } else {
    console.log('[AdminAPI] Aus (ADMIN_API_TOKEN nicht gesetzt).');
  }

  // Lesezugang für die Verwaltungs-Webseite (panel/): eigener Port, eigener Schlüssel, nur auf 127.0.0.1
  try {
    const panelToken = panelApiToken(process.env, isProd, path.join(WORLD.dataDir, '.panel-key'));
    if (!panelToken) {
      console.log('[PanelAPI] Off (PANEL_API_TOKEN is not set).');
    } else {
      const socketsOf = (account: string) =>
        [...wss.clients].filter((c) => c.readyState === WebSocket.OPEN && accountUidOf(socketUidMap.get(c) ?? '') === account);
      const version = loadPatchNotes('patchnotes').at(-1)?.version ?? '';
      const panelServer = http.createServer(createPanelApi(panelToken, {
        world: { id: WORLD.id, name: WORLD.name },
        dataDir: WORLD.dataDir,
        online: () => [...wss.clients].filter((c) => c.readyState === WebSocket.OPEN).length,
        villages: () => worldStore.settlements.size,
        alliances: () => worldStore.alliances.size,
        lastSeen: () => Array.from(worldStore.playerSaves.values(), (s) => s.updatedAt),
        phase: currentPhase,
        startedAt: () => worldStore.bossWorld.startedAt,
        events: (nowMs) =>
          buildCalendar({
            nowMs,
            volcano: worldStore.volcanoState,
            nextBossUnlockAt: bossPayload(nowMs).nextUnlockAt,
            nextMarketResetAt: null,
            fireRain: worldStore.fireRainWindow(nowMs),
            caves: worldStore.cavesDTO(nowMs),
            worldBoss: worldBoss.window(nowMs),
            dodo: null,
          }).map((e) => ({ id: e.id, title: e.title, live: e.status === 'live', at: e.at })),
        version: () => version,
        eventPlans: (nowMs) => EVENT_KINDS.map((k) => describeEvent(worldStore.eventPlan, k, worldStore.eventClock(), nowMs, worldStore.eventState(k))),
        resetWorld: (nowMs) => {
          resetWholeWorld({ dataDir: WORLD.dataDir, snapshot: worldStore.snapshotText(), writeFresh: () => worldStore.writeFreshWorld(nowMs), nowMs });
          worldClosing = true;
          mailboxes.closed = true;
        },
        restoreWorld: (name, nowMs) => {
          restoreWholeWorld({ dataDir: WORLD.dataDir, name, snapshot: worldStore.snapshotText(), writeRestored: (raw) => worldStore.writeRestoredWorld(raw), nowMs });
          worldClosing = true;
          mailboxes.closed = true;
        },
        restart: () => {
          console.log('[PanelAPI] The world was replaced. Stopping now, the next start loads it.');
          process.exit(0);
        },
        changeEvent: (kind, body, nowMs) => {
          // Fällige Ankünfte zuerst abwickeln, damit ein vorzeitiges Ende niemandem etwas wegnimmt
          const settle = () => {
            settleDinosAndBroadcast(nowMs);
            settleCavesAndBroadcast(nowMs);
            syncVolcanoAndBroadcast(nowMs);
            if (ECONOMY_AUTHORITY) settleWorldBoss(nowMs);
          };
          settle();
          const result = worldStore.changeEvent(kind, body, nowMs);
          if (!result.ok) return result;
          settle();
          const rain = fireRainPayload(nowMs);
          if (rain) broadcast({ type: 'world:fire_rain', payload: rain });
          const caves = worldStore.cavesDTO(nowMs);
          if (caves) broadcast({ type: 'world:caves', payload: caves });
          broadcast({ type: 'world:planned_events', payload: plannedForCalendar(worldStore.eventPlan, worldStore.eventClock(), nowMs) });
          return result;
        },
        playerName: (uid) => worldStore.settlements.get(uid)?.tribeName,
      }, {
        saves: () => worldStore.playerSaves.values(),
        settlement: (uid) => worldStore.settlements.get(uid),
        allianceTag: (uid) => worldStore.getAllianceByUid(uid)?.tag,
        isOnline: (account) => socketsOf(account).length > 0,
        moderation,
        disconnect: (account) => socketsOf(account).forEach((c) => c.close(4003, BANNED_CODE)),
        ledger: (uid) => worldStore.getEconomyLedger(uid),
        putLedger: (uid, ledger) => worldStore.setEconomyLedger(uid, ledger),
        mail: (uid, mail) => {
          mailboxes.deliverOnce(uid, mail);
          sendToUid(uid, { type: 'mailbox:new', payload: {} });
        },
        resetBackup: (label, nowMs) => writeResetBackup(WORLD.dataDir, label, worldStore.snapshotText(), nowMs),
        resetVillage: (uid, nowMs) => {
          const alliance = worldStore.getAllianceByUid(uid);
          if (alliance && !leaveAlliance(alliance, uid, nowMs)) {
            const rest = worldStore.alliances.get(alliance.allianceId);
            if (rest?.constructionReturns) worldStore.upsertAlliance({ ...rest, constructionReturns: rest.constructionReturns.filter((r) => r.uid !== uid) });
          }
          const r = worldStore.resetVillage(uid, nowMs);
          worldStore.flushSync();
          for (const nodeId of r.releasedNodeIds) broadcast({ type: 'world:node_occupant', payload: { nodeId, occupant: null } });
          for (const trade of r.cancelledTrades) broadcast({ type: 'world:trade', payload: trade });
          for (const id of r.changedRallies) publishRally(worldStore.rallies.get(id)!);
          if (r.volcanoChanged) worldStore.enrichVolcanoState(worldStore.volcanoState);
          broadcast({ type: 'world:volcano', payload: worldStore.volcanoState });
          broadcast({ type: 'world:nests', payload: Object.values(worldStore.nests) });
          const caves = worldStore.cavesDTO(nowMs);
          if (caves) broadcast({ type: 'world:caves', payload: caves });
          broadcast({ type: 'world:settlement_removed', payload: { uid } });
          for (const c of socketsOf(accountUidOf(uid))) c.close(4003, RESET_CODE);
        },
        codes: giftRegistry,
        announce: (text, nowMs) => publishServerEvent(text, 'announcement', nowMs),
      }));
      const panelPort = Number(process.env.PANEL_API_PORT || PANEL_API_DEFAULT_PORT);
      panelServer.on('error', (err) => console.error('[PanelAPI] Error:', (err as Error).message));
      panelServer.listen(panelPort, '127.0.0.1', () => console.log(`[PanelAPI] Listening on http://127.0.0.1:${panelPort}`));
    }
  } catch (err) {
    console.error('[PanelAPI] Not started:', (err as Error).message);
  }
}

startServer().catch((err) => {
  console.error('[Server Start Error]', err);
  process.exit(1);
});
