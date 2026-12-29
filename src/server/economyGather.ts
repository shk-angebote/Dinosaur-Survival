/**
 * Sammeltrupps im Server-Buch (Aufgabe 10, Etappe D2). Reine Funktionen.
 *
 * - Ein Trupp braucht mindestens einen Helden oder einen Soldaten (kein Sammeln mit Dorfbewohnern).
 * - Beim Start prüft der Server Helden und Truppen im Buch, rechnet Tragekraft, Menge und Sammelzeit selbst und reserviert die Menge
 *   in der gemeinsamen Sammelstellen-Welt. Die Zusatzbeute wird beim Start gewürfelt.
 * - Rohstoffe und Zusatzbeute werden erst bei `gather_collect` gutgeschrieben, frühestens bei der Rückkehr, genau einmal.
 */
import { SHIELD_WARNING, dropShieldForAttack, shieldRemainingMs } from '../shared/shieldRules.ts';
import { marchCapacity, marchSizeError } from '../shared/marchSize.ts';
import type { EconomyLedgerDTO, GatherJobDTO } from '../shared/apiTypes.ts';
import { TROOP_TYPES, type TroopType } from '../shared/troopRules.ts';
import { heroRoleLabel, volcanoSquadPower, type SquadPower, type TroopCounts } from '../shared/combatPower.ts';
import {
  MAX_GATHER_HEROES, MAX_GATHER_TRAVEL_SEC, MIN_GATHER_TRAVEL_SEC, rollGatherBonus,
} from '../shared/gatherRules.ts';
import { DINO_HUNT_STAMINA_COST, MAX_HUNT_MARCHES, MAX_HUNT_TRAVEL_SEC, MIN_HUNT_TRAVEL_SEC } from '../shared/huntRules.ts';
import { type NodeResource } from '../shared/worldNodes.ts';
import { evaluateHuntSquad, homeTroops, troopBonusPct } from './economyCombat.ts';
import { cleanCompanionMarch, companionAttackPct, withCompanionCapacity, withCompanionSpeed, type CompanionId, type CompanionMarchDTO } from '../shared/companionRules.ts';
import { chooseCompanion, spendSkill } from './economyCompanions.ts';
import type { NodeWorld } from './nodeWorld.ts';

const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const zeroTroops = (): Record<TroopType, number> => ({ slinger: 0, clubman: 0, dinorider: 0 });
const RES = ['meat', 'wood', 'stone', 'fur'] as const;

export function cleanCounts(raw: unknown): Record<TroopType, number> {
  const out = zeroTroops();
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  for (const t of TROOP_TYPES) out[t] = Math.max(0, Math.min(10_000_000, Math.floor(num(o[t]))));
  return out;
}

export function cleanGather(raw: unknown): GatherJobDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.nodeId !== 'string') return null;
  const resource = RES.find((x) => x === r.resource);
  if (!resource) return null;
  const items: Record<string, number> = {};
  if (r.items && typeof r.items === 'object') {
    for (const [k, v] of Object.entries(r.items as Record<string, unknown>).slice(0, 10)) {
      const n = Math.floor(num(v));
      if (n > 0 && k.length <= 40) items[k] = Math.min(n, 1_000);
    }
  }
  return {
    id: r.id.slice(0, 64),
    nodeId: r.nodeId.slice(0, 64),
    resource,
    level: Math.max(1, Math.min(8, Math.floor(num(r.level, 1)))),
    heroIds: Array.isArray(r.heroIds) ? r.heroIds.filter((x): x is string => typeof x === 'string').slice(0, MAX_GATHER_HEROES).map((x) => x.slice(0, 20)) : [],
    troops: cleanCounts(r.troops),
    squadPower: Math.max(0, Math.floor(num(r.squadPower))),
    amount: Math.max(0, Math.min(100_000, Math.floor(num(r.amount)))),
    items,
    xp: Math.max(0, Math.min(1_000_000, Math.floor(num(r.xp)))),
    startedAt: num(r.startedAt),
    arriveAt: num(r.arriveAt),
    gatherEndsAt: num(r.gatherEndsAt),
    returnAt: num(r.returnAt),
    travelSec: Math.max(MIN_GATHER_TRAVEL_SEC, Math.min(MAX_GATHER_TRAVEL_SEC, Math.floor(num(r.travelSec, MIN_GATHER_TRAVEL_SEC)))),
    nodeVersion: Math.max(0, Math.floor(num(r.nodeVersion))),
    resolved: r.resolved !== false,
    ...(num(r.yieldMult) > 1 ? { yieldMult: Math.min(5, num(r.yieldMult)) } : {}),
    ...(r.recalled === true ? { recalled: true } : {}),
    ...cleanCompanion(r.companion),
    ...(cleanContest(r.contest) ? { contest: cleanContest(r.contest)! } : {}),
  };
}

