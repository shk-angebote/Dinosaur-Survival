/**
 * Baut die ausführlichen Kampfberichte (src/shared/battleReport.ts) aus den Büchern der Spieler.
 * Gezeigt wird nur, was in der Kampfrechnung wirklich gezählt hat.
 */
import type { EconomyLedgerDTO } from '../shared/apiTypes.ts';
import {
  battleFor, trimBattle,
  type BattleBonuses, type BattleFighter, type BattleGear, type BattleHero, type BattleReport, type BattleSide, type BattleTroops,
} from '../shared/battleReport.ts';
import { companionReport, type FightSide } from '../shared/companionReport.ts';
import { companionAttackPct, companionLossFactor, type CompanionMarchDTO } from '../shared/companionRules.ts';
import { huntSquadPower, volcanoSquadParts } from '../shared/combatPower.ts';
import { GEAR_SLOT_KEYS, gearStages } from '../shared/gearRules.ts';
import { auraPctOf } from '../shared/heroAura.ts';
import { skillSidePct, troopSkillFactor } from '../shared/heroSkills.ts';
import type { MailEntry } from '../shared/mailboxStore.ts';
import { emptyRallyTroops, type RallyDTO, type RallyParticipantDTO } from '../shared/rallyEngine.ts';
import { onTimeParticipants } from '../shared/rallyJoin.ts';
import type { DamageRank } from '../shared/rallyRanking.ts';
import { countedRallyJoiners } from '../shared/rallyHeroes.ts';
import { combatFactors } from '../shared/researchTree.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { countedJoiners, type VolcanoContribution } from '../shared/volcanoGarrison.ts';
import { squadLossFactor, troopBonusPct } from './economyCombat.ts';

