/**
 * Kampf um die Dino-Höhlen: Losschicken, Ankunft und Einzug (docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md).
 * Ein einzelner Trupp läuft über dieselbe Liste wie Angriffe auf Siedlungen (pvpAttacks.ts), eine Rallye über die der
 * Rallyes. Geprüft wird beim Start und noch einmal bei der Ankunft, dann mit dem Stand von dort. Verluste bucht der
 * Server sofort beim Kampf.
 */
import type { PvpAttackDTO, TroopCasualtyDTO } from '../shared/apiTypes.ts';
import { caveRefusal } from '../shared/caveBattle.ts';
import { isCaveId } from '../shared/caveSpots.ts';
import { SETTLEMENT_FOOTPRINT_SIZE } from '../shared/gameConfig.ts';
import { ledgerRallyCapacity } from '../shared/marchSize.ts';
import { isRallyDueForResolution, rallyArrivesAt, type RallyDTO } from '../shared/rallyEngine.ts';
import { onTimeParticipants } from '../shared/rallyJoin.ts';
import { SHIELD_WARNING, dropShieldForAttack, shieldRemainingMs } from '../shared/shieldRules.ts';
import { volcanoSide, type VolcanoSide } from '../shared/volcanoControl.ts';
import type { VolcanoContribution } from '../shared/volcanoGarrison.ts';
import { assaultCave, type Cave, type CaveWorld } from './caves.ts';
import { mailCompanions } from '../shared/companionReport.ts';
import type { BattleReport } from '../shared/battleReport.ts';
import { WORLD_GRID_COLS, WORLD_GRID_ROWS } from '../shared/worldDinos.ts';
import { fortressBattle, withBattle } from './battleFighters.ts';
import { caveAttackerMail, caveDefenderMail, caveRestMail, caveReturnMail, splitFallen } from './caveReports.ts';
import { fortressLossFactor, garrisonContribution } from './economyCombat.ts';
import { queueCasualties } from './economyTroops.ts';
import { refillNest } from './nests.ts';
import { pickSquad, type PvpContext, type StartPvpResult } from './pvpAttacks.ts';
import { powerOf, pvpForce } from './pvpCombat.ts';
import { fortressOutcomes, fromRally } from './rallyTroops.ts';
import type { AssaultResult } from './volcanoAssault.ts';

type Troops = { slinger: number; clubman: number; dinorider: number };
const MAX_HEROES_PER_PLAYER = 3;

export interface CaveContext extends PvpContext {
  caves: CaveWorld;
  /** Schalter DINO_CAVES. */
  cavesOn(): boolean;
  /** false = die Höhle liegt noch im Nebel. */
  caveOpen(cave: Cave): boolean;
  allianceOf(uid: string): { allianceId: string; tag: string; name: string } | undefined;
  /** Ein brennender Feuerring ist beim Kampf erloschen (Karte für alle auffrischen). */
  shieldDropped(uid: string): void;
  /** Testschalter CAVE_EASY: leichte Kammern (economyCaves.ts). */
  easy?: boolean;
}

type Refusal = { ok: false; code: string; error: string };
export type CaveCheck = { ok: true; cave: Cave; side: VolcanoSide; /** Die eigene Allianz sitzt drin: nachfüllen statt kämpfen. */ own: boolean } | Refusal;

const no = (code: string, error: string): Refusal => ({ ok: false, code, error });
const CLOSED = no('cave_closed', 'Der Kampf um die Dino-Höhlen läuft gerade nicht.');

/** Darf dieser Spieler zu dieser Zeit in diese Höhle? Gilt für Einzelangriff und Rallye, beim Start und bei der Ankunft. */
export function caveCheck(cc: CaveContext, uid: string, caveId: unknown, atMs: number): CaveCheck {
  if (!isCaveId(caveId)) return no('no_cave', 'Diese Dino-Höhle gibt es nicht.');
  const { caves: world } = cc;
  const cave = world.caves[caveId];
  if (!cc.cavesOn() || !world.fighting || atMs < world.startsAt || atMs >= world.endsAt) return CLOSED;
  if (!cc.caveOpen(cave)) return no('locked', 'Dieses Gebiet liegt noch im Nebel.');
  const ledger = cc.ledger(uid);
  if (!ledger?.troops) return no('no_ledger', 'Wirtschaft noch nicht abgeglichen.');
  const alliance = cc.allianceOf(uid);
  const side = volcanoSide(uid, tribeName(cc, uid), alliance);
  const own = cave.holderSide === side.key;
  const held = Object.values(world.caves).filter((c) => c.holderSide === side.key).length;
  const refusal = caveRefusal({ allianceId: alliance?.allianceId, bonfire: ledger.buildings.bonfire?.level ?? 0, held, own, previousOwners: world.previousOwners });
  return refusal ? { ok: false, ...refusal } : { ok: true, cave, side, own };
}

