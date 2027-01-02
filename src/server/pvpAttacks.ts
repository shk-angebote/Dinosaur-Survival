/**
 * Angriffe auf Spieler-Siedlungen (docs/pvp.md, Etappe 2): Losschicken, Ankunft, Heimkehr.
 * Verteidiger wird bei der Ankunft gebucht, der Angreifer bei der Heimkehr. Bis dahin sind seine Truppen gebunden.
 */
import type { EconomyLedgerDTO, PvpAttackDTO, PvpOverviewDTO } from '../shared/apiTypes.ts';
import { MAX_SQUAD_HEROES } from '../shared/combatPower.ts';
import { MAX_HUNT_MARCHES } from '../shared/huntRules.ts';
import { ledgerMarchCapacity, marchSizeError } from '../shared/marchSize.ts';
import { PVP_DEFEAT_SHIELD_MS, PVP_SCOUT_COST, pvpTargetCheck } from '../shared/pvpRules.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import type { MailEntry } from '../shared/mailboxStore.ts';
import { creditLedger } from './allianceEconomy.ts';
import { activeCompanion, withCompanionCapacity, type CompanionMarchDTO } from '../shared/companionRules.ts';
import { homeTroops } from './economyCombat.ts';
import { advanceLedger } from './economyCommands.ts';
import { awayHeroes, awayTroops, marchCount, type Reservation } from './economyGather.ts';
import { queueCasualties } from './economyTroops.ts';
import { pvpDefender, pvpForce, resolvePvp, type PvpForce, type PvpResult } from './pvpCombat.ts';
import { SHIELD_WARNING, dropShieldForAttack, effectiveShieldUntil, shieldRemainingMs } from '../shared/shieldRules.ts';
import { pvpScoutDetail, pvpScoutAbortMail, pvpScoutMail } from './pvpScout.ts';
import type { PvpBattle } from '../shared/pvpRanking.ts';
import { playerPower } from '../shared/powerRules.ts';
import { fightCompanions, mailCompanions } from '../shared/companionReport.ts';
import { battleFighter, battleTiers, lostPower, withBattle } from './battleFighters.ts';
import type { BattleReport } from '../shared/battleReport.ts';
import { pvpBarricade } from '../shared/pvpRules.ts';
import { pvpAbortMail, pvpAttackerMail, pvpDefenderMail } from './pvpReports.ts';

type Troops = { slinger: number; clubman: number; dinorider: number };
const KEYS = ['meat', 'wood', 'stone', 'fur'] as const;
const troopSum = (t: Troops) => TROOP_TYPES.reduce((s, k) => s + t[k], 0);

export interface PvpContext {
  attacks: Map<string, PvpAttackDTO>;
  ledger(uid: string): EconomyLedgerDTO | undefined;
  putLedger(uid: string, ledger: EconomyLedgerDTO): void;
  settlement(uid: string): { tileX?: number; tileY?: number; tribeName: string } | undefined;
  sameAlliance(a: string, b: string): boolean;
  /** Alles, was außer Jagd und Sammeln gebunden ist, einschließlich laufender Angriffe. */
  reserved(uid: string): Reservation;
  travelSec(attackerUid: string, target: { tileX: number; tileY: number }): number;
  mail(uid: string, mail: MailEntry): void;
  allianceTag?(uid: string): string | undefined;
  rand(): number;
  /** Anfängerschutz-Grenze; nur der Testschalter setzt sie herab. */
  minBonfire?: number;
  /** Ankunft eines Angriffs auf ein Allianz-Bauwerk (structureAttacks.ts); ohne Eintrag werden solche Angriffe abgebrochen. */
  structureArrive?: (attack: PvpAttackDTO) => void;
  /** Nach jedem Kampf um eine Siedlung, für die PvP-Rangliste. */
  battle?: (b: PvpBattle) => void;
}

/** Truppen und Helden, die gerade auf einem Angriff sind. */
export function pvpReservation(attacks: Iterable<PvpAttackDTO>, uid: string): Reservation {
  const troops: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
  const heroIds: string[] = [];
  let marches = 0;
  for (const a of attacks) {
    if (a.attackerUid !== uid) continue;
    marches++;
    heroIds.push(...a.force.heroIds);
    for (const t of TROOP_TYPES) troops[t] += a.force.troops[t];
  }
  return { heroIds, troops, marches };
}