/** Begleiter eines gespeicherten Trupps. */
export function cleanCompanion(raw: unknown): { companion?: CompanionMarchDTO } {
  const companion = cleanCompanionMarch(raw);
  return companion ? { companion } : {};
}

function cleanContest(raw: unknown): GatherJobDTO['contest'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const c = raw as Record<string, unknown>;
  if (c.role !== 'attacker' && c.role !== 'defender') return undefined;
  return { role: c.role, won: c.won === true, ownPower: Math.max(0, num(c.ownPower)), otherPower: Math.max(0, num(c.otherPower)), otherUid: typeof c.otherUid === 'string' ? c.otherUid.slice(0, 80) : '', at: num(c.at), lost: cleanCounts(c.lost) };
}

export function cleanGathers(raw: unknown): GatherJobDTO[] {
  return Array.isArray(raw) ? raw.map(cleanGather).filter((j): j is GatherJobDTO => !!j).slice(0, MAX_HUNT_MARCHES) : [];
}

/** Außerhalb des Buchs gebundene Helden und Soldaten (Besatzung im Vulkan). Setzt nur der Server. */
export interface Reservation {
  heroIds: string[];
  troops: Record<TroopType, number>;
  /** Weitere laufende Märsche außerhalb des Buchs (Angriffe auf Siedlungen). */
  marches?: number;
  /** Begleiter in diesen Märschen. */
  companionIds?: CompanionId[];
}

/** Alle Trupps im Buch, die gerade unterwegs sind: Jagden, Sammelzüge und Züge durch die Dino-Höhlen. */
const marches = ({ world: w }: EconomyLedgerDTO) => [...(w?.hunts ?? []), ...(w?.gathers ?? []), ...(w?.delves ?? [])];

/** Helden und Soldaten, die gerade mit einem Trupp unterwegs oder in einer Besatzung sind. */
export function awayHeroes(ledger: EconomyLedgerDTO, reserved?: Reservation): Set<string> {
  return new Set([...(reserved?.heroIds ?? []), ...marches(ledger).flatMap((j) => j.heroIds)]);
}
export function awayTroops(ledger: EconomyLedgerDTO, reserved?: Reservation): Record<TroopType, number> {
  const out = zeroTroops();
  if (reserved) for (const t of TROOP_TYPES) out[t] += reserved.troops[t];
  // Gefallene und Verwundete, die erst beim nächsten Abgleich abgebucht werden
  for (const e of ledger.troops?.pending ?? []) for (const t of TROOP_TYPES) out[t] += e.troops[t];
  for (const j of marches(ledger)) for (const t of TROOP_TYPES) out[t] += j.troops[t];
  return out;
}
/** Soldaten, die im Dorf sind: alle im Buch ohne die, die unterwegs oder gebunden sind. */
export function freeTroops(ledger: EconomyLedgerDTO, reserved?: Reservation): TroopCounts {
  const free = homeTroops(ledger);
  const away = awayTroops(ledger, reserved);
  for (const t of TROOP_TYPES) free[t] = Math.max(0, free[t] - away[t]);
  return free;
}
export const marchCount = (ledger: EconomyLedgerDTO) => marches(ledger).length;
export const isMarching = (ledger: EconomyLedgerDTO, marchId: string) => marches(ledger).some((j) => j.id === marchId);