const tribeName = (cc: CaveContext, uid: string, fallback = 'Unbekannter Stamm') => cc.settlement(uid)?.tribeName || fallback;
const soldiers = (t: Troops) => t.slinger + t.clubman + t.dinorider;
/** Ein Marsch endet in der Mitte eines Dorfs; mit diesem Feld ist das die Mitte der Höhle. */
const tileOf = (c: Cave) => ({ tileX: c.x - SETTLEMENT_FOOTPRINT_SIZE / 2, tileY: c.y - SETTLEMENT_FOOTPRINT_SIZE / 2 });

export function startCaveAttack(
  cc: CaveContext,
  req: { attackerUid: string; caveId: unknown; heroIds: unknown; troops: unknown; acceptShieldLoss?: boolean },
  nowMs: number
): StartPvpResult {
  const { attackerUid } = req;
  const goal = caveCheck(cc, attackerUid, req.caveId, nowMs);
  if (!goal.ok) return goal;
  const { cave, own } = goal;
  const ledger = cc.ledger(attackerUid)!;
  const picked = pickSquad(cc, attackerUid, ledger, { heroIds: req.heroIds, troops: req.troops }, nowMs);
  if (!picked.ok) return picked;
  if (own) {
    const free = Math.max(0, cave.garrisonCapacity - soldiers(cave.garrisonTroops));
    if (soldiers(picked.troops) > free) return no('garrison_full', `Die Besatzung ist voll (noch ${free} Plätze frei).`);
    const inside = cave.contributions.find((c) => c.uid === attackerUid)?.heroIds.length ?? 0;
    if (inside + picked.heroIds.length > MAX_HEROES_PER_PLAYER) return no('invalid_heroes', 'Höchstens 3 Helden je Spieler in der Besatzung.');
  }
  const targetTile = tileOf(cave);
  const travelMs = Math.max(1, cc.travelSec(attackerUid, targetTile)) * 1000;
  // Vor der Feuerring-Frage: Niemand soll seinen Ring für einen Weg opfern, der zu lang ist
  if (nowMs + travelMs >= cc.caves.endsAt) return no('too_late', 'Dein Trupp käme erst nach dem Kampfende an.');
  if (!own && shieldRemainingMs(ledger.shieldUntil, nowMs) > 0 && !req.acceptShieldLoss) return no('shield_warning', SHIELD_WARNING);

  const attack: PvpAttackDTO = {
    attackId: `pvp_${nowMs}_${Math.floor(cc.rand() * 1e9)}`,
    attackerUid,
    defenderUid: `cave:${cave.id}`,
    attackerName: tribeName(cc, attackerUid),
    defenderName: cave.name,
    targetTile,
    force: pvpForce(ledger, picked.troops, picked.heroIds, undefined, picked.companion),
    startedAt: nowMs,
    arrivesAt: nowMs + travelMs,
    returnsAt: nowMs + travelMs * 2,
    status: 'outbound',
    cave: { caveId: cave.id, startsAt: cc.caves.startsAt },
  };
  cc.attacks.set(attack.attackId, attack);
  if (!own) {
    const paid = { ...ledger };
    dropShieldForAttack(paid, nowMs);
    cc.putLedger(attackerUid, paid);
  }
  return { ok: true, attack };
}

function bookLosses(cc: CaveContext, uid: string, id: string, mode: TroopCasualtyDTO['mode'], troops: Troops): void {
  const ledger = cc.ledger(uid);
  if (!ledger) return;
  const next = structuredClone(ledger);
  queueCasualties(next, { id, mode, troops });
  cc.putLedger(uid, next);
}

/** Wer erst unterwegs einen Ring entzündet hat oder nur nachfüllen wollte, verliert ihn beim Kampf. */
function dropRing(cc: CaveContext, uid: string, atMs: number): void {
  const ledger = cc.ledger(uid);
  const paid = ledger && { ...ledger };
  if (!paid || !dropShieldForAttack(paid, atMs)) return;
  cc.putLedger(uid, paid);
  cc.shieldDropped(uid);
}

type Squad = { troops: Troops; heroIds: string[] };
const goesHome = (rest?: Squad): rest is Squad => rest !== undefined && (soldiers(rest.troops) > 0 || rest.heroIds.length > 0);
const minus = (a: Troops, b?: Troops): Troops => ({
  slinger: a.slinger - (b?.slinger ?? 0), clubman: a.clubman - (b?.clubman ?? 0), dinorider: a.dinorider - (b?.dinorider ?? 0),
});

