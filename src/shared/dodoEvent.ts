/**
 * Dodo-Jagd (Allianz-Event am Dodonest): reine Regeln, von Server und Tests benutzt.
 * Alle Zahlen stehen in DODO_CONFIG und lassen sich dort ändern. Siehe docs/superpowers/specs/2026-12-20-dodonest-design.md.
 */
import type { DodoStateDTO } from './apiTypes.ts';
import { canBuildAllianceStructure } from './allianceConfig.ts';
import type { AllianceRank } from './allianceConfig.ts';
import { epForEvent } from './allianceLevel.ts';
import { emptyRallyTroops, type RallyDTO, type RallyParticipantOutcomeDTO, type RallyTargetDTO } from './rallyEngine.ts';
import { participantReturnAt } from './rallyJoin.ts';

export const DODO_CONFIG = {
  /** So lange läuft das Event, wenn es gestartet ist. */
  durationMs: 30 * 60_000,
  /** Wartezeit nach dem Ende, bis die Allianz das Event wieder starten darf. */
  cooldownMs: 47 * 3_600_000,
  /** Kampfkraft des Dodos auf Stufe 1; jede Stufe darüber kommt gleich viel dazu. */
  powerPerLevel: 15_000,
  /** Dodo-Stufe höchstens Nest-Stufe mal diesem Faktor. */
  maxLevelPerNestLevel: 2,
} as const;

export const dodoMaxLevel = (nestLevel: number) => Math.max(1, Math.floor(nestLevel)) * DODO_CONFIG.maxLevelPerNestLevel;
export const dodoPower = (level: number) => Math.max(1, Math.floor(level)) * DODO_CONFIG.powerPerLevel;
export const dodoActive = (s: DodoStateDTO | null | undefined, nowMs: number): boolean => Boolean(s) && nowMs < s!.endsAt;

type Fail = { ok: false; code: string; error: string };
const fail = (code: string, error: string): Fail => ({ ok: false, code, error });

export function canStartDodo(
  a: { nest?: { level: number } | null; dodo?: DodoStateDTO | null },
  rank: AllianceRank,
  nowMs: number
): { ok: true } | Fail {
  if (!canBuildAllianceStructure(rank)) return fail('no_rank', 'Nur Anführer (R5) und Vize-Anführer (R4) können die Dodo-Jagd starten.');
  if (!a.nest) return fail('no_nest', 'Ihr braucht ein fertiges Dodonest.');
  if (dodoActive(a.dodo, nowMs)) return fail('already_active', 'Die Dodo-Jagd läuft bereits.');
  if (a.dodo && nowMs < a.dodo.endsAt + DODO_CONFIG.cooldownMs) return fail('cooldown', 'Die Dodo-Jagd ist noch in der Wartezeit.');
  return { ok: true };
}

export function startDodo(a: { nest: { level: number }; dodo?: DodoStateDTO | null }, nowMs: number): DodoStateDTO {
  const level = Math.max(1, Math.min(dodoMaxLevel(a.nest.level), Math.floor(a.dodo?.level ?? 1)));
  return { level, lastStartAt: nowMs, endsAt: nowMs + DODO_CONFIG.durationMs, damage: {}, rallies: {}, settled: false };
}

/**
 * Die eigene, noch laufende Dodo-Rallye und wann der eigene Trupp zu Hause ist (vor dem Kampf geschätzt).
 * `null`: keine, die nächste darf starten.
 */
export function ownDodoRally(rallies: Iterable<RallyDTO>, uid: string, nowMs: number): { rally: RallyDTO; homeAt: number } | null {
  for (const rally of rallies) {
    if (rally.target.type !== 'dodo' || rally.leaderId !== uid) continue;
    const me = rally.participants.find((p) => p.playerId === uid);
    if (!me || me.claimed) continue;
    const returnAt = participantReturnAt(rally, me);
    if (returnAt !== null && nowMs >= returnAt) continue;
    return { rally, homeAt: returnAt ?? rally.gatherEndsAt + rally.marchDurationMs + rally.returnDurationMs };
  }
  return null;
}

