/**
 * Ankunft und Rückruf von Sammeltrupps (Aufgabe 10, Etappe D3). Die Ankunft läuft auf dem Server, sobald ihre Zeit erreicht ist.
 *
 * - Ein Trupp pro Stelle: Wer zuerst ankommt und eine freie Stelle vorfindet, besetzt sie und reserviert seine Menge.
 * - Kommt ein Trupp bei einer besetzten Stelle an, kämpft er. Kampfkraft aus dem Buch (zum Start berechnet), Glücksfaktor ±12 %.
 *   Verliert der Angreifer: er kehrt ohne Beute zurück. Gewinnt er: der Besetzer behält nur den Fortschritt, den Rest bekommt der Angreifer.
 *   Beide Seiten haben Verwundete, niemand fällt. Der Server zieht sie vom Trupp ab und bucht sie; `onFight` meldet den Kampf für die Berichte.
 * - Wurde die Stelle inzwischen neu gesetzt, kommt der Trupp mit leeren Händen zurück.
 */
import type { SpawnAllowed } from '../shared/worldDinos.ts';
import { homeTravelSec, skillResourceBonus } from '../shared/heroSkills.ts';
import { isFireChunkId } from '../shared/fireRain.ts';
import { dropShieldForAttack } from '../shared/shieldRules.ts';
import type { EconomyLedgerDTO, GatherJobDTO } from '../shared/apiTypes.ts';
import { boostSupply, COMPANION_ITEMS, companionLethality, companionLossFactor, gatherSupply } from '../shared/companionRules.ts';
import { addItems, stableSupply } from './economyCompanions.ts';
import { addPlayDrop, gatherDrop } from '../shared/playDrops.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { getVipRule } from '../shared/vipRules.ts';
import { gatherCarryCapacity, gatherDurationSec, gatherSpeedMult, gatherYieldBonus } from '../shared/gatherRules.ts';
import { nodeStatsFor, type WorldNodeDTO } from '../shared/worldNodes.ts';
import { squadLossFactor } from './economyCombat.ts';
import { gatherSquadPower } from './economyGather.ts';
import { queueCasualties } from './economyTroops.ts';
import { giveBackToNode, settleNodes, takeFromNode, type NodeWorld } from './nodeWorld.ts';

export interface LedgerAccess {
  get(uid: string): EconomyLedgerDTO | undefined;
  put(uid: string, ledger: EconomyLedgerDTO): void;
}

const findJob = (l: EconomyLedgerDTO | undefined, marchId: string): GatherJobDTO | undefined => l?.world?.gathers?.find((g) => g.id === marchId);

const homeMs = (ledger: EconomyLedgerDTO, job: GatherJobDTO) => homeTravelSec(job.travelSec, job.heroIds, ledger.heroes) * 1000;

/** Trupp kehrt ohne Beute zurück. */
function sendHomeEmpty(ledger: EconomyLedgerDTO, job: GatherJobDTO, atMs: number): void {
  job.amount = 0;
  job.items = {};
  job.xp = 0;
  job.gatherEndsAt = atMs;
  job.returnAt = atMs + homeMs(ledger, job);
  job.resolved = true;
}