/**
 * Trupps einer Allianz kommen an: eigene Besatzung drin → nachfüllen, sonst Kampf. Bucht die Verluste beider Seiten und
 * schreibt den Verteidigern. `home`: was von jedem Trupp nicht in der Höhle bleibt, ohne die Verluste.
 * Die Kennung beginnt mit `pvp_`, damit das Spiel die Verluste nicht dem Vulkan zurechnet.
 */
export function enterCave(
  cc: CaveContext,
  goal: { cave: Cave; side: VolcanoSide; own: boolean },
  attackers: VolcanoContribution[],
  leaderUid: string,
  battleId: string,
  atMs: number
): { fight: AssaultResult | null; home: Map<string, Squad>; battle?: BattleReport } {
  const { cave, side, own } = goal;
  const home = new Map<string, Squad>();
  if (own) {
    const insideOf = (uid: string) => cave.contributions.find((c) => c.uid === uid);
    const before = new Map(attackers.map((a) => [a.uid, insideOf(a.uid)?.troops]));
    refillNest(cave, attackers);
    cave.updatedAt = atMs;
    for (const a of attackers) {
      const now = insideOf(a.uid);
      const taken = now && minus(now.troops, before.get(a.uid));
      home.set(a.uid, { troops: minus(a.troops, taken), heroIds: a.heroIds.filter((id) => !now?.heroIds.includes(id)) });
    }
    return { fight: null, home };
  }

  for (const a of attackers) dropRing(cc, a.uid, atMs);
  const fight = assaultCave(cc.caves, cave, attackers, {
    leaderUid,
    side,
    capacity: ledgerRallyCapacity(cc.ledger(leaderUid)),
    lossFactorOf: (uid, heroIds) => fortressLossFactor(cc.ledger(uid), heroIds, atMs),
    rand: () => cc.rand(),
    nowMs: atMs,
  });
  for (const a of attackers) {
    const lost = fight.attackerLost[a.uid];
    bookLosses(cc, a.uid, `${battleId}:a`, fight.won ? 'capacity' : 'split', lost);
    if (!fight.won) home.set(a.uid, { troops: minus(a.troops, lost), heroIds: a.heroIds });
  }
  const attackerName = attackers.find((a) => a.uid === leaderUid)?.name ?? side.name;
  const look = { ledger: (uid: string) => cc.ledger(uid), tag: (uid: string) => cc.allianceOf(uid)?.tag, fallenOf: splitFallen };
  const spot = { x: Math.round((cave.x / 100) * WORLD_GRID_COLS), y: Math.round((cave.y / 100) * WORLD_GRID_ROWS) };
  const battle = fortressBattle(look, fight, attackers, fight.garrison, { uid: leaderUid, name: attackerName }, spot);
  for (const [uid, lost] of Object.entries(fight.defenderLost)) {
    bookLosses(cc, uid, `${battleId}:d`, fight.won ? 'capacity' : 'infirmary', lost);
    cc.mail(uid, withBattle({ ...caveDefenderMail(battleId, cave.name, attackerName, fight, lost, atMs), ...mailCompanions(fight.companions, uid) }, battle, uid, 'defender'));
  }
  return { fight, home, battle };
}

/** Ein einzelner Trupp kommt an. Bleibt er ganz in der Höhle, ist der Marsch zu Ende (false), sonst läuft der Rest heim. */
function caveArrives(cc: CaveContext, a: PvpAttackDTO): boolean {
  const { attackerUid: uid, arrivesAt: at, force } = a;
  a.status = 'returning';
  // Ein Trupp gehört zu dem Kampf, für den er losgezogen ist
  const goal = a.cave!.startsAt === cc.caves.startsAt ? caveCheck(cc, uid, a.cave!.caveId, at) : CLOSED;
  if (!goal.ok) {
    cc.mail(uid, caveReturnMail(a.attackId, a.defenderName, goal.error, at));
    return true;
  }
  const squad = garrisonContribution(
    cc.ledger(uid),
    { uid, name: tribeName(cc, uid, a.attackerName), heroIds: force.heroIds, heroNames: force.heroIds, troops: force.troops },
    Math.round(powerOf(force))
  );
  const { fight, home, battle } = enterCave(cc, goal, [squad], uid, a.attackId, at);
  if (fight) cc.mail(uid, withBattle({ ...caveAttackerMail(a.attackId, a.defenderName, fight, fight.attackerLost[uid], at), ...mailCompanions(fight.companions, uid) }, battle, uid, 'attacker'));
  const rest = home.get(uid);
  if (!goesHome(rest)) {
    cc.attacks.delete(a.attackId);
    return false;
  }
  a.force = { ...force, ...rest };
  if (!fight) cc.mail(uid, caveRestMail(a.attackId, a.defenderName, rest, at));
  return true;
}

