/**
 * Server-Befehle für die Siedlungswirtschaft (M3a, Etappe 1: nur Server, noch nicht vom Browser benutzt).
 * Reine Logik ohne Speicher und Netzwerk, damit sie einfach testbar ist.
 *
 * Der Browser schickt nur eine Absicht ("Gebäude X ausbauen"). Der Server prüft mit seinen eigenen Daten:
 * Gebäudestufen, Voraussetzungen, Bauschleifen, Kosten und Bauzeit. Fertige Ausbauten schließt der Server
 * nach Serverzeit ab, auch wenn der Spieler offline war.
 */
import { RENAME_SAPPHIRES } from '../shared/renameRules.ts';
import { researchBonus } from '../shared/researchTree.ts';
import { SHIELD_ITEMS, SHIELD_WARNING, dropShieldForAttack, shieldRemainingMs } from '../shared/shieldRules.ts';
import { ASH_ITEM, grantExpeditionAsh } from '../shared/volcanicAsh.ts';
import { computeSpeedupExcessRefund } from '../shared/speedupRefund.ts';
import { planSpeedups } from '../shared/speedupPlan.ts';
import type {
  BuildJobDTO,
  BuildRewardDTO,
  BuildStateDTO,
  CompletedBuildDTO,
  EconomyCommandRequest,
  EconomyCommandResponse,
  EconomyLedgerDTO,
  ResearchJobDTO,
  ResearchStateDTO,
  SummonResultDTO,
  ResourceKey,
  TroopJobDTO,
  HealJobDTO,
} from '../shared/apiTypes.ts';
import {
  BUILDING_RULES,
  FREE_FINISH_SEC,
  SECOND_BUILD_QUEUE_DURATION_MS,
  SECOND_BUILD_QUEUE_SAPPHIRE_COST,
  calcBuildingCost,
  calcBuildingDuration,
} from '../shared/buildingRules.ts';
import { evaluateBuildingRequirements } from '../shared/buildingRequirements.ts';
import {
  DAILY_LOGIN_REWARD_RULES,
  VIP_SAPPHIRE_PACKAGES,
  VIP_TOKEN_POINTS,
  dayKeyUtc,
  getVipRule,
  vipDailyPoints,
  vipFillCost,
  vipPointsNeededForNext,
} from '../shared/vipRules.ts';
import {
  RESEARCH_COMPLETION_REWARD,
  RESEARCH_RULES,
  calcResearchDuration,
  checkResearchRequirements,
} from '../shared/researchRules.ts';
import {
  TROOP_TYPES,
  getMaxUnlockedTroopTier, TROOP_TIER_LEVELS,
  getTroopMaxBatchSize,
  getTroopTrainingCost,
  getTroopTrainingDurationSec,
  getTroopUpgradeBatchLimit,
  getTroopUpgradeCost,
  getTroopUpgradeDurationSec,
  isTroopType,
} from '../shared/troopRules.ts';
import { awayTotal, completeHeal, completeTroopJobs, sanitizeTroopState, takeFromAway } from './economyTroops.ts';
import { GIFT_CODE_CATALOG, normalizeGiftCode, type GiftCodeDefinition } from '../shared/giftCodeStore.ts';
import { OFFER_PACKAGES } from '../shared/offersCatalog.ts';
import { RECALL_HORN, RECALL_SAPPHIRES } from '../shared/marchRecall.ts';
import { boostDelve, boostGather, boostHunt, MARCH_BOOSTS } from './marchBoost.ts';
import { EXPEDITION_RULES, MAX_HERO_MARCH_BONUS, MAX_VOLCANO_MARCH_BONUS, calcExpeditionDuration, getMaxExpeditions, EXPEDITION_RECOVERY_MS } from '../shared/expeditionRules.ts';
import { calcExplorationIdle, getExplorationStage, EXPLORATION_MAX_STAGE } from '../shared/explorationConfig.ts';
import { resolveExplorationBattle } from '../shared/gameEngine.ts';
import { FREE_BONE_COOLDOWN_MS, MAX_SUMMON_COUNT, rollSummon, takeFreeBone } from '../shared/heroCaveRules.ts';
import { sanitizeExplorationState } from './economyExploration.ts';
import { applySummonHit, isEquippedAnywhere } from './economyHeroes.ts';
import { buildExplorationSquad } from './economyCombat.ts';
import { collectHunt, marketLevel, recallHunt, sanitizeWorld, startHunt, tickWorld } from './economyHunt.ts';
import { awayHeroes, collectGather, freeTroops, startGather, type Reservation } from './economyGather.ts';
import { startFireChunk, type FireRainState } from './fireRain.ts';
import { collectDelve, startDelve, type CaveAccess } from './economyCaves.ts';
import { isFireChunkId } from '../shared/fireRain.ts';
import { recallGather } from './nodeArrivals.ts';
import type { NodeWorld } from './nodeWorld.ts';
import { releaseDino, type DinoWorld } from './dinoWorld.ts';
import { claimMarketStamina } from '../shared/huntRules.ts';
import { heroRoleLabel } from '../shared/combatPower.ts';
import { HERO_ROLE, heroResearchBonus } from '../shared/heroRules.ts';
import { GEAR_MAX_MASTERY, GEAR_MAX_PLUS, AMETHYST_LARGE_XP, AMETHYST_SMALL_XP, MAX_FODDER_PER_ACTION, gearFodderXp, gearMasteryDodoRequired, gearReforgeRefund, simulateEnhance, GEAR_SLOT_KEYS, isGearSlot, GEAR_CHEST_UNLOCK_BONFIRE_LEVEL, MAX_CHESTS_PER_OPEN, MAX_GEAR_ITEMS, gearDismantleXp, rollGearItem, type GearItemDTO } from '../shared/gearRules.ts';
import { MAX_HERO_LEVEL, MAX_HERO_STARS, MAX_SKILL_LEVEL, applyAscend, generalShardItem, heroLevelCost, heroMaxSkillLevel, heroRequiredShards, planAscend, skillUpgradeCost, HERO_ROSTER, createInitialHeroState, isPaidOnlyHero } from '../shared/heroRules.ts';
import { completeExpeditions, sanitizeExpeditionState, scoutsOut } from './economyExpeditions.ts';
import { RALLY_AUTO_MS, sanitizeRallyAuto } from '../shared/rallyAuto.ts';
import { WEEKLY_SUPPLY, activeCompanion, companionAttackPct } from '../shared/companionRules.ts';
import { addItems, runCompanionCommand, stableSupply } from './economyCompanions.ts';
import { sanitizeAllianceBonus, type AllianceEconomyBonus } from '../shared/allianceEconomy.ts';
import { calcHealing, graveyardRevivePerTotem } from '../shared/healRules.ts';
import { NEW_SPEEDUP_ITEM_DEFS } from '../shared/giftCodeStore.ts';
import { runTraderCommand } from './economyTrader.ts';
import { runShopCommand } from './economyShop.ts';
import { rouletteView, runRouletteCommand } from './economyRoulette.ts';
import { addRouletteGift, isRouletteGift } from '../shared/rouletteRules.ts';
import { RALLY_BOOSTS } from '../shared/rallyJoin.ts';
import { addPlayDrop, expeditionDrop } from '../shared/playDrops.ts';
import { weekIndex, weeklyBump, weeklyClaim, weeklyReward } from '../shared/weeklyRules.ts';
import { hourlyProduction, projectEconomy, type ShadowInputs, type ShadowState } from './economyShadow.ts';

const RESOURCE_KEYS: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];
/** Wie viel Rundungsspielraum beim Bezahlen erlaubt ist (Browser und Server rechnen minimal verschieden). */
export const COST_TOLERANCE = 1;

/** Beschleuniger-Gegenstände: Sekunden und Ziel (gleiche Werte wie das Inventar im Browser). */
/** Materialkisten (M3b): Ressource und Menge pro Kiste. Muss mit INVENTORY_ITEMS in gameRuntime.js übereinstimmen. */
export const CRATE_DEFS: Record<string, { resource: 'meat' | 'wood' | 'stone' | 'fur'; amount: number }> = {
  crateMeat: { resource: 'meat', amount: 120 },
  crateWood: { resource: 'wood', amount: 120 },
  crateStone: { resource: 'stone', amount: 100 },
  crateFur: { resource: 'fur', amount: 90 },
};

export const SPEEDUP_ITEMS: Record<string, { seconds: number; target: string }> = {
  speedup5m: { seconds: 300, target: 'general' },
  speedup15m: { seconds: 900, target: 'general' },
  ...Object.fromEntries(
    NEW_SPEEDUP_ITEM_DEFS.map((d) => [d.id, { seconds: Number(d.seconds) || 0, target: String(d.speedupTarget || 'general') }])
  ),
};
/** 1 Saphir pro angefangene 30 Sekunden Restzeit (wie getSapphireInstantCost im Browser). */
export const SAPPHIRE_SECONDS_PER_UNIT = 30;

export interface CommandContext {
  /** Allianz-Boni auf Ausbildung und Heilung. Wird vom Server aus der Allianz bestimmt, nie vom Browser. */
  allianceBonus?: AllianceEconomyBonus;
  /** Nur shield_spy: Schild des ausgespähten Ziels. */
  targetShieldUntil?: number;
  /** Beschleunigung der Bauzeit durch VIP in Prozent (vorläufig vom Browser gemeldet, wird mit M3c Serverwert). */
  vipBuildSpeedPct?: number;
  /** Zeit in Sekunden, unter der ein Ausbau kostenlos sofort fertig wird (Standard 30, VIP mehr). */
  freeFinishSec?: number;
  /** Helden-Bonus auf die Forschungsgeschwindigkeit als Anteil (0.1 = 10 %), vorläufig vom Browser gemeldet und auf 0.5 begrenzt. */
  heroResearchPct?: number;
  /** Test-Codes (z. B. ADMINTEST2026) nur in Entwicklung oder auf ausdrücklichen Wunsch. Wird vom Server gesetzt, nie vom Browser. */
  allowAdminGiftCodes?: boolean;
  /** Zusätzliche, zur Laufzeit angelegte Geschenkcodes (vom Server gesetzt, nie vom Browser). */
  lookupGiftCode?: (code: string) => GiftCodeDefinition | undefined;
  /** Helden- und Vulkan-Bonus auf das Marschtempo als Anteil (vorläufig vom Browser gemeldet, serverseitig begrenzt). */
  /** Tempo-Item auf den Weg zum Rallye-Starter (liegt nicht im Wirtschaftsbuch). */
  boostJoin?: (marchId: string, pct: number) => boolean;
  /** Tempo-Item auf einen eigenen Angriff (liegt nicht im Wirtschaftsbuch). */
  boostAttack?: (attackId: string, pct: number) => boolean;
  /** Angriff auf dem Hinweg umdrehen lassen; false, wenn er nicht (mehr) unterwegs ist. */
  recallAttack?: (attackId: string) => boolean;
  /** Rallye-Tempo auf den gemeinsamen Marsch. Liefert den Ablehnungsgrund oder null, wenn er jetzt kürzer ist. */
  boostRally?: (rallyId: string, pct: number) => { code: string; error: string } | null;
  /** Testbetrieb: Shop-Angebote ohne Bezahlung. */
  allowTestShop?: boolean;
  heroMarchPct?: number;
  volcanoMarchPct?: number;
  /** Vorteil im Umkreis eines Obsidianvulkans in Prozent; wird vom Server gesetzt, nie vom Browser. */
  auraPct?: number;
  /** Besatzung im Vulkan; wird vom Server gesetzt, nie vom Browser. */
  reserved?: Reservation;
  /** Glutbrocken der gemeinsamen Welt; wird vom Server gesetzt, nie vom Browser. */
  fireRain?: FireRainState;
  /** Nur delve_start: Darf der Spieler in die Kammern dieser Dino-Höhle? Wird vom Server gesetzt, nie vom Browser. */
  cave?: CaveAccess;
}

export const MAX_HERO_RESEARCH_BONUS = 0.5;

export function emptyResearchState(): ResearchStateDTO {
  return { active: null, completed: [] };
}

/** Liest den Forschungsstand defensiv ein. */
export function sanitizeResearchState(raw: unknown): ResearchStateDTO {
  if (!raw || typeof raw !== 'object') return emptyResearchState();
  const r = raw as Record<string, unknown>;
  const completed = Array.isArray(r.completed)
    ? [...new Set(r.completed.filter((id): id is string => typeof id === 'string' && id in RESEARCH_RULES))]
    : [];
  let active: ResearchJobDTO | null = null;
  if (r.active && typeof r.active === 'object') {
    const a = r.active as Record<string, unknown>;
    const startedAt = Number(a.startedAt);
    const endsAt = Number(a.endsAt);
    if (typeof a.techId === 'string' && a.techId in RESEARCH_RULES && !completed.includes(a.techId) && Number.isFinite(startedAt) && Number.isFinite(endsAt)) {
      active = { techId: a.techId, startedAt, endsAt };
    }
  }
  return { active, completed };
}

function researchSpeedPct(ledger: EconomyLedgerDTO): number {
  return ledger.vip ? getVipRule(ledger.vip.points).researchSpeedPct : 0;
}

export function emptyBuildState(): BuildStateDTO {
  return { slot1: null, slot2: null, secondQueueUntil: 0, secondQueuePermanent: false };
}

