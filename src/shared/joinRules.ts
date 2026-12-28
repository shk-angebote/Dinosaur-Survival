/** Regeln für Beitrittsanfragen und Mindestvoraussetzungen einer Allianz (Server und Browser). */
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
