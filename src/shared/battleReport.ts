/**
 * Ausführlicher Kampfbericht: zwei Seiten, je Seite die Beteiligten mit Helden, Ausrüstung, Begleiter und den Boni,
 * die im Kampf wirklich gezählt haben. Geschrieben wird er nur vom Server (src/server/battleFighters.ts).
 */
import { REPORT_COMPANIONS_PER_SIDE, cleanCompanionReport, type CompanionReport, type FightSide } from './companionReport.ts';
import { GEAR_MAX_MASTERY, GEAR_MAX_PLUS, isGearRarity, isGearSlot, type GearRarity, type GearSlot } from './gearRules.ts';
import { HERO_ROSTER } from './heroRules.ts';
import { TROOP_TYPES, type TroopType } from './troopRules.ts';

export type BattleTroops = Record<TroopType, number>;
export interface BattleGear { slot: GearSlot; rarity: GearRarity; plus: number; mastery: number }
export interface BattleHero { id: string; level: number; stars: number; gear: BattleGear[] }

/** Boni in Prozent, in der Reihenfolge der Anzeige. */
export const BATTLE_BONUS_KEYS = ['clubman', 'dinorider', 'slinger', 'hero', 'skills', 'vip', 'companion', 'barricade', 'structure', 'lethality', 'lossCut'] as const;
export type BattleBonusKey = (typeof BATTLE_BONUS_KEYS)[number];
export type BattleBonuses = Partial<Record<BattleBonusKey, number>>;

/** Ein Spieler im Kampf. */
export interface BattleFighter {
  uid: string;
  name: string;
  tag?: string;
  heroes: BattleHero[];
  companion?: CompanionReport;
  bonuses: BattleBonuses;
}
export interface BattleSide {
  name: string;
  tag?: string;
  /** Spieler, dessen Profilbild die Seite zeigt. Fehlt bei Wächtern und Bossen. */
  uid?: string;
  x?: number;
  y?: number;
  power: number;
  powerLost?: number;
  fallen: number;
  injured: number;
  troops: BattleTroops;
  /** Höchste Soldatenstufe je Art. */
  tiers: Partial<BattleTroops>;
  fighters: BattleFighter[];
  /** So viele Spieler waren außerdem dabei. */
  more?: number;
}
export interface BattleReport {
  /** Seite, aus deren Sicht der Bericht geschrieben ist. Sie steht links. */
  role: FightSide;
  attackerWon: boolean;
  x?: number;
  y?: number;
  attacker: BattleSide;
  defender: BattleSide;
}

export const BATTLE_FIGHTERS_PER_SIDE = REPORT_COMPANIONS_PER_SIDE;
export const battleTroopSum = (t: Partial<BattleTroops>): number => TROOP_TYPES.reduce((s, k) => s + (t[k] ?? 0), 0);

/** Für einen anderen Empfänger: er selbst steht in seiner Seite vorn. */
export function battleFor(report: BattleReport, uid: string, role: FightSide): BattleReport {
  const own = report[role];
  const fighters = [...own.fighters].sort((a, b) => Number(b.uid === uid) - Number(a.uid === uid));
  return { ...report, role, [role]: { ...own, fighters } };
}

const trimSide = (s: BattleSide, max: number): BattleSide =>
  s.fighters.length <= max ? s : { ...s, fighters: s.fighters.slice(0, max), more: (s.more ?? 0) + s.fighters.length - max };
/** Kürzt die Beteiligten: Briefe und geteilte Berichte haben eine Höchstgröße. */
export const trimBattle = (r: BattleReport, max = BATTLE_FIGHTERS_PER_SIDE): BattleReport =>
  ({ ...r, attacker: trimSide(r.attacker, max), defender: trimSide(r.defender, max) });

// ---------------------------------------------------------------- Prüfen (geteilte Berichte kommen von anderen Spielern)

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const num = (v: unknown, max = 1e12): number => Math.max(0, Math.min(max, Math.round(Number(v)) || 0));
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const coord = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? num(v, 99_999) : undefined);
const troopsOf = (v: unknown, max?: number): BattleTroops => {
  const t = obj(v);
  return { slinger: num(t.slinger, max), clubman: num(t.clubman, max), dinorider: num(t.dinorider, max) };
};

function cleanHero(v: unknown): BattleHero[] {
  const h = obj(v);
  if (typeof h.id !== 'string' || !Object.hasOwn(HERO_ROSTER, h.id)) return [];
  const gear = (Array.isArray(h.gear) ? h.gear : []).slice(0, 4).map(obj).flatMap((g): BattleGear[] =>
    isGearSlot(g.slot) && isGearRarity(g.rarity) ? [{ slot: g.slot, rarity: g.rarity, plus: num(g.plus, GEAR_MAX_PLUS), mastery: num(g.mastery, GEAR_MAX_MASTERY) }] : []);
  return [{ id: h.id, level: num(h.level, 999), stars: num(h.stars, 5), gear }];
}

function cleanFighter(v: unknown): BattleFighter {
  const f = obj(v);
  const companion = cleanCompanionReport(f.companion);
  const raw = obj(f.bonuses);
  const bonuses: BattleBonuses = {};
  for (const k of BATTLE_BONUS_KEYS) {
    const n = Number(raw[k]);
    if (Number.isFinite(n) && n > 0) bonuses[k] = Math.min(n, 100_000);
  }
  const tag = text(f.tag, 8);
  return {
    uid: text(f.uid, 128),
    name: text(f.name, 40),
    ...(tag ? { tag } : {}),
    heroes: (Array.isArray(f.heroes) ? f.heroes : []).slice(0, 9).flatMap(cleanHero),
    ...(companion ? { companion } : {}),
    bonuses,
  };
}

function cleanSide(v: unknown): BattleSide {
  const s = obj(v);
  const tag = text(s.tag, 8);
  const uid = text(s.uid, 128);
  return {
    name: text(s.name, 60),
    ...(tag ? { tag } : {}),
    ...(uid ? { uid } : {}),
    x: coord(s.x),
    y: coord(s.y),
    power: num(s.power),
    ...(s.powerLost === undefined ? {} : { powerLost: num(s.powerLost) }),
    fallen: num(s.fallen),
    injured: num(s.injured),
    troops: troopsOf(s.troops),
    tiers: Object.fromEntries(Object.entries(troopsOf(s.tiers, 8)).filter(([, n]) => n > 0)),
    fighters: (Array.isArray(s.fighters) ? s.fighters : []).slice(0, BATTLE_FIGHTERS_PER_SIDE).map(cleanFighter),
    ...(num(s.more, 999) > 0 ? { more: num(s.more, 999) } : {}),
  };
}

export function cleanBattleReport(raw: unknown): BattleReport | undefined {
  const r = obj(raw);
  if ((r.role !== 'attacker' && r.role !== 'defender') || typeof r.attackerWon !== 'boolean') return undefined;
  return { role: r.role, attackerWon: r.attackerWon, x: coord(r.x), y: coord(r.y), attacker: cleanSide(r.attacker), defender: cleanSide(r.defender) };
}