function sanitizeJob(raw: unknown): BuildJobDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const buildingId = typeof r.buildingId === 'string' ? r.buildingId : '';
  const targetLevel = Math.floor(Number(r.targetLevel));
  const startedAt = Number(r.startedAt);
  const endsAt = Number(r.endsAt);
  if (!(buildingId in BUILDING_RULES)) return null;
  if (!Number.isFinite(targetLevel) || targetLevel < 1 || targetLevel > 100) return null;
  // endsAt darf vor startedAt liegen (Beschleuniger schieben das Ende nach vorn); der Ausbau gilt dann als fällig.
  if (!Number.isFinite(startedAt) || !Number.isFinite(endsAt)) return null;
  return { buildingId, targetLevel, startedAt, endsAt };
}

/** Liest Bauschleifen defensiv ein (aus der Weltdatei oder vom Browser bei der Übernahme). */
export function sanitizeBuildState(raw: unknown): BuildStateDTO {
  if (!raw || typeof raw !== 'object') return emptyBuildState();
  const r = raw as Record<string, unknown>;
  const slot1 = sanitizeJob(r.slot1);
  let slot2 = sanitizeJob(r.slot2);
  if (slot1 && slot2 && slot1.buildingId === slot2.buildingId) slot2 = null;
  const until = Number(r.secondQueueUntil);
  return {
    slot1,
    slot2,
    secondQueueUntil: Number.isFinite(until) && until > 0 ? until : 0,
    secondQueuePermanent: r.secondQueuePermanent === true,
  };
}

/** Belohnung beim Fertigstellen (gleiche Werte wie completeActiveBuild im Browser). */
export function getBuildCompletionRewards(buildingId: string): BuildRewardDTO {
  const items: Record<string, number> = { bones: 1 };
  if (buildingId === 'bonfire') {
    items.goldenBones = 1;
    items.speedup5m = 1;
  }
  return { sapphires: buildingId === 'bonfire' ? 10 : 5, items };
}

export function isSecondQueueActive(build: BuildStateDTO, nowMs: number): boolean {
  return build.secondQueuePermanent || build.secondQueueUntil > nowMs;
}

function toShadowState(ledger: EconomyLedgerDTO): ShadowState {
  return {
    resources: { ...ledger.resources },
    ember: ledger.ember,
    morale: ledger.morale,
    pop: { ...ledger.pop },
    buildings: structuredClone(ledger.buildings),
  };
}

/** Rechnet Produktion von `fromMs` bis `toMs` in das Buch (verändert `ledger`). */
function project(ledger: EconomyLedgerDTO, uid: string, fromMs: number, toMs: number): void {
  if (toMs <= fromMs) return;
  const p = projectEconomy(toShadowState(ledger), ledger.inputs as ShadowInputs, uid, fromMs, toMs);
  ledger.resources = { ...p.state.resources };
  ledger.ember = p.state.ember;
  ledger.morale = p.state.morale;
  ledger.pop = { ...p.state.pop };
}

export interface AdvanceResult {
  ledger: EconomyLedgerDTO;
  completed: CompletedBuildDTO[];
}

/**
 * Bringt das Buch auf `nowMs`: rechnet die Produktion nach und schließt alle fälligen Ausbauten zum
 * jeweiligen Endzeitpunkt ab (die höhere Stufe wirkt ab dann auf die Produktion). Verändert die Eingabe nicht.
 */
export function advanceLedger(prev: EconomyLedgerDTO, uid: string, nowMs: number, keepDone = false): AdvanceResult {
  const ledger = structuredClone(prev);
  ledger.build = sanitizeBuildState(ledger.build);
  const build = ledger.build;
  const completed: CompletedBuildDTO[] = [];
  let t = ledger.atMs;
  if (ledger.research) {
    ledger.research = sanitizeResearchState(ledger.research);
    ledger.research.justCompleted = keepDone ? (prev.research?.justCompleted ?? []).slice() : [];
  }

  for (let guard = 0; guard < 8; guard++) {
    const due = ([
      [1, build.slot1],
      [2, build.slot2],
    ] as const)
      .filter(([, job]) => job && job.endsAt <= nowMs)
      .sort((a, b) => a[1]!.endsAt - b[1]!.endsAt)[0];
    const rJob = ledger.research?.active;
    if (rJob && rJob.endsAt <= nowMs && (!due || rJob.endsAt <= due[1]!.endsAt)) {
      // Forschung fertig: ab jetzt wirkt sie auf die Produktion
      const at = Math.max(t, rJob.endsAt);
      project(ledger, uid, t, at);
      t = Math.max(t, at);
      const research = ledger.research!;
      if (!research.completed.includes(rJob.techId)) research.completed.push(rJob.techId);
      research.active = null;
      ledger.inputs = { ...ledger.inputs, completedTechs: [...research.completed] };
      const rewards = { sapphires: RESEARCH_COMPLETION_REWARD.sapphires, items: { ...RESEARCH_COMPLETION_REWARD.items } };
      if (typeof ledger.sapphires === 'number') ledger.sapphires += rewards.sapphires;
      if (ledger.inventory) {
        for (const [itemId, qty] of Object.entries(rewards.items)) {
          ledger.inventory[itemId] = (ledger.inventory[itemId] || 0) + qty;
        }
      }
      (research.justCompleted ||= []).push({ techId: rJob.techId, rewards });
      continue;
    }
    if (!due) break;
    const [slot, job] = due;
    const at = Math.max(t, job!.endsAt);
    project(ledger, uid, t, at);
    t = Math.max(t, at);

    const b = ledger.buildings[job!.buildingId] || { level: 0, workers: 0 };
    ledger.buildings[job!.buildingId] = { ...b, level: Math.max(b.level, job!.targetLevel) };
    const rewards = getBuildCompletionRewards(job!.buildingId);
    if (typeof ledger.sapphires === 'number') ledger.sapphires += rewards.sapphires;
    if (ledger.inventory) {
      for (const [itemId, qty] of Object.entries(rewards.items)) {
        ledger.inventory[itemId] = (ledger.inventory[itemId] || 0) + qty;
      }
    }
    completed.push({ slot, buildingId: job!.buildingId, level: job!.targetLevel, rewards });
    if (slot === 1) build.slot1 = null;
    else build.slot2 = null;
  }

  project(ledger, uid, t, nowMs);
  ledger.atMs = Math.max(ledger.atMs, nowMs);
  if (ledger.troops) {
    const kept = keepDone ? (prev.troops?.justCompleted ?? []).slice() : [];
    ledger.troops = sanitizeTroopState(ledger.troops);
    ledger.troops.justCompleted = [...kept, ...completeTroopJobs(ledger.troops, nowMs)];
    const keptHeal = keepDone ? (prev.troops?.justHealed ?? []).slice() : [];
    const healed = completeHeal(ledger.troops, nowMs);
    ledger.troops.justHealed = healed ? [...keptHeal, healed] : keptHeal;
  }
  if (ledger.world) {
    ledger.world = sanitizeWorld(ledger.world, nowMs);
    tickWorld(ledger, nowMs);
  }
  if (ledger.expeditions) {
    ledger.expeditions = sanitizeExpeditionState(ledger.expeditions);
    completeExpeditions(ledger.expeditions, nowMs, ledger.inputs.completedTechs.includes('nets'), Math.random,
      researchBonus((id) => ledger.inputs.completedTechs.includes(id)).expeditionLoot);
  }
  return { ledger, completed };
}

export interface CommandResult {
  /** Neues Buch (auch bei Ablehnung, weil dabei Ausbauten fertig geworden sein können). */
  ledger: EconomyLedgerDTO;
  response: EconomyCommandResponse;
}

const reject = (
  ledger: EconomyLedgerDTO,
  completed: CompletedBuildDTO[],
  nowMs: number,
  code: string,
  error: string
): CommandResult => ({ ledger, response: { ...snapshot(ledger, completed, nowMs), ok: false, code, error } });

function snapshot(ledger: EconomyLedgerDTO, completed: CompletedBuildDTO[], nowMs: number): EconomyCommandResponse {
  return {
    ok: true,
    serverTimeMs: nowMs,
    resources: { ...ledger.resources },
    build: structuredClone(ledger.build || emptyBuildState()),
    buildings: structuredClone(ledger.buildings),
    sapphires: ledger.sapphires,
    shieldUntil: ledger.shieldUntil ?? 0,
    shieldLockUntil: ledger.shieldLockUntil ?? 0,
    ...(ledger.inventory ? { inventory: { ...ledger.inventory } } : {}),
    ...(ledger.vip ? { vip: { ...ledger.vip } } : {}),
    ...(ledger.shopPurchases ? { shopPurchases: { ...ledger.shopPurchases } } : {}),
    ...(ledger.daily ? { daily: { ...ledger.daily } } : {}),
    ...(ledger.research
      ? {
          research: { active: ledger.research.active, completed: [...ledger.research.completed] },
          ...(ledger.research.justCompleted?.length ? { completedResearch: ledger.research.justCompleted } : {}),
        }
      : {}),
    ...(ledger.expeditions ? { expeditions: structuredClone(ledger.expeditions.active) } : {}),
    ...(ledger.exploration ? { exploration: { ...ledger.exploration } } : {}),
    ...(ledger.heroCave ? { heroCave: { ...ledger.heroCave } } : {}),
    ...(ledger.world ? { world: structuredClone(ledger.world) } : {}),
    ...(ledger.heroes ? { heroes: structuredClone(ledger.heroes) } : {}),
    ...(ledger.gear ? { gear: structuredClone(ledger.gear) } : {}),
    ...(ledger.companions ? { companions: structuredClone(ledger.companions) } : {}),
    ...(ledger.rallyAuto ? { rallyAuto: { ...ledger.rallyAuto } } : {}),
    ...(ledger.trader ? { trader: structuredClone(ledger.trader) } : {}),
    ...(ledger.vipShop ? { vipShop: structuredClone(ledger.vipShop) } : {}),
    roulette: rouletteView(ledger),
    ...(ledger.troops
      ? {
          troops: { tiers: structuredClone(ledger.troops.tiers), jobs: structuredClone(ledger.troops.jobs), heal: structuredClone(ledger.troops.heal ?? null) },
          ...(ledger.troops.justCompleted?.length ? { completedTraining: ledger.troops.justCompleted } : {}),
          ...(ledger.troops.justHealed?.length ? { completedHealing: ledger.troops.justHealed } : {}),
        }
      : {}),
    completed,
  };
}

/** Namen wie "constructor" oder "__proto__" kennt jedes Objekt: Als Kennung würden sie in jeder Tabelle etwas finden. */
const hasBuiltinName = (v: unknown): boolean =>
  typeof v === 'string'
    ? v in Object.prototype
    : !!v && typeof v === 'object' && Object.entries(v).some(([key, x]) => key in Object.prototype || hasBuiltinName(x));

export function executeEconomyCommand(
  prev: EconomyLedgerDTO,
  uid: string,
  command: EconomyCommandRequest,
  rawCtx: CommandContext,
  nowMs: number,
  dinos?: DinoWorld,
  nodes?: NodeWorld
): CommandResult {
  if (hasBuiltinName(command)) return reject(prev, [], nowMs, 'invalid_id', 'Ungültige Auswahl.');
  const result = countWeekly(runEconomyCommand(prev, uid, command, rawCtx, nowMs, dinos, nodes), command, nowMs);
  return refundSpeedupExcess(result, command);
}

/** Wochenziele: Jede angenommene Tätigkeit zählt der Server selbst mit (der Browser meldet hier nichts). */
function countWeekly(result: CommandResult, command: EconomyCommandRequest, nowMs: number): CommandResult {
  const { ledger, response } = result;
  if (!response.ok) return result;
  let goal: string | null = null;
  let amount = 1;
  if (command.type === 'build_start') goal = 'builds';
  else if (command.type === 'hunt_collect' && response.huntCollected?.victory) goal = 'hunts';
  else if (command.type === 'gather_collect' && !response.gatherCollected?.recalled) goal = 'gathers';
  else if (command.type === 'expedition_collect') goal = 'expeditions';
  else if (command.type === 'troop_train') {
    goal = 'troops';
    amount = Number(response.trainedCount) || 0;
  }
  if (goal) ledger.weekly = weeklyBump(ledger.weekly, goal, amount, nowMs);
  return result;
}

/** Überschuss eines Beschleunigers als kleinere Beschleuniger in den Rucksack des Servers. */
function refundSpeedupExcess(result: CommandResult, command: EconomyCommandRequest): CommandResult {
  const { ledger, response } = result;
  const used = typeof command.itemId === 'string' ? SPEEDUP_ITEMS[command.itemId] : undefined;
  if (!response.ok || !used || !ledger.inventory || !response.usedItemSec || (response.excessSec || 0) < 300) return result;
  const plan = computeSpeedupExcessRefund({
    excessSeconds: response.excessSec!,
    usedItemSeconds: response.usedItemSec,
    usedCategory: used.target,
    inventoryItems: Object.entries(SPEEDUP_ITEMS).map(([id, d]) => ({ id, actionType: 'speedup', seconds: d.seconds, speedupTarget: d.target })),
  });
  if (!plan.refunds.length) return result;
  for (const r of plan.refunds) ledger.inventory[r.itemId] = (ledger.inventory[r.itemId] || 0) + r.count;
  response.inventory = { ...ledger.inventory };
  response.speedupRefunds = plan.refunds.map((r) => ({ itemId: r.itemId, count: r.count }));
  return result;
}

