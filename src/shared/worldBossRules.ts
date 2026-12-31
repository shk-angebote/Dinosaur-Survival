/**
 * Weltboss: Alle Spieler einer Welt kämpfen am Wochenende gegen denselben T-Rex.
 * Reine Regeln und alle Zahlen (Vorschlag des Economy Designers, 29.12.2026). Server und Browser benutzen dieselben.
 */
import { accountUidOf } from './characterRules.ts';
import { speedupInTurn } from './playDrops.ts';

export const WORLD_BOSS = {
  speciesId: 'tyrannosaurus',
  /** Standort auf der Weltkarte (Prozent), im Startgebiet. */
  xPct: 50,
  yPct: 10,
  /** Fenster in Weltzeit: Samstag 12:00 bis Sonntag 20:00 (13 bis 21 Uhr deutscher Winterzeit). */
  startDay: 6,
  startHour: 12,
  lengthMs: 32 * 3_600_000,
  minBonfire: 6,
  attacksPerPlayer: 3,
  /** Marschzeit hin (und zurück), für alle gleich. */
  marchMs: 5 * 60_000,
  /** Wer in diesem Zeitraum online war, zählt für die Lebenspunkte. */
  activeMs: 7 * 86_400_000,
  /** Stärkere als `softCap × Median` wirken nur noch schwach: K × (1 + slope × log2(S / K)). */
  softCap: 2,
  softSlope: 0.1,
  minStrength: 100,
  hpPerStrength: 3,
  hpFactorSmall: 0.6,
  hpFactor: 0.7,
  smallWorld: 4,
  minHp: 1000,
  /** Ab 2 Aktiven: höchstens dieser Anteil der Lebenspunkte je Konto. */
  maxShare: 0.6,
  damageRoll: [0.9, 1.1] as const,
  woundedShare: 0.05,
  woundedBedShare: 0.1,
  personal: { base: 1000, maxTier: 10, minutesPerTier: 15, minEachPerTier: 750, tiersPerBone: 2 },
  /** Platz bis einschließlich `upTo`: Saphire, Goldene Knochen, Beschleuniger (1 h). */
  places: [
    { upTo: 1, sapphires: 60, goldenBones: 3, speedups: 3 },
    { upTo: 2, sapphires: 45, goldenBones: 2, speedups: 2 },
    { upTo: 3, sapphires: 30, goldenBones: 2, speedups: 2 },
    { upTo: 10, sapphires: 20, goldenBones: 1, speedups: 1 },
    { upTo: 50, sapphires: 10, goldenBones: 0, speedups: 1 },
  ],
  /** Heldensplitter: je so viele Schadensstufen einer (höchstens Stufe 10). */
  shards: { rare: 1, epic: 3, legendary: 5 },
  /** Bis zu diesem Platz gibt es zusätzlich einen 24-Stunden-Beschleuniger. */
  longSpeedupUpTo: 3,
  /** Unter so vielen Teilnehmern werden die Platzbelohnungen halbiert (aufgerundet). */
  halfPlacesBelow: 5,
  alliance: { fighters: 10, minFighters: 2, places: [{ sapphires: 30, goldenBones: 1 }, { sapphires: 20, goldenBones: 0 }, { sapphires: 10, goldenBones: 0 }] },
  defeat: { minAttacks: 2, minutes: 30, minEach: 1500, sapphires: 20, goldenBones: 2 },
  maxResourceReward: 200_000,
};

const HOUR = 3_600_000;
const DAY = 86_400_000;
const WEEK = 7 * DAY;

export interface WorldBossWindow {
  open: boolean;
  /** Beginn des laufenden Fensters, sonst des nächsten. */
  startsAt: number;
  endsAt: number;
}

/** Laufendes oder nächstes Fenster. */
export function worldBossWindow(nowMs: number): WorldBossWindow {
  const day = Math.floor(nowMs / DAY) * DAY;
  const back = (new Date(nowMs).getUTCDay() - WORLD_BOSS.startDay + 7) % 7;
  let startsAt = day - back * DAY + WORLD_BOSS.startHour * HOUR;
  if (nowMs >= startsAt + WORLD_BOSS.lengthMs) startsAt += WEEK;
  return { open: nowMs >= startsAt, startsAt, endsAt: startsAt + WORLD_BOSS.lengthMs };
}

/** Unterer Median: bei 4 Werten der zweitkleinste. */
export function lowerMedian(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : 0;
}

/** Wirksame Stärke: über der Grenze K wächst sie nur noch logarithmisch. */
export function effectiveStrength(strength: number, cap: number): number {
  const s = Math.max(0, Number(strength) || 0);
  if (cap <= 0 || s <= cap) return s;
  return Math.round(cap * (1 + WORLD_BOSS.softSlope * Math.log2(s / cap)));
}

