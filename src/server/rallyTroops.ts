/**
 * Rallye-Truppen: Der Server prüft sie gegen sein Buch und rechnet die Kampfstärke selbst. Reine Funktionen.
 * Die Soldaten bleiben im Dorf-Bestand und sind bis zur Abholung gebunden (wie bei Jagd und Vulkan).
 */
import { combatFactors } from '../shared/researchTree.ts';
import type { EconomyLedgerDTO } from '../shared/apiTypes.ts';
import { computeRallyTroopPower, sanitizeRallyTroops, type RallyDTO, type RallyParticipantDTO, type RallyParticipantOutcomeDTO, type RallyTargetDTO, type RallyTroopsDTO } from '../shared/rallyEngine.ts';
import { TROOP_RULES, TROOP_TIER_RULES, TROOP_TYPES, type TroopType } from '../shared/troopRules.ts';
import { homeTroops, troopBonusPct } from './economyCombat.ts';
import { awayHeroes, awayTroops, type Reservation } from './economyGather.ts';
import { marchCapacity, marchSizeError } from '../shared/marchSize.ts';
import { MAX_SQUAD_HEROES, volcanoSquadParts } from '../shared/combatPower.ts';
import { settledAtBattle } from '../shared/rallyJoin.ts';
import { rallyHeroInfo, type RallyHeroInfo } from '../shared/rallyHeroes.ts';
import { splitFallen } from './caveReports.ts';
import { queueCasualties } from './economyTroops.ts';

/** Die Rallye benennt Truppenarten anders als das Dorf. */
const RALLY_KEY: Record<TroopType, keyof RallyTroopsDTO> = { slinger: 'slinger', clubman: 'clubber', dinorider: 'rider' };

export function rallyReservation(rallies: Iterable<RallyDTO>, uid: string): Reservation {
  const troops: Record<TroopType, number> = { slinger: 0, clubman: 0, dinorider: 0 };
  const heroIds: string[] = [];
  for (const rally of rallies) {
    for (const p of rally.participants) {
      if (p.playerId !== uid || !p.reserved || p.claimed) continue;
      // Am Vulkan sind die Truppen danach in der Besatzung oder schon zu Hause
      if (settledAtBattle(rally, p)) continue;
      heroIds.push(...(p.heroIds ?? []));
      const own = sanitizeRallyTroops(p.troops);
      for (const t of TROOP_TYPES) troops[t] += own[RALLY_KEY[t]];
    }
  }
  return { heroIds, troops };
}

export function mergeReservations(a: Reservation, b: Reservation): Reservation {
  const troops = { ...a.troops };
  for (const t of TROOP_TYPES) troops[t] += b.troops[t];
  const marches = (a.marches ?? 0) + (b.marches ?? 0);
  return { heroIds: [...a.heroIds, ...b.heroIds], troops, ...(marches ? { marches } : {}) };
}

export type RallySquadCheck = ({ ok: true; troops: RallyTroopsDTO; power: number; heroIds: string[] } & RallyHeroInfo) | { ok: false; code: string; error: string };

