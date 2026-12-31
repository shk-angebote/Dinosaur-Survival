/**
 * Autobeitritt zu Rallyes: Wer geht mit welchem Trupp mit? Reine Funktionen, beigetreten wird in server.ts auf demselben
 * Weg wie von Hand. Einstellungen und Grenzen: shared/rallyAuto.ts.
 */
import type { EconomyLedgerDTO } from '../shared/apiTypes.ts';
import { heroPower, MAX_SQUAD_HEROES } from '../shared/combatPower.ts';
import { HERO_ROSTER } from '../shared/heroRules.ts';
import { fitTroops } from '../shared/marchSize.ts';
import { RALLY_AUTO_DELAY_MS, RALLY_AUTO_MARGIN, rallyAutoKind, rallyAutoOn } from '../shared/rallyAuto.ts';
import type { RallyDTO, RallyParticipantDTO } from '../shared/rallyEngine.ts';
import { rallyCombatPower } from '../shared/rallyHeroes.ts';
import { onTimeParticipants } from '../shared/rallyJoin.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { homeTroops } from './economyCombat.ts';
import { awayHeroes, freeTroops, type Reservation } from './economyGather.ts';
import { evaluateRallySquad, squadLimit, type RallySquadCheck } from './rallyTroops.ts';

export type AutoSquad = Extract<RallySquadCheck, { ok: true }>;

export interface AutoCandidate {
  uid: string;
  ledger: EconomyLedgerDTO;
  reserved: Reservation;
  /** Weg vom Dorf zum Starter. */
  travelMs: number;
  usedQueues: number;
  maxQueues: number;
  /** Trupps, die gerade automatisch unterwegs sind. */
  autoSquads: number;
}

/** Ein automatisch geschickter Trupp, der noch nicht zu Hause ist. */
export const countAutoSquads = (rallies: Iterable<RallyDTO>, uid: string): number =>
  [...rallies].filter((r) => r.participants.some((p) => p.playerId === uid && p.auto && !p.claimed)).length;

/** Läuft schon ein Trupp gegen denselben Boss? Nur die erste siegreiche Ankunft gewinnt, ein zweiter Weg wäre umsonst. */
export const alreadyAfterBoss = (rallies: Iterable<RallyDTO>, rally: RallyDTO, uid: string): boolean =>
  [...rallies].some((r) => r.status !== 'resolved' && r.target.targetId === rally.target.targetId && r.bossSpawn === rally.bossSpawn &&
    r.participants.some((p) => p.playerId === uid && !p.claimed && p.kickedAt === undefined));

/** Der Trupp nach den Einstellungen des Spielers, höchstens `room` Soldaten. `null`: Es ist keiner möglich. */
export function autoSquad(ledger: EconomyLedgerDTO, reserved: Reservation, rally: RallyDTO, room: number, nowMs: number): AutoSquad | null {
  const settings = ledger.rallyAuto;
  if (!settings || !ledger.troops) return null;
  const away = awayHeroes(ledger, reserved);
  const heroIds = settings.heroes
    ? Object.keys(HERO_ROSTER)
        .filter((id) => ledger.heroes?.[id]?.unlocked && !away.has(id))
        .sort((a, b) => heroPower(b, ledger.heroes![b], ledger.gear) - heroPower(a, ledger.heroes![a], ledger.gear))
        .slice(0, MAX_SQUAD_HEROES)
    : [];
  const [home, free] = [homeTroops(ledger), freeTroops(ledger, reserved)];
  // Der Anteil gilt je Truppenart, damit nicht nur die schwächste das Dorf verteidigt
  for (const t of TROOP_TYPES) free[t] = Math.max(0, free[t] - Math.ceil((home[t] * settings.keepPct) / 100));
  const troops = fitTroops(free, Math.min(room, squadLimit(ledger, heroIds, nowMs)));
  const squad = evaluateRallySquad(ledger, { slinger: troops.slinger, rider: troops.dinorider, clubber: troops.clubman }, reserved, rally.target, heroIds, nowMs);
  return squad.ok ? squad : null;
}

const asParticipant = (uid: string, squad: AutoSquad): RallyParticipantDTO => ({ ...squad, playerId: uid, name: '', totalTroops: 0, joinedAt: 0, claimed: false });

/**
 * Alle, die einer Rallye jetzt automatisch beitreten, die Stärksten zuerst. Gegen einen Boss geht nur dann jemand mit, wenn
 * die Rallye mit allen zusammen sicher gewinnt. Sonst bleibt die Liste leer, und es wird beim nächsten Mal neu geprüft.
 */
export function planAutoJoins(rally: RallyDTO, candidates: readonly AutoCandidate[], nowMs: number): { uid: string; squad: AutoSquad }[] {
  const kind = rallyAutoKind(rally.target);
  if (!kind || rally.status !== 'gathering' || nowMs < rally.createdAt + RALLY_AUTO_DELAY_MS || nowMs >= rally.gatherEndsAt) return [];
  let room = rally.maxTroopCapacity - rally.currentTroopCount;
  const ready = candidates
    .filter((c) => {
      const s = c.ledger.rallyAuto;
      return rallyAutoOn(s, nowMs) && s[kind] && c.autoSquads < s.maxSquads && c.usedQueues < c.maxQueues &&
        nowMs + c.travelMs < rally.gatherEndsAt && !rally.participants.some((p) => p.playerId === c.uid);
    })
    .map((c) => ({ c, squad: autoSquad(c.ledger, c.reserved, rally, room, nowMs) }))
    .filter((x): x is { c: AutoCandidate; squad: AutoSquad } => x.squad !== null)
    .sort((a, b) => b.squad.power - a.squad.power);
  const joins: { uid: string; squad: AutoSquad }[] = [];
  for (const { c } of ready) {
    if (room <= 0) break;
    const squad = autoSquad(c.ledger, c.reserved, rally, room, nowMs);
    if (!squad) continue;
    room -= squad.troops.slinger + squad.troops.rider + squad.troops.clubber;
    joins.push({ uid: c.uid, squad });
  }
  if (kind === 'dodo') return joins;
  const together = [...onTimeParticipants(rally), ...joins.map((j) => asParticipant(j.uid, j.squad))];
  return rallyCombatPower(together, rally.leaderId, false) >= rally.target.power * RALLY_AUTO_MARGIN ? joins : [];
}