const bonfire = (l: EconomyLedgerDTO) => l.buildings.bonfire?.level ?? 0;

function check(ctx: PvpContext, attackerUid: string, targetUid: string, nowMs: number) {
  const attacker = ctx.ledger(attackerUid);
  const target = ctx.ledger(targetUid);
  const village = ctx.settlement(targetUid);
  if (!attacker?.troops || !target || !village) return { ok: false as const, code: 'target_unknown', error: 'Diese Siedlung ist nicht angreifbar.' };
  return pvpTargetCheck({
    attackerUid,
    targetUid,
    attackerBonfire: bonfire(attacker),
    targetBonfire: bonfire(target),
    sameAlliance: ctx.sameAlliance(attackerUid, targetUid),
    targetShieldUntil: effectiveShieldUntil(target.shieldUntil, village),
    nowMs,
    minBonfire: ctx.minBonfire,
  });
}

/** Prüft Soldaten und Helden eines Angriffs gegen das Wirtschaftsbuch (gemeinsam für Siedlungen und Bauwerke). */
export function pickSquad(
  ctx: Pick<PvpContext, 'reserved'>,
  attackerUid: string,
  ledger: EconomyLedgerDTO,
  req: { heroIds: unknown; troops: unknown },
  nowMs: number
): { ok: true; troops: Troops; heroIds: string[]; companion?: CompanionMarchDTO } | { ok: false; code: string; error: string } {
  const reserved = ctx.reserved(attackerUid);
  const no = (code: string, error: string) => ({ ok: false as const, code, error });
  const raw = (req.troops && typeof req.troops === 'object' ? req.troops : {}) as Partial<Troops>;
  const troops: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
  const home = homeTroops(ledger);
  const gone = awayTroops(ledger, reserved);
  for (const t of TROOP_TYPES) {
    troops[t] = Math.max(0, Math.floor(Number(raw[t]) || 0));
    if (troops[t] > Math.max(0, home[t] - gone[t])) return no('invalid_troops', 'Mehr Soldaten als verfügbar.');
  }
  const total = troops.slinger + troops.clubman + troops.dinorider;
  if (total <= 0) return no('no_squad', 'Mindestens 1 Einheit erforderlich.');

  const heroIds = Array.isArray(req.heroIds) ? req.heroIds.filter((x): x is string => typeof x === 'string') : [];
  const away = awayHeroes(ledger, reserved);
  if (heroIds.length > MAX_SQUAD_HEROES || new Set(heroIds).size !== heroIds.length || heroIds.some((id) => !ledger.heroes?.[id]?.unlocked || away.has(id))) {
    return no('invalid_heroes', 'Ein Held ist nicht verfügbar.');
  }
  const companion = activeCompanion(ledger.companions, nowMs);
  const limit = withCompanionCapacity(ledgerMarchCapacity(ledger, heroIds), companion?.bonus);
  if (total > limit) return no('march_size', marchSizeError(limit));
  if (marchCount(ledger) + (reserved.marches ?? 0) >= MAX_HUNT_MARCHES) return no('busy', 'Zu viele Trupps unterwegs.');
  return { ok: true, troops, heroIds, ...(companion ? { companion } : {}) };
}

export type StartPvpResult = { ok: true; attack: PvpAttackDTO } | { ok: false; code: string; error: string };

export function startPvpAttack(
  ctx: PvpContext,
  req: { attackerUid: string; targetUid: string; heroIds: unknown; troops: unknown; acceptShieldLoss?: boolean },
  nowMs: number
): StartPvpResult {
  const { attackerUid, targetUid } = req;
  const allowed = check(ctx, attackerUid, targetUid, nowMs);
  if (!allowed.ok) return allowed;
  const ledger = ctx.ledger(attackerUid)!;
  const no = (code: string, error: string): StartPvpResult => ({ ok: false, code, error });
  const picked = pickSquad(ctx, attackerUid, ledger, req, nowMs);
  if (!picked.ok) return picked;
  const { troops, heroIds, companion } = picked;

  if (shieldRemainingMs(ledger.shieldUntil, nowMs) > 0 && !req.acceptShieldLoss) return no('shield_warning', SHIELD_WARNING);
  const village = ctx.settlement(targetUid)!;
  const targetTile = { tileX: Number(village.tileX) || 0, tileY: Number(village.tileY) || 0 };
  const travelMs = Math.max(1, ctx.travelSec(attackerUid, targetTile)) * 1000;
  const attack: PvpAttackDTO = {
    attackId: `pvp_${nowMs}_${Math.floor(ctx.rand() * 1e9)}`,
    attackerUid,
    defenderUid: targetUid,
    attackerName: ctx.settlement(attackerUid)?.tribeName || 'Unbekannter Stamm',
    defenderName: village.tribeName || 'Unbekannter Stamm',
    targetTile,
    force: pvpForce(ledger, troops, heroIds, 'attack', companion),
    startedAt: nowMs,
    arrivesAt: nowMs + travelMs,
    returnsAt: nowMs + travelMs * 2,
    status: 'outbound',
  };
  ctx.attacks.set(attack.attackId, attack);
  // Wer angreift, verliert seinen Feuerring
  const paid = { ...ledger };
  dropShieldForAttack(paid, nowMs);
  ctx.putLedger(attackerUid, paid);
  return { ok: true, attack };
}

