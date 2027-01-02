/**
 * Dodo-Jagd planen: Startzeit vormerken, wiederholen, Dodonest abbauen. Reine Regeln für Server und Browser.
 * Den Start selbst löst der Server aus (server.ts, runDodoPlans).
 */
import type { AllianceRank, DodoPlanDTO, DodoStateDTO } from './apiTypes.ts';
import { canBuildAllianceStructure } from './allianceConfig.ts';
import { DODO_CONFIG } from './dodoEvent.ts';
import { DODO_NEST_BUILD_COST } from './dodoNest.ts';

const HOUR = 3_600_000;

export const DODO_PLAN = {
  /** So weit darf der Termin höchstens hinter dem frühesten Start liegen. */
  maxAheadMs: 7 * 24 * HOUR,
  /** Abstand beim automatischen Wiederholen. Muss länger sein als Jagd und Wartezeit zusammen. */
  repeatMs: 48 * HOUR,
  /** War der Server beim Termin aus, startet er die Jagd noch so lange nach. */
  lateMs: 30 * 60_000,
  /** Auswahlschritte der Minuten im Fenster. */
  stepMinutes: 5,
} as const;

type HuntAlliance = { nest?: { level: number } | null; dodo?: DodoStateDTO | null };
type Check = { ok: true } | { ok: false; code: string; error: string };
const fail = (code: string, error: string): Check => ({ ok: false, code, error });

/** Ab wann die nächste Jagd möglich ist (nach laufender Jagd und Wartezeit, sonst jetzt). */
export const earliestDodoStart = (a: HuntAlliance, nowMs: number): number => Math.max(nowMs, a.dodo ? a.dodo.endsAt + DODO_CONFIG.cooldownMs : 0);

export function checkDodoPlan(a: HuntAlliance, rank: AllianceRank, startAt: unknown, nowMs: number): Check {
  if (!canBuildAllianceStructure(rank)) return fail('no_rank', 'Nur Anführer (R5) und Vize-Anführer (R4) können die Dodo-Jagd planen.');
  if (!a.nest) return fail('no_nest', 'Ihr braucht ein fertiges Dodonest.');
  if (typeof startAt !== 'number' || !Number.isInteger(startAt) || startAt % 60_000 !== 0) return fail('bad_time', 'Ungültige Startzeit.');
  const earliest = earliestDodoStart(a, nowMs);
  if (startAt <= nowMs || startAt < earliest) return fail('too_early', 'So früh kann die Dodo-Jagd noch nicht starten.');
  if (startAt > earliest + DODO_PLAN.maxAheadMs) return fail('too_late', 'Die Startzeit liegt zu weit in der Zukunft.');
  return { ok: true };
}

/** Was mit dem Termin jetzt zu tun ist: warten, starten oder ausfallen lassen. */
export function dodoPlanAction(a: HuntAlliance & { dodoPlan?: DodoPlanDTO | null }, nowMs: number): 'wait' | 'start' | 'skip' {
  const p = a.dodoPlan;
  if (!p || nowMs < p.startAt) return 'wait';
  return a.nest && nowMs <= p.startAt + DODO_PLAN.lateMs && earliestDodoStart(a, nowMs) <= nowMs ? 'start' : 'skip';
}

/** Der nächste Termin nach einem Start oder Ausfall: gleiche Uhrzeit am nächsten möglichen Termin, ohne Wiederholen keiner. */
export function planAfterStart(p: DodoPlanDTO | null | undefined, a: HuntAlliance, nowMs: number): DodoPlanDTO | null {
  if (!p?.repeat) return null;
  const late = earliestDodoStart(a, nowMs + 1) - p.startAt;
  return { startAt: p.startAt + Math.max(0, Math.ceil(late / DODO_PLAN.repeatMs)) * DODO_PLAN.repeatMs, repeat: true };
}

export function cleanDodoPlan(raw: unknown): DodoPlanDTO | null {
  const startAt = Math.floor(Number((raw as Partial<DodoPlanDTO> | null)?.startAt));
  return startAt > 0 ? { startAt, repeat: (raw as Partial<DodoPlanDTO>).repeat === true } : null;
}

export function checkNestDismantle(a: HuntAlliance, rank: AllianceRank, nowMs: number): Check {
  if (rank !== 5) return fail('no_rank', 'Nur der Anführer (R5) kann das Dodonest abbauen.');
  if (!a.nest) return fail('no_nest', 'Die Allianz hat noch kein Dodonest.');
  if (a.dodo && (nowMs < a.dodo.endsAt || !a.dodo.settled)) return fail('hunt_running', 'Während der Dodo-Jagd kann das Nest nicht abgebaut werden.');
  return { ok: true };
}

/** Halbe Baukosten, wie beim Hauptstützpunkt. Ausbaukosten gibt es nicht zurück. */
export const nestDismantleRefund = () => ({
  meat: Math.floor(DODO_NEST_BUILD_COST.meat * 0.5),
  wood: Math.floor(DODO_NEST_BUILD_COST.wood * 0.5),
  stone: Math.floor(DODO_NEST_BUILD_COST.stone * 0.5),
  fur: Math.floor(DODO_NEST_BUILD_COST.fur * 0.5),
});