/** Trupp besetzt die Stelle: Menge reservieren, Sammelzeit und Rückkehr festlegen. */
function occupy(node: WorldNodeDTO, nodes: NodeWorld, ledger: EconomyLedgerDTO, job: GatherJobDTO, atMs: number, rand: () => number): void {
  const soldiers = TROOP_TYPES.reduce((a, t) => a + job.troops[t], 0);
  const want = Math.min(node.remaining, gatherCarryCapacity(node.capacity, job.heroIds.length, job.troops, ledger.inputs.completedTechs));
  if (want <= 0) return sendHomeEmpty(ledger, job, atMs);
  const speed = gatherSpeedMult(node.resource, job.heroIds.length, soldiers, getVipRule(ledger.vip?.points ?? 0).resProdPct, ledger.inputs.completedTechs,
    skillResourceBonus(job.heroIds, ledger.heroes, 'gatherSpeed', node.resource));
  const gatherSec = gatherDurationSec(node.capacity, nodeStatsFor(node.resource, node.level).baseGatherSec, want, speed);
  const gatherEndsAt = atMs + gatherSec * 1000;
  const taken = takeFromNode(nodes, node.id, want, gatherEndsAt);
  if (!taken.ok) return sendHomeEmpty(ledger, job, atMs);
  const yieldMult = 1 + gatherYieldBonus(job, job.heroIds, job.troops, ledger.heroes, ledger.troops?.tiers) + (job.companion?.bonus.gather ?? 0) / 100;
  if (yieldMult > 1) job.yieldMult = yieldMult;
  job.amount = Math.round(taken.taken * yieldMult);
  addPlayDrop(ledger, job.items, gatherDrop(node.level, taken.taken / node.capacity), atMs, rand);
  addItems(job.items, stableSupply(ledger, boostSupply(gatherSupply(node.level, taken.taken / node.capacity), job.companion?.bonus.gather, rand) as Record<string, number>));
  job.gatherEndsAt = gatherEndsAt;
  job.returnAt = gatherEndsAt + homeMs(ledger, job);
  job.resolved = true;
  node.holder = { uid: '', marchId: job.id, arriveAt: atMs, gatherEndsAt };
}

/**
 * Das Sammeln endet vorzeitig: Der Trupp behält, was er schon hat, der Rest gehört wieder der Stelle, und sie ist frei.
 * Gibt zurück, welcher Anteil der Arbeit geschafft war.
 */
function breakOff(node: WorldNodeDTO | undefined, nodes: NodeWorld | undefined, ledger: EconomyLedgerDTO, job: GatherJobDTO, atMs: number, maxShare = 1): number {
  const share = Math.max(0, Math.min(maxShare, (atMs - job.arriveAt) / Math.max(1000, job.gatherEndsAt - job.arriveAt)));
  const factor = job.yieldMult ?? 1;
  const reserved = Math.round(job.amount / factor);
  const collected = Math.floor(reserved * share);
  if (node && nodes) {
    giveBackToNode(nodes, node.id, reserved - collected);
    delete node.holder;
  }
  job.amount = Math.round(collected * factor);
  // Geschliffene Steine gibt es nur anteilig, sonst lohnte sich ein sofortiger Rückruf
  const stones = job.items[COMPANION_ITEMS.stone];
  if (stones) job.items = { ...job.items, [COMPANION_ITEMS.stone]: Math.floor(stones * share) };
  job.gatherEndsAt = atMs;
  job.returnAt = atMs + homeMs(ledger, job);
  return share;
}

export interface NodeFightSide {
  uid: string;
  ledger: EconomyLedgerDTO;
  job: GatherJobDTO;
}
/** Ein entschiedener Kampf um eine Stelle. Kampfkraft, Ausgang und Verwundete stehen in `job.contest` beider Trupps. */
export interface NodeFight {
  node: WorldNodeDTO;
  atMs: number;
  attacker: NodeFightSide;
  defender: NodeFightSide;
}

/** Zieht die Verwundeten vom Trupp ab und merkt sie fürs Krankenzelt vor. Im nächsten Kampf und beim Tragen zählt nur, wer übrig ist. */
function wound({ ledger, job }: NodeFightSide, rate: number, atMs: number): GatherJobDTO['troops'] {
  const lost = { slinger: 0, clubman: 0, dinorider: 0 };
  const left = { ...job.troops };
  for (const t of TROOP_TYPES) {
    lost[t] = Math.min(left[t], Math.round(left[t] * rate)) || (rate >= 0.08 && left[t] >= 2 ? 1 : 0);
    left[t] -= lost[t];
  }
  const before = gatherSquadPower(ledger, job.heroIds, job.troops);
  if (before > 0) job.squadPower = Math.round((job.squadPower * gatherSquadPower(ledger, job.heroIds, left)) / before);
  job.troops = left;
  if (TROOP_TYPES.some((t) => lost[t] > 0)) queueCasualties(ledger, { id: `gather:${atMs}:${job.id}`, mode: 'infirmary', troops: lost });
  return lost;
}