/**
 * Prüft Ausdauer, Helden und Soldaten eines Kampftrupps (Jagd, Dino-Höhle) und rechnet Kampfkraft und Marschzeit.
 * Helden und Soldaten, die schon unterwegs sind, stehen nicht zur Verfügung. Ausdauer zieht erst der Aufrufer ab.
 */
export function prepareHuntSquad(
  ledger: EconomyLedgerDTO,
  req: { heroIds?: unknown; troops?: unknown; travelSec?: number; companionId?: unknown; companionSkill?: unknown },
  species: { id: string; counterRole: string } | null,
  reserved: Reservation | undefined,
  nowMs: number
): { ok: true; companion?: CompanionMarchDTO; heroIds: string[]; troops: TroopCounts; power: SquadPower; travelSec: number } | { ok: false; code: string; error: string } {
  const stamina = ledger.world?.stamina ?? 0;
  if (stamina < DINO_HUNT_STAMINA_COST) return { ok: false, code: 'stamina', error: `Zu wenig Ausdauer (${Math.floor(stamina)}/${DINO_HUNT_STAMINA_COST}).` };
  const heroIds = Array.isArray(req.heroIds) ? req.heroIds.filter((x): x is string => typeof x === 'string') : [];
  const awayH = awayHeroes(ledger, reserved);
  if (heroIds.some((id) => awayH.has(id))) return { ok: false, code: 'invalid_heroes', error: 'Ein Held ist bereits unterwegs.' };
  const wanted = cleanCounts(req.troops);
  const home = homeTroops(ledger);
  const awayT = awayTroops(ledger, reserved);
  for (const t of TROOP_TYPES) {
    if (wanted[t] > Math.max(0, home[t] - awayT[t])) return { ok: false, code: 'invalid_troops', error: 'Mehr Soldaten als verfügbar.' };
  }
  if (TROOP_TYPES.every((t) => wanted[t] === 0)) return { ok: false, code: 'no_troops', error: 'Wähle mindestens 1 Soldaten.' };
  const chosen = chooseCompanion(ledger, req, reserved, nowMs);
  if (!chosen.ok) return chosen;
  const { companion } = chosen;
  const limit = withCompanionCapacity(marchCapacity(heroIds, ledger.heroes ?? {}, (id) => ledger.inputs.completedTechs.includes(id)), companion?.bonus);
  if (TROOP_TYPES.reduce((a, t) => a + wanted[t], 0) > limit) return { ok: false, code: 'march_size', error: marchSizeError(limit) };
  const squad = evaluateHuntSquad(ledger, heroIds, wanted, species, companionAttackPct(companion?.bonus, 'dinos'));
  if (!squad.ok) return squad;
  const travelSec = Math.max(MIN_HUNT_TRAVEL_SEC, withCompanionSpeed(Math.min(MAX_HUNT_TRAVEL_SEC, Math.floor(num(req.travelSec, MIN_HUNT_TRAVEL_SEC))), companion?.bonus));
  return { ok: true, companion, heroIds: squad.heroIds, troops: wanted, power: squad.power, travelSec };
}

export interface StartGatherRequest {
  marchId?: string;
  nodeId?: string;
  heroIds?: unknown;
  troops?: unknown;
  travelSec?: number;
  acceptShieldLoss?: boolean;
  companionId?: unknown;
  companionSkill?: unknown;
}
export type StartGatherResult = { ok: true; job: GatherJobDTO } | { ok: false; code: string; error: string };
type Squad = Pick<GatherJobDTO, 'heroIds' | 'troops' | 'squadPower' | 'startedAt' | 'arriveAt' | 'travelSec' | 'companion'>;