export const noTroops = (): BattleTroops => ({ slinger: 0, clubman: 0, dinorider: 0 });
export const addTroops = (a: BattleTroops, b: Partial<BattleTroops> | undefined): BattleTroops => {
  const out = { ...a };
  for (const t of TROOP_TYPES) out[t] += b?.[t] ?? 0;
  return out;
};
const sum = (t: Partial<BattleTroops> | undefined) => TROOP_TYPES.reduce((s, k) => s + (t?.[k] ?? 0), 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

export interface FighterInput {
  uid: string;
  name: string;
  tag?: string;
  heroIds: readonly string[];
  troops: BattleTroops;
  companion?: CompanionMarchDTO;
}

export function battleHeroes(ledger: EconomyLedgerDTO | undefined, heroIds: readonly string[]): BattleHero[] {
  return heroIds.flatMap((id): BattleHero[] => {
    const h = ledger?.heroes?.[id];
    if (!h) return [];
    const gear = GEAR_SLOT_KEYS.flatMap((slot): BattleGear[] => {
      const item = ledger?.gear?.[h.equipped?.[slot] ?? ''];
      return item ? [{ slot, rarity: item.rarity, ...gearStages(item) }] : [];
    });
    return [{ id, level: h.level, stars: h.stars, gear }];
  });
}

/**
 * `mode`: wofür gekämpft wurde. Angriff und Verteidigung einer Siedlung oder eines Bauwerks, Sammelstelle („field“),
 * Vulkan, Nest und Höhle („fortress“) oder ein Boss („boss“, dort zählen die PvE-Fähigkeiten und keine Soldaten-Fähigkeiten).
 */
export type FightMode = 'attack' | 'defense' | 'field' | 'fortress' | 'boss';

export function battleFighter(
  ledger: EconomyLedgerDTO | undefined,
  f: FighterInput,
  mode: FightMode,
  /** `skills`: Fähigkeiten in Prozent, wenn die Regeln sie anders zählen als „alle Helden des Trupps“. */
  over: { skills?: number; lossFactor?: number; extra?: BattleBonuses } = {},
): BattleFighter {
  const heroIds = [...f.heroIds];
  const bonuses: BattleBonuses = {};
  const put = (key: keyof BattleBonuses, pct: number) => { if (pct > 0.04) bonuses[key] = round1(pct); };
  const companion = f.companion?.bonus;
  if (ledger) {
    const heroes = ledger.heroes ?? {};
    const factors = combatFactors(ledger.inputs?.completedTechs);
    const pvp = mode !== 'boss';
    for (const t of TROOP_TYPES) if (f.troops[t] > 0) put(t, (factors[t] * (pvp ? troopSkillFactor(heroIds, heroes, t) : 1) - 1) * 100);
    if (heroIds.length > 0) put('hero', (factors.hero * (pvp ? 1 + auraPctOf(heroIds, heroes) / 100 : 1) - 1) * 100);
    const ownSkills = volcanoSquadParts(heroIds, {}, heroes, ledger.gear).pvpPct
      + (mode === 'attack' || mode === 'defense' ? skillSidePct(heroIds, heroes, mode) : 0);
    put('skills', over.skills ?? (pvp ? ownSkills : huntSquadPower(heroIds, {}, null, heroes, ledger.gear, 0).pveBonusPct));
    put('vip', troopBonusPct(ledger));
    put('lossCut', (1 - (over.lossFactor ?? squadLossFactor(ledger, heroIds, pvp ? 'pvp' : 'pve') * companionLossFactor(companion))) * 100);
  }
  put('companion', mode === 'defense' ? companion?.defense ?? 0 : companionAttackPct(companion, mode === 'boss' ? 'dinos' : mode === 'fortress' ? 'fortress' : 'players'));
  const report = companionReport(f.companion);
  return {
    uid: f.uid,
    name: f.name,
    ...(f.tag ? { tag: f.tag } : {}),
    heroes: battleHeroes(ledger, heroIds),
    ...(report ? { companion: report } : {}),
    bonuses: { ...bonuses, ...over.extra },
  };
}

/** Höchste Stufe je Soldatenart, die diese Spieler haben und die im Kampf dabei war. */
export function battleTiers(list: readonly { ledger: EconomyLedgerDTO | undefined; troops: BattleTroops }[]): Partial<BattleTroops> {
  const out: Partial<BattleTroops> = {};
  for (const { ledger, troops } of list) for (const t of TROOP_TYPES) {
    if (troops[t] <= 0) continue;
    let tier = 1;
    for (let i = 2; i <= 8; i++) if ((ledger?.troops?.tiers[t]?.[i] || 0) > 0) tier = i;
    out[t] = Math.max(out[t] ?? 1, tier);
  }
  return out;
}

/** Kampfkraft, die mit den verlorenen Soldaten wegfällt, gerechnet wie die Truppenkraft selbst. */
export function lostPower(ledger: EconomyLedgerDTO | undefined, heroIds: readonly string[], lost: BattleTroops, bonusPct: number): number {
  if (!ledger || sum(lost) === 0) return 0;
  const { troopBase } = volcanoSquadParts([...heroIds], lost, ledger.heroes ?? {}, ledger.gear, ledger.inputs?.completedTechs, ledger.troops?.tiers);
  return Math.round(troopBase * (1 + bonusPct / 100));
}

/** Hängt den Bericht an einen Brief, aus der Sicht seines Empfängers. */
export const withBattle = (mail: MailEntry, report: BattleReport | undefined, uid: string, role: FightSide): MailEntry =>
  report ? { ...mail, battle: trimBattle(battleFor(report, uid, role)) } : mail;

// ---------------------------------------------------------------- Vulkan, Dinonest, Dino-Höhle

export interface FortressFight {
  won: boolean;
  attackerPower: number;
  defenderPower: number;
  defenderUid: string | null;
  defenderName: string;
  attackerLost: Record<string, BattleTroops>;
  defenderLost: Record<string, BattleTroops>;
}
export interface BattleLookup {
  ledger(uid: string): EconomyLedgerDTO | undefined;
  tag(uid: string): string | undefined;
  /** Gefallene unter den Verlusten, soweit sie schon feststehen. */
  fallenOf?(lost: BattleTroops): BattleTroops;
}

function fortressSide(
  look: BattleLookup,
  list: readonly VolcanoContribution[],
  lead: { uid: string | null; name: string; power: number },
  lost: Record<string, BattleTroops>,
  split: boolean,
): BattleSide {
  const counted = new Set(countedJoiners(list, lead.uid).map((c) => c.uid));
  const order = [...list].sort((a, b) => Number(b.uid === lead.uid) - Number(a.uid === lead.uid) || b.heroBase + b.troopBase - a.heroBase - a.troopBase);
  let troops = noTroops();
  let gone = noTroops();
  let fallen = 0;
  for (const c of list) {
    troops = addTroops(troops, c.troops);
    gone = addTroops(gone, lost[c.uid]);
    if (split && look.fallenOf && lost[c.uid]) fallen += sum(look.fallenOf(lost[c.uid]));
  }
  const tag = lead.uid ? look.tag(lead.uid) : undefined;
  return {
    name: lead.name,
    ...(tag ? { tag } : {}),
    ...(lead.uid ? { uid: lead.uid } : {}),
    power: lead.power,
    fallen,
    injured: sum(gone) - fallen,
    troops,
    tiers: battleTiers(list.map((c) => ({ ledger: look.ledger(c.uid), troops: c.troops }))),
    fighters: order.map((c) => battleFighter(look.ledger(c.uid), { ...c, tag: look.tag(c.uid) }, 'fortress', {
      skills: c.uid === lead.uid ? c.pvpPct : counted.has(c.uid) ? c.leadSkillPct : 0,
    })),
  };
}

/** Kampf um Zitadelle, Nest oder Höhle. `garrison`: die Besatzung vor dem Kampf. */
export function fortressBattle(
  look: BattleLookup,
  fight: FortressFight,
  attackers: readonly VolcanoContribution[],
  garrison: readonly VolcanoContribution[],
  leader: { uid: string; name: string },
  spot?: { x: number; y: number },
): BattleReport {
  return {
    role: 'attacker',
    attackerWon: fight.won,
    ...spot,
    attacker: fortressSide(look, attackers, { ...leader, power: fight.attackerPower }, fight.attackerLost, !fight.won),
    defender: fortressSide(look, garrison, { uid: fight.defenderUid, name: fight.defenderName, power: fight.defenderPower }, fight.defenderLost, false),
  };
}

// ---------------------------------------------------------------- Rallye gegen einen Boss

const RALLY_KEYS = { slinger: 'slinger', clubman: 'clubber', dinorider: 'rider' } as const;
const fromRally = (t: RallyParticipantDTO['troops']): BattleTroops => ({ slinger: t[RALLY_KEYS.slinger], clubman: t[RALLY_KEYS.clubman], dinorider: t[RALLY_KEYS.dinorider] });

/** Dodo-Rallye: wer wie viel Schaden gemacht hat (gleich der Marschstärke, wie im Event gezählt) und mit welchen Helden. */
export const rallyRanking = (rally: RallyDTO, look: Pick<BattleLookup, 'ledger' | 'tag'>): DamageRank[] =>
  onTimeParticipants(rally)
    .map((p) => ({ p, damage: Math.max(0, Math.floor(p.power)) }))
    .sort((a, b) => b.damage - a.damage || a.p.playerId.localeCompare(b.p.playerId))
    .map(({ p, damage }, i) => {
      const tag = look.tag(p.playerId);
      return {
        rank: i + 1,
        uid: p.playerId,
        name: p.name,
        ...(tag ? { tag } : {}),
        damage,
        heroes: battleHeroes(look.ledger(p.playerId), p.heroIds ?? []).map(({ id, level, stars }) => ({ id, level, stars })),
        wounded: sum(fromRally(rally.battleResult?.participantOutcomes[p.playerId]?.wounded ?? emptyRallyTroops())),
      };
    });

/** `null`, wenn es keinen Kampf gegen einen Boss gab. */
export function bossRallyBattle(rally: RallyDTO, look: BattleLookup): BattleReport | undefined {
  const fight = rally.battleResult;
  if (!fight || fight.missed || fight.cancelled || fight.reinforced || rally.target.type === 'dodo' || rally.target.type === 'volcano') return undefined;
  const list = onTimeParticipants(rally);
  const counted = new Set(countedRallyJoiners(list, rally.leaderId).map((p) => p.playerId));
  const order = [...list].sort((a, b) => Number(b.playerId === rally.leaderId) - Number(a.playerId === rally.leaderId) || b.power - a.power);
  let troops = noTroops();
  let fallen = 0;
  let injured = 0;
  for (const p of list) {
    troops = addTroops(troops, fromRally(p.troops));
    const out = fight.participantOutcomes[p.playerId];
    if (!out) continue;
    fallen += sum(fromRally(out.dead));
    injured += sum(fromRally(out.wounded));
  }
  const tag = look.tag(rally.leaderId);
  const { x, y } = rally.target;
  return {
    role: 'attacker',
    attackerWon: fight.victory,
    x,
    y,
    attacker: {
      name: rally.leaderName,
      ...(tag ? { tag } : {}),
      uid: rally.leaderId,
      power: fight.totalRallyPower,
      fallen,
      injured,
      troops,
      tiers: battleTiers(list.map((p) => ({ ledger: look.ledger(p.playerId), troops: fromRally(p.troops) }))),
      fighters: order.map((p) => battleFighter(
        look.ledger(p.playerId),
        { uid: p.playerId, name: p.name, tag: look.tag(p.playerId), heroIds: p.heroIds ?? [], troops: fromRally(p.troops), companion: p.companion },
        'boss',
        { skills: p.playerId === rally.leaderId ? p.skillPct ?? 0 : counted.has(p.playerId) ? p.leadSkillPct ?? 0 : 0, ...(p.lossFactor === undefined ? {} : { lossFactor: p.lossFactor }) },
      )),
    },
    defender: { name: rally.target.targetName, x, y, power: fight.targetPower, fallen: 0, injured: 0, troops: noTroops(), tiers: {}, fighters: [] },
  };
}

