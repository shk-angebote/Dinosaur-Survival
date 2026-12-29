/**
 * Angriffe auf Allianz-Bauwerke (HQ, zweites HQ, Totem), docs/pvp.md Teil „Bauwerke“.
 * Marsch, Ankunft und Heimkehr laufen wie bei Siedlungen über dieselbe Angriffsliste (`tickPvp`);
 * hier stehen Start, Ankunft und die Anbindung an die Allianzdaten (über `StructureContext`, damit es testbar bleibt).
 */
import type { EconomyLedgerDTO, PvpAttackDTO } from '../shared/apiTypes.ts';
import { dropShieldForAttack, SHIELD_WARNING, shieldRemainingMs } from '../shared/shieldRules.ts';
import { activeCompanion, companionLethality, type CompanionMarchDTO } from '../shared/companionRules.ts';
import { garrisonInside, soldierCount, type ConstructionBuilder, type GarrisonOwner } from '../shared/allianceConstruction.ts';
import { isAdjacentToAlliance, siegeCheck, splitLosses, structureHpNow, type StructureKind } from '../shared/structureSiege.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { queueCasualties } from './economyTroops.ts';
import { pickSquad, type PvpContext, type StartPvpResult } from './pvpAttacks.ts';
import { powerOf, pvpForce } from './pvpCombat.ts';
import { resolveSiege, type SiegeResult } from './structureSiege.ts';
import { fightCompanions, mailCompanions } from '../shared/companionReport.ts';
import { siegeAbortMail, siegeAttackerMail, siegeDefenderMail, structureLabel } from './structureReports.ts';

type Troops = { slinger: number; clubman: number; dinorider: number };
type Anchor = { tileX: number; tileY: number };

export interface StructureRef {
  kind: StructureKind;
  totemId?: string;
}

/** Ein Bauwerk, wie es der Angriff sieht. `owner` ist das echte Objekt der Allianz (die Besatzung wird dort geändert). */
export interface StructureView {
  allianceId: string;
  allianceName: string;
  kind: StructureKind;
  totemId?: string;
  tileX: number;
  tileY: number;
  /** Stärkere Besatzung durch Basalt-Zitadelle und Allianz-Level, in Prozent. */
  defensePct?: number;
  owner: GarrisonOwner & { hp?: number; hpAt?: number };
}

export interface AllianceLayout {
  allianceId: string;
  hq?: Anchor | null;
  hq2?: Anchor | null;
  totems?: Anchor[];
}

export interface StructureContext {
  /** Die Allianz, in der ein Spieler ist (mit den Bauwerken für die Nachbarschaftsprüfung). */
  allianceOfPlayer(uid: string): AllianceLayout | undefined;
  /** Das Ziel-Bauwerk oder undefined, wenn es nicht (mehr) steht. */
  find(allianceId: string, ref: StructureRef): StructureView | undefined;
  /** Neue HP und Reparaturzeitpunkt speichern; die Besatzung wurde dabei bereits im `owner` angepasst. */
  save(view: StructureView, hp: number, nowMs: number): void;
  /** Bauwerk ist zerstört: entfernen, Besatzung heimschicken, Berichte an die Allianz. */
  destroy(view: StructureView, nowMs: number, byName: string): void;
  /** Hinweis an die ganze Allianz (Chat und Aktivitätsliste). */
  announce(allianceId: string, text: string, nowMs: number): void;
}

export const structureDefenderId = (allianceId: string) => `structure:${allianceId}`;

const refOf = (a: PvpAttackDTO): StructureRef => ({ kind: a.structure!.kind, totemId: a.structure!.totemId });

const bonfire = (l: EconomyLedgerDTO) => l.buildings.bonfire?.level ?? 0;

