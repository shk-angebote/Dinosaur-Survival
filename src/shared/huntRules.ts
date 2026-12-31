/**
 * Jagd- und Ausdauer-Regeln (Aufgabe 10, Etappe B). Reine Funktionen, Zufall wird übergeben.
 * Die Zahlen sind 1:1 die bisherigen aus dem Browser (worldHuntAndCombat.js, staminaAndResources.js).
 */
import type { ResourceKey } from './apiTypes.ts';
import { dinoResourceFactor, getDinoCombatPower, type DinoSpeciesRule } from './dinoRules.ts';
import type { TroopType } from './troopRules.ts';

export const MARKET_STAMINA_REWARD = 300;
export const DINO_HUNT_STAMINA_COST = 25;
export const STAMINA_REGEN_CAP = 300;
export const STAMINA_HARD_CAP = 900;
export const STAMINA_REGEN_BASE_MS = 120000;
export const STAMINA_START = 120;
export const MAX_HUNT_MARCHES = 6;
export const MIN_HUNT_TRAVEL_SEC = 20;
export const MAX_HUNT_TRAVEL_SEC = 3600;

export interface WorldStaminaState { stamina: number; regenAt: number; marketClaimAt: number }

export function calcStaminaRegenIntervalMs(marketplaceLevel = 0): number {
  const speedBoost = 1 + Math.max(0, Number(marketplaceLevel) || 0) * 0.05;
  return Math.max(45000, Math.round(STAMINA_REGEN_BASE_MS / speedBoost));
}

/** Passive Erholung: +1 je Zeitraum bis 300. Verändert `w`. */
export function regenStamina(w: WorldStaminaState, marketplaceLevel: number, now: number): void {
  const interval = calcStaminaRegenIntervalMs(marketplaceLevel);
  if (w.stamina >= STAMINA_REGEN_CAP) {
    w.regenAt = now;
    return;
  }
  if (!(w.regenAt > 0) || w.regenAt > now) w.regenAt = Math.min(w.regenAt || now, now);
  const elapsed = now - w.regenAt;
  if (elapsed >= interval) {
    const ticks = Math.floor(elapsed / interval);
    w.stamina = Math.min(STAMINA_REGEN_CAP, w.stamina + ticks);
    w.regenAt += ticks * interval;
  }
}

/** Abstand der Marktplatz-Lieferungen: um 0 und um 12 Uhr Weltzeit (UTC). */
export const MARKET_RESET_MS = 12 * 3_600_000;
/** Nächste Marktplatz-Lieferung. Weltzeit wie bei allen festen Zeiten im Spiel, damit Server und Browser in jeder Zeitzone dasselbe rechnen. */
export function getNextMarketResetTimestamp(now: number): number {
  return (Math.floor(now / MARKET_RESET_MS) + 1) * MARKET_RESET_MS;
}

/** Marktplatz-Lieferung: einmal je Fenster, braucht den Marktplatz. */
export function claimMarketStamina(w: WorldStaminaState, marketplaceLevel: number, now: number): { ok: boolean; gained: number; reason?: 'no_marketplace' | 'cooldown' } {
  if (marketplaceLevel <= 0) return { ok: false, gained: 0, reason: 'no_marketplace' };
  const next = getNextMarketResetTimestamp(now);
  let claimAt = w.marketClaimAt;
  if (claimAt > next) claimAt = next;
  if (claimAt > now) return { ok: false, gained: 0, reason: 'cooldown' };
  const before = Math.floor(w.stamina);
  w.stamina = Math.min(STAMINA_HARD_CAP, before + MARKET_STAMINA_REWARD);
  w.marketClaimAt = next;
  return { ok: true, gained: w.stamina - before };
}

export interface HuntOutcome {
  victory: boolean;
  dinoPower: number;
  troopsLost: Record<TroopType, number>;
  resources: Partial<Record<ResourceKey, number>>;
  items: Record<string, number>;
  xp: number;
}