/**
 * Eine Rallye kommt an und wird ausgewertet. Danach sind ihre Soldaten in der Höhle oder schon wieder zu Hause, wie am
 * Vulkan. Jeder, der mitgezogen ist, bekommt seinen eigenen Bericht. Kommt es nicht zum Kampf, steht dort der Grund.
 */
function resolveCaveRally(cc: CaveContext, rally: RallyDTO): RallyDTO {
  const { leaderId, target } = rally;
  const at = rallyArrivesAt(rally);
  const onTime = onTimeParticipants(rally);
  const inAlliance = (uid: string) => cc.allianceOf(uid)?.allianceId === rally.allianceId;
  let goal: CaveCheck = CLOSED;
  // Wie der einzelne Trupp gehört sie zu dem Kampf, in dem sie gestartet ist
  if (rally.createdAt >= cc.caves.startsAt) {
    goal = inAlliance(leaderId) ? caveCheck(cc, leaderId, target.targetId, at) : no('no_alliance', 'Der Anführer der Rallye ist nicht mehr in eurer Allianz.');
  }
  let fight: AssaultResult | null = null;
  if (goal.ok) {
    const squads = onTime
      .filter((p) => inAlliance(p.playerId) && cc.ledger(p.playerId)?.troops)
      .map(({ playerId: uid, name, heroIds = [], troops, power }) =>
        garrisonContribution(cc.ledger(uid), { uid, name: tribeName(cc, uid, name), heroIds, heroNames: heroIds, troops: fromRally(troops) }, power));
    const battleId = `pvp_${rally.rallyId}`;
    const entered = enterCave(cc, goal, squads, leaderId, battleId, at);
    fight = entered.fight;
    for (const { uid } of squads) {
      const rest = entered.home.get(uid);
      if (fight) cc.mail(uid, withBattle({ ...caveAttackerMail(battleId, target.targetName, fight, fight.attackerLost[uid], at, true), ...mailCompanions(fight.companions, uid) }, entered.battle, uid, 'attacker'));
      else if (goesHome(rest)) cc.mail(uid, caveRestMail(battleId, target.targetName, rest, at));
    }
  } else {
    for (const p of onTime) cc.mail(p.playerId, caveReturnMail(rally.rallyId, target.targetName, goal.error, at));
  }
  const participantOutcomes = fortressOutcomes(onTime, fight);
  for (const outcome of Object.values(participantOutcomes)) outcome.reported = true;
  return {
    ...rally,
    status: 'resolved',
    volcanoBooked: true,
    battleResult: {
      victory: goal.ok && (goal.own || fight?.won === true),
      ...(goal.ok ? {} : { missed: true }),
      totalRallyPower: fight?.attackerPower ?? onTime.reduce((sum, p) => sum + p.power, 0),
      targetPower: fight?.defenderPower ?? target.power,
      lossRate: fight?.attackerLossRate ?? 0,
      battleTimestamp: at,
      returnEndsAt: at,
      ...(fight?.companions.length ? { companions: fight.companions } : {}),
      participantOutcomes,
    },
  };
}

/**
 * Fällige Trupps und Rallyes kommen an, in der Reihenfolge ihrer Ankunft. `back`: Trupps, die danach heimlaufen.
 * `rallies`: ausgewertete Rallyes, noch zu speichern.
 */
export function caveArrivals(cc: CaveContext, nowMs: number, rallies: Iterable<RallyDTO>): { changed: boolean; back: PvpAttackDTO[]; rallies: RallyDTO[] } {
  const back: PvpAttackDTO[] = [];
  const resolved: RallyDTO[] = [];
  const due: { at: number; arrive: () => void }[] = [];
  for (const a of cc.attacks.values()) {
    if (a.cave && a.status === 'outbound' && a.arrivesAt <= nowMs) due.push({ at: a.arrivesAt, arrive: () => { if (caveArrives(cc, a)) back.push(a); } });
  }
  for (const r of rallies) {
    if (isCaveId(r.target.targetId) && isRallyDueForResolution(r, nowMs)) due.push({ at: rallyArrivesAt(r), arrive: () => { resolved.push(resolveCaveRally(cc, r)); } });
  }
  for (const d of due.sort((a, b) => a.at - b.at)) d.arrive();
  return { changed: due.length > 0, back, rallies: resolved };
}
