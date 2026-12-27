/**
 * Ankunft von Sammeltrupps an der Stelle (Aufgabe 10, Etappe D3). Läuft auf dem Server, sobald die Ankunftszeit erreicht ist.
 *
 * - Ein Trupp pro Stelle: Wer zuerst ankommt und eine freie Stelle vorfindet, besetzt sie und reserviert seine Menge.
 * - Kommt ein Trupp bei einer besetzten Stelle an, kämpft er. Kampfkraft aus dem Buch (zum Start berechnet), Glücksfaktor ±12 %.
 *   Verliert der Angreifer: er kehrt ohne Beute zurück. Gewinnt er: der Besetzer behält nur den Fortschritt, den Rest bekommt der Angreifer.
 * - Wurde die Stelle inzwischen neu gesetzt, kommt der Trupp mit leeren Händen zurück.
 */
import type { SpawnAllowed } from '../shared/worldDinos.ts';
import { homeTravelSec, skillResourceBonus } from '../shared/heroSkills.ts';
import { dropShieldForAttack } from '../shared/shieldRules.ts';
import type { EconomyLedgerDTO, GatherJobDTO } from '../shared/apiTypes.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { getVipRule } from '../shared/vipRules.ts';
import { gatherCarryCapacity, gatherDurationSec, gatherSpeedMult } from '../shared/gatherRules.ts';
import { nodeStatsFor, type WorldNodeDTO } from '../shared/worldNodes.ts';
import { squadLossFactor } from './economyCombat.ts';
import { giveBackToNode, settleNodes, takeFromNode, type NodeWorld } from './nodeWorld.ts';

export interface LedgerAccess {
  get(uid: string): EconomyLedgerDTO | undefined;
  put(uid: string, ledger: EconomyLedgerDTO): void;
}

const findJob = (l: EconomyLedgerDTO | undefined, marchId: string): GatherJobDTO | undefined => l?.world?.gathers?.find((g) => g.id === marchId);

const homeMs = (ledger: EconomyLedgerDTO, job: GatherJobDTO) => homeTravelSec(job.travelSec, job.heroIds, ledger.heroes) * 1000;
/** Aus einer Einheit der Stelle werden mit den Helden im Trupp so viele (1.12 = 12 % mehr). */
const yieldFactor = (ledger: EconomyLedgerDTO, job: GatherJobDTO) => 1 + skillResourceBonus(job.heroIds, ledger.heroes, 'gather', job.resource);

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
function occupy(node: WorldNodeDTO, nodes: NodeWorld, ledger: EconomyLedgerDTO, job: GatherJobDTO, atMs: number): void {
  const soldiers = TROOP_TYPES.reduce((a, t) => a + job.troops[t], 0);
  const want = Math.min(node.remaining, gatherCarryCapacity(node.capacity, job.heroIds.length, job.troops, ledger.inputs.completedTechs));
  if (want <= 0) return sendHomeEmpty(ledger, job, atMs);
  const speed = gatherSpeedMult(node.resource, job.heroIds.length, soldiers, getVipRule(ledger.vip?.points ?? 0).resProdPct, ledger.inputs.completedTechs,
    skillResourceBonus(job.heroIds, ledger.heroes, 'gatherSpeed', node.resource));
  const gatherSec = gatherDurationSec(node.capacity, nodeStatsFor(node.resource, node.level).baseGatherSec, want, speed);
  const gatherEndsAt = atMs + gatherSec * 1000;
  const taken = takeFromNode(nodes, node.id, want, gatherEndsAt);
  if (!taken.ok) return sendHomeEmpty(ledger, job, atMs);
  job.amount = Math.round(taken.taken * yieldFactor(ledger, job));
  job.gatherEndsAt = gatherEndsAt;
  job.returnAt = gatherEndsAt + homeMs(ledger, job);
  job.resolved = true;
  node.holder = { uid: '', marchId: job.id, arriveAt: atMs, gatherEndsAt };
}

/** Kampf um die Stelle. Gibt zurück, ob der Angreifer gewonnen hat. */
function contest(
  node: WorldNodeDTO, nodes: NodeWorld, atMs: number, rand: () => number,
  atk: { uid: string; ledger: EconomyLedgerDTO; job: GatherJobDTO },
  def: { uid: string; ledger: EconomyLedgerDTO; job: GatherJobDTO }
): boolean {
  // Auch wer erst bei der Ankunft auf einen Besetzer trifft, greift an
  dropShieldForAttack(atk.ledger, atMs);
  const atkPower = Math.max(10, atk.job.squadPower);
  const defPower = Math.max(10, def.job.squadPower);
  const attackerWon = atkPower * (0.88 + rand() * 0.24) >= defPower * (0.88 + rand() * 0.24);
  const ratio = attackerWon ? atkPower / defPower : defPower / atkPower;
  const winnerLoss = Math.max(0.05, Math.min(0.18, 0.17 - (ratio - 1) * 0.08));
  const loserLoss = Math.max(0.16, Math.min(0.36, 0.22 + (ratio - 1) * 0.1));
  const atkLoss = (attackerWon ? winnerLoss : loserLoss) * squadLossFactor(atk.ledger, atk.job.heroIds, 'pvp');
  const defLoss = (attackerWon ? loserLoss : winnerLoss) * squadLossFactor(def.ledger, def.job.heroIds, 'pvp');
  atk.job.contest = { role: 'attacker', won: attackerWon, ownPower: atkPower, otherPower: defPower, ownLossRate: Number(atkLoss.toFixed(3)), otherUid: def.uid, at: atMs };
  def.job.contest = { role: 'defender', won: !attackerWon, ownPower: defPower, otherPower: atkPower, ownLossRate: Number(defLoss.toFixed(3)), otherUid: atk.uid, at: atMs };
  if (!attackerWon) {
    sendHomeEmpty(atk.ledger, atk.job, atMs);
    return false;
  }
  // Besetzer vertrieben: behält den Fortschritt, der Rest geht zurück in den Vorrat
  const span = Math.max(1000, def.job.gatherEndsAt - def.job.arriveAt);
  const progress = Math.max(0, Math.min(0.95, (atMs - def.job.arriveAt) / span));
  const factor = yieldFactor(def.ledger, def.job);
  const reserved = Math.round(def.job.amount / factor);
  const collected = Math.floor(reserved * progress);
  giveBackToNode(nodes, node.id, reserved - collected);
  def.job.amount = Math.round(collected * factor);
  if (collected <= 0) { def.job.items = {}; def.job.xp = 0; }
  def.job.gatherEndsAt = atMs;
  def.job.returnAt = atMs + homeMs(def.ledger, def.job);
  delete node.holder;
  return true;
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
  allowed?: SpawnAllowed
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
        const won = contest(node, nodes, d.arriveAt, rand, { uid: d.uid, ledger, job }, { uid: h!.uid, ledger: defLedger, job: defJob });
        ledgers.put(h!.uid, defLedger);
        if (won) {
          occupy(node, nodes, ledger, job, d.arriveAt);
          if (node.holder) node.holder.uid = d.uid;
        }
      } else {
        occupy(node, nodes, ledger, job, d.arriveAt);
        if (node.holder) node.holder.uid = d.uid;
      }
    }
    ledgers.put(d.uid, ledger);
  }
  for (const x of settleNodes(nodes, nowMs, settlements, rand, dinoPoints, allowed)) touched.set(x.id, x);
  return [...touched.values()];
}