function runEconomyCommand(
  prev: EconomyLedgerDTO,
  uid: string,
  command: EconomyCommandRequest,
  rawCtx: CommandContext,
  nowMs: number,
  dinos?: DinoWorld,
  nodes?: NodeWorld
): CommandResult {
  const adv = advanceLedger(prev, uid, nowMs);
  const ledger = adv.ledger;
  // Sicherheit (Fund M1): Bautempo, Gratis-Fertigstellen und Helden-Forschungsbonus bestimmt immer der Server aus dem Buch.
  // Fehlt das VIP-Konto, gibt es keinen VIP-Bonus (nie die Zahl aus der Anfrage).
  const vipRule = ledger.vip ? getVipRule(ledger.vip.points) : undefined;
  const ctx: CommandContext = {
    ...rawCtx,
    vipBuildSpeedPct: vipRule?.buildSpeedPct ?? 0,
    freeFinishSec: vipRule?.freeFinishSec ?? FREE_FINISH_SEC,
    heroResearchPct: heroResearchBonus(ledger.heroes),
  };
  const build = ledger.build as BuildStateDTO;
  const completed = adv.completed;

  if (command.type === 'build_start') {
    const id = command.buildingId;
    if (typeof id !== 'string' || !(id in BUILDING_RULES)) {
      return reject(ledger, completed, nowMs, 'invalid_building', 'Unbekanntes Gebäude.');
    }
    if (build.slot1?.buildingId === id || build.slot2?.buildingId === id) {
      return reject(ledger, completed, nowMs, 'already_building', 'Dieses Gebäude wird bereits ausgebaut.');
    }
    const slot: 1 | 2 | null = !build.slot1 ? 1 : isSecondQueueActive(build, nowMs) && !build.slot2 ? 2 : null;
    if (!slot) return reject(ledger, completed, nowMs, 'no_slot', 'Alle Bauschleifen sind belegt.');

    const levels: Record<string, number> = {};
    for (const [bid, b] of Object.entries(ledger.buildings)) levels[bid] = b.level;
    const req = evaluateBuildingRequirements(levels, id);
    if (req.isMax) return reject(ledger, completed, nowMs, 'max_level', 'Höchste Stufe bereits erreicht.');
    if (!req.allMet) return reject(ledger, completed, nowMs, 'requirements', 'Voraussetzungen nicht erfüllt.');

    const cost = calcBuildingCost(id, req.targetLevel);
    for (const [res, amt] of Object.entries(cost)) {
      const have = ledger.resources[res as ResourceKey] ?? 0;
      if (have + COST_TOLERANCE < amt) {
        return reject(ledger, completed, nowMs, 'cost', 'Nicht genügend Ressourcen.');
      }
    }
    for (const key of RESOURCE_KEYS) {
      const amt = cost[key] || 0;
      if (amt > 0) ledger.resources[key] = Math.max(0, ledger.resources[key] - amt);
    }

    const vip = Math.max(0, Math.min(200, Number(ctx.vipBuildSpeedPct) || 0));
    const study = researchBonus((t) => ledger.inputs.completedTechs.includes(t)).buildSpeed * 100;
    const durSec = calcBuildingDuration(id, req.targetLevel, vip + study);
    const job: BuildJobDTO = { buildingId: id, targetLevel: req.targetLevel, startedAt: nowMs, endsAt: nowMs + durSec * 1000 };
    if (slot === 1) build.slot1 = job;
    else build.slot2 = job;
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'build_finish_free') {
    const jobs = [build.slot1, build.slot2].filter((j): j is BuildJobDTO => Boolean(j));
    const target =
      (command.buildingId ? jobs.find((j) => j.buildingId === command.buildingId) : undefined) ||
      (command.buildingId ? undefined : jobs.sort((a, b) => a.endsAt - b.endsAt)[0]);
    if (!target) return reject(ledger, completed, nowMs, 'no_job', 'Kein laufender Ausbau.');
    const freeSec = Math.max(FREE_FINISH_SEC, Math.min(3600, Number(ctx.freeFinishSec) || 0));
    const remSec = Math.ceil((target.endsAt - nowMs) / 1000);
    if (remSec > freeSec) {
      return reject(ledger, completed, nowMs, 'too_long', 'Zu lange für das kostenlose Fertigstellen.');
    }
    target.endsAt = nowMs;
    const done = advanceLedger(ledger, uid, nowMs, true);
    return { ledger: done.ledger, response: snapshot(done.ledger, [...completed, ...done.completed], nowMs) };
  }

  const findJob = (buildingId?: string): BuildJobDTO | undefined => {
    const jobs = [build.slot1, build.slot2].filter((j): j is BuildJobDTO => Boolean(j));
    return buildingId ? jobs.find((j) => j.buildingId === buildingId) : jobs.sort((a, b) => a.endsAt - b.endsAt)[0];
  };

  // Alle nötigen Beschleuniger auf einmal: Der Server wählt sie selbst aus seinem Rucksack, der Browser sagt nur, ob allgemeine erlaubt sind
  if (command.type === 'speedup_all') {
    const kind = command.speedupKind;
    const troopType = TROOP_TYPES.find((t) => t === command.troopType);
    const job =
      kind === 'build' ? findJob(command.buildingId)
      : kind === 'research' ? ledger.research?.active
      : kind === 'train' ? (troopType ? ledger.troops?.jobs[troopType] : undefined)
      : kind === 'heal' ? ledger.troops?.heal
      : undefined;
    if (!kind || !job) return reject(ledger, completed, nowMs, 'no_job', 'Kein aktiver Vorgang zum Beschleunigen.');
    const bag = ledger.inventory;
    const plan = planSpeedups(
      Object.entries(SPEEDUP_ITEMS).map(([id, d]) => ({ id, seconds: d.seconds, target: d.target, have: bag?.[id] ?? 0 })),
      kind, (job.endsAt - nowMs) / 1000, command.allowGeneral === true
    );
    if (!bag || !plan.used.length) return reject(ledger, completed, nowMs, 'no_item', 'Dieser Beschleuniger ist nicht im Rucksack.');
    for (const u of plan.used) {
      bag[u.itemId] -= u.count;
      job.endsAt -= SPEEDUP_ITEMS[u.itemId].seconds * 1000 * u.count;
    }
    for (const r of plan.refunds) bag[r.itemId] = (bag[r.itemId] || 0) + r.count;
    const done = advanceLedger(ledger, uid, nowMs, true);
    return {
      ledger: done.ledger,
      response: { ...snapshot(done.ledger, [...completed, ...done.completed], nowMs), speedupsUsed: plan.used, speedupRefunds: plan.refunds },
    };
  }

  if (command.type === 'build_speedup_item') {
    const def = typeof command.itemId === 'string' ? SPEEDUP_ITEMS[command.itemId] : undefined;
    if (!def || def.seconds <= 0) return reject(ledger, completed, nowMs, 'invalid_item', 'Ungültiger Beschleuniger.');
    if (def.target !== 'general' && def.target !== 'build') {
      return reject(ledger, completed, nowMs, 'wrong_item', 'Beschleuniger passt nicht zu einem Ausbau.');
    }
    const job = findJob(command.buildingId);
    if (!job) return reject(ledger, completed, nowMs, 'no_job', 'Kein laufender Ausbau.');
    // M3b: Der Server kennt den Rucksack. Ohne den Gegenstand gibt es keine Beschleunigung.
    if (ledger.inventory) {
      const have = ledger.inventory[command.itemId as string] || 0;
      if (have < 1) return reject(ledger, completed, nowMs, 'no_item', 'Dieser Beschleuniger ist nicht im Rucksack.');
      ledger.inventory[command.itemId as string] = have - 1;
    }
    const remSec = Math.ceil(Math.max(0, job.endsAt - nowMs) / 1000);
    job.endsAt -= def.seconds * 1000;
    const done = advanceLedger(ledger, uid, nowMs, true);
    return {
      ledger: done.ledger,
      response: {
        ...snapshot(done.ledger, [...completed, ...done.completed], nowMs),
        usedItemSec: def.seconds,
        excessSec: Math.max(0, def.seconds - remSec),
      },
    };
  }

  if (command.type === 'build_speedup_sapphires') {
    const job = findJob(command.buildingId);
    if (!job) return reject(ledger, completed, nowMs, 'no_job', 'Kein laufender Ausbau.');
    const remSec = Math.max(0, (job.endsAt - nowMs) / 1000);
    const cost = Math.max(1, Math.ceil(remSec / SAPPHIRE_SECONDS_PER_UNIT));
    const have = ledger.sapphires ?? 0;
    if (have < cost) return reject(ledger, completed, nowMs, 'sapphires', 'Nicht genügend Saphire.');
    ledger.sapphires = have - cost;
    job.endsAt = nowMs;
    const done = advanceLedger(ledger, uid, nowMs, true);
    return {
      ledger: done.ledger,
      response: { ...snapshot(done.ledger, [...completed, ...done.completed], nowMs), sapphiresSpent: cost },
    };
  }

  if (command.type === 'build_unlock_second_queue') {
    if (build.secondQueuePermanent) {
      return { ledger, response: snapshot(ledger, completed, nowMs) };
    }
    const have = ledger.sapphires ?? 0;
    if (have < SECOND_BUILD_QUEUE_SAPPHIRE_COST) {
      return reject(ledger, completed, nowMs, 'sapphires', 'Nicht genügend Saphire.');
    }
    ledger.sapphires = have - SECOND_BUILD_QUEUE_SAPPHIRE_COST;
    build.secondQueueUntil = Math.max(nowMs, build.secondQueueUntil) + SECOND_BUILD_QUEUE_DURATION_MS;
    return {
      ledger,
      response: { ...snapshot(ledger, completed, nowMs), sapphiresSpent: SECOND_BUILD_QUEUE_SAPPHIRE_COST },
    };
  }

  if (command.type === 'build_activate_permanent_queue') {
    // Freischalten geht nur durch den Kauf im Shop (shop_buy); hier wird nichts vergeben
    if (!build.secondQueuePermanent) return reject(ledger, completed, nowMs, 'shop_only', 'Die dauerhafte zweite Bauschleife gibt es nur im Shop.');
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'open_crate') {
    const def = typeof command.itemId === 'string' ? CRATE_DEFS[command.itemId] : undefined;
    if (!def) return reject(ledger, completed, nowMs, 'invalid_item', 'Unbekannte Kiste.');
    if (!ledger.inventory) return reject(ledger, completed, nowMs, 'no_inventory', 'Rucksack noch nicht abgeglichen.');
    const have = ledger.inventory[command.itemId as string] || 0;
    const wanted = Math.floor(Number(command.count));
    const count = Math.min(have, Number.isFinite(wanted) && wanted > 0 ? wanted : 1);
    if (count < 1) return reject(ledger, completed, nowMs, 'no_item', 'Diese Kiste ist nicht im Rucksack.');
    ledger.inventory[command.itemId as string] = have - count;
    const gain = def.amount * count;
    ledger.resources[def.resource] = (ledger.resources[def.resource] || 0) + gain;
    return {
      ledger,
      response: { ...snapshot(ledger, completed, nowMs), crateGain: { [def.resource]: gain }, crateCount: count },
    };
  }

  if (
    command.type === 'research_start' ||
    command.type === 'research_finish_free' ||
    command.type === 'research_speedup_item' ||
    command.type === 'research_speedup_sapphires'
  ) {
    const research = ledger.research;
    if (!research) return reject(ledger, completed, nowMs, 'no_research', 'Forschung noch nicht abgeglichen.');

    if (command.type === 'research_start') {
      const techId = command.techId;
      if (typeof techId !== 'string' || !(techId in RESEARCH_RULES)) {
        return reject(ledger, completed, nowMs, 'invalid_tech', 'Unbekannte Forschung.');
      }
      if (research.active) return reject(ledger, completed, nowMs, 'busy', 'Es läuft bereits eine Forschung.');
      const why = checkResearchRequirements(techId, ledger.buildings.workshop?.level ?? 0, research.completed);
      if (why) return reject(ledger, completed, nowMs, 'requirements', why);
      const cost = RESEARCH_RULES[techId].cost;
      for (const [res, amt] of Object.entries(cost)) {
        if ((ledger.resources[res as ResourceKey] ?? 0) + COST_TOLERANCE < (amt as number)) {
          return reject(ledger, completed, nowMs, 'cost', 'Nicht genügend Ressourcen.');
        }
      }
      const ash = RESEARCH_RULES[techId].ash ?? 0;
      if (ash > 0) {
        const have = ledger.inventory?.[ASH_ITEM] ?? 0;
        if (have < ash) return reject(ledger, completed, nowMs, 'ash', 'Nicht genügend Vulkanasche.');
        ledger.inventory![ASH_ITEM] = have - ash;
      }
      for (const key of RESOURCE_KEYS) {
        const amt = (cost as Record<string, number>)[key] || 0;
        if (amt > 0) ledger.resources[key] = Math.max(0, ledger.resources[key] - amt);
      }
      const hero = Math.max(0, Math.min(MAX_HERO_RESEARCH_BONUS, Number(ctx.heroResearchPct) || 0));
      const durSec = calcResearchDuration(techId, ledger.buildings.workshop?.workers ?? 0, hero, researchSpeedPct(ledger), research.completed);
      const job: ResearchJobDTO = { techId, startedAt: nowMs, endsAt: nowMs + durSec * 1000 };
      research.active = job;
      return { ledger, response: snapshot(ledger, completed, nowMs) };
    }

    const job = research.active;
    if (!job) return reject(ledger, completed, nowMs, 'no_job', 'Keine laufende Forschung.');

    if (command.type === 'research_finish_free') {
      const freeSec = Math.max(FREE_FINISH_SEC, Math.min(3600, Number(ctx.freeFinishSec) || 0));
      if (Math.ceil((job.endsAt - nowMs) / 1000) > freeSec) {
        return reject(ledger, completed, nowMs, 'too_long', 'Zu lange für das kostenlose Fertigstellen.');
      }
      job.endsAt = nowMs;
      const done = advanceLedger(ledger, uid, nowMs, true);
      return { ledger: done.ledger, response: snapshot(done.ledger, [...completed, ...done.completed], nowMs) };
    }

    if (command.type === 'research_speedup_item') {
      const def = typeof command.itemId === 'string' ? SPEEDUP_ITEMS[command.itemId] : undefined;
      if (!def || def.seconds <= 0) return reject(ledger, completed, nowMs, 'invalid_item', 'Ungültiger Beschleuniger.');
      if (def.target !== 'general' && def.target !== 'research') {
        return reject(ledger, completed, nowMs, 'wrong_item', 'Beschleuniger passt nicht zu einer Forschung.');
      }
      if (ledger.inventory) {
        const have = ledger.inventory[command.itemId as string] || 0;
        if (have < 1) return reject(ledger, completed, nowMs, 'no_item', 'Dieser Beschleuniger ist nicht im Rucksack.');
        ledger.inventory[command.itemId as string] = have - 1;
      }
      const remSec = Math.ceil(Math.max(0, job.endsAt - nowMs) / 1000);
      job.endsAt -= def.seconds * 1000;
      const done = advanceLedger(ledger, uid, nowMs, true);
      return {
        ledger: done.ledger,
        response: {
          ...snapshot(done.ledger, [...completed, ...done.completed], nowMs),
          usedItemSec: def.seconds,
          excessSec: Math.max(0, def.seconds - remSec),
        },
      };
    }

    // research_speedup_sapphires
    const remSec = Math.max(0, (job.endsAt - nowMs) / 1000);
    const cost = Math.max(1, Math.ceil(remSec / SAPPHIRE_SECONDS_PER_UNIT));
    const have = ledger.sapphires ?? 0;
    if (have < cost) return reject(ledger, completed, nowMs, 'sapphires', 'Nicht genügend Saphire.');
    ledger.sapphires = have - cost;
    job.endsAt = nowMs;
    const done = advanceLedger(ledger, uid, nowMs, true);
    return {
      ledger: done.ledger,
      response: { ...snapshot(done.ledger, [...completed, ...done.completed], nowMs), sapphiresSpent: cost },
    };
  }

  if (
    command.type === 'troop_train' ||
    command.type === 'troop_upgrade' ||
    command.type === 'troop_speedup_item' ||
    command.type === 'troop_speedup_sapphires'
  ) {
    const troops = ledger.troops;
    if (!troops) return reject(ledger, completed, nowMs, 'no_troops', 'Truppen noch nicht abgeglichen.');
    const type = command.troopType;
    if (!isTroopType(type)) return reject(ledger, completed, nowMs, 'invalid_troop', 'Unbekannter Truppentyp.');
    const bLvl = ledger.buildings[type]?.level ?? 0;
    const techs = ledger.inputs.completedTechs;
    const allianceBonus = sanitizeAllianceBonus(ctx.allianceBonus);

    if (command.type === 'troop_train' || command.type === 'troop_upgrade') {
      if (bLvl <= 0) return reject(ledger, completed, nowMs, 'no_barracks', 'Kaserne noch nicht errichtet.');
      if (troops.jobs[type]) return reject(ledger, completed, nowMs, 'busy', 'In dieser Kaserne läuft bereits ein Auftrag.');
      const maxTier = getMaxUnlockedTroopTier(bLvl);
      const wanted = Math.floor(Number(command.count));
      if (!Number.isFinite(wanted) || wanted < 1) return reject(ledger, completed, nowMs, 'invalid_count', 'Ungültige Menge.');
      let cost: Record<string, number>;
      let job: TroopJobDTO;
      let fromTier = 0;
      let count: number;
      if (command.type === 'troop_train') {
        count = Math.min(wanted, getTroopMaxBatchSize(type, bLvl, techs));
        cost = getTroopTrainingCost(type, count, bLvl, techs);
        const dur = getTroopTrainingDurationSec(type, count, bLvl, techs, allianceBonus.trainingPct + (ctx.auraPct ?? 0));
        job = { troopType: type, count, mode: 'train', toTier: maxTier, startedAt: nowMs, endsAt: nowMs + dur * 1000 };
      } else {
        if (maxTier <= 1) return reject(ledger, completed, nowMs, 'no_upgrade', `Aufwerten erst ab Kaserne Stufe ${TROOP_TIER_LEVELS[1]}.`);
        fromTier = Math.floor(Number(command.fromTier));
        if (!(fromTier >= 1 && fromTier < maxTier)) return reject(ledger, completed, nowMs, 'invalid_tier', 'Ungültige Ausgangsstufe.');
        const inTier = troops.tiers[type][fromTier] || 0;
        if (inTier <= 0) return reject(ledger, completed, nowMs, 'no_troops_in_tier', 'Keine Soldaten auf dieser Stufe.');
        // Aufwerten geht nur im Dorf. Losgeschickt wird nach Art, nicht nach Stufe, deshalb zählen alle freien dieser Art.
        const atHome = freeTroops(ledger, ctx.reserved)[type];
        if (atHome <= 0) return reject(ledger, completed, nowMs, 'troops_away', 'Diese Soldaten sind gerade unterwegs.');
        count = Math.min(wanted, inTier, atHome, getTroopUpgradeBatchLimit(type, bLvl, techs));
        cost = getTroopUpgradeCost(type, fromTier, maxTier, count, techs);
        const dur = getTroopUpgradeDurationSec(type, fromTier, maxTier, count, bLvl, techs, allianceBonus.trainingPct + (ctx.auraPct ?? 0));
        job = { troopType: type, count, mode: 'upgrade', fromTier, toTier: maxTier, startedAt: nowMs, endsAt: nowMs + dur * 1000 };
      }
      for (const [res, amt] of Object.entries(cost)) {
        if ((ledger.resources[res as ResourceKey] ?? 0) + COST_TOLERANCE < amt) {
          return reject(ledger, completed, nowMs, 'cost', 'Nicht genügend Ressourcen.');
        }
      }
      for (const key of RESOURCE_KEYS) {
        const amt = cost[key] || 0;
        if (amt > 0) ledger.resources[key] = Math.max(0, ledger.resources[key] - amt);
      }
      if (command.type === 'troop_upgrade') troops.tiers[type][fromTier] = Math.max(0, (troops.tiers[type][fromTier] || 0) - count);
      troops.jobs[type] = job;
      return { ledger, response: { ...snapshot(ledger, completed, nowMs), trainedCount: count } };
    }

    const job = troops.jobs[type];
    if (!job) return reject(ledger, completed, nowMs, 'no_job', 'Kein laufender Auftrag.');

    if (command.type === 'troop_speedup_item') {
      const def = typeof command.itemId === 'string' ? SPEEDUP_ITEMS[command.itemId] : undefined;
      if (!def || def.seconds <= 0) return reject(ledger, completed, nowMs, 'invalid_item', 'Ungültiger Beschleuniger.');
      if (def.target !== 'general' && def.target !== 'train') {
        return reject(ledger, completed, nowMs, 'wrong_item', 'Beschleuniger passt nicht zu einer Ausbildung.');
      }
      if (ledger.inventory) {
        const have = ledger.inventory[command.itemId as string] || 0;
        if (have < 1) return reject(ledger, completed, nowMs, 'no_item', 'Dieser Beschleuniger ist nicht im Rucksack.');
        ledger.inventory[command.itemId as string] = have - 1;
      }
      const remSec = Math.ceil(Math.max(0, job.endsAt - nowMs) / 1000);
      job.endsAt -= def.seconds * 1000;
      const done = advanceLedger(ledger, uid, nowMs, true);
      return {
        ledger: done.ledger,
        response: {
          ...snapshot(done.ledger, [...completed, ...done.completed], nowMs),
          usedItemSec: def.seconds,
          excessSec: Math.max(0, def.seconds - remSec),
        },
      };
    }

    // troop_speedup_sapphires
    const remSec = Math.max(0, (job.endsAt - nowMs) / 1000);
    const cost = Math.max(1, Math.ceil(remSec / SAPPHIRE_SECONDS_PER_UNIT));
    const have = ledger.sapphires ?? 0;
    if (have < cost) return reject(ledger, completed, nowMs, 'sapphires', 'Nicht genügend Saphire.');
    ledger.sapphires = have - cost;
    job.endsAt = nowMs;
    const done = advanceLedger(ledger, uid, nowMs, true);
    return {
      ledger: done.ledger,
      response: { ...snapshot(done.ledger, [...completed, ...done.completed], nowMs), sapphiresSpent: cost },
    };
  }

  if (
    command.type === 'troop_heal_start' ||
    command.type === 'troop_heal_finish_free' ||
    command.type === 'troop_heal_speedup_item' ||
    command.type === 'troop_heal_speedup_sapphires' ||
    command.type === 'troop_revive'
  ) {
    const troops = ledger.troops;
    if (!troops) return reject(ledger, completed, nowMs, 'no_troops', 'Truppen noch nicht abgeglichen.');

    if (command.type === 'troop_revive') {
      const gLvl = ledger.buildings.graveyard?.level ?? 0;
      const per = graveyardRevivePerTotem(gLvl, researchBonus((id) => ledger.inputs.completedTechs.includes(id)).revive);
      if (per <= 0) return reject(ledger, completed, nowMs, 'no_graveyard', 'Errichte zuerst den Friedhof.');
      const want = command.revive && typeof command.revive === 'object' ? command.revive : {};
      const plan: Record<string, number> = {};
      let sum = 0;
      for (const tk of TROOP_TYPES) {
        const n = Math.max(0, Math.floor(Number(want[tk]) || 0));
        const take = Math.min(n, awayTotal(troops, tk));
        plan[tk] = take;
        sum += take;
      }
      if (sum <= 0) return reject(ledger, completed, nowMs, 'none_revived', 'Keine Gefallenen zum Wiederbeleben.');
      const totems = Math.ceil(sum / per);
      const have = ledger.inventory?.shamanTotem ?? 0;
      if (!ledger.inventory || have < totems) return reject(ledger, completed, nowMs, 'no_totems', 'Nicht genug Schamanen-Totems.');
      ledger.inventory.shamanTotem = have - totems;
      for (const tk of TROOP_TYPES) {
        const back = takeFromAway(troops, tk, plan[tk]);
        for (let t = 1; t <= 8; t++) troops.tiers[tk][t] = (troops.tiers[tk][t] || 0) + back[t];
      }
      return { ledger, response: { ...snapshot(ledger, completed, nowMs), revived: plan, totemsUsed: totems } };
    }

    const infirmary = ledger.buildings.infirmary ?? { level: 0, workers: 0 };

    if (command.type === 'troop_heal_start') {
      if (infirmary.level <= 0) return reject(ledger, completed, nowMs, 'no_infirmary', 'Errichte zuerst das Krankenzelt.');
      if (troops.heal) return reject(ledger, completed, nowMs, 'busy', 'Im Krankenzelt läuft bereits eine Heilung.');
      const want = command.injured && typeof command.injured === 'object' ? command.injured : {};
      const plan = { slinger: 0, clubman: 0, dinorider: 0 };
      let total = 0;
      for (const tk of TROOP_TYPES) {
        const n = Math.max(0, Math.floor(Number(want[tk]) || 0));
        plan[tk] = Math.min(n, awayTotal(troops, tk));
        total += plan[tk];
      }
      if (total <= 0) return reject(ledger, completed, nowMs, 'no_wounded', 'Keine Verwundeten zum Heilen.');
      const { healingPct, bedsPct } = sanitizeAllianceBonus(ctx.allianceBonus);
      const calc = calcHealing(total, infirmary.level, infirmary.workers, ledger.inputs.completedTechs, healingPct + (ctx.auraPct ?? 0), bedsPct);
      for (const [res, amt] of Object.entries(calc.cost)) {
        if ((ledger.resources[res as ResourceKey] ?? 0) + COST_TOLERANCE < amt) {
          return reject(ledger, completed, nowMs, 'cost', 'Nicht genügend Ressourcen.');
        }
      }
      for (const key of RESOURCE_KEYS) {
        const amt = (calc.cost as Record<string, number>)[key] || 0;
        if (amt > 0) ledger.resources[key] = Math.max(0, ledger.resources[key] - amt);
      }
      const byTier = { slinger: {}, clubman: {}, dinorider: {} } as HealJobDTO['byTier'];
      for (const tk of TROOP_TYPES) byTier[tk] = takeFromAway(troops, tk, plan[tk]);
      troops.heal = {
        troops: plan,
        byTier,
        total,
        startedAt: nowMs,
        endsAt: nowMs + calc.durationSec * 1000,
        baseDurationMs: calc.durationSec * 1000,
      };
      return { ledger, response: { ...snapshot(ledger, completed, nowMs), trainedCount: total } };
    }

    const job = troops.heal;
    if (!job) return reject(ledger, completed, nowMs, 'no_job', 'Keine laufende Heilung.');
    const finishNow = () => {
      const done = advanceLedger(ledger, uid, nowMs, true);
      return { done, snap: snapshot(done.ledger, [...completed, ...done.completed], nowMs) };
    };

    if (command.type === 'troop_heal_finish_free') {
      const freeSec = Math.max(FREE_FINISH_SEC, Math.min(3600, Number(ctx.freeFinishSec) || 0));
      if (Math.ceil((job.endsAt - nowMs) / 1000) > freeSec) {
        return reject(ledger, completed, nowMs, 'too_long', 'Zu lange für das kostenlose Fertigstellen.');
      }
      job.endsAt = nowMs;
      const f = finishNow();
      return { ledger: f.done.ledger, response: f.snap };
    }

    if (command.type === 'troop_heal_speedup_item') {
      const def = typeof command.itemId === 'string' ? SPEEDUP_ITEMS[command.itemId] : undefined;
      if (!def || def.seconds <= 0) return reject(ledger, completed, nowMs, 'invalid_item', 'Ungültiger Beschleuniger.');
      if (def.target !== 'general' && def.target !== 'heal') {
        return reject(ledger, completed, nowMs, 'wrong_item', 'Beschleuniger passt nicht zur Heilung.');
      }
      if (ledger.inventory) {
        const have = ledger.inventory[command.itemId as string] || 0;
        if (have < 1) return reject(ledger, completed, nowMs, 'no_item', 'Dieser Beschleuniger ist nicht im Rucksack.');
        ledger.inventory[command.itemId as string] = have - 1;
      }
      const remSec = Math.ceil(Math.max(0, job.endsAt - nowMs) / 1000);
      job.endsAt -= def.seconds * 1000;
      const f = finishNow();
      return {
        ledger: f.done.ledger,
        response: { ...f.snap, usedItemSec: def.seconds, excessSec: Math.max(0, def.seconds - remSec) },
      };
    }

    // troop_heal_speedup_sapphires
    const remSec = Math.max(0, (job.endsAt - nowMs) / 1000);
    const cost = Math.max(1, Math.ceil(remSec / SAPPHIRE_SECONDS_PER_UNIT));
    const have = ledger.sapphires ?? 0;
    if (have < cost) return reject(ledger, completed, nowMs, 'sapphires', 'Nicht genügend Saphire.');
    ledger.sapphires = have - cost;
    job.endsAt = nowMs;
    const f = finishNow();
    return { ledger: f.done.ledger, response: { ...f.snap, sapphiresSpent: cost } };
  }

  if (command.type === 'cave_free_bone' || command.type === 'cave_summon') {
    if (!ledger.heroCave || !ledger.inventory) return reject(ledger, completed, nowMs, 'no_cave', 'Heldenhöhle ist noch nicht abgeglichen.');
    const caveLevel = Math.max(1, ledger.buildings.hero_cave?.level ?? 0);
    const inv = ledger.inventory;
    if (command.type === 'cave_free_bone') {
      if (nowMs < ledger.heroCave.freeAt) return reject(ledger, completed, nowMs, 'cooldown', 'Der Gratis-Knochen ist noch nicht bereit.');
      inv.bones = (inv.bones || 0) + 1;
      ledger.heroCave = takeFreeBone(ledger.heroCave, caveLevel, nowMs);
      return { ledger, response: snapshot(ledger, completed, nowMs) };
    }
    const banner = command.banner === 'golden' ? 'golden' : command.banner === 'normal' ? 'normal' : null;
    const count = Math.floor(Number(command.count));
    if (!banner) return reject(ledger, completed, nowMs, 'invalid_banner', 'Unbekanntes Banner.');
    if (!(count >= 1 && count <= MAX_SUMMON_COUNT)) return reject(ledger, completed, nowMs, 'invalid_count', 'Ungültige Anzahl.');
    const costItem = banner === 'golden' ? 'goldenBones' : 'bones';
    if ((inv[costItem] || 0) < count) {
      return reject(ledger, completed, nowMs, 'no_item', banner === 'golden' ? `Benötigt ${count} Goldene Knochen.` : `Benötigt ${count} Urzeit-Knochen.`);
    }
    inv[costItem] -= count;
    const results: SummonResultDTO[] = [];
    for (let i = 0; i < count; i++) {
      const res = rollSummon(banner, caveLevel, Math.random);
      if (res.kind === 'hero' && ledger.heroes) results.push({ ...res, isNew: applySummonHit(ledger.heroes, res.heroId) });
      else results.push(res);
      if (res.kind === 'item') inv[res.itemId] = (inv[res.itemId] || 0) + res.quantity;
      else if (res.kind === 'resource') ledger.resources[res.resource] += res.amount;
    }
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), summonResults: results } };
  }

  if (command.type === 'gear_equip' || command.type === 'gear_unequip' || command.type === 'gear_unequip_all') {
    if (!ledger.heroes || !ledger.gear) return reject(ledger, completed, nowMs, 'no_gear', 'Ausrüstung ist noch nicht abgeglichen.');
    const hId = typeof command.heroId === 'string' ? command.heroId : '';
    const hero = ledger.heroes[hId];
    if (!hero || !HERO_ROLE[hId]) return reject(ledger, completed, nowMs, 'unknown_hero', 'Unbekannter Held.');
    if (!hero.equipped) hero.equipped = { waffe: null, ruestung: null, helm: null, amulett: null };
    if (command.type === 'gear_unequip_all') {
      for (const s of GEAR_SLOT_KEYS) hero.equipped[s] = null;
      return { ledger, response: snapshot(ledger, completed, nowMs) };
    }
    if (command.type === 'gear_unequip') {
      if (!isGearSlot(command.slot)) return reject(ledger, completed, nowMs, 'invalid_slot', 'Unbekannter Platz.');
      hero.equipped[command.slot] = null;
      return { ledger, response: snapshot(ledger, completed, nowMs) };
    }
    if (!hero.unlocked) return reject(ledger, completed, nowMs, 'locked', 'Held ist noch nicht freigeschaltet.');
    const gid = typeof command.itemId === 'string' ? command.itemId : '';
    const gitem = ledger.gear[gid];
    if (!gitem) return reject(ledger, completed, nowMs, 'unknown_item', 'Gegenstand unbekannt.');
    if (gitem.role !== HERO_ROLE[hId]) return reject(ledger, completed, nowMs, 'wrong_role', 'Passt nicht zur Rolle des Helden.');
    if (isEquippedAnywhere(ledger.heroes, gid)) return reject(ledger, completed, nowMs, 'in_use', 'Gegenstand ist schon angelegt.');
    hero.equipped[gitem.slot] = gid;
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'gear_enhance' || command.type === 'gear_mastery' || command.type === 'gear_reforge') {
    if (!ledger.gear || !ledger.inventory || !ledger.heroes) return reject(ledger, completed, nowMs, 'no_gear', 'Ausrüstung ist noch nicht abgeglichen.');
    const inv = ledger.inventory;
    const gid = typeof command.itemId === 'string' ? command.itemId : '';
    const item = ledger.gear[gid];
    if (!item || item.plus === undefined) return reject(ledger, completed, nowMs, 'unknown_item', 'Gegenstand unbekannt.');
    const plus = item.plus;
    const mastery = item.mastery ?? 0;
    const wanted = Array.isArray(command.itemIds) ? command.itemIds.slice(0, MAX_FODDER_PER_ACTION) : [];
    // Opfer-Teile: einmalig, vorhanden, nicht das Ziel, nirgends angelegt
    const sacrifices: GearItemDTO[] = [];
    const seen = new Set<string>();
    for (const sid of wanted) {
      if (typeof sid !== 'string' || seen.has(sid) || sid === gid) return reject(ledger, completed, nowMs, 'invalid_fodder', 'Ungültige Auswahl.');
      const s = ledger.gear[sid];
      if (!s) return reject(ledger, completed, nowMs, 'invalid_fodder', 'Ungültige Auswahl.');
      if (isEquippedAnywhere(ledger.heroes, sid)) return reject(ledger, completed, nowMs, 'in_use', 'Angelegte Teile können nicht geopfert werden.');
      seen.add(sid);
      sacrifices.push(s);
    }

    if (command.type === 'gear_reforge') {
      const refund = gearReforgeRefund(plus, mastery, item.enhanceXp ?? 0, item.investedXp ?? 0, item.investedDodo ?? 0);
      if (!refund.canReforge) return reject(ledger, completed, nowMs, 'nothing_to_reforge', 'Dieses Teil ist noch nicht verbessert.');
      inv.amethystLarge = (inv.amethystLarge || 0) + refund.refundLarge;
      inv.amethystSmall = (inv.amethystSmall || 0) + refund.refundSmall;
      inv.dodoEssence = (inv.dodoEssence || 0) + refund.refundDodo;
      item.plus = 0; item.mastery = 0; item.enhanceXp = 0; item.investedXp = 0; item.investedDodo = 0;
      return { ledger, response: { ...snapshot(ledger, completed, nowMs), gearRefund: { large: refund.refundLarge, small: refund.refundSmall, dodo: refund.refundDodo } } };
    }

    // Level: nur mit Dodo-Runen. Mitgeschickte Opfer-Teile (alte Browser-Fassung) bleiben unangetastet.
    if (command.type === 'gear_mastery') {
      if (mastery >= GEAR_MAX_MASTERY) return reject(ledger, completed, nowMs, 'max_level', 'Maximale Stufe erreicht.');
      const reqDodo = gearMasteryDodoRequired(mastery);
      if ((inv.dodoEssence || 0) < reqDodo) return reject(ledger, completed, nowMs, 'no_item', `Benötigt ${reqDodo} Dodo-Runen.`);
      inv.dodoEssence -= reqDodo;
      item.mastery = mastery + 1;
      item.investedDodo = (item.investedDodo ?? 0) + reqDodo;
      return { ledger, response: snapshot(ledger, completed, nowMs) };
    }

    // gear_enhance: + Stufe
    if (plus >= GEAR_MAX_PLUS) return reject(ledger, completed, nowMs, 'max_level', 'Maximale Stufe erreicht.');
    const small = Math.max(0, Math.floor(Number(command.smallAmethyst) || 0));
    const large = Math.max(0, Math.floor(Number(command.largeAmethyst) || 0));
    if (small > (inv.amethystSmall || 0) || large > (inv.amethystLarge || 0)) return reject(ledger, completed, nowMs, 'no_item', 'Nicht genug Amethysten.');
    let fodderXp = 0;
    for (const s of sacrifices) fodderXp += gearFodderXp(s.rarity, s.investedXp ?? 0);
    const added = small * AMETHYST_SMALL_XP + large * AMETHYST_LARGE_XP + fodderXp;
    if (added <= 0) return reject(ledger, completed, nowMs, 'nothing_selected', 'Nichts ausgewählt.');
    inv.amethystSmall = (inv.amethystSmall || 0) - small;
    inv.amethystLarge = (inv.amethystLarge || 0) - large;
    for (const s of sacrifices) delete ledger.gear[s.id];
    const sim = simulateEnhance(plus, item.enhanceXp ?? 0, added);
    item.plus = sim.plus;
    item.enhanceXp = sim.xp;
    item.investedXp = (item.investedXp ?? 0) + added;
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'gear_open_chest' || command.type === 'gear_dismantle') {
    if (!ledger.gear || !ledger.inventory) return reject(ledger, completed, nowMs, 'no_gear', 'Ausrüstung ist noch nicht abgeglichen.');
    const inv = ledger.inventory;
    if (command.type === 'gear_dismantle') {
      const id = typeof command.itemId === 'string' ? command.itemId : '';
      const item = ledger.gear[id];
      if (!item) return reject(ledger, completed, nowMs, 'unknown_item', 'Gegenstand unbekannt.');
      if (ledger.heroes && isEquippedAnywhere(ledger.heroes, id)) return reject(ledger, completed, nowMs, 'in_use', 'Gegenstand ist angelegt.');
      const xp = gearDismantleXp(item.rarity);
      delete ledger.gear[id];
      inv.heroXp = (inv.heroXp || 0) + xp;
      return { ledger, response: { ...snapshot(ledger, completed, nowMs), gearXp: xp } };
    }
    if ((ledger.buildings.bonfire?.level ?? 0) < GEAR_CHEST_UNLOCK_BONFIRE_LEVEL) {
      return reject(ledger, completed, nowMs, 'locked', `Öffnen erst ab Signalfeuer Stufe ${GEAR_CHEST_UNLOCK_BONFIRE_LEVEL}.`);
    }
    const want = Math.floor(Number(command.count) || 1);
    const count = Math.max(1, Math.min(MAX_CHESTS_PER_OPEN, want));
    const have = inv.gearChest || 0;
    if (have <= 0) return reject(ledger, completed, nowMs, 'no_item', 'Keine Ausrüstungskisten vorhanden.');
    const n = Math.min(count, have);
    if (Object.keys(ledger.gear).length + n > MAX_GEAR_ITEMS) return reject(ledger, completed, nowMs, 'bag_full', 'Ausrüstungstasche ist voll.');
    inv.gearChest = have - n;
    const drops: GearItemDTO[] = [];
    for (let i = 0; i < n; i++) {
      let id = '';
      do { id = `gear_${nowMs}_${Math.floor(Math.random() * 1_000_000)}`; } while (ledger.gear[id]);
      const it = rollGearItem(id, Math.random);
      Object.assign(it, { plus: 0, mastery: 0, enhanceXp: 0, investedXp: 0, investedDodo: 0 });
      ledger.gear[id] = it;
      drops.push(it);
    }
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), gearDrops: drops } };
  }

  if (command.type === 'profile_hero') {
    const heroId = typeof command.heroId === 'string' ? command.heroId : '';
    if (!Object.hasOwn(HERO_ROSTER, heroId)) return reject(ledger, completed, nowMs, 'unknown_hero', 'Unbekannter Held.');
    if (!ledger.heroes?.[heroId]?.unlocked) return reject(ledger, completed, nowMs, 'hero_locked', 'Held ist noch nicht freigeschaltet.');
    ledger.profileHero = heroId;
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'rally_auto') {
    const on = command.rallyAuto?.on === true;
    const next = sanitizeRallyAuto(command.rallyAuto);
    if (on && !next.boss && !next.dodo) return reject(ledger, completed, nowMs, 'no_kind', 'Wähle mindestens eine Art von Rallye.');
    ledger.rallyAuto = { ...next, until: on ? nowMs + RALLY_AUTO_MS : 0 };
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'hero_level_up' || command.type === 'hero_ascend' || command.type === 'hero_convert_shards' || command.type === 'hero_skill_up') {
    if (!ledger.heroes || !ledger.inventory) return reject(ledger, completed, nowMs, 'no_heroes', 'Helden sind noch nicht abgeglichen.');
    const heroId = typeof command.heroId === 'string' ? command.heroId : '';
    const h = ledger.heroes[heroId];
    const rarity = HERO_ROSTER[heroId];
    if (!h || !rarity) return reject(ledger, completed, nowMs, 'unknown_hero', 'Unbekannter Held.');
    const inv = ledger.inventory;
    const done = (kind: 'level' | 'unlocked' | 'star_part' | 'star' | 'converted' | 'skill', extra: { deductHero?: number; deductGen?: number } = {}) => ({
      ledger,
      response: { ...snapshot(ledger, completed, nowMs), heroResult: { heroId, kind, ...extra } },
    });
    const shardItem = generalShardItem(rarity);

    if (command.type === 'hero_level_up') {
      if (!h.unlocked) return reject(ledger, completed, nowMs, 'locked', 'Held ist noch nicht freigeschaltet.');
      if (h.level >= MAX_HERO_LEVEL) return reject(ledger, completed, nowMs, 'max_level', 'Maximale Stufe erreicht.');
      const cost = heroLevelCost(h.level);
      if ((inv.heroXp || 0) < cost) return reject(ledger, completed, nowMs, 'no_item', `Benötigt ${cost} Helden-XP.`);
      inv.heroXp -= cost;
      h.level += 1;
      return done('level');
    }

    if (command.type === 'hero_skill_up') {
      const branch = command.branch === 'pvp' ? 'pvp' : command.branch === 'pve' ? 'pve' : null;
      const idx = Math.floor(Number(command.idx));
      if (!branch || !(idx >= 0 && idx < 3)) return reject(ledger, completed, nowMs, 'invalid_skill', 'Unbekannte Fähigkeit.');
      if (!h.unlocked) return reject(ledger, completed, nowMs, 'locked', 'Held ist noch nicht freigeschaltet.');
      const cur = h.skills[branch][idx] || 1;
      if (cur >= MAX_SKILL_LEVEL) return reject(ledger, completed, nowMs, 'max_skill', 'Fähigkeit ist bereits auf Maximum.');
      if (cur >= heroMaxSkillLevel(h)) return reject(ledger, completed, nowMs, 'star_limit', 'Stern-Limit erreicht.');
      const cost = skillUpgradeCost(cur);
      const paint = branch === 'pvp' ? 'pvpPaint' : 'pvePaint';
      if ((inv[paint] || 0) < cost) return reject(ledger, completed, nowMs, 'no_item', `Benötigt ${cost} Malerei.`);
      inv[paint] -= cost;
      h.skills[branch][idx] = cur + 1;
      return done('skill');
    }

    if (command.type === 'hero_convert_shards') {
      if (isPaidOnlyHero(heroId)) return reject(ledger, completed, nowMs, 'paid_only', 'Diese Heldin kennt nur ihre eigenen Splitter aus dem Shop.');
      if (!h.unlocked) return reject(ledger, completed, nowMs, 'locked', 'Nur bei freigeschalteten Helden.');
      const avail = Math.max(0, Math.floor(inv[shardItem] || 0));
      if (avail <= 0) return reject(ledger, completed, nowMs, 'no_item', 'Keine passenden allgemeinen Splitter.');
      const req = heroRequiredShards(h);
      const gs = command.generalShards;
      const selected = gs !== undefined ? Math.max(0, Math.min(avail, req, Math.floor(Number(gs) || 0))) : Math.min(avail, Math.max(0, req - h.shards));
      const count = Math.min(avail, selected > 0 ? selected : Math.max(1, Math.min(avail, req || 1)));
      if (count <= 0) return reject(ledger, completed, nowMs, 'no_item', 'Nichts umzuwandeln.');
      inv[shardItem] = avail - count;
      h.shards = Math.min(1_000_000, h.shards + count);
      return done('converted', { deductGen: count });
    }

    // hero_ascend
    if (h.unlocked && h.stars >= MAX_HERO_STARS) return reject(ledger, completed, nowMs, 'max_stars', 'Maximale Sterne erreicht.');
    const gsRaw = command.generalShards;
    const generalAvail = isPaidOnlyHero(heroId) ? 0 : Math.max(0, Math.floor(inv[shardItem] || 0));
    const plan = planAscend(h, generalAvail, gsRaw === undefined ? undefined : Number(gsRaw));
    if (!plan.ok) return reject(ledger, completed, nowMs, 'no_shards', `Benötigt ${plan.required} Splitter.`);
    h.shards = Math.max(0, h.shards - plan.deductHero);
    if (plan.deductGen > 0) inv[shardItem] = Math.max(0, (inv[shardItem] || 0) - plan.deductGen);
    const kind = applyAscend(h);
    return done(kind, { deductHero: plan.deductHero, deductGen: plan.deductGen });
  }

  if (command.type === 'exploration_fight' || command.type === 'exploration_claim_idle') {
    if (!ledger.exploration) return reject(ledger, completed, nowMs, 'no_exploration', 'Erkundung ist noch nicht abgeglichen.');
    const ex = (ledger.exploration = sanitizeExplorationState(ledger.exploration, nowMs));
    const credit = (resources: Partial<Record<ResourceKey, number>>, items: Record<string, number>) => {
      for (const key of RESOURCE_KEYS) ledger.resources[key] += Math.max(0, Math.floor(resources[key] || 0));
      if (ledger.inventory) {
        for (const [id, q] of Object.entries(items)) {
          const n = Math.max(0, Math.floor(q));
          if (n > 0) ledger.inventory[id] = (ledger.inventory[id] || 0) + n;
        }
      }
    };

    if (command.type === 'exploration_claim_idle') {
      const idle = calcExplorationIdle(ex.highestCleared, ex.idleSince, nowMs, ex.ashCarry);
      if (!idle.hasLoot) return reject(ledger, completed, nowMs, 'no_loot', 'Noch keine Idle-Beute angesammelt.');
      credit(idle.resources, idle.items);
      ex.idleSince = nowMs;
      ex.ashCarry = idle.ashCarry;
      return {
        ledger,
        response: { ...snapshot(ledger, completed, nowMs), explorationRewards: { resources: idle.resources, items: idle.items } },
      };
    }

    if (ex.highestCleared >= EXPLORATION_MAX_STAGE) return reject(ledger, completed, nowMs, 'max_stage', 'Alle Stufen sind bereits bezwungen.');
    const stage = ex.highestCleared + 1;
    // Aufgabe 10 A: Der Trupp und seine Kraft kommen aus dem Buch, nicht aus der Anfrage.
    const stageInfo = getExplorationStage(stage);
    const squad = buildExplorationSquad(ledger, { id: stageInfo.speciesId, counterRole: stageInfo.counterRole }, awayHeroes(ledger, ctx.reserved), companionAttackPct(activeCompanion(ledger.companions, nowMs)?.bonus, 'dinos'));
    if (!squad || squad.power.total < 1) return reject(ledger, completed, nowMs, 'no_squad', 'Kein freier Held für die Erkundung.');
    const clientHeroes = Array.isArray(command.heroes) ? command.heroes : [];
    const heroInputs = squad.heroIds.map((hid) => {
      const shown = clientHeroes.find((x) => x && x.id === hid);
      return {
        id: hid,
        name: String(shown?.name ?? hid).slice(0, 60),
        shortName: String(shown?.shortName ?? hid).slice(0, 30),
        role: heroRoleLabel(hid)!,
        rarity: String(shown?.rarity ?? 'rare').slice(0, 12),
        color: String(shown?.color ?? '#f59e0b').slice(0, 12),
        level: ledger.heroes?.[hid]?.level ?? 1,
        skillName: String(shown?.skillName ?? 'Sturmangriff').slice(0, 40),
      };
    });
    const result = resolveExplorationBattle({ stage, squadPower: Math.min(squad.power.total, 1e9), heroes: heroInputs }, nowMs);
    ex.battles += 1;
    let rewards: { resources: Partial<Record<ResourceKey, number>>; items: Record<string, number> } | undefined;
    if (result.victory) {
      if (ex.highestCleared === 0) ex.idleSince = nowMs; // Idle-Beute startet mit dem ersten Sieg
      ex.highestCleared = stage;
      ex.wins += 1;
      rewards = getExplorationStage(stage).rewards;
      credit(rewards.resources, rewards.items);
    }
    return {
      ledger,
      response: { ...snapshot(ledger, completed, nowMs), explorationResult: result, ...(rewards ? { explorationRewards: rewards } : {}) },
    };
  }

  if (command.type === 'expedition_start') {
    if (!ledger.expeditions) return reject(ledger, completed, nowMs, 'no_expeditions', 'Expeditionen sind noch nicht abgeglichen.');
    const def = typeof command.targetId === 'string' ? EXPEDITION_RULES[command.targetId] : undefined;
    if (!def) return reject(ledger, completed, nowMs, 'invalid_target', 'Unbekanntes Expeditionsziel.');
    const scout = ledger.buildings.scout ?? { level: 0, workers: 0 };
    if (scout.level < def.reqScoutLevel) {
      return reject(ledger, completed, nowMs, 'requirements', `Erfordert Späher-Posten Stufe ${def.reqScoutLevel}.`);
    }
    if (ledger.expeditions.active.length >= getMaxExpeditions(scout.level)) {
      return reject(ledger, completed, nowMs, 'busy', 'Maximale Anzahl gleichzeitiger Expeditionen erreicht.');
    }
    const assigned = Object.values(ledger.buildings).reduce((a, b) => a + (b.workers || 0), 0);
    const free = ledger.pop.total - assigned - scoutsOut(ledger.expeditions) - (nowMs < ledger.pop.injuryHealsAt ? ledger.pop.injured || 0 : 0);
    if (free < def.scoutsNeeded) {
      return reject(ledger, completed, nowMs, 'no_scouts', `Benötigt ${def.scoutsNeeded} freie Bewohner als Späher.`);
    }
    const hero = Math.max(0, Math.min(MAX_HERO_MARCH_BONUS, Number(ctx.heroMarchPct) || 0));
    const volc = Math.max(0, Math.min(MAX_VOLCANO_MARCH_BONUS, Number(ctx.volcanoMarchPct) || 0));
    const vipPct = ledger.vip ? getVipRule(ledger.vip.points).marchSpeedPct : 0;
    const durSec = calcExpeditionDuration(def, {
      trackers: scout.workers || 0,
      heroMarch: hero,
      volcanoSpeed: volc,
      vipMarchPct: vipPct,
      hasNets: ledger.inputs.completedTechs.includes('nets'),
    });
    ledger.expeditions.active.push({
      id: `exp_${nowMs}_${Math.floor(Math.random() * 999)}`,
      targetId: def.id,
      scouts: def.scoutsNeeded,
      startedAt: nowMs,
      endsAt: nowMs + durSec * 1000,
      completed: false,
      loot: null,
      injured: 0,
    });
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type.startsWith('companion_')) {
    const { ok, ...r } = runCompanionCommand(ledger, command, nowMs, Math.random);
    if (!ok) return reject(ledger, completed, nowMs, (r as { code: string }).code, (r as { error: string }).error);
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), ...r } };
  }

  if (command.type === 'trader_open' || command.type === 'trader_refresh' || command.type === 'trader_buy') {
    const r = runTraderCommand(ledger, command, nowMs, Math.random);
    if (r.ok === false) return reject(ledger, completed, nowMs, r.code, r.error);
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), ...r } };
  }

  if (command.type === 'sapphire_shop_buy' || command.type === 'vip_shop_buy') {
    const r = runShopCommand(ledger, command, nowMs);
    if (r.ok === false) return reject(ledger, completed, nowMs, r.code, r.error);
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), ...r } };
  }

  if (command.type === 'roulette_spin' || command.type === 'ruler_shop_buy' || command.type === 'ruler_skin_buy' || command.type === 'skin_select') {
    const r = runRouletteCommand(ledger, command, nowMs);
    if (r.ok === false) return reject(ledger, completed, nowMs, r.code, r.error);
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), ...r } };
  }

  if (command.type === 'hunt_start') {
    // Gemeinsame Dino-Welt: Art und Stufe bestimmt der Server, nicht der Browser; ein Dino kann nur ein Trupp gleichzeitig jagen.
    const globalDino = dinos && typeof command.targetId === 'string' ? dinos[command.targetId] : undefined;
    if (dinos) {
      if (!globalDino) return reject(ledger, completed, nowMs, 'no_dino', 'Unbekannter Saurier.');
      if (globalDino.engagedBy) return reject(ledger, completed, nowMs, 'dino_busy', 'Auf diesen Saurier marschiert bereits ein Jagdtrupp.');
      // Der Spieler sah noch den alten: Gegen einen anderen als den gewählten Dino zieht niemand los
      const seen = command.speciesId === undefined || (command.speciesId === globalDino.speciesId && command.dinoLevel === globalDino.level);
      if (!seen) return reject(ledger, completed, nowMs, 'dino_gone', 'Dieser Saurier ist nicht mehr hier.');
    }
    const r = startHunt(
      ledger,
      { marchId: command.expeditionId, dinoId: command.targetId, speciesId: globalDino ? globalDino.speciesId : command.speciesId, dinoLevel: globalDino ? globalDino.level : command.dinoLevel, heroIds: command.itemIds, troops: command.huntTroops, travelSec: command.travelSec },
      nowMs,
      Math.random,
      ctx.reserved
    );
    if (!r.ok) return reject(ledger, completed, nowMs, r.code, r.error);
    if (globalDino) globalDino.engagedBy = { uid, marchId: r.job.id, arriveAt: r.job.arriveAt, victory: r.job.victory };
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'hunt_recall') {
    const r = recallHunt(ledger, command.expeditionId, nowMs);
    if (!r.ok) return reject(ledger, completed, nowMs, r.code, r.error);
    if (dinos) releaseDino(dinos, r.job.dinoId, r.job.id);
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'hunt_collect') {
    const r = collectHunt(ledger, command.expeditionId, nowMs);
    if (!r.ok) return reject(ledger, completed, nowMs, r.code, r.error);
    return {
      ledger,
      response: {
        ...snapshot(ledger, completed, nowMs),
        huntCollected: { id: r.job.id, victory: r.job.victory, resources: { ...r.job.resources }, items: { ...r.job.items }, xp: r.job.xp },
      },
    };
  }

  if (command.type === 'gather_start') {
    // Sammelstellen sind eine gemeinsame Welt: Ohne sie (Tests/Altmodus) gibt es kein Sammeln über den Server.
    if (!nodes) return reject(ledger, completed, nowMs, 'no_node', 'Unbekannte Sammelstelle.');
    const req = { marchId: command.expeditionId, nodeId: command.targetId, heroIds: command.itemIds, troops: command.huntTroops, travelSec: command.travelSec, acceptShieldLoss: command.acceptShieldLoss };
    const r = isFireChunkId(command.targetId)
      ? startFireChunk(ledger, ctx.fireRain, req, nowMs, Math.random, ctx.reserved)
      : startGather(ledger, nodes, uid, req, nowMs, Math.random, ctx.reserved);
    if (!r.ok) return reject(ledger, completed, nowMs, r.code, r.error);
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'gather_recall') {
    const r = recallGather(ledger, nodes, uid, command.expeditionId, nowMs);
    if (!r.ok) return reject(ledger, completed, nowMs, r.code, r.error);
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'gather_collect') {
    const r = collectGather(ledger, command.expeditionId, nowMs);
    if (!r.ok) return reject(ledger, completed, nowMs, r.code, r.error);
    return {
      ledger,
      response: {
        ...snapshot(ledger, completed, nowMs),
        gatherCollected: { id: r.job.id, resource: r.job.resource, amount: r.job.amount, items: { ...r.job.items }, xp: r.job.xp, ...(r.job.recalled ? { recalled: true } : {}) },
      },
    };
  }

  if (command.type === 'delve_start') {
    const req = { marchId: command.expeditionId, depth: command.depth, heroIds: command.itemIds, troops: command.huntTroops, travelSec: command.travelSec };
    const r = startDelve(ledger, ctx.cave, req, nowMs, Math.random, ctx.reserved);
    if (!r.ok) return reject(ledger, completed, nowMs, r.code, r.error);
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'delve_collect') {
    const r = collectDelve(ledger, command.expeditionId, nowMs);
    if (!r.ok) return reject(ledger, completed, nowMs, r.code, r.error);
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), delveCollected: { ...r.job, items: r.items } } };
  }

  if (command.type === 'stamina_claim') {
    if (!ledger.world) return reject(ledger, completed, nowMs, 'no_world', 'Ausdauer ist noch nicht abgeglichen.');
    const w = ledger.world;
    const s = { stamina: w.stamina, regenAt: w.staminaRegenAt, marketClaimAt: w.marketClaimAt };
    const r = claimMarketStamina(s, marketLevel(ledger), nowMs);
    if (!r.ok) return reject(ledger, completed, nowMs, r.reason ?? 'cooldown', r.reason === 'no_marketplace' ? 'Baue zuerst den Marktplatz!' : 'Die nächste Lieferung ist noch nicht bereit.');
    w.stamina = s.stamina;
    w.marketClaimAt = s.marketClaimAt;
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), staminaGained: r.gained } };
  }

  if (command.type === 'expedition_collect') {
    if (!ledger.expeditions) return reject(ledger, completed, nowMs, 'no_expeditions', 'Expeditionen sind noch nicht abgeglichen.');
    const idx = ledger.expeditions.active.findIndex((j) => j.id === command.expeditionId);
    const job = idx >= 0 ? ledger.expeditions.active[idx] : undefined;
    if (!job) return reject(ledger, completed, nowMs, 'no_expedition', 'Expedition nicht gefunden.');
    if (!job.completed || !job.loot) return reject(ledger, completed, nowMs, 'not_ready', 'Die Expedition ist noch unterwegs.');
    for (const key of RESOURCE_KEYS) ledger.resources[key] += job.loot[key];
    const items: Record<string, number> = { ...(job.items ?? {}) };
    if (items[ASH_ITEM]) {
      // Tageslimit: was darüber liegt, verfällt
      const ash = grantExpeditionAsh(ledger.ashDaily, items[ASH_ITEM], nowMs);
      ledger.ashDaily = ash.daily;
      items[ASH_ITEM] = ash.granted;
    }
    addPlayDrop(ledger, items, expeditionDrop(job.targetId), nowMs, Math.random);
    if (ledger.inventory) {
      for (const [id, q] of Object.entries(items)) ledger.inventory[id] = (ledger.inventory[id] || 0) + q;
      if (job.heroXp) ledger.inventory.heroXp = (ledger.inventory.heroXp || 0) + job.heroXp;
    }
    // Verletzte bucht der Server, sonst wären sie beim nächsten Speichern wieder gesund.
    if (job.injured > 0) {
      const still = nowMs < ledger.pop.injuryHealsAt ? ledger.pop.injured || 0 : 0;
      ledger.pop.injured = still + job.injured;
      ledger.pop.injuryHealsAt = nowMs + EXPEDITION_RECOVERY_MS;
    }
    ledger.expeditions.active.splice(idx, 1);
    return {
      ledger,
      response: {
        ...snapshot(ledger, completed, nowMs),
        expeditionCollected: {
          id: job.id,
          targetId: job.targetId,
          loot: { ...job.loot },
          items,
          heroXp: job.heroXp ?? 0,
          injured: job.injured,
          speciesId: job.speciesId ?? null,
        },
      },
    };
  }

  if (command.type === 'gift_redeem') {
    const code = normalizeGiftCode(String(command.code ?? ''));
    if (!code) return reject(ledger, completed, nowMs, 'empty_code', 'Bitte gib einen Geschenkcode ein.');
    const adminOnly = code === 'ADMINTEST2026' || code === 'TEMPO2026';
    const def = adminOnly && !ctx.allowAdminGiftCodes ? undefined : GIFT_CODE_CATALOG[code] ?? ctx.lookupGiftCode?.(code);
    if (!def) return reject(ledger, completed, nowMs, 'invalid_code', `Geschenkcode „${code}“ ist ungültig oder abgelaufen.`);
    const used = ledger.giftCodes ?? [];
    if (used.includes(code)) return reject(ledger, completed, nowMs, 'already_redeemed', `Der Code „${code}“ wurde bereits eingelöst.`);
    const resources: Partial<Record<ResourceKey, number>> = {};
    for (const key of RESOURCE_KEYS) {
      const n = Math.floor(Number(def.resources?.[key] || 0));
      if (n > 0) {
        resources[key] = n;
        ledger.resources[key] += n;
      }
    }
    const sapphires = Math.max(0, Math.floor(Number(def.sapphires || 0)));
    if (sapphires > 0 && typeof ledger.sapphires === 'number') ledger.sapphires += sapphires;
    const items = (def.items ?? []).map((it) => ({ id: it.id, label: it.label, quantity: Math.max(0, Math.floor(Number(it.quantity) || 0)) }));
    for (const it of items) {
      if (it.quantity <= 0) continue;
      if (isRouletteGift(it.id)) ledger.roulette = addRouletteGift(ledger.roulette, it.id, it.quantity);
      else if (ledger.inventory) ledger.inventory[it.id] = (ledger.inventory[it.id] || 0) + it.quantity;
    }
    ledger.giftCodes = [...used, code]; // nie kürzen: ein vergessener Code ginge noch einmal
    // Hatte der Bot dieses Geschenk schon reserviert, wird es jetzt eingelöst und darf nicht ein zweites Mal ankommen
    if (ledger.pendingGifts?.some((g) => g.code === code)) {
      const left = ledger.pendingGifts.filter((g) => g.code !== code);
      if (left.length) ledger.pendingGifts = left;
      else delete ledger.pendingGifts;
    }
    return {
      ledger,
      response: {
        ...snapshot(ledger, completed, nowMs),
        gift: { code, title: def.title, summary: def.summary, body: def.body, sender: def.sender, rewards: { resources, sapphires, items } },
      },
    };
  }

  if (command.type === 'support_bonfire') {
    // Gleiche Werte wie supportNeighborBonfire in gameRuntime.js
    if (ledger.resources.wood + COST_TOLERANCE < 20) return reject(ledger, completed, nowMs, 'resources', 'Nicht genug Holz.');
    ledger.resources.wood = Math.max(0, ledger.resources.wood - 20);
    ledger.ember = Math.min(100, ledger.ember + 8);
    ledger.morale = Math.min(100, ledger.morale + 3);
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'weekly_claim') {
    if (!ledger.inventory || typeof ledger.sapphires !== 'number') {
      return reject(ledger, completed, nowMs, 'not_synced', 'Rucksack ist noch nicht abgeglichen.');
    }
    const tier = typeof command.tier === 'number' ? command.tier : NaN;
    const claim = weeklyClaim(ledger.weekly, tier, nowMs);
    if (!claim.ok) {
      const msg: Record<string, string> = {
        invalid_tier: 'Ungültige Belohnungsstufe.',
        not_enough_points: 'Dafür fehlen noch Wochenziele.',
        already_claimed: 'Diese Belohnung hast du diese Woche schon abgeholt.',
      };
      return reject(ledger, completed, nowMs, claim.code, msg[claim.code] ?? 'Nicht möglich.');
    }
    const hourly = hourlyProduction(
      { resources: ledger.resources, ember: ledger.ember, morale: ledger.morale, pop: ledger.pop, buildings: ledger.buildings },
      ledger.inputs
    );
    const reward = weeklyReward(tier, hourly, weekIndex(nowMs))!;
    for (const key of RESOURCE_KEYS) ledger.resources[key] += reward.resources[key];
    ledger.sapphires += reward.sapphires;
    addItems(reward.items, stableSupply(ledger, WEEKLY_SUPPLY[tier] as Record<string, number>));
    for (const [id, n] of Object.entries(reward.items)) ledger.inventory[id] = (ledger.inventory[id] || 0) + n;
    ledger.weekly = claim.state;
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), weeklyClaimed: { tier, reward } } };
  }

  if (command.type === 'shop_buy') {
    // Ohne echte Bezahlung nur im Testbetrieb
    if (!ctx.allowTestShop) return reject(ledger, completed, nowMs, 'shop_unavailable', 'Der Shop ist noch nicht verfügbar.');
    const pkg = OFFER_PACKAGES.find((p) => p.id === command.targetId);
    if (!pkg) return reject(ledger, completed, nowMs, 'invalid_offer', 'Unbekanntes Angebot.');
    if (!ledger.inventory || typeof ledger.sapphires !== 'number') {
      return reject(ledger, completed, nowMs, 'not_synced', 'Rucksack ist noch nicht abgeglichen.');
    }
    if (pkg.heroShards && !ledger.heroes) return reject(ledger, completed, nowMs, 'not_synced', 'Helden sind noch nicht abgeglichen.');
    const bought = ledger.shopPurchases?.[pkg.id] ?? 0;
    const owned = Boolean(pkg.unlocksSecondBuildQueue && build.secondQueuePermanent);
    if (owned || (pkg.purchaseLimit !== null && bought >= pkg.purchaseLimit)) {
      return reject(ledger, completed, nowMs, 'sold_out', 'Dieses Angebot ist bereits ausgeschöpft.');
    }
    for (const key of RESOURCE_KEYS) ledger.resources[key] += Math.max(0, Math.floor(Number(pkg.resources?.[key] || 0)));
    ledger.sapphires += Math.max(0, Math.floor(Number(pkg.sapphires || 0)));
    for (const it of pkg.items ?? []) ledger.inventory[it.id] = (ledger.inventory[it.id] || 0) + it.quantity;
    for (const [heroId, n] of Object.entries(pkg.heroShards ?? {})) {
      if (!HERO_ROSTER[heroId]) continue;
      const heroes = ledger.heroes!;
      const hs = (heroes[heroId] ??= createInitialHeroState());
      hs.shards = Math.min(1_000_000, hs.shards + Math.max(0, Math.floor(n)));
    }
    if (pkg.unlocksSecondBuildQueue) {
      build.secondQueuePermanent = true;
      build.secondQueueUntil = 0;
    }
    ledger.shopPurchases = { ...ledger.shopPurchases, [pkg.id]: bought + 1 };
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'march_boost') {
    const itemId = String(command.itemId ?? '');
    const pct = MARCH_BOOSTS[itemId];
    if (!pct) return reject(ledger, completed, nowMs, 'invalid_item', 'Das ist kein Tempo-Item.');
    const have = ledger.inventory?.[itemId] ?? 0;
    if (!ledger.inventory || have < 1) return reject(ledger, completed, nowMs, 'no_item', 'Kein Tempo-Item im Rucksack.');
    const marchId = String(command.expeditionId ?? '');
    const hunt = ledger.world?.hunts.find((h) => h.id === marchId);
    const gather = ledger.world?.gathers?.find((g) => g.id === marchId);
    const delve = ledger.world?.delves?.find((d) => d.id === marchId);
    let done = false;
    if (hunt) {
      done = boostHunt(hunt, nowMs, pct);
      // Der Saurier weiß, wann der Trupp ankommt
      const engaged = dinos?.[hunt.dinoId]?.engagedBy;
      if (done && engaged && engaged.uid === uid && engaged.marchId === marchId) engaged.arriveAt = hunt.arriveAt;
    } else if (gather) {
      done = boostGather(gather, nowMs, pct);
      const claim = nodes?.[gather.nodeId]?.pending?.find((c) => c.uid === uid && c.marchId === marchId);
      if (done && claim) claim.arriveAt = gather.arriveAt;
      const chunk = ctx.fireRain?.chunks.find((c) => c.id === gather.nodeId);
      if (done && chunk) chunk.takenUntil = gather.gatherEndsAt;
    } else if (delve) {
      done = boostDelve(delve, nowMs, pct);
    } else {
      done = ctx.boostAttack?.(marchId, pct) || ctx.boostJoin?.(marchId, pct) || false;
    }
    if (!done) return reject(ledger, completed, nowMs, 'no_march', 'Dieser Marsch ist nicht (mehr) unterwegs.');
    ledger.inventory[itemId] = have - 1;
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'attack_recall') {
    const horns = ledger.inventory?.[RECALL_HORN] ?? 0;
    const sapphires = ledger.sapphires ?? 0;
    if (command.payment !== 'item' && command.payment !== 'sapphires') return reject(ledger, completed, nowMs, 'invalid_payment', 'Unbekannte Zahlungsart.');
    const byHorn = command.payment === 'item';
    if (!ledger.inventory || (byHorn && horns < 1)) return reject(ledger, completed, nowMs, 'no_item', 'Kein Rückruf-Horn im Rucksack.');
    if (!byHorn && horns > 0) return reject(ledger, completed, nowMs, 'has_item', 'Du hast noch ein Rückruf-Horn.');
    if (!byHorn && sapphires < RECALL_SAPPHIRES) return reject(ledger, completed, nowMs, 'sapphires', 'Nicht genügend Saphire.');
    if (!ctx.recallAttack?.(String(command.expeditionId ?? ''))) return reject(ledger, completed, nowMs, 'no_march', 'Dieser Marsch ist nicht (mehr) unterwegs.');
    if (byHorn) {
      ledger.inventory[RECALL_HORN] = horns - 1;
      return { ledger, response: snapshot(ledger, completed, nowMs) };
    }
    ledger.sapphires = sapphires - RECALL_SAPPHIRES;
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), sapphiresSpent: RECALL_SAPPHIRES } };
  }

  if (command.type === 'rally_boost') {
    const itemId = String(command.itemId ?? '');
    const pct = Object.hasOwn(RALLY_BOOSTS, itemId) ? RALLY_BOOSTS[itemId] : 0;
    if (!pct) return reject(ledger, completed, nowMs, 'invalid_item', 'Das ist kein Rallye-Tempo.');
    const have = ledger.inventory?.[itemId] ?? 0;
    if (!ledger.inventory || have < 1) return reject(ledger, completed, nowMs, 'no_item', 'Kein Rallye-Tempo im Rucksack.');
    const no = ctx.boostRally ? ctx.boostRally(String(command.expeditionId ?? ''), pct) : { code: 'no_march', error: 'Diese Rallye ist gerade nicht unterwegs.' };
    if (no) return reject(ledger, completed, nowMs, no.code, no.error);
    ledger.inventory[itemId] = have - 1;
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'shield_buy' || command.type === 'shield_use') {
    const itemId = typeof command.itemId === 'string' && Object.hasOwn(SHIELD_ITEMS, command.itemId) ? command.itemId : null;
    if (!itemId) return reject(ledger, completed, nowMs, 'invalid_item', 'Unbekannter Feuerring.');
    if (!ledger.inventory) return reject(ledger, completed, nowMs, 'no_item', 'Kein Feuerring im Rucksack.');
    const shield = SHIELD_ITEMS[itemId];
    const have = ledger.inventory[itemId] || 0;
    if (command.type === 'shield_buy') {
      const sapphires = ledger.sapphires ?? 0;
      if (sapphires < shield.sapphires) return reject(ledger, completed, nowMs, 'sapphires', 'Nicht genügend Saphire.');
      ledger.sapphires = sapphires - shield.sapphires;
      ledger.inventory[itemId] = have + 1;
      return { ledger, response: { ...snapshot(ledger, completed, nowMs), sapphiresSpent: shield.sapphires } };
    }
    if (have < 1) return reject(ledger, completed, nowMs, 'no_item', 'Kein Feuerring im Rucksack.');
    const lockedMs = (ledger.shieldLockUntil ?? 0) - nowMs;
    if (lockedMs > 0) return reject(ledger, completed, nowMs, 'shield_locked', `Nach deinem Angriff kannst du noch ${Math.ceil(lockedMs / 60_000)} Minuten keinen Feuerring aktivieren.`);
    ledger.inventory[itemId] = have - 1;
    // Ein neuer Ring ersetzt den alten
    ledger.shieldUntil = nowMs + shield.seconds * 1000;
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  // Spähen: geschützte Ziele sind tabu, und wer selbst späht, verliert seinen Schild
  if (command.type === 'shield_spy') {
    if (shieldRemainingMs(ctx.targetShieldUntil, nowMs) > 0) {
      return reject(ledger, completed, nowMs, 'target_shielded', 'Die Siedlung ist durch einen Feuerring geschützt.');
    }
    if (shieldRemainingMs(ledger.shieldUntil, nowMs) > 0 && !command.acceptShieldLoss) return reject(ledger, completed, nowMs, 'shield_warning', SHIELD_WARNING);
    dropShieldForAttack(ledger, nowMs);
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'teleport') {
    // Das Ziel prüft der Server vorher (settlementPlacement.ts), hier zählt nur das Item
    const have = ledger.inventory?.teleportItem ?? 0;
    if (!ledger.inventory || have < 1) return reject(ledger, completed, nowMs, 'no_teleport', 'Kein Siedlungs-Teleport im Rucksack.');
    ledger.inventory.teleportItem = have - 1;
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'rename') {
    // Name und `free` prüft der Server vorher (checkRename), hier geht es nur ums Bezahlen
    if (command.payment === 'token') {
      const have = ledger.inventory?.nameToken ?? 0;
      if (!ledger.inventory || have < 1) return reject(ledger, completed, nowMs, 'no_item', 'Kein Namens-Token im Inventar vorhanden. Nutze stattdessen 500 Saphire.');
      ledger.inventory.nameToken = have - 1;
      return { ledger, response: snapshot(ledger, completed, nowMs) };
    }
    if (command.payment === 'sapphires') {
      const have = ledger.sapphires ?? 0;
      if (have < RENAME_SAPPHIRES) return reject(ledger, completed, nowMs, 'sapphires', 'Nicht genügend Saphire.');
      ledger.sapphires = have - RENAME_SAPPHIRES;
      return { ledger, response: { ...snapshot(ledger, completed, nowMs), sapphiresSpent: RENAME_SAPPHIRES } };
    }
    if (command.payment !== 'free') return reject(ledger, completed, nowMs, 'invalid_payment', 'Unbekannte Zahlungsart.');
    return { ledger, response: snapshot(ledger, completed, nowMs) };
  }

  if (command.type === 'vip_use_token') {
    const pts = typeof command.itemId === 'string' ? VIP_TOKEN_POINTS[command.itemId] : undefined;
    if (!pts) return reject(ledger, completed, nowMs, 'invalid_item', 'Unbekanntes VIP-Token.');
    if (!ledger.vip || !ledger.inventory) return reject(ledger, completed, nowMs, 'no_vip', 'VIP-Konto noch nicht abgeglichen.');
    const have = ledger.inventory[command.itemId as string] || 0;
    const wanted = Math.floor(Number(command.count));
    const count = Math.min(have, Number.isFinite(wanted) && wanted > 0 ? wanted : 1);
    if (count < 1) return reject(ledger, completed, nowMs, 'no_item', 'Dieses Token ist nicht im Rucksack.');
    ledger.inventory[command.itemId as string] = have - count;
    ledger.vip.points += pts * count;
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), vipGain: pts * count, crateCount: count } };
  }

  if (command.type === 'vip_buy_points') {
    if (!ledger.vip) return reject(ledger, completed, nowMs, 'no_vip', 'VIP-Konto noch nicht abgeglichen.');
    const pts = Math.floor(Number(command.points));
    if (!Number.isFinite(pts) || pts < 1) return reject(ledger, completed, nowMs, 'invalid_points', 'Ungültige Punktzahl.');
    let cost: number | undefined = VIP_SAPPHIRE_PACKAGES[pts];
    if (cost === undefined) {
      const needed = vipPointsNeededForNext(ledger.vip.points);
      if (needed > 0 && pts === needed) cost = vipFillCost(pts);
    }
    if (cost === undefined) return reject(ledger, completed, nowMs, 'invalid_points', 'Dieses Punktepaket gibt es nicht.');
    const have = ledger.sapphires ?? 0;
    if (have < cost) return reject(ledger, completed, nowMs, 'sapphires', 'Nicht genügend Saphire.');
    ledger.sapphires = have - cost;
    ledger.vip.points += pts;
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), vipGain: pts, sapphiresSpent: cost } };
  }

  if (command.type === 'vip_claim_daily') {
    if (!ledger.vip) return reject(ledger, completed, nowMs, 'no_vip', 'VIP-Konto noch nicht abgeglichen.');
    const today = dayKeyUtc(nowMs);
    if (ledger.vip.dailyClaimDay === today) {
      return reject(ledger, completed, nowMs, 'already_claimed', 'Heute bereits abgeholt.');
    }
    const gain = vipDailyPoints(getVipRule(ledger.vip.points).level);
    ledger.vip.dailyClaimDay = today;
    ledger.vip.points += gain;
    return { ledger, response: { ...snapshot(ledger, completed, nowMs), vipGain: gain } };
  }

  if (command.type === 'claim_daily_login') {
    if (!ledger.daily || !ledger.inventory) return reject(ledger, completed, nowMs, 'no_daily', 'Login-Belohnung noch nicht abgeglichen.');
    const today = dayKeyUtc(nowMs);
    if (ledger.daily.lastClaimDay === today) {
      return reject(ledger, completed, nowMs, 'already_claimed', 'Heute bereits abgeholt.');
    }
    const day = (ledger.daily.streak % 7) + 1;
    const reward = DAILY_LOGIN_REWARD_RULES.find((r) => r.day === day) || DAILY_LOGIN_REWARD_RULES[0];
    const items: Record<string, number> = {};
    for (const pkg of reward.packages) {
      items[pkg.itemId] = (items[pkg.itemId] || 0) + pkg.count;
      ledger.inventory[pkg.itemId] = (ledger.inventory[pkg.itemId] || 0) + pkg.count;
    }
    ledger.sapphires = (ledger.sapphires ?? 0) + reward.sapphires;
    ledger.daily = { lastClaimDay: today, streak: ledger.daily.streak + 1, total: ledger.daily.total + 1 };
    return {
      ledger,
      response: { ...snapshot(ledger, completed, nowMs), dailyReward: { day: reward.day, sapphires: reward.sapphires, items } },
    };
  }

  return reject(ledger, completed, nowMs, 'unknown_command', 'Unbekannter Befehl.');
}