/** Spähtrupp losschicken: kostet Fleisch und den eigenen Feuerring, der Bericht kommt bei der Ankunft. */
export function startPvpScout(ctx: PvpContext, req: { attackerUid: string; targetUid: string; acceptShieldLoss?: boolean }, nowMs: number): StartPvpResult {
  const { attackerUid, targetUid } = req;
  const no = (code: string, error: string): StartPvpResult => ({ ok: false, code, error });
  if (attackerUid === targetUid) return no('own_settlement', 'Das ist deine eigene Siedlung.');
  const ledger = ctx.ledger(attackerUid);
  const target = ctx.ledger(targetUid);
  const village = ctx.settlement(targetUid);
  if (!ledger?.troops || !target?.troops || !village) return no('target_unknown', 'Diese Siedlung lässt sich nicht ausspähen.');
  if (shieldRemainingMs(effectiveShieldUntil(target.shieldUntil, village), nowMs) > 0) return no('target_shielded', 'Die Siedlung ist durch einen Feuerring geschützt.');
  const debits = ledger.pendingDebits ?? {};
  if ((ledger.resources.meat || 0) - (debits.meat || 0) < PVP_SCOUT_COST) return no('no_meat', 'Nicht genug Fleisch zum Spähen.');
  if (marchCount(ledger) + (ctx.reserved(attackerUid).marches ?? 0) >= MAX_HUNT_MARCHES) return no('busy', 'Zu viele Trupps unterwegs.');

  if (shieldRemainingMs(ledger.shieldUntil, nowMs) > 0 && !req.acceptShieldLoss) return no('shield_warning', SHIELD_WARNING);
  const targetTile = { tileX: Number(village.tileX) || 0, tileY: Number(village.tileY) || 0 };
  // Späher sind schneller als ein Heer
  const travelMs = Math.max(5, Math.round(ctx.travelSec(attackerUid, targetTile) * 0.55)) * 1000;
  const attack: PvpAttackDTO = {
    attackId: `pvp_${nowMs}_${Math.floor(ctx.rand() * 1e9)}`,
    scout: true,
    attackerUid,
    defenderUid: targetUid,
    attackerName: ctx.settlement(attackerUid)?.tribeName || 'Unbekannter Stamm',
    defenderName: village.tribeName || 'Unbekannter Stamm',
    targetTile,
    force: { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 }, heroBase: 0, troopBase: 0, bonusPct: 0, lossFactor: 1 },
    startedAt: nowMs,
    arrivesAt: nowMs + travelMs,
    returnsAt: nowMs + travelMs * 2,
    status: 'outbound',
  };
  ctx.attacks.set(attack.attackId, attack);
  const paid = { ...ledger };
  dropShieldForAttack(paid, nowMs);
  ctx.putLedger(attackerUid, { ...paid, pendingDebits: { ...debits, meat: (debits.meat || 0) + PVP_SCOUT_COST } });
  return { ok: true, attack };
}

/**
 * Trupp auf dem Hinweg umdrehen lassen: Er läuft von dort, wo er gerade ist, in derselben Zeit zurück. Den erloschenen Feuerring gibt es nicht wieder.
 * null, wenn es nichts (mehr) umzudrehen gibt.
 */