/** Rallye starten oder beitreten: nur im Fenster und mit freier Marschschlange. `ownRunning`: beim Starten, ob die eigene letzte Rallye noch läuft. */
export function dodoJoinCheck(
  s: DodoStateDTO | null | undefined,
  nowMs: number,
  queues: { usedQueues: number; maxQueues: number },
  ownRunning = false
): { ok: true } | Fail {
  if (!s || !dodoActive(s, nowMs)) return fail('not_active', 'Die Dodo-Jagd läuft gerade nicht.');
  if (ownRunning) return fail('rally_running', 'Deine letzte Dodo-Rallye läuft noch. Sobald dein Trupp zurück ist, kannst du die nächste starten.');
  if (queues.usedQueues >= queues.maxQueues) return fail('no_queue', 'Du hast keine freie Marschschlange.');
  return { ok: true };
}

export const registerDodoRally = (s: DodoStateDTO, uid: string, rallyId: string): DodoStateDTO => ({ ...s, rallies: { ...s.rallies, [uid]: rallyId } });

export function recordDodoDamage(s: DodoStateDTO, uid: string, damage: number): DodoStateDTO {
  const add = Math.max(0, Math.floor(Number(damage) || 0));
  if (add <= 0) return s;
  return { ...s, damage: { ...s.damage, [uid]: (s.damage[uid] ?? 0) + add } };
}

export function dodoTarget(allianceId: string, level: number, nest: { tileX: number; tileY: number }): RallyTargetDTO {
  return {
    targetId: `dodo_${allianceId}`,
    targetName: 'Dodo',
    type: 'dodo',
    icon: 'dodo',
    x: nest.tileX,
    y: nest.tileY,
    level,
    power: dodoPower(level),
    hpMax: 1,
    hpCurrent: 1,
    rewardResources: { meat: 0, wood: 0, stone: 0, fur: 0 },
  };
}

/** Gegen den Dodo sterben keine Soldaten: alle Verluste sind Verwundete, es gibt keine Beute. */
export function injuriesOnly(o: RallyParticipantOutcomeDTO): RallyParticipantOutcomeDTO {
  const wounded = { ...o.wounded };
  for (const k of Object.keys(o.dead) as (keyof typeof wounded)[]) wounded[k] += o.dead[k];
  return { ...o, wounded, dead: emptyRallyTroops(), loot: { meat: 0, wood: 0, stone: 0, fur: 0 } };
}

/** Gespeicherten Zustand säubern (Zahlen, Kennungen); alles Ungültige wird verworfen. */
export function cleanDodoState(raw: unknown): DodoStateDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<DodoStateDTO>;
  const num = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  const map = <T>(o: unknown, pick: (v: unknown) => T | null): Record<string, T> => {
    const out: Record<string, T> = {};
    if (o && typeof o === 'object') {
      for (const [k, v] of Object.entries(o as Record<string, unknown>).slice(0, 500)) {
        const val = pick(v);
        if (typeof k === 'string' && k.length > 0 && k.length <= 128 && val !== null) out[k] = val;
      }
    }
    return out;
  };
  if (!Number.isFinite(Number(r.endsAt)) || !Number.isFinite(Number(r.lastStartAt))) return null;
  return {
    level: Math.max(1, num(r.level) || 1),
    lastStartAt: num(r.lastStartAt),
    endsAt: num(r.endsAt),
    damage: map(r.damage, (v) => (num(v) > 0 ? num(v) : null)),
    settled: r.settled === true,
    rallies: map(r.rallies, (v) => (typeof v === 'string' && v.length > 0 && v.length <= 128 ? v : null)),
  };
}

