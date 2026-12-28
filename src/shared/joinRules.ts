/** Regeln für Beitrittsanfragen und Mindestvoraussetzungen einer Allianz (Server und Browser). */
import type { JoinRequestViewDTO } from './apiTypes.ts';

const HOUR_MS = 3_600_000;

export const JOIN_RULES = {
  /** Offene Anfragen je Spieler */
  maxPerPlayer: 3,
  /** Offene Anfragen je Allianz */
  maxPerAlliance: 30,
  /** Danach verfällt eine Anfrage */
  lifetimeMs: 7 * 24 * HOUR_MS,
  /** So lange nach einer Ablehnung keine neue Anfrage an dieselbe Allianz */
  retryAfterRejectMs: 24 * HOUR_MS,
} as const;

/** 0 oder fehlend heißt: keine Voraussetzung. */
export interface JoinRequirements { minBonfire?: number; minPower?: number }
export type UnmetRequirement = 'bonfire' | 'power';

const wholeNumber = (raw: unknown, max: number): number => {
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n > 0 ? Math.min(max, n) : 0;
};

/** Stufe 1 hat jeder, sie ist also keine Voraussetzung. */
export function sanitizeMinBonfire(raw: unknown): number {
  const level = wholeNumber(raw, 25);
  return level > 1 ? level : 0;
}

export const sanitizeMinPower = (raw: unknown): number => wholeNumber(raw, 100_000_000);

export function unmetRequirements(req: JoinRequirements, village: { bonfireLevel: number; power: number }): UnmetRequirement[] {
  const unmet: UnmetRequirement[] = [];
  if (village.bonfireLevel < (req.minBonfire || 0)) unmet.push('bonfire');
  if (village.power < (req.minPower || 0)) unmet.push('power');
  return unmet;
}

export type DirectoryAction =
  | { kind: 'join' | 'full' | 'locked' | 'request' | 'asked' | 'limit' }
  /** Abgelehnt: in so vielen Stunden ist eine neue Anfrage möglich */
  | { kind: 'rejected'; hours: number };

/** Welcher Knopf in der Allianz-Liste steht. Entscheiden tut immer der Server. */
export function directoryAction(
  alliance: JoinRequirements & { allianceId: string; openJoin: boolean; memberCount: number; memberLimit: number },
  village: { bonfireLevel: number; power: number },
  view: Pick<JoinRequestViewDTO, 'mine' | 'blocked'>,
  nowMs: number
): DirectoryAction {
  const open = view.mine.filter((r) => r.expiresAt > nowMs);
  if (!alliance.openJoin && open.some((r) => r.allianceId === alliance.allianceId)) return { kind: 'asked' };
  if (unmetRequirements(alliance, village).length) return { kind: 'locked' };
  if (alliance.openJoin) return { kind: alliance.memberCount < alliance.memberLimit ? 'join' : 'full' };
  const rejected = view.blocked.find((r) => r.allianceId === alliance.allianceId && r.until > nowMs);
  if (rejected) return { kind: 'rejected', hours: Math.ceil((rejected.until - nowMs) / HOUR_MS) };
  return { kind: open.length < JOIN_RULES.maxPerPlayer ? 'request' : 'limit' };
}

/** Suchergebnisse sind eine Momentaufnahme. Kam inzwischen live etwas Neueres, gilt das. */
export function freshest<T extends { allianceId: string; updatedAt: number }>(found: T[], live: T[]): T[] {
  const byId = new Map(live.map((a) => [a.allianceId, a]));
  return found.map((a) => {
    const now = byId.get(a.allianceId);
    return now && now.updatedAt > a.updatedAt ? now : a;
  });
}