export interface WorldBossSize {
  hp: number;
  /** Grenze K für die wirksame Stärke. */
  cap: number;
  actives: number;
}

/** Lebenspunkte aus den Truppstärken aller aktiven Spieler; wird bei Fensterbeginn einmal festgelegt. */
export function worldBossSize(strengths: readonly number[]): WorldBossSize {
  const cap = Math.max(WORLD_BOSS.minStrength, WORLD_BOSS.softCap * lowerMedian(strengths));
  const sum = strengths.reduce((a, s) => a + effectiveStrength(s, cap), 0);
  const factor = strengths.length <= WORLD_BOSS.smallWorld ? WORLD_BOSS.hpFactorSmall : WORLD_BOSS.hpFactor;
  return { hp: Math.max(WORLD_BOSS.minHp, Math.round(WORLD_BOSS.hpPerStrength * sum * factor)), cap, actives: strengths.length };
}

export interface WorldBossFighter {
  damage: number;
  attacks: number;
  /** Höchste rohe Truppstärke, entscheidet bei Schadens-Gleichstand. */
  strength: number;
  /** Allianz beim ersten Angriff. */
  allianceId?: string;
}

export interface WorldBossState extends WorldBossSize {
  /** Beginn des Fensters, zu dem dieser Stand gehört. */
  startsAt: number;
  endsAt: number;
  total: number;
  defeatedAt?: number;
  fighters: Record<string, WorldBossFighter>;
  settled: boolean;
}

export function newWorldBoss(startsAt: number, strengths: readonly number[], endsAt = startsAt + WORLD_BOSS.lengthMs): WorldBossState {
  return { ...worldBossSize(strengths), startsAt, endsAt, total: 0, fighters: {}, settled: false };
}

/** Schaden, den ein Konto (beide Charaktere zusammen) noch machen kann. */
export function damageLeftForAccount(state: WorldBossState, uid: string): number {
  if (state.actives < 2) return Infinity;
  const account = accountUidOf(uid);
  const done = Object.entries(state.fighters).reduce((a, [u, f]) => (accountUidOf(u) === account ? a + f.damage : a), 0);
  return Math.max(0, Math.round(state.hp * WORLD_BOSS.maxShare) - done);
}

/** Schaden eines Angriffs; `rand` liegt zwischen 0 und 1. */
export function attackDamage(strength: number, cap: number, rand: number): number {
  const [low, high] = WORLD_BOSS.damageRoll;
  return Math.round(effectiveStrength(strength, cap) * (low + (high - low) * rand));
}

/** Verwundete eines Angriffs: nie mehr, als ins Krankenzelt passt. Gefallene gibt es nicht. */
export function woundedCount(sent: number, beds: number, freeBeds: number): number {
  return Math.max(0, Math.floor(Math.min(sent * WORLD_BOSS.woundedShare, beds * WORLD_BOSS.woundedBedShare, freeBeds)));
}

/** Trägt einen Angriff ein (ändert `state`). Liefert den angerechneten Schaden. */
export function addWorldBossAttack(
  state: WorldBossState,
  attack: { uid: string; damage: number; strength: number; allianceId?: string; atMs: number }
): number {
  const f = state.fighters[attack.uid] ?? { damage: 0, attacks: 0, strength: 0, ...(attack.allianceId ? { allianceId: attack.allianceId } : {}) };
  const damage = Math.floor(Math.min(Math.max(0, attack.damage), damageLeftForAccount(state, attack.uid)));
  state.fighters[attack.uid] = { ...f, damage: f.damage + damage, attacks: f.attacks + 1, strength: Math.max(f.strength, attack.strength) };
  state.total += damage;
  // Nach dem Sieg läuft der Kampf bis zum Fensterende weiter.
  if (!state.defeatedAt && state.total >= state.hp) state.defeatedAt = attack.atMs;
  return damage;
}

export function worldBossRanking(state: WorldBossState): { uid: string; damage: number; attacks: number }[] {
  return Object.entries(state.fighters)
    .filter(([, f]) => f.damage > 0)
    .sort((a, b) => b[1].damage - a[1].damage || b[1].strength - a[1].strength || a[0].localeCompare(b[0]))
    .map(([uid, f]) => ({ uid, damage: f.damage, attacks: f.attacks }));
}

export function personalTier(damage: number): number {
  const { base, maxTier } = WORLD_BOSS.personal;
  return damage < base ? 0 : Math.min(maxTier, 1 + Math.floor(Math.log2(damage / base)));
}

/** Rohstoffe als Minuten der eigenen Produktion, mit Unter- und Obergrenze je Rohstoff. */
export function productionReward(
  hourly: { meat: number; wood: number; stone: number; fur: number },
  minutes: number,
  minEach: number
): { meat: number; wood: number; stone: number; fur: number } {
  const one = (perHour: number) => {
    if (minutes <= 0) return 0;
    const h = Number.isFinite(perHour) && perHour > 0 ? perHour : 0;
    return Math.min(WORLD_BOSS.maxResourceReward, Math.max(minEach, Math.round((h * minutes) / 60)));
  };
  return { meat: one(hourly.meat), wood: one(hourly.wood), stone: one(hourly.stone), fur: one(hourly.fur) };
}