/** Kampf um die Stelle. Gibt zurück, ob der Angreifer gewonnen hat. */
function contest(node: WorldNodeDTO, nodes: NodeWorld, atMs: number, rand: () => number, atk: NodeFightSide, def: NodeFightSide): boolean {
  // Auch wer erst bei der Ankunft auf einen Besetzer trifft, greift an
  dropShieldForAttack(atk.ledger, atMs);
  const atkPower = Math.max(10, atk.job.squadPower);
  const defPower = Math.max(10, def.job.squadPower);
  const attackerWon = atkPower * (0.88 + rand() * 0.24) >= defPower * (0.88 + rand() * 0.24);
  const ratio = attackerWon ? atkPower / defPower : defPower / atkPower;
  const winnerLoss = Math.max(0.05, Math.min(0.18, 0.17 - (ratio - 1) * 0.08));
  const loserLoss = Math.max(0.16, Math.min(0.36, 0.22 + (ratio - 1) * 0.1));
  const atkLoss = (attackerWon ? winnerLoss : loserLoss) * squadLossFactor(atk.ledger, atk.job.heroIds, 'pvp') * companionLossFactor(atk.job.companion?.bonus) * companionLethality(def.job.companion?.bonus);
  const defLoss = (attackerWon ? loserLoss : winnerLoss) * squadLossFactor(def.ledger, def.job.heroIds, 'pvp') * companionLossFactor(def.job.companion?.bonus) * companionLethality(atk.job.companion?.bonus);
  atk.job.contest = { role: 'attacker', won: attackerWon, ownPower: atkPower, otherPower: defPower, otherUid: def.uid, at: atMs, lost: wound(atk, atkLoss, atMs) };
  def.job.contest = { role: 'defender', won: !attackerWon, ownPower: defPower, otherPower: atkPower, otherUid: atk.uid, at: atMs, lost: wound(def, defLoss, atMs) };
  if (!attackerWon) {
    sendHomeEmpty(atk.ledger, atk.job, atMs);
    return false;
  }
  breakOff(node, nodes, def.ledger, def.job, atMs, 0.95);
  if (def.job.amount <= 0) { def.job.items = {}; def.job.xp = 0; }
  return true;
}

/**
 * Rückruf durch den Spieler. Auf dem Hinweg dreht der Trupp um, wo er ist. Beim Sammeln bringt er mit, was er schon hat.
 * Knochen gibt es nur für einen vollen Sammelzug: Sonst ließen sie sich mit lauter kurzen Zügen holen.
 */
