/** Feuerring (Schutzschild der Siedlung, docs/MASTERPLAN.md 12.2). Server und Browser benutzen dieselben Regeln. */
import { SETTLEMENT_FOOTPRINT_SIZE } from './gameConfig.ts';
import { zoneOfArea } from './worldZones.ts';

export const SHIELD_ITEMS: Record<string, { seconds: number; sapphires: number; label: string }> = {
  shield_30m: { seconds: 30 * 60, sapphires: 50, label: '30m' },
  shield_1h: { seconds: 3600, sapphires: 80, label: '1h' },
  shield_2h: { seconds: 2 * 3600, sapphires: 130, label: '2h' },
  shield_8h: { seconds: 8 * 3600, sapphires: 300, label: '8h' },
  shield_12h: { seconds: 12 * 3600, sapphires: 400, label: '12h' },
  shield_24h: { seconds: 24 * 3600, sapphires: 600, label: '24h' },
  shield_72h: { seconds: 72 * 3600, sapphires: 1500, label: '72h' },
};

/** So lange lässt sich nach einem Angriff mit aktivem Ring kein neuer aktivieren. */
export const SHIELD_LOCK_MS = 30 * 60 * 1000;
export const SHIELD_WARNING = 'Dein Feuerring erlischt, wenn du angreifst. Danach kannst du 30 Minuten lang keinen neuen aktivieren.';

export function shieldRemainingMs(shieldUntil: number | undefined | null, nowMs: number): number {
  return Math.max(0, (Number(shieldUntil) || 0) - nowMs);
}

/** Angriff auf andere Spieler: Ein brennender Ring erlischt und sperrt 30 Minuten. true = es brannte einer. */
export function dropShieldForAttack(ledger: { shieldUntil?: number; shieldLockUntil?: number }, nowMs: number): boolean {
  if (shieldRemainingMs(ledger.shieldUntil, nowMs) <= 0) return false;
  ledger.shieldUntil = 0;
  ledger.shieldLockUntil = nowMs + SHIELD_LOCK_MS;
  return true;
}

/** Wirksames Ende des Rings eines Dorfs: Im Vulkan-Bereich wirkt er nicht. */
export function effectiveShieldUntil(shieldUntil: number | undefined | null, village?: { tileX?: number; tileY?: number } | null): number {
  if (village && zoneOfArea(Number(village.tileX) || 0, Number(village.tileY) || 0, SETTLEMENT_FOOTPRINT_SIZE) === 'volcano') return 0;
  return Number(shieldUntil) || 0;
}