export function recallAttack(
  attacks: Map<string, PvpAttackDTO>, uid: string, attackId: string,
  home: { xPct: number; yPct: number }, target: { xPct: number; yPct: number }, nowMs: number,
): PvpAttackDTO | null {
  const a = attacks.get(attackId);
  if (!a || a.attackerUid !== uid || a.scout || a.status !== 'outbound' || nowMs >= a.arrivesAt) return null;
  const gone = Math.max(0, nowMs - a.startedAt);
  const done = Math.min(1, gone / Math.max(1, a.arrivesAt - a.startedAt));
  a.turned = { xPct: home.xPct + (target.xPct - home.xPct) * done, yPct: home.yPct + (target.yPct - home.yPct) * done };
  a.status = 'returning';
  a.arrivesAt = nowMs;
  a.returnsAt = nowMs + Math.max(1000, gone);
  return a;
}

/** Was ein Spieler von den laufenden Angriffen sehen darf: seine eigenen und die, die auf ihn zulaufen. */
export function pvpOverview(attacks: Iterable<PvpAttackDTO>, uid: string, allianceId?: string | null): PvpOverviewDTO {
  const out: PvpOverviewDTO = { own: [], incoming: [] };
  for (const a of attacks) {
    if (a.attackerUid === uid) {
      const { attackId, defenderName, targetTile, startedAt, arrivesAt, returnsAt } = a;
      const cave = a.cave && { caveId: a.cave.caveId, back: a.status === 'returning' };
      out.own.push({ ...(a.scout ? { scout: true } : {}), ...(cave ? { cave } : {}), ...(a.turned ? { turned: a.turned } : {}), attackId, defenderName, targetTile, heroIds: a.force.heroIds, troops: a.force.troops, startedAt, arrivesAt, returnsAt });
    } else if (a.defenderUid === uid && a.status === 'outbound') {
      // Auch ein Spähtrupp wird gemeldet (gelbe Warnung statt roter)
      out.incoming.push({ attackId: a.attackId, attackerName: a.attackerName, arrivesAt: a.arrivesAt, ...(a.scout ? { scout: true } : {}) });
    } else if (allianceId && a.structure?.allianceId === allianceId && a.status === 'outbound') {
      // Angriff auf ein Bauwerk der eigenen Allianz: jedes Mitglied wird gewarnt
      const { kind } = a.structure;
      out.incoming.push({ attackId: a.attackId, attackerName: a.attackerName, arrivesAt: a.arrivesAt, structure: { kind, tileX: a.targetTile.tileX, tileY: a.targetTile.tileY } });
    }
  }
  return out;
}

/** Angriffe aus der Weltdatei laden; unvollständige Einträge fallen weg. */
export function loadPvpAttacks(raw: unknown): Map<string, PvpAttackDTO> {
  const out = new Map<string, PvpAttackDTO>();
  if (!Array.isArray(raw)) return out;
  for (const a of raw as PvpAttackDTO[]) {
    if (!a || typeof a.attackId !== 'string' || typeof a.attackerUid !== 'string' || typeof a.defenderUid !== 'string') continue;
    if (!a.force?.troops || !Array.isArray(a.force.heroIds) || !a.targetTile) continue;
    if (!Number.isFinite(a.arrivesAt) || !Number.isFinite(a.returnsAt)) continue;
    out.set(a.attackId, a);
  }
  return out;
}

/** Ankunft. Gibt zurück, ob der Verteidiger einen Feuerwall bekommen hat. */
/** Spähtrupp angekommen: Bericht mit dem Stand von jetzt; das Ziel merkt nichts und verliert nichts. */
function scoutArrives(ctx: PvpContext, a: PvpAttackDTO, moved: boolean): void {
  const at = a.arrivesAt;
  const target = ctx.ledger(a.defenderUid);
  if (moved || !target?.troops || !ctx.settlement(a.defenderUid) || shieldRemainingMs(effectiveShieldUntil(target.shieldUntil, ctx.settlement(a.defenderUid)), at) > 0) {
    ctx.mail(a.attackerUid, pvpScoutAbortMail(a));
    return;
  }
  const copy = structuredClone(target);
  const now = advanceLedger(copy, a.defenderUid, at).ledger.resources;
  const resources = { meat: 0, wood: 0, stone: 0, fur: 0 };
  for (const k of KEYS) resources[k] = Math.max(0, (now[k] || 0) - (target.pendingDebits?.[k] || 0));
  const detail = pvpScoutDetail(copy, {
    reserved: ctx.reserved(a.defenderUid),
    nowMs: at,
    resources,
    name: a.defenderName,
    allianceTag: ctx.allianceTag?.(a.defenderUid),
    tile: a.targetTile,
  });
  ctx.mail(a.attackerUid, pvpScoutMail(a, detail));
}

