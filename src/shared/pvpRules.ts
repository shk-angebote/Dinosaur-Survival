/**
 * Angriffe auf Spieler-Siedlungen (docs/pvp.md). Reine Regeln für Server und Browser.
 */
import { calcWarehouseSafeCaps } from './warehouseRules.ts';
import { shieldRemainingMs } from './shieldRules.ts';

export const PVP_MIN_BONFIRE = 6;
/** Fleisch je Spähtrupp. */
export const PVP_SCOUT_COST = 20;
/** Anteil des ungeschützten Bestands, den ein Sieger mitnimmt. */
export const PVP_LOOT_SHARE = 0.25;
/** Kostenloser Feuerwall nach einer verlorenen Verteidigung. */
export const PVP_DEFEAT_SHIELD_MS = 10 * 60 * 1000;

const CARRY = { hero: 55, slinger: 8, clubman: 11, dinorider: 18 };
const KEYS = ['meat', 'wood', 'stone', 'fur'] as const;

export type PvpResources = Record<(typeof KEYS)[number], number>;

export type PvpTargetCheck = { ok: true } | { ok: false; code: string; error: string };

export function pvpTargetCheck(o: {
  attackerUid: string;
  targetUid: string;
  attackerBonfire: number;
  targetBonfire: number;
  sameAlliance: boolean;
  targetShieldUntil: number | undefined;
  nowMs: number;
  /** Nur für den Testschalter des Servers (PVP_TEST_NO_PROTECTION); sonst gilt PVP_MIN_BONFIRE. */
  minBonfire?: number;
}): PvpTargetCheck {
  const minBonfire = o.minBonfire ?? PVP_MIN_BONFIRE;
  const no = (code: string, error: string): PvpTargetCheck => ({ ok: false, code, error });
  if (o.attackerUid === o.targetUid) return no('own_settlement', 'Das ist deine eigene Siedlung.');
  if (o.attackerBonfire < minBonfire) return no('attacker_protected', 'Angriffe sind erst ab Signalfeuer Stufe 6 möglich.');
  if (o.targetBonfire < minBonfire) return no('target_protected', 'Diese Siedlung steht unter Anfängerschutz.');
  if (o.sameAlliance) return no('same_alliance', 'Allianzmitglieder kannst du nicht angreifen.');
  if (shieldRemainingMs(o.targetShieldUntil, o.nowMs) > 0) return no('target_shielded', 'Die Siedlung ist durch einen Feuerring geschützt.');
  return { ok: true };
}

/** Strafe fürs Angreifen: dieser Anteil der Angreifer-Verluste fällt, der Rest ist verwundet. */
export const PVP_DEAD_SHARE_MAX = 0.5;
/** Ab diesem Kräfteverhältnis (Angreifer zu Verteidiger) fällt niemand mehr. */
export const PVP_NO_DEAD_RATIO = 5;

/** Bis gleich stark die Hälfte, danach gleichmäßig weniger. */
export function pvpDeadShare(attackerPower: number, defenderPower: number): number {
  const ratio = attackerPower / Math.max(1, defenderPower);
  return PVP_DEAD_SHARE_MAX * Math.max(0, Math.min(1, (PVP_NO_DEAD_RATIO - ratio) / (PVP_NO_DEAD_RATIO - 1)));
}

export function pvpCarry(troops: { slinger: number; clubman: number; dinorider: number }, heroes: number): number {
  return heroes * CARRY.hero + troops.slinger * CARRY.slinger + troops.clubman * CARRY.clubman + troops.dinorider * CARRY.dinorider;
}

/**
 * Was die Barrikade bei einem Angriff auf das Dorf bewirkt: feste Kraft und Prozent auf die Verteidigung,
 * weniger Beute für den Sieger und weniger Verwundete.
 */
export function pvpBarricade(level: number): { flat: number; pct: number; lootCutPct: number; lossCutPct: number } {
  const l = Math.max(0, Math.min(25, Math.floor(Number(level) || 0)));
  if (l === 0) return { flat: 0, pct: 0, lootCutPct: 0, lossCutPct: 0 };
  return { flat: Math.round((120 + (l - 1) * 95) * 0.35), pct: 4 + (l - 1) * 2, lootCutPct: 5 + Math.floor((l - 1) * 1.5), lossCutPct: 4 + l };
}

/** Beute je Rohstoff: Anteil von dem, was Tresor und Barrikade nicht schützen; bei zu wenig Tragkraft anteilig gekürzt. */
export function pvpLoot(resources: PvpResources, warehouseLevel: number, carry: number, barricadeLevel = 0): PvpResources {
  const safe = calcWarehouseSafeCaps(warehouseLevel);
  const share = PVP_LOOT_SHARE * (1 - pvpBarricade(barricadeLevel).lootCutPct / 100);
  const loot = { meat: 0, wood: 0, stone: 0, fur: 0 };
  for (const k of KEYS) loot[k] = Math.floor(Math.max(0, (Number(resources[k]) || 0) - safe[k]) * share);
  const total = KEYS.reduce((a, k) => a + loot[k], 0);
  if (total > carry) for (const k of KEYS) loot[k] = Math.floor((loot[k] * Math.max(0, carry)) / total);
  return loot;
}