/** Belohnung nach Event-Ende. Alle Beträge sind Startwerte zum Anpassen. */
export const DODO_REWARD = {
  /** Persönliche Stufe = Schaden geteilt durch diese Zahl, abgerundet. Nach oben unbegrenzt. */
  stepDamage: 5_000,
  /** Je erreichter Stufe (bei Dodo-Stufe 1). */
  perTier: { resources: { meat: 200, wood: 200, stone: 200, fur: 150 }, heroXp: 100 },
  /** Ab diesen Stufen zählt jede weitere Stufe nur noch zu diesem Anteil (gegen Inflation). Die Stufen selbst bleiben unbegrenzt. */
  fade: [{ fromTier: 30, share: 0.5 }, { fromTier: 60, share: 0.25 }, { fromTier: 300, share: 0.1 }],
  /** Goldene Knochen: eine je 2 Stufen (aufgerundet), höchstens so viele pro Event. */
  goldenBones: { tiersPerBone: 2, maxPerEvent: 20 },
  /** Riesen-Dodo-Runensteine (Inventar-Gegenstand `dodoEssence`, für das Meister-Schmieden): je zählender Stufe so viele, höchstens so viele pro Event. */
  runestones: { perEffectiveTier: 1.6, maxPerEvent: 150 },
  /** Je Dodo-Stufe über 1 so viel Prozent mehr persönliche Belohnung. */
  levelBonusPct: 25,
  alliance: {
    /** Alle Spieler zusammen müssen mindestens so viel Schaden machen. */
    minTotalDamage: 25_000,
    /** Ins Allianz-Lager, mal Dodo-Stufe (begrenzt durch die Lagerkapazität). */
    resourcesPerLevel: { meat: 2_000, wood: 2_000, stone: 2_000, fur: 1_500 },
  },
} as const;

/** Obergrenze je Ressource in einem Geschenk (siehe giftCodeRegistry). */
const MAX_GIFT_RESOURCE = 1_000_000;
type Res = Partial<Record<'meat' | 'wood' | 'stone' | 'fur', number>>;
const RES_KEYS = ['meat', 'wood', 'stone', 'fur'] as const;

export const dodoTier = (damage: number) => Math.floor(Math.max(0, Number(damage) || 0) / DODO_REWARD.stepDamage);

/** Zählende Stufen für Rohstoffe und Helden-XP: ab Stufe 30 zur Hälfte, ab Stufe 60 zu einem Viertel, ab Stufe 300 zu einem Zehntel. */
export function dodoEffectiveTier(tier: number): number {
  let eff = 0;
  let from = 0;
  let share = 1;
  const steps = [...DODO_REWARD.fade, { fromTier: Infinity, share: 0 }];
  for (const step of steps) {
    const upTo = Math.min(tier, step.fromTier);
    if (upTo > from) eff += (upTo - from) * share;
    from = Math.max(from, step.fromTier);
    share = step.share;
    if (tier <= step.fromTier) break;
  }
  return eff;
}

export interface DodoPersonalReward {
  tier: number;
  resources: Res;
  items: Record<string, number>;
}

export function dodoPersonalReward(damage: number, dodoLevel: number): DodoPersonalReward {
  const tier = dodoTier(damage);
  if (tier <= 0) return { tier: 0, resources: {}, items: {} };
  const mult = dodoEffectiveTier(tier) * (1 + (DODO_REWARD.levelBonusPct / 100) * (Math.max(1, dodoLevel) - 1));
  const resources: Res = {};
  for (const k of RES_KEYS) resources[k] = Math.min(MAX_GIFT_RESOURCE, Math.floor(DODO_REWARD.perTier.resources[k] * mult));
  return {
    tier,
    resources,
    items: { goldenBones: Math.min(DODO_REWARD.goldenBones.maxPerEvent, Math.ceil(tier / DODO_REWARD.goldenBones.tiersPerBone)), dodoEssence: Math.min(DODO_REWARD.runestones.maxPerEvent, Math.floor(DODO_REWARD.runestones.perEffectiveTier * dodoEffectiveTier(tier))), heroXp: Math.min(100_000, Math.floor(DODO_REWARD.perTier.heroXp * mult)) },
  };
}

/** Abrechnen, wenn das Fenster zu ist und alle Rallyes des Events ausgewertet (oder weg) sind. */
export function canSettleDodo(s: DodoStateDTO | null | undefined, nowMs: number, rallyState: (rallyId: string) => 'open' | 'resolved' | 'gone'): boolean {
  if (!s || s.settled || nowMs < s.endsAt) return false;
  return Object.values(s.rallies).every((id) => rallyState(id) !== 'open');
}