function settlementBattle(
  ctx: PvpContext, a: PvpAttackDTO, atk: EconomyLedgerDTO | undefined, def: EconomyLedgerDTO,
  defence: PvpForce, r: PvpResult, village: { tileX?: number; tileY?: number } | undefined,
): BattleReport {
  const home = ctx.settlement(a.attackerUid);
  const atkTag = ctx.allianceTag?.(a.attackerUid);
  const defTag = ctx.allianceTag?.(a.defenderUid);
  const barricade = def.buildings.barricade?.level ?? 0;
  const wall = pvpBarricade(barricade);
  const fighter = (uid: string, name: string, tag: string | undefined, f: PvpForce, ledger: EconomyLedgerDTO | undefined, side: 'attack' | 'defense') => {
    const lethality = f.companion?.bonus.lethality ?? 0;
    return battleFighter(ledger, { uid, name, tag, heroIds: f.heroIds, troops: f.troops, companion: f.companion }, side, {
      lossFactor: side === 'defense' ? f.lossFactor * (1 - wall.lossCutPct / 100) : f.lossFactor,
      extra: { ...(lethality > 0 ? { lethality } : {}), ...(side === 'defense' && wall.pct > 0 ? { barricade: wall.pct } : {}) },
    });
  };
  const fallen = troopSum(r.attackerFallen);
  return {
    role: 'attacker',
    attackerWon: r.won,
    x: a.targetTile.tileX,
    y: a.targetTile.tileY,
    attacker: {
      name: a.attackerName, ...(atkTag ? { tag: atkTag } : {}), uid: a.attackerUid,
      ...(home ? { x: Number(home.tileX) || 0, y: Number(home.tileY) || 0 } : {}),
      power: r.attackerPower, powerLost: lostPower(atk, a.force.heroIds, r.attackerLost, a.force.bonusPct),
      fallen, injured: troopSum(r.attackerLost) - fallen,
      troops: a.force.troops, tiers: battleTiers([{ ledger: atk, troops: a.force.troops }]),
      fighters: [fighter(a.attackerUid, a.attackerName, atkTag, a.force, atk, 'attack')],
    },
    defender: {
      name: a.defenderName, ...(defTag ? { tag: defTag } : {}), uid: a.defenderUid,
      x: Number(village?.tileX) || 0, y: Number(village?.tileY) || 0,
      power: r.defenderPower, powerLost: lostPower(def, defence.heroIds, r.defenderLost, defence.bonusPct),
      fallen: 0, injured: troopSum(r.defenderLost),
      troops: defence.troops, tiers: battleTiers([{ ledger: def, troops: defence.troops }]),
      fighters: [fighter(a.defenderUid, a.defenderName, defTag, defence, def, 'defense')],
    },
  };
}