function allowed(ctx: PvpContext, sc: StructureContext, attackerUid: string, view: StructureView, nowMs: number) {
  void nowMs;
  const attacker = ctx.ledger(attackerUid);
  if (!attacker?.troops) return { ok: false as const, code: 'target_unknown', error: 'Dieses Bauwerk ist nicht angreifbar.' };
  const mine = sc.allianceOfPlayer(attackerUid);
  return siegeCheck({
    attackerAllianceId: mine?.allianceId ?? null,
    targetAllianceId: view.allianceId,
    attackerBonfire: bonfire(attacker),
    adjacent: mine ? isAdjacentToAlliance(mine, { tileX: view.tileX, tileY: view.tileY, kind: view.kind }) : false,
    minBonfire: ctx.minBonfire,
  });
}

export function startStructureAttack(
  ctx: PvpContext,
  sc: StructureContext,
  req: { attackerUid: string; allianceId: string; ref: StructureRef; heroIds: unknown; troops: unknown; acceptShieldLoss?: boolean },
  nowMs: number
): StartPvpResult {
  const no = (code: string, error: string): StartPvpResult => ({ ok: false, code, error });
  const view = sc.find(req.allianceId, req.ref);
  if (!view) return no('target_unknown', 'Dieses Bauwerk ist nicht angreifbar.');
  const check = allowed(ctx, sc, req.attackerUid, view, nowMs);
  if (!check.ok) return check;
  const ledger = ctx.ledger(req.attackerUid)!;
  const picked = pickSquad(ctx, req.attackerUid, ledger, req, nowMs);
  if (!picked.ok) return picked;
  if (shieldRemainingMs(ledger.shieldUntil, nowMs) > 0 && !req.acceptShieldLoss) return no('shield_warning', SHIELD_WARNING);

  const targetTile = { tileX: view.tileX, tileY: view.tileY };
  const travelMs = Math.max(1, ctx.travelSec(req.attackerUid, targetTile)) * 1000;
  const attack: PvpAttackDTO = {
    attackId: `pvp_${nowMs}_${Math.floor(ctx.rand() * 1e9)}`,
    attackerUid: req.attackerUid,
    defenderUid: structureDefenderId(view.allianceId),
    attackerName: ctx.settlement(req.attackerUid)?.tribeName || 'Unbekannter Stamm',
    defenderName: `${structureLabel(view.kind)} (${view.allianceName})`,
    targetTile,
    force: pvpForce(ledger, picked.troops, picked.heroIds, 'attack', picked.companion),
    startedAt: nowMs,
    arrivesAt: nowMs + travelMs,
    returnsAt: nowMs + travelMs * 2,
    status: 'outbound',
    structure: { allianceId: view.allianceId, allianceName: view.allianceName, kind: view.kind, ...(view.totemId ? { totemId: view.totemId } : {}) },
  };
  ctx.attacks.set(attack.attackId, attack);
  const paid = { ...ledger };
  dropShieldForAttack(paid, nowMs);
  ctx.putLedger(req.attackerUid, paid);
  return { ok: true, attack };
}

/** Besatzung, die schon im Bauwerk ist (angekommen), mit Kampfkraft und Verlustfaktor aus dem Buch des jeweiligen Besitzers. */
function squadsInside(ctx: PvpContext, view: StructureView, at: number): { squad: ConstructionBuilder; power: number; lossFactor: number; companion?: CompanionMarchDTO }[] {
  return (view.owner.garrison ?? [])
    .filter((s) => s.arriveAt <= at)
    .map((squad) => {
      const ledger = ctx.ledger(squad.uid);
      const force = ledger?.troops ? pvpForce(ledger, { ...squad.troops }, squad.heroIds ?? [], 'defense', activeCompanion(ledger.companions, at)) : null;
      return { squad, power: force ? powerOf(force) : 0, lossFactor: force?.lossFactor ?? 1, companion: force?.companion };
    });
}