/** Kampfkraft eines Sammeltrupps. An einer umkämpften Stelle stehen sich Spieler gegenüber. */
export const gatherSquadPower = (ledger: EconomyLedgerDTO, heroIds: string[], troops: TroopCounts, companion?: CompanionMarchDTO): number =>
  volcanoSquadPower(heroIds, troops, ledger.heroes ?? {}, ledger.gear, troopBonusPct(ledger) + companionAttackPct(companion?.bonus, 'players'), false, ledger.inputs.completedTechs, ledger.troops?.tiers);

/** Prüft Helden und Soldaten im Buch und rechnet Kampfkraft und Ankunft. Für Sammelstellen und Glutbrocken gleich. */
export function prepareSquad(
  ledger: EconomyLedgerDTO,
  req: StartGatherRequest,
  nowMs: number,
  reserved?: Reservation
): { ok: true; squad: Squad } | { ok: false; code: string; error: string } {
  const heroes = ledger.heroes ?? {};
  // Helden: freigeschaltet, höchstens 3, keiner doppelt, keiner schon unterwegs
  const ids = Array.isArray(req.heroIds) ? req.heroIds.filter((x): x is string => typeof x === 'string') : [];
  if (ids.length > MAX_GATHER_HEROES || new Set(ids).size !== ids.length) return { ok: false, code: 'invalid_heroes', error: 'Ungültige Heldenauswahl.' };
  const away = awayHeroes(ledger, reserved);
  for (const id of ids) {
    const h = heroes[id];
    if (!h || !h.unlocked || !heroRoleLabel(id) || away.has(id)) return { ok: false, code: 'invalid_heroes', error: 'Ungültige Heldenauswahl.' };
  }
  // Soldaten: nicht mehr als im Dorf (abzüglich der unterwegs befindlichen)
  const wanted = cleanCounts(req.troops);
  const home = homeTroops(ledger);
  const awayT = awayTroops(ledger, reserved);
  for (const t of TROOP_TYPES) {
    if (wanted[t] > Math.max(0, home[t] - awayT[t])) return { ok: false, code: 'invalid_troops', error: 'Mehr Soldaten als verfügbar.' };
  }
  const soldiers = TROOP_TYPES.reduce((a, t) => a + wanted[t], 0);
  if (ids.length === 0 && soldiers === 0) return { ok: false, code: 'no_squad', error: 'Wähle mindestens einen Helden oder Soldaten.' };
  const chosen = chooseCompanion(ledger, req, reserved, nowMs);
  if (!chosen.ok) return chosen;
  const { companion } = chosen;
  const limit = withCompanionCapacity(marchCapacity(ids, heroes, (id) => ledger.inputs.completedTechs.includes(id)), companion?.bonus);
  if (soldiers > limit) return { ok: false, code: 'march_size', error: marchSizeError(limit) };

  const travelSec = Math.max(MIN_GATHER_TRAVEL_SEC, withCompanionSpeed(Math.min(MAX_GATHER_TRAVEL_SEC, Math.floor(num(req.travelSec, MIN_GATHER_TRAVEL_SEC))), companion?.bonus));
  return { ok: true, squad: { heroIds: ids, troops: wanted, squadPower: gatherSquadPower(ledger, ids, wanted, companion), startedAt: nowMs, arriveAt: nowMs + travelSec * 1000, travelSec, ...(companion ? { companion } : {}) } };
}