function arrive(ctx: PvpContext, a: PvpAttackDTO): boolean {
  a.status = 'returning';
  const at = a.arrivesAt;
  const village = ctx.settlement(a.defenderUid);
  const moved = village && ((Number(village.tileX) || 0) !== a.targetTile.tileX || (Number(village.tileY) || 0) !== a.targetTile.tileY);
  if (a.scout) {
    scoutArrives(ctx, a, Boolean(moved));
    return false;
  }
  if (a.structure) {
    ctx.structureArrive?.(a);
    return false;
  }
  if (moved || !check(ctx, a.attackerUid, a.defenderUid, at).ok) {
    ctx.mail(a.attackerUid, pvpAbortMail(a));
    return false;
  }
  const def = structuredClone(ctx.ledger(a.defenderUid)!);
  const open = def.pendingDebits ?? {};
  const now = advanceLedger(def, a.defenderUid, at).ledger.resources;
  const resources = { meat: 0, wood: 0, stone: 0, fur: 0 };
  for (const k of KEYS) resources[k] = Math.max(0, (now[k] || 0) - (open[k] || 0));

  const defence = pvpDefender(def, ctx.reserved(a.defenderUid), at);
  const result = resolvePvp({
    attacker: a.force,
    defender: defence,
    barricadeLevel: def.buildings.barricade?.level ?? 0,
    warehouseLevel: def.buildings.warehouse?.level ?? 0,
    resources,
    rand: () => ctx.rand(),
  });
  const attackerLedger = ctx.ledger(a.attackerUid);
  if (attackerLedger) {
    const owned = troopSum(homeTroops(def));
    const homeShare = owned > 0 ? troopSum(defence.troops) / owned : 0;
    ctx.battle?.({
      attackerUid: a.attackerUid, defenderUid: a.defenderUid, won: result.won,
      attackerTotal: playerPower(attackerLedger).total, defenderTotal: playerPower(def).total,
      squadPower: result.attackerPower, defencePower: result.defenderPower, defenderHomeShare: homeShare, nowMs: at,
    });
  }
  a.lost = result.attackerLost;
  a.fallen = result.attackerFallen;
  a.loot = result.loot;

  if (TROOP_TYPES.some((t) => result.defenderLost[t] > 0)) {
    queueCasualties(def, { id: `${a.attackId}:d`, mode: 'infirmary', troops: result.defenderLost });
  }
  if (KEYS.some((k) => result.loot[k] > 0)) {
    def.pendingDebits = { ...open };
    for (const k of KEYS) if (result.loot[k] > 0) def.pendingDebits[k] = (open[k] || 0) + result.loot[k];
  }
  if (result.won) def.shieldUntil = Math.max(def.shieldUntil ?? 0, at + PVP_DEFEAT_SHIELD_MS);
  ctx.putLedger(a.defenderUid, def);

  const companions = fightCompanions(
    [{ uid: a.attackerUid, name: a.attackerName, companion: a.force.companion }],
    [{ uid: a.defenderUid, name: a.defenderName, companion: defence.companion }]
  );
  const battle = settlementBattle(ctx, a, attackerLedger, def, defence, result, village);
  ctx.mail(a.attackerUid, withBattle({ ...pvpAttackerMail(a, result), ...mailCompanions(companions, a.attackerUid) }, battle, a.attackerUid, 'attacker'));
  ctx.mail(a.defenderUid, withBattle({ ...pvpDefenderMail(a, result), ...mailCompanions(companions, a.defenderUid) }, battle, a.defenderUid, 'defender'));
  return result.won;
}

/** Heimkehr: Verluste und Beute beim Angreifer buchen. */
function comeHome(ctx: PvpContext, a: PvpAttackDTO): void {
  ctx.attacks.delete(a.attackId);
  const ledger = ctx.ledger(a.attackerUid);
  if (!ledger) return;
  const next = creditLedger(ledger, a.loot ?? {});
  if (a.lost && TROOP_TYPES.some((t) => a.lost![t] > 0)) {
    queueCasualties(next, { id: `${a.attackId}:a`, mode: 'capacity', troops: a.lost, fallen: a.fallen });
  }
  ctx.putLedger(a.attackerUid, next);
}

/** Fällige Ankünfte und Heimkehrer abarbeiten, in zeitlicher Reihenfolge. Ankünfte an den Dino-Höhlen wickelt caveAttacks.ts ab. */
export function tickPvp(ctx: PvpContext, nowMs: number): { changed: boolean; shielded: string[]; arrived: PvpAttackDTO[] } {
  const shielded: string[] = [];
  let changed = false;
  const arriving = Array.from(ctx.attacks.values())
    .filter((a) => a.status === 'outbound' && !a.cave && a.arrivesAt <= nowMs)
    .sort((a, b) => a.arrivesAt - b.arrivesAt);
  for (const a of arriving) {
    changed = true;
    // Wer unterwegs einen neuen Feuerring entzündet hat, verliert ihn beim Zuschlagen
    const attacker = ctx.ledger(a.attackerUid);
    if (attacker) {
      const paid = { ...attacker };
      if (dropShieldForAttack(paid, a.arrivesAt)) {
        ctx.putLedger(a.attackerUid, paid);
        shielded.push(a.attackerUid);
      }
    }
    if (arrive(ctx, a)) shielded.push(a.defenderUid);
  }
  for (const a of Array.from(ctx.attacks.values())) {
    if (a.status !== 'returning' || a.returnsAt > nowMs) continue;
    changed = true;
    comeHome(ctx, a);
  }
  return { changed, shielded, arrived: arriving };
}
