/**
 * Dodo-Jagd (Allianz-Event am Dodonest): reine Regeln, von Server und Tests benutzt.
 * Alle Zahlen stehen in DODO_CONFIG und lassen sich dort ändern. Siehe docs/superpowers/specs/2026-12-20-dodonest-design.md.
 */
import type { DodoStateDTO } from './apiTypes.ts';
import { canBuildAllianceStructure } from './allianceConfig.ts';
import type { AllianceRank } from './allianceConfig.ts';
import { emptyRallyTroops, type RallyParticipantOutcomeDTO, type RallyTargetDTO } from './rallyEngine.ts';

export const DODO_CONFIG = {
  /** So lange läuft das Event, wenn es gestartet ist. */
  durationMs: 30 * 60_000,
  /** Wartezeit nach dem Ende, bis die Allianz das Event wieder starten darf. */
  cooldownMs: 47 * 3_600_000,
  /** Kampfkraft des Dodos auf Stufe 1; jede Stufe darüber kommt gleich viel dazu. */
  powerPerLevel: 3_000,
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
  return { level, lastStartAt: nowMs, endsAt: nowMs + DODO_CONFIG.durationMs, damage: {}, rallies: {} };
}

/** Rallye starten (`starting`) oder beitreten: nur im Fenster, nur eine eigene Rallye, eine freie Marschschlange. */
export function dodoJoinCheck(
  s: DodoStateDTO | null | undefined,
  uid: string,
  nowMs: number,
  queues: { usedQueues: number; maxQueues: number },
  starting: boolean
): { ok: true } | Fail {
  if (!s || !dodoActive(s, nowMs)) return fail('not_active', 'Die Dodo-Jagd läuft gerade nicht.');
  if (starting && s.rallies[uid]) return fail('already_started', 'Du hast in diesem Event schon eine Rallye gestartet.');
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
    targetId: `dodo:${allianceId}`,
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
    rallies: map(r.rallies, (v) => (typeof v === 'string' && v.length > 0 && v.length <= 128 ? v : null)),
  };
}