export interface DodoSettlement {
  players: Record<string, DodoPersonalReward>;
  total: number;
  allianceReached: boolean;
  allianceResources: Res;
  ep: number;
  state: DodoStateDTO;
}

export function settleDodo(
  s: DodoStateDTO,
  nest: { level: number } | null,
  warehouse: Record<'meat' | 'wood' | 'stone' | 'fur', number>,
  warehouseCapacity: number
): DodoSettlement {
  const players: Record<string, DodoPersonalReward> = {};
  let total = 0;
  for (const [uid, dmg] of Object.entries(s.damage)) {
    total += Math.max(0, Math.floor(dmg));
    const r = dodoPersonalReward(dmg, s.level);
    if (r.tier > 0) players[uid] = r;
  }
  const allianceReached = total >= DODO_REWARD.alliance.minTotalDamage;
  const allianceResources: Res = {};
  if (allianceReached) {
    for (const k of RES_KEYS) {
      const room = Math.max(0, warehouseCapacity - (warehouse[k] || 0));
      const give = Math.min(room, DODO_REWARD.alliance.resourcesPerLevel[k] * s.level);
      if (give > 0) allianceResources[k] = give;
    }
  }
  const level = allianceReached ? Math.min(s.level + 1, dodoMaxLevel(nest?.level ?? 1)) : s.level;
  return { players, total, allianceReached, allianceResources, ep: allianceReached ? epForEvent('dodo', 1) : 0, state: { ...s, level, settled: true } };
}

/** Wo die Allianz gerade steht, für die Anzeige: kein Nest, bereit, läuft (Restzeit) oder Wartezeit (Restzeit). */
export function dodoPhase(
  a: { nest?: { level: number } | null; dodo?: DodoStateDTO | null },
  nowMs: number
): { phase: 'no_nest' | 'ready' | 'active' | 'cooldown'; remainingMs: number } {
  if (!a.nest) return { phase: 'no_nest', remainingMs: 0 };
  const s = a.dodo;
  if (s && nowMs < s.endsAt) return { phase: 'active', remainingMs: s.endsAt - nowMs };
  if (s && nowMs < s.endsAt + DODO_CONFIG.cooldownMs) return { phase: 'cooldown', remainingMs: s.endsAt + DODO_CONFIG.cooldownMs - nowMs };
  return { phase: 'ready', remainingMs: 0 };
}

export function dodoRanking(s: DodoStateDTO | null | undefined): { rank: number; uid: string; damage: number; tier: number }[] {
  if (!s) return [];
  return Object.entries(s.damage)
    .map(([uid, damage]) => ({ uid, damage: Math.floor(damage), tier: dodoTier(damage) }))
    .sort((x, y) => y.damage - x.damage || x.uid.localeCompare(y.uid))
    .map((e, i) => ({ rank: i + 1, ...e }));
}

/** Anfänge der Spannen in der Belohnungstabelle, in Schadensstufen. */
const REWARD_ROWS = [1, 2, 3, 5, 10, 20, 30, 60, 100, 300, 1_000, 3_000] as const;

/** Belohnungstabelle: je Spanne die Belohnung an ihrem unteren Ende. Die letzte Spanne ist nach oben offen. */
export const dodoRewardRows = (dodoLevel: number): { from: number; to: number | null; reward: DodoPersonalReward }[] =>
  REWARD_ROWS.map((tier, i) => {
    const from = tier * DODO_REWARD.stepDamage;
    return { from, to: i + 1 < REWARD_ROWS.length ? REWARD_ROWS[i + 1] * DODO_REWARD.stepDamage : null, reward: dodoPersonalReward(from, dodoLevel) };
  });

export function dodoNextTier(damage: number): { tier: number; nextAt: number; missing: number } {
  const tier = dodoTier(damage);
  const nextAt = (tier + 1) * DODO_REWARD.stepDamage;
  return { tier, nextAt, missing: nextAt - Math.max(0, Math.floor(damage)) };
}