export function startGather(
  ledger: EconomyLedgerDTO,
  nodes: NodeWorld,
  uid: string,
  req: StartGatherRequest,
  nowMs: number,
  rand: () => number,
  reserved?: Reservation
): StartGatherResult {
  const w = ledger.world;
  if (!w) return { ok: false, code: 'no_world', error: 'Ausdauer ist noch nicht abgeglichen.' };
  if (!ledger.heroes || !ledger.troops) return { ok: false, code: 'no_ledger_data', error: 'Helden/Truppen sind noch nicht abgeglichen.' };
  if (!w.gathers) w.gathers = [];
  const marchId = typeof req.marchId === 'string' ? req.marchId.slice(0, 64) : '';
  const nodeId = typeof req.nodeId === 'string' ? req.nodeId.slice(0, 64) : '';
  const node = nodes[nodeId];
  if (!marchId || !node) return { ok: false, code: 'no_node', error: 'Unbekannte Sammelstelle.' };
  if (isMarching(ledger, marchId)) return { ok: false, code: 'duplicate', error: 'Dieser Marsch läuft bereits.' };
  if (w.gathers.some((g) => g.nodeId === nodeId && (!g.resolved || g.gatherEndsAt > nowMs))) return { ok: false, code: 'node_own_busy', error: 'Hier ist bereits ein eigener Sammeltrupp unterwegs.' };
  if (marchCount(ledger) + (reserved?.marches ?? 0) >= MAX_HUNT_MARCHES) return { ok: false, code: 'busy', error: 'Zu viele Trupps unterwegs.' };
  // Besetzt hält die Stelle, wer sie bei Ankunft zuerst bekommt; ein Trupp, der später eintrifft, kämpft. Eine leere, unbesetzte Stelle ist nicht mehr zu erreichen.
  const holderActive = !!node.holder && node.holder.gatherEndsAt > nowMs;
  if (node.remaining <= 0 && !holderActive && !(node.pending && node.pending.length)) return { ok: false, code: 'node_empty', error: 'Diese Sammelstelle ist bereits erschöpft.' };

  const prepared = prepareSquad(ledger, req, nowMs, reserved);
  if (!prepared.ok) return prepared;
  const { arriveAt } = prepared.squad;
  const bonus = rollGatherBonus(node.level, rand);
  const job: GatherJobDTO = {
    id: marchId, nodeId, resource: node.resource as NodeResource, level: node.level,
    ...prepared.squad,
    // Menge und Zeiten stehen erst nach der Ankunft fest (nodeArrivals.ts)
    amount: 0, items: bonus.items, xp: bonus.xp,
    gatherEndsAt: arriveAt, returnAt: arriveAt, nodeVersion: node.spawnVersion, resolved: false,
  };
  // An einer fremd besetzten Stelle wird gekämpft: Das ist ein Angriff auf einen Spieler
  if (holderActive && node.holder!.uid !== uid) {
    if (shieldRemainingMs(ledger.shieldUntil, nowMs) > 0 && !req.acceptShieldLoss) return { ok: false, code: 'shield_warning', error: SHIELD_WARNING };
    dropShieldForAttack(ledger, nowMs);
  }
  w.gathers.push(job);
  spendSkill(ledger, job.companion, nowMs);
  (node.pending ??= []).push({ uid, marchId, arriveAt });
  return { ok: true, job };
}

export type CollectGatherResult = { ok: true; job: GatherJobDTO } | { ok: false; code: string; error: string };

/** Ertrag abholen: frühestens bei der Rückkehr, genau einmal. */
export function collectGather(ledger: EconomyLedgerDTO, marchId: string | undefined, nowMs: number): CollectGatherResult {
  const w = ledger.world;
  if (!w) return { ok: false, code: 'no_world', error: 'Märsche sind noch nicht abgeglichen.' };
  const idx = (w.gathers ?? []).findIndex((g) => g.id === marchId);
  if (idx < 0) return { ok: false, code: 'no_gather', error: 'Sammeltrupp nicht gefunden.' };
  const job = w.gathers![idx];
  if (!job.resolved || nowMs < job.returnAt) return { ok: false, code: 'not_ready', error: 'Der Sammeltrupp ist noch unterwegs.' };
  ledger.resources[job.resource] += job.amount;
  if (ledger.inventory) {
    for (const [id, q] of Object.entries(job.items)) ledger.inventory[id] = (ledger.inventory[id] || 0) + q;
    if (job.xp > 0) ledger.inventory.heroXp = (ledger.inventory.heroXp || 0) + job.xp;
  }
  w.gathers!.splice(idx, 1);
  return { ok: true, job };
}