/** Ankunft: Kampf, HP-Schaden, Verluste der Besatzung, Zerstörung, Berichte. Der Angreifer wird bei der Heimkehr gebucht. */
export function structureArrives(ctx: PvpContext, sc: StructureContext, a: PvpAttackDTO): void {
  const at = a.arrivesAt;
  const view = sc.find(a.structure!.allianceId, refOf(a));
  const moved = view && (view.tileX !== a.targetTile.tileX || view.tileY !== a.targetTile.tileY);
  if (!view || moved || !allowed(ctx, sc, a.attackerUid, view, at).ok) {
    ctx.mail(a.attackerUid, siegeAbortMail(a));
    return;
  }
  const inside = squadsInside(ctx, view, at);
  const soldiers = soldierCount(garrisonInside(view.owner, at));
  const hpBefore = structureHpNow(view.owner, view.kind, soldiers, at);
  const defenderTroops: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const { squad } of inside) for (const t of TROOP_TYPES) defenderTroops[t] += squad.troops[t];

  const result: SiegeResult = resolveSiege({
    attacker: a.force,
    defenderPower: inside.reduce((sum, s) => sum + s.power, 0) * (1 + (view.defensePct ?? 0) / 100),
    defenderTroops,
    hp: hpBefore,
    rand: () => ctx.rand(),
  });
  a.lost = result.attackerLost;
  a.fallen = result.attackerFallen;

  // Verluste der Besatzung: anteilig auf die Trupps, nach Forschung und Helden ihrer Besitzer weniger, verwundet (Krankenzelt)
  const perSquad = splitLosses(inside.map((s) => s.squad.troops), result.defenderLost);
  const woundedByPlayer = new Map<string, Troops>();
  inside.forEach(({ squad, lossFactor }, i) => {
    const lost = perSquad[i];
    for (const t of TROOP_TYPES) lost[t] = Math.min(squad.troops[t], Math.round(lost[t] * lossFactor * companionLethality(a.force.companion?.bonus)));
    if (!TROOP_TYPES.some((t) => lost[t] > 0)) return;
    for (const t of TROOP_TYPES) squad.troops[t] -= lost[t];
    const sum = woundedByPlayer.get(squad.uid) ?? { slinger: 0, clubman: 0, dinorider: 0 };
    for (const t of TROOP_TYPES) sum[t] += lost[t];
    woundedByPlayer.set(squad.uid, sum);
  });
  if (view.owner.garrison) view.owner.garrison = view.owner.garrison.filter((s) => s.arriveAt > at || soldierCount(s.troops) > 0 || (s.heroIds?.length ?? 0) > 0);
  for (const [uid, troops] of woundedByPlayer) {
    const ledger = ctx.ledger(uid);
    if (!ledger) continue;
    const next = structuredClone(ledger);
    queueCasualties(next, { id: `${a.attackId}:d:${uid}`.slice(0, 80), mode: 'infirmary', troops });
    ctx.putLedger(uid, next);
  }

  const byName = a.attackerName;
  if (result.destroyed) sc.destroy(view, at, byName);
  else sc.save(view, result.hpAfter, at);

  const companions = fightCompanions(
    [{ uid: a.attackerUid, name: a.attackerName, companion: a.force.companion }],
    inside.map(({ squad: { uid, name }, companion }) => ({ uid, name, companion }))
  );
  ctx.mail(a.attackerUid, { ...siegeAttackerMail(a, result), ...mailCompanions(companions, a.attackerUid) });
  const owners = new Set(inside.map((s) => s.squad.uid));
  for (const uid of owners) ctx.mail(uid, { ...siegeDefenderMail(a, result, uid, woundedByPlayer.get(uid)), ...mailCompanions(companions, uid) });
  sc.announce(view.allianceId, siegeAnnouncement(a, view, result), at);
}

function siegeAnnouncement(a: PvpAttackDTO, view: StructureView, r: SiegeResult): string {
  const kind = structureLabel(view.kind);
  const { tileX: x, tileY: y } = view;
  if (r.destroyed) return `${a.attackerName} hat ${kind} bei [X:${x} Y:${y}] zerstört!`;
  if (r.won) return `${a.attackerName} hat ${kind} bei [X:${x} Y:${y}] angegriffen und ${Math.round(r.hpDamage).toLocaleString('de-DE')} Schaden verursacht.`;
  return `Die Besatzung hat den Angriff von ${a.attackerName} auf ${kind} bei [X:${x} Y:${y}] abgewehrt.`;
}