export function evaluateRallySquad(ledger: EconomyLedgerDTO, troopsRaw: unknown, reserved: Reservation, target: RallyTargetDTO, heroIdsRaw: unknown = []): RallySquadCheck {
  if (!ledger.troops) return { ok: false, code: 'no_ledger_data', error: 'Truppen sind noch nicht abgeglichen.' };
  const troops = sanitizeRallyTroops(troopsRaw as Partial<RallyTroopsDTO>);
  const home = homeTroops(ledger);
  const gone = awayTroops(ledger, reserved);
  const unitPower: Partial<RallyTroopsDTO> = {};
  const factors = combatFactors(ledger.inputs?.completedTechs);
  for (const t of TROOP_TYPES) {
    const key = RALLY_KEY[t];
    if (troops[key] > Math.max(0, home[t] - gone[t])) return { ok: false, code: 'invalid_troops', error: 'Mehr Soldaten als verfügbar.' };
    // Durchschnitt über alle Stufen im Dorf, ohne VIP (wie im Browser)
    let sum = 0;
    for (let tier = 1; tier <= 8; tier++) {
      const count = Math.max(0, Math.floor(Number(ledger.troops.tiers[t]?.[tier]) || 0));
      sum += count * Math.round(TROOP_RULES[t].powerPerUnit * (TROOP_TIER_RULES[tier]?.powerMult ?? 1));
    }
    unitPower[key] = Math.round((home[t] > 0 ? sum / home[t] : TROOP_RULES[t].powerPerUnit) * factors[t]);
  }
  if (troops.slinger + troops.rider + troops.clubber <= 0) return { ok: false, code: 'no_squad', error: 'Mindestens 1 Einheit erforderlich.' };
  const heroIds = Array.isArray(heroIdsRaw) ? heroIdsRaw.filter((x): x is string => typeof x === 'string') : [];
  const away = awayHeroes(ledger, reserved);
  if (heroIds.length > MAX_SQUAD_HEROES || new Set(heroIds).size !== heroIds.length || heroIds.some((id) => !ledger.heroes?.[id]?.unlocked || away.has(id))) {
    return { ok: false, code: 'invalid_heroes', error: 'Ein Held ist nicht verfügbar.' };
  }
  // Die Marschgröße richtet sich nach den mitgeschickten Helden
  const limit = marchCapacity(heroIds, ledger.heroes ?? {}, (id) => Boolean(ledger.inputs?.completedTechs?.includes(id)));
  if (troops.slinger + troops.rider + troops.clubber > limit) return { ok: false, code: 'march_size', error: marchSizeError(limit) };
  const completed = ledger.inputs?.completedTechs ?? [];
  const atVolcano = target.type === 'volcano';
  const info = rallyHeroInfo(heroIds, ledger.heroes ?? {}, ledger.gear, completed, atVolcano ? 'pvp' : 'pve');
  const vip = troopBonusPct(ledger);
  // Am Vulkan dieselbe Rechnung wie beim Einzelangriff
  const troopPower = atVolcano
    ? Math.round(volcanoSquadParts([], { slinger: troops.slinger, clubman: troops.clubber, dinorider: troops.rider }, {}, undefined, completed).troopBase * (1 + vip / 100))
    : computeRallyTroopPower(troops, { unitPower, bonusPct: vip, target });
  const power = troopPower + Math.round(info.heroBase * (1 + vip / 100));
  return { ok: true, troops, power, heroIds, ...info };
}

type Squad = Record<TroopType, number>;
const NOBODY: Squad = { slinger: 0, clubman: 0, dinorider: 0 };
const toRally = (t: Squad): RallyTroopsDTO => ({ slinger: t.slinger, rider: t.dinorider, clubber: t.clubman });
export const fromRally = (t: RallyTroopsDTO): Squad => ({ slinger: t.slinger, clubman: t.clubber, dinorider: t.rider });
const less = (a: RallyTroopsDTO, b: RallyTroopsDTO): RallyTroopsDTO => ({ slinger: a.slinger - b.slinger, rider: a.rider - b.rider, clubber: a.clubber - b.clubber });

/** Vulkan, Nest, Dino-Höhle: Was aus jedem Trupp wurde, gerechnet wie gebucht. Sieger haben nur Verletzte, `null` heißt kein Kampf. */
export function fortressOutcomes(participants: RallyParticipantDTO[], fight: { won: boolean; attackerLost: Record<string, Squad> } | null): Record<string, RallyParticipantOutcomeDTO> {
  return Object.fromEntries(participants.map((p) => {
    const lost = fight?.attackerLost[p.playerId] ?? NOBODY;
    const [gone, dead] = [toRally(lost), toRally(fight?.won ? NOBODY : splitFallen(lost))];
    return [p.playerId, { surviving: less(sanitizeRallyTroops(p.troops), gone), wounded: less(gone, dead), dead, loot: { meat: 0, wood: 0, stone: 0, fur: 0 } }];
  }));
}

/**
 * Bucht die Rückkehr ins Buch: Verluste über den bekannten Weg (beim nächsten Abgleich abgezogen, nur durch
 * Heilung oder Wiederbelebung zurück), Beute als wartende Gutschrift ohne Stundenlimit.
 */
export function bookRallyReturn(ledger: EconomyLedgerDTO, rallyId: string, uid: string, outcome: Partial<RallyParticipantOutcomeDTO>): void {
  const lost = sanitizeRallyTroops(outcome.wounded);
  const dead = sanitizeRallyTroops(outcome.dead);
  const troops = { slinger: 0, clubman: 0, dinorider: 0 };
  const fallen = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const t of TROOP_TYPES) {
    fallen[t] = dead[RALLY_KEY[t]];
    troops[t] = lost[RALLY_KEY[t]] + fallen[t];
  }
  queueCasualties(ledger, { id: `rally:${rallyId}:${uid}`.slice(0, 80), mode: 'rally', troops, fallen });
  for (const key of ['meat', 'wood', 'stone', 'fur'] as const) {
    const n = Math.max(0, Math.floor(Number(outcome.loot?.[key]) || 0));
    if (n > 0) ledger.pendingCredits = { ...ledger.pendingCredits, [key]: (ledger.pendingCredits?.[key] || 0) + n };
  }
}