/** Ab dieser Überlegenheit (Trupp geteilt durch Dino) kostet ein Sieg keine Soldaten. */
export const HUNT_SAFE_RATIO = 1.35;
/** Unter der Hälfte der Dino-Kraft gibt es auch mit Glück keinen Sieg. */
export const HUNT_HOPELESS_RATIO = 0.5;

/** Siegchance (0 bis 1) nach Kräfteverhältnis: Trupp geteilt durch Dino. */
export function huntWinChance(ratio: number): number {
  if (ratio >= 1) return 1;
  if (ratio >= 0.72) return (ratio - 0.65) / 0.35;
  return ratio >= HUNT_HOPELESS_RATIO ? 0.08 : 0;
}

/** Der passende Dino: der nächste, den der Trupp ohne Verluste besiegt, sonst der schwächste (bei Gleichstand der nächste). */
export function pickHuntTarget<T extends { ratio: number; travelSec: number }>(dinos: T[]): T | undefined {
  const rank = (d: T) => Math.min(d.ratio, HUNT_SAFE_RATIO);
  return [...dinos].sort((a, b) => rank(b) - rank(a) || a.travelSec - b.travelSec)[0];
}

/**
 * Gefecht, Verluste und Beute einer Dinojagd (wie bisher im Browser).
 * `rand` liefert Zahlen in [0, 1).
 */
export function resolveHunt(
  species: DinoSpeciesRule,
  dinoLevel: number,
  squadPower: number,
  troops: Record<TroopType, number>,
  rand: () => number,
  /** Anteil der Verluste nach Forschung (Schildwall) und Helden. */
  lossCutFactor = 1,
  /** Zusatz-Rohstoffe nach Forschung (Spurenleser) und Helden, z. B. 0.25. */
  lootBonus: (resource: ResourceKey) => number = () => 0
): HuntOutcome {
  const dinoPower = getDinoCombatPower(species, dinoLevel);
  const ratio = squadPower / Math.max(1, dinoPower);
  const victory = rand() < huntWinChance(ratio);
  const lossRate = victory ? (ratio >= HUNT_SAFE_RATIO ? 0 : Math.min(0.22, (HUNT_SAFE_RATIO - ratio) * 0.32)) : 0.25;
  const troopsLost: Record<TroopType, number> = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const k of Object.keys(troopsLost) as TroopType[]) {
    const sent = Math.max(0, Math.floor(troops[k] || 0));
    troopsLost[k] = Math.min(sent, Math.floor(sent * lossRate * lossCutFactor));
  }
  // Eine Niederlage kostet auch einen winzigen Trupp mindestens einen Soldaten
  if (!victory && Object.values(troopsLost).every((n) => n === 0)) {
    const [most] = (Object.keys(troopsLost) as TroopType[]).sort((a, b) => (troops[b] || 0) - (troops[a] || 0));
    if (troops[most] >= 1) troopsLost[most] = 1;
  }
  const resources: Partial<Record<ResourceKey, number>> = {};
  const items: Record<string, number> = {};
  let xp = 0;
  if (victory) {
    const lvlScale = dinoResourceFactor(species, dinoLevel);
    for (const entry of species.lootTable) {
      if (rand() * 100 <= entry.chancePct) {
        const rawQty = entry.min + rand() * (entry.max - entry.min);
        const qty = Math.max(1, Math.round(entry.resKey ? rawQty * lvlScale : rawQty));
        if (entry.resKey) resources[entry.resKey] = (resources[entry.resKey] || 0) + Math.round(qty * (1 + lootBonus(entry.resKey)));
        else if (entry.itemKey) items[entry.itemKey] = (items[entry.itemKey] || 0) + qty;
      }
    }
    xp = dinoLevel * 35;
    items.amethystSmall = (items.amethystSmall || 0) + Math.max(1, Math.min(6, Math.round(dinoLevel / 3) + 1));
    if (dinoLevel >= 6 || rand() < 0.45) items.amethystLarge = (items.amethystLarge || 0) + 1;
  }
  return { victory, dinoPower, troopsLost, resources, items, xp };
}
