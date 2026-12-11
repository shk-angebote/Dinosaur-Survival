/**
 * Server-Befehle für die Siedlungswirtschaft (M3a, Etappe 1: nur Server, noch nicht vom Browser benutzt).
 * Reine Logik ohne Speicher und Netzwerk, damit sie einfach testbar ist.
 *
 * Der Browser schickt nur eine Absicht ("Gebäude X ausbauen"). Der Server prüft mit seinen eigenen Daten:
 * Gebäudestufen, Voraussetzungen, Bauschleifen, Kosten und Bauzeit. Fertige Ausbauten schließt der Server
 * nach Serverzeit ab, auch wenn der Spieler offline war.
 */
import type {
  BuildJobDTO,
  BuildRewardDTO,
  BuildStateDTO,
  CompletedBuildDTO,
  EconomyCommandRequest,
  EconomyCommandResponse,
  EconomyLedgerDTO,
  ResourceKey,
} from '../shared/apiTypes.ts';
import { BUILDING_RULES, FREE_FINISH_SEC, calcBuildingCost, calcBuildingDuration } from '../shared/buildingRules.ts';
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
import { NEW_SPEEDUP_ITEM_DEFS } from '../shared/giftCodeStore.ts';
import { projectEconomy, type ShadowInputs, type ShadowState } from './economyShadow.ts';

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
export const SECOND_BUILD_QUEUE_SAPPHIRE_COST = 1500;
export const SECOND_BUILD_QUEUE_DURATION_MS = 72 * 60 * 60 * 1000;

export interface CommandContext {
  /** Beschleunigung der Bauzeit durch VIP in Prozent (vorläufig vom Browser gemeldet, wird mit M3c Serverwert). */
  vipBuildSpeedPct?: number;
  /** Zeit in Sekunden, unter der ein Ausbau kostenlos sofort fertig wird (Standard 30, VIP mehr). */
  freeFinishSec?: number;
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
export function advanceLedger(prev: EconomyLedgerDTO, uid: string, nowMs: number): AdvanceResult {
  const ledger = structuredClone(prev);
  ledger.build = sanitizeBuildState(ledger.build);
  const build = ledger.build;
  const completed: CompletedBuildDTO[] = [];
  let t = ledger.atMs;

  for (let guard = 0; guard < 4; guard++) {
    const due = ([
      [1, build.slot1],
      [2, build.slot2],
    ] as const)
      .filter(([, job]) => job && job.endsAt <= nowMs)
      .sort((a, b) => a[1]!.endsAt - b[1]!.endsAt)[0];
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
    ...(ledger.inventory ? { inventory: { ...ledger.inventory } } : {}),
    ...(ledger.vip ? { vip: { ...ledger.vip } } : {}),
    ...(ledger.daily ? { daily: { ...ledger.daily } } : {}),
    completed,
  };
}

export function executeEconomyCommand(
  prev: EconomyLedgerDTO,
  uid: string,
  command: EconomyCommandRequest,
  rawCtx: CommandContext,
  nowMs: number
): CommandResult {
  const adv = advanceLedger(prev, uid, nowMs);
  const ledger = adv.ledger;
  // M3c: Kennt der Server die VIP-Punkte, gelten seine Boni und nicht die Zahlen aus der Anfrage
  const ctx: CommandContext = ledger.vip
    ? (() => {
        const rule = getVipRule(ledger.vip.points);
        return { ...rawCtx, vipBuildSpeedPct: rule.buildSpeedPct, freeFinishSec: rule.freeFinishSec };
      })()
    : rawCtx;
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
    const durSec = calcBuildingDuration(id, req.targetLevel, vip);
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
    const done = advanceLedger(ledger, uid, nowMs);
    return { ledger: done.ledger, response: snapshot(done.ledger, [...completed, ...done.completed], nowMs) };
  }

  const findJob = (buildingId?: string): BuildJobDTO | undefined => {
    const jobs = [build.slot1, build.slot2].filter((j): j is BuildJobDTO => Boolean(j));
    return buildingId ? jobs.find((j) => j.buildingId === buildingId) : jobs.sort((a, b) => a.endsAt - b.endsAt)[0];
  };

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
    const done = advanceLedger(ledger, uid, nowMs);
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
    const done = advanceLedger(ledger, uid, nowMs);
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
    // Heute ohne Zahlungsprüfung (es gibt noch keinen Shop). Wird hier nur festgehalten.
    build.secondQueuePermanent = true;
    build.secondQueueUntil = 0;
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