export function recallGather(
  ledger: EconomyLedgerDTO, nodes: NodeWorld | undefined, uid: string, marchId: string | undefined, nowMs: number
): { ok: true; job: GatherJobDTO } | { ok: false; code: string; error: string } {
  const job = marchId ? findJob(ledger, marchId) : undefined;
  if (!job) return { ok: false, code: 'no_gather', error: 'Sammeltrupp nicht gefunden.' };
  if (isFireChunkId(job.nodeId)) return { ok: false, code: 'no_recall', error: 'Von einem Glutbrocken lässt sich kein Trupp zurückrufen.' };
  const node = nodes?.[job.nodeId];
  if (!job.resolved) {
    if (node?.pending) {
      node.pending = node.pending.filter((c) => !(c.uid === uid && c.marchId === job.id));
      if (node.pending.length === 0) delete node.pending;
    }
    job.xp = 0;
    job.arriveAt = nowMs;
    job.gatherEndsAt = nowMs;
    job.returnAt = nowMs + Math.max(1500, nowMs - job.startedAt);
    job.resolved = true;
    job.items = {};
  } else {
    if (nowMs >= job.gatherEndsAt) return { ok: false, code: 'too_late', error: 'Dieser Sammeltrupp lässt sich nicht mehr zurückrufen.' };
    const mine = node?.spawnVersion === job.nodeVersion && node.holder?.uid === uid && node.holder.marchId === job.id;
    job.xp = Math.floor(job.xp * breakOff(mine ? node : undefined, nodes, ledger, job, nowMs));
    // Geschliffene Steine sind schon gesammelt wie der Rohstoff, breakOff hat sie gekürzt
    const stones = job.items[COMPANION_ITEMS.stone];
    job.items = stones ? { [COMPANION_ITEMS.stone]: stones } : {};
  }
  job.recalled = true;
  return { ok: true, job };
}

/**
 * Alle Trupps auswerten, deren Ankunftszeit erreicht ist (in zeitlicher Reihenfolge), danach leere Stellen neu setzen.
 * Gibt die geänderten Stellen zurück (für die Live-Meldung).
 */
export function resolveNodeArrivals(
  nodes: NodeWorld,
  nowMs: number,
  settlements: Array<{ tileX: number; tileY: number }>,
  rand: () => number,
  ledgers: LedgerAccess,
  dinoPoints?: Array<{ xPct: number; yPct: number }>,
  allowed?: SpawnAllowed,
  onFight?: (fight: NodeFight) => void
): WorldNodeDTO[] {
  const touched = new Map<string, WorldNodeDTO>();
  const due: Array<{ node: WorldNodeDTO; uid: string; marchId: string; arriveAt: number }> = [];
  for (const node of Object.values(nodes)) {
    for (const c of node.pending ?? []) if (c.arriveAt <= nowMs) due.push({ node, ...c });
  }
  due.sort((a, b) => a.arriveAt - b.arriveAt);
  for (const d of due) {
    for (const x of settleNodes(nodes, d.arriveAt, settlements, rand, dinoPoints, allowed)) touched.set(x.id, x);
    const node = d.node;
    node.pending = (node.pending ?? []).filter((c) => !(c.uid === d.uid && c.marchId === d.marchId));
    if (node.pending.length === 0) delete node.pending;
    touched.set(node.id, node);
    const ledger = ledgers.get(d.uid);
    const job = findJob(ledger, d.marchId);
    if (!ledger || !job || job.resolved) continue;
    if (job.nodeVersion !== node.spawnVersion) {
      sendHomeEmpty(ledger, job, d.arriveAt);
    } else {
      const h = node.holder;
      const holderActive = !!h && h.gatherEndsAt > d.arriveAt;
      const defLedger = holderActive ? ledgers.get(h!.uid) : undefined;
      const defJob = holderActive ? findJob(defLedger, h!.marchId) : undefined;
      if (holderActive && defLedger && defJob && defJob.resolved) {
        const attacker = { uid: d.uid, ledger, job };
        const defender = { uid: h!.uid, ledger: defLedger, job: defJob };
        const won = contest(node, nodes, d.arriveAt, rand, attacker, defender);
        ledgers.put(defender.uid, defLedger);
        if (won) {
          occupy(node, nodes, ledger, job, d.arriveAt, rand);
          if (node.holder) node.holder.uid = d.uid;
        }
        onFight?.({ node, atMs: d.arriveAt, attacker, defender });
      } else {
        occupy(node, nodes, ledger, job, d.arriveAt, rand);
        if (node.holder) node.holder.uid = d.uid;
      }
    }
    ledgers.put(d.uid, ledger);
  }
  for (const x of settleNodes(nodes, nowMs, settlements, rand, dinoPoints, allowed)) touched.set(x.id, x);
  return [...touched.values()];
}
