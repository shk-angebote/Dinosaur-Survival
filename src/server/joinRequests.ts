/**
 * Beitrittsanfragen an geschlossene Allianzen: reine Funktionen auf dem Bestand.
 * Der Bestand liegt absichtlich neben den Allianzen, denn deren Daten gehen an alle Mitglieder. Anfragen sehen nur R4 und R5.
 */
import type { JoinRequestViewDTO } from '../shared/apiTypes.ts';
import { JOIN_RULES as R, unmetRequirements, type JoinRequirements } from '../shared/joinRules.ts';

export interface JoinRequest { allianceId: string; uid: string; createdAt: number }
export interface JoinRequestState {
  open: JoinRequest[];
  /** Nach einer Ablehnung: bis wann der Spieler bei dieser Allianz nicht neu anfragen darf */
  rejected: Array<{ allianceId: string; uid: string; until: number }>;
}
export type JoinFail = { ok: false; status: number; code: string; error: string };

const fail = (status: number, code: string, error: string): JoinFail => ({ ok: false, status, code, error });
export const REQUIREMENTS_ERROR = 'Du erfüllst die Voraussetzungen dieser Allianz noch nicht.';

export const emptyJoinRequests = (): JoinRequestState => ({ open: [], rejected: [] });

export function loadJoinRequests(raw: unknown): JoinRequestState {
  const src = (raw ?? {}) as { open?: unknown; rejected?: unknown };
  const seen = new Set<string>();
  const valid = (r: unknown, time: string): boolean => {
    const o = r as Record<string, unknown> | null;
    return Boolean(o) && typeof o!.allianceId === 'string' && typeof o!.uid === 'string' && Number.isFinite(o![time]);
  };
  const open = (Array.isArray(src.open) ? src.open : []).filter((r): r is JoinRequest => {
    if (!valid(r, 'createdAt')) return false;
    const key = JSON.stringify([r.allianceId, r.uid]);
    return !seen.has(key) && Boolean(seen.add(key));
  });
  const rejected = (Array.isArray(src.rejected) ? src.rejected : []).filter((r): r is JoinRequestState['rejected'][number] => valid(r, 'until'));
  return { open, rejected };
}

export const isOpen = (r: JoinRequest, nowMs: number): boolean => nowMs < r.createdAt + R.lifetimeMs;

/** Entfernt Abgelaufenes und nennt die verfallenen Anfragen. */
export function pruneJoinRequests(s: JoinRequestState, nowMs: number): JoinRequest[] {
  const expired = s.open.filter((r) => !isOpen(r, nowMs));
  if (expired.length) s.open = s.open.filter((r) => isOpen(r, nowMs));
  if (s.rejected.some((r) => r.until <= nowMs)) s.rejected = s.rejected.filter((r) => r.until > nowMs);
  return expired;
}

export function sendJoinRequest(
  s: JoinRequestState,
  alliance: { allianceId: string; openJoin: boolean } & JoinRequirements,
  uid: string,
  village: { bonfireLevel: number; power: number },
  nowMs: number
): { ok: true } | JoinFail {
  const { allianceId } = alliance;
  const open = s.open.filter((r) => isOpen(r, nowMs));
  if (open.some((r) => r.uid === uid && r.allianceId === allianceId)) return { ok: true };
  if (alliance.openJoin) return fail(409, 'open_join', 'Dieser Allianz kannst du direkt beitreten.');
  if (unmetRequirements(alliance, village).length) return fail(403, 'requirements', REQUIREMENTS_ERROR);
  if (s.rejected.some((r) => r.uid === uid && r.allianceId === allianceId && r.until > nowMs)) {
    return fail(409, 'rejected', 'Diese Allianz hat deine Anfrage abgelehnt. Eine neue ist erst nach 24 Stunden möglich.');
  }
  if (open.filter((r) => r.uid === uid).length >= R.maxPerPlayer) {
    return fail(409, 'too_many', 'Du hast schon 3 offene Anfragen. Zieh erst eine zurück.');
  }
  if (open.filter((r) => r.allianceId === allianceId).length >= R.maxPerAlliance) {
    return fail(409, 'alliance_full_requests', 'Diese Allianz hat gerade zu viele offene Anfragen. Versuche es später noch einmal.');
  }
  s.open = [...open, { allianceId, uid, createdAt: nowMs }];
  return { ok: true };
}

export function withdrawJoinRequest(s: JoinRequestState, allianceId: string, uid: string): boolean {
  const before = s.open.length;
  s.open = s.open.filter((r) => !(r.uid === uid && r.allianceId === allianceId));
  return s.open.length < before;
}

export function rejectJoinRequest(s: JoinRequestState, allianceId: string, uid: string, nowMs: number): boolean {
  if (!withdrawJoinRequest(s, allianceId, uid)) return false;
  s.rejected.push({ allianceId, uid, until: nowMs + R.retryAfterRejectMs });
  return true;
}

/** Der Spieler ist jetzt in einer Allianz: Seine Anfragen verschwinden. Nennt die Allianzen, die es betrifft. */
export function dropPlayerRequests(s: JoinRequestState, uid: string): string[] {
  const gone = s.open.filter((r) => r.uid === uid).map((r) => r.allianceId);
  s.open = s.open.filter((r) => r.uid !== uid);
  return gone;
}

/** Die Allianz gibt es nicht mehr. Nennt die Spieler, die angefragt hatten. */
export function dropAllianceRequests(s: JoinRequestState, allianceId: string): string[] {
  const gone = s.open.filter((r) => r.allianceId === allianceId).map((r) => r.uid);
  s.open = s.open.filter((r) => r.allianceId !== allianceId);
  s.rejected = s.rejected.filter((r) => r.allianceId !== allianceId);
  return gone;
}

/** Was ein Spieler über seine eigenen Anfragen wissen darf. */
export function joinViewFor(s: JoinRequestState, uid: string, nowMs: number): Pick<JoinRequestViewDTO, 'mine' | 'blocked'> {
  return {
    mine: s.open.filter((r) => r.uid === uid && isOpen(r, nowMs)).map((r) => ({ allianceId: r.allianceId, expiresAt: r.createdAt + R.lifetimeMs })),
    blocked: s.rejected.filter((r) => r.uid === uid && r.until > nowMs).map((r) => ({ allianceId: r.allianceId, until: r.until })),
  };
}