/** Gegenstände eines Teilnehmers: Heldensplitter nach Schadensstufe, für die ersten drei Plätze ein 24-Stunden-Beschleuniger (Sorte wechselt je Woche). */
export function worldBossItems(r: Pick<WorldBossReward, 'tier' | 'place' | 'goldenBones' | 'speedups'>, startsAt: number): Record<string, number> {
  const { shards, longSpeedupUpTo } = WORLD_BOSS;
  const all: Record<string, number> = {
    goldenBones: r.goldenBones,
    hero_shard_rare: Math.floor(r.tier / shards.rare),
    hero_shard_epic: Math.floor(r.tier / shards.epic),
    hero_shard_legendary: Math.floor(r.tier / shards.legendary),
    speedup_general_1h: r.speedups,
    ...(r.place > 0 && r.place <= longSpeedupUpTo ? { [speedupInTurn(Math.floor(startsAt / (7 * 86_400_000)), '24h')]: 1 } : {}),
  };
  return Object.fromEntries(Object.entries(all).filter(([, n]) => n > 0));
}

export interface WorldBossReward {
  damage: number;
  tier: number;
  /** Platz in der Schadensliste; 0 = keine Platzbelohnung (zweiter Charakter desselben Kontos). */
  place: number;
  alliancePlace: number;
  defeatBonus: boolean;
  minutes: number;
  minEach: number;
  sapphires: number;
  goldenBones: number;
  speedups: number;
}

/**
 * Belohnung je Teilnehmer: eigener Schaden, Platz, Allianz und Sieg-Bonus.
 * Platz, Allianz und Bonus bekommt je Konto nur der beste Charakter.
 */
export function worldBossRewards(state: WorldBossState): Record<string, WorldBossReward> {
  const ranking = worldBossRanking(state);
  const best = new Set<string>();
  const accounts = new Set<string>();
  const main = ranking.filter(({ uid }) => {
    const account = accountUidOf(uid);
    if (accounts.has(account)) return false;
    accounts.add(account);
    best.add(uid);
    return true;
  });

  const byAlliance = new Map<string, number[]>();
  for (const { uid, damage } of main) {
    const id = state.fighters[uid].allianceId;
    if (id) byAlliance.set(id, [...(byAlliance.get(id) ?? []), damage]);
  }
  const allianceOrder = [...byAlliance]
    .filter(([, list]) => list.length >= WORLD_BOSS.alliance.minFighters)
    .map(([id, list]) => ({ id, sum: list.slice(0, WORLD_BOSS.alliance.fighters).reduce((a, n) => a + n, 0) }))
    .sort((a, b) => b.sum - a.sum || a.id.localeCompare(b.id))
    .map((a) => a.id);

  const half = main.length < WORLD_BOSS.halfPlacesBelow;
  const cut = (n: number) => (half ? Math.ceil(n / 2) : n);
  const out: Record<string, WorldBossReward> = {};
  for (const { uid, damage, attacks } of ranking) {
    const tier = personalTier(damage);
    const r: WorldBossReward = {
      damage, tier, place: 0, alliancePlace: 0, defeatBonus: false,
      minutes: tier * WORLD_BOSS.personal.minutesPerTier,
      minEach: tier * WORLD_BOSS.personal.minEachPerTier,
      sapphires: 0,
      goldenBones: Math.floor(tier / WORLD_BOSS.personal.tiersPerBone),
      speedups: 0,
    };
    if (best.has(uid)) {
      r.place = main.findIndex((e) => e.uid === uid) + 1;
      const place = WORLD_BOSS.places.find((p) => r.place <= p.upTo);
      if (place) {
        r.sapphires += cut(place.sapphires);
        r.goldenBones += cut(place.goldenBones);
        r.speedups += cut(place.speedups);
      }
      const rank = allianceOrder.indexOf(state.fighters[uid].allianceId ?? '');
      const prize = WORLD_BOSS.alliance.places[rank];
      if (prize) {
        r.alliancePlace = rank + 1;
        r.sapphires += prize.sapphires;
        r.goldenBones += prize.goldenBones;
      }
      if (state.defeatedAt && attacks >= WORLD_BOSS.defeat.minAttacks) {
        r.defeatBonus = true;
        r.minutes += WORLD_BOSS.defeat.minutes;
        r.minEach += WORLD_BOSS.defeat.minEach;
        r.sapphires += WORLD_BOSS.defeat.sapphires;
        r.goldenBones += WORLD_BOSS.defeat.goldenBones;
      }
    }
    out[uid] = r;
  }
  return out;
}
