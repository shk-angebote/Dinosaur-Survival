/* eslint-disable */
import { gameNow } from './gameClock';
import { t, getResourceDisplayLabel } from '../shared/i18n';

/**
 * Ausgelagertes Modul für Ausdauer (Stamina) sowie Ressourcen-Berechnungen & -Verwaltung.
 * Alle Spielregeln, Formeln, Grenzwerte und Rückgabestrukturen entsprechen 1:1 der bestehenden Logik.
 */

export const MARKET_STAMINA_COOLDOWN_MS = 12 * 60 * 60 * 1000; // Feste Reset-Fenster um 00:00 & 12:00 Uhr
export const MARKET_STAMINA_REWARD = 300;
export const DINO_HUNT_STAMINA_COST = 25;
export const STAMINA_REGEN_CAP = 300;
export const STAMINA_HARD_CAP = 900;
export const STAMINA_REGEN_BASE_MS = 120000; // +1 Ausdauer alle 2 Min. passiv bis 300

/**
 * Liefert den nächsten festen Marktplatz-Reset-Zeitpunkt (exakt 12:00 Uhr mittags oder 00:00 Uhr Mitternacht).
 */
export function getNextMarketResetTimestamp(now = gameNow()) {
  const d = new Date(now);
  const isMorningWindow = d.getHours() < 12;
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    isMorningWindow ? 12 : 24,
    0,
    0,
    0
  ).getTime();
}

export function getNextMarketResetInfo(now = gameNow()) {
  const d = new Date(now);
  const isMorningWindow = d.getHours() < 12;
  const nextResetAt = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    isMorningWindow ? 12 : 24,
    0,
    0,
    0
  ).getTime();
  const remainingMs = Math.max(0, nextResetAt - now);
  return {
    nextResetAt,
    nextResetLabel: isMorningWindow ? '12:00 Uhr' : '00:00 Uhr',
    remainingMs,
    remainingSec: Math.max(0, Math.ceil(remainingMs / 1000)),
  };
}

export function isMarketStaminaClaimReady(state, now = gameNow()) {
  const mLvl = state?.buildings?.marketplace ? state.buildings.marketplace.level : 0;
  if (mLvl <= 0) return false;
  const claimAt = Number(state?.marketClaimAt || 0);
  if (claimAt <= now) return true;
  // Schutz für ältere Spielstände mit gleitendem 12h-Timer:
  // Falls der gespeicherte Wert hinter dem nächsten festen 00:00/12:00-Reset liegt, normalisieren.
  const nextResetAt = getNextMarketResetTimestamp(now);
  if (claimAt > nextResetAt) {
    state.marketClaimAt = nextResetAt;
  }
  return (state.marketClaimAt || 0) <= now;
}

export const RESOURCE_LABELS = {
  get meat() {
    return getResourceDisplayLabel('meat');
  },
  get wood() {
    return getResourceDisplayLabel('wood');
  },
  get stone() {
    return getResourceDisplayLabel('stone');
  },
  get fur() {
    return getResourceDisplayLabel('fur');
  },
};

export const RESOURCE_COLORS = {
  meat: '#fb7185',
  wood: '#f59e0b',
  stone: '#cbd5e1',
  fur: '#d8b4fe',
};

export function getResourceIconSVG(res, size = 16) {
  switch (res) {
    case 'meat':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${RESOURCE_COLORS.meat}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3.5c3 0 5 2 5 5 0 4-3.5 7.5-8 10.5l-2.5 1.5c-1.5.9-3.4.4-4.3-1.1l-1.2-2c-.9-1.5-.4-3.4 1.1-4.3L8 11.5C11 7 12.5 3.5 15.5 3.5Z"/><circle cx="15" cy="9" r="1.5"/></svg>`;
    case 'wood':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${RESOURCE_COLORS.wood}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15.5 15.5 4a2.8 2.8 0 0 1 4 4L8 19.5a2.8 2.8 0 0 1-4-4Z"/><path d="M13 6.5 17.5 11"/><path d="M8.5 11 13 15.5"/></svg>`;
    case 'stone':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${RESOURCE_COLORS.stone}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 20 8.5 17 20 7 20 4 8.5 12 3"/><path d="M12 3v17"/></svg>`;
    case 'fur':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${RESOURCE_COLORS.fur}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4c2 2 8 2 10 0l2 5-2 3 2 7c-3-1-11-1-14 0l2-7-2-3 2-5Z"/></svg>`;
    default:
      return '';
  }
}

export function canAffordResources(resources, cost) {
  if (!cost || typeof cost !== 'object' || !resources) return false;
  for (const [res, amt] of Object.entries(cost)) {
    if ((resources[res] || 0) < amt) return false;
  }
  return true;
}

export function payResourceCost(resources, cost) {
  if (!cost || typeof cost !== 'object' || !resources) return;
  for (const [res, amt] of Object.entries(cost)) {
    resources[res] = Math.max(0, (resources[res] || 0) - amt);
  }
}

export function spendResourceStock(resources, cost) {
  if (!cost || typeof cost !== 'object' || !resources) return false;
  const keys = ['meat', 'wood', 'stone', 'fur'];
  for (const k of keys) {
    const amt = Math.max(0, Math.floor(Number(cost[k] || 0)));
    if (amt > 0 && Math.floor(Number(resources[k] || 0)) < amt) {
      return false;
    }
  }
  for (const k of keys) {
    const amt = Math.max(0, Math.floor(Number(cost[k] || 0)));
    if (amt > 0) {
      resources[k] = Math.max(0, Number(resources[k] || 0) - amt);
    }
  }
  return true;
}

export function refundResourceStock(resources, refund) {
  if (!refund || typeof refund !== 'object' || !resources) return false;
  const keys = ['meat', 'wood', 'stone', 'fur'];
  for (const k of keys) {
    const amt = Math.max(0, Math.floor(Number(refund[k] || 0)));
    if (amt > 0) {
      resources[k] = Number(resources[k] || 0) + amt;
    }
  }
  return true;
}

export function calcStaminaRegenIntervalMs(marketplaceLevel = 0) {
  const mLvl = Number(marketplaceLevel) || 0;
  const speedBoost = 1 + Math.max(0, mLvl) * 0.05;
  return Math.max(45000, Math.round(STAMINA_REGEN_BASE_MS / speedBoost));
}

export function applyStaminaRegenTick(state, now) {
  if (!state) return;
  if (typeof state.stamina !== 'number' || !Number.isFinite(state.stamina)) {
    state.stamina = 120;
  }
  if (!state.staminaRegenAt) state.staminaRegenAt = now;
  const mLvl = state.buildings?.marketplace ? state.buildings.marketplace.level : 0;
  const interval = calcStaminaRegenIntervalMs(mLvl);
  if (state.stamina >= STAMINA_REGEN_CAP) {
    state.staminaRegenAt = now;
    return;
  }
  const elapsed = now - state.staminaRegenAt;
  if (elapsed >= interval) {
    const ticks = Math.floor(elapsed / interval);
    state.stamina = Math.min(STAMINA_REGEN_CAP, state.stamina + ticks);
    state.staminaRegenAt += ticks * interval;
  }
}

export function executeMarketStaminaClaim(state, now = gameNow()) {
  const mLvl = state?.buildings?.marketplace ? state.buildings.marketplace.level : 0;
  if (mLvl <= 0) {
    return {
      ok: false,
      reason: 'no_marketplace',
      toastTone: 'err',
      message: t('market.buildFirst', undefined, 'Build the Marketplace first!'),
    };
  }
  const resetInfo = getNextMarketResetInfo(now);
  if (!isMarketStaminaClaimReady(state, now)) {
    return {
      ok: false,
      reason: 'cooldown',
      toastTone: 'warn',
      message: t('market.staminaClaimed', { time: resetInfo.nextResetLabel }, `Next Stamina delivery unlocks at ${resetInfo.nextResetLabel}.`),
    };
  }
  const before = Math.floor(state.stamina || 0);
  state.stamina = Math.min(STAMINA_HARD_CAP, before + MARKET_STAMINA_REWARD);
  const gained = state.stamina - before;
  state.marketClaimAt = resetInfo.nextResetAt;
  return {
    ok: true,
    gained,
    nextResetAt: resetInfo.nextResetAt,
    nextResetLabel: resetInfo.nextResetLabel,
    toastTone: 'ok',
    message: t('market.staminaDeliveryReceived', { gain: gained, time: resetInfo.nextResetLabel }, `Marketplace delivery received: +${gained} Stamina!`),
  };
}

export function calcWarehouseSafeCaps(level) {
  const lvl = Number(level) || 0;
  if (lvl <= 0) return { meat: 0, wood: 0, stone: 0, fur: 0 };
  const scale =
    lvl <= 10
      ? Math.pow(1.42, lvl - 1)
      : Math.pow(1.42, 9) * Math.pow(1.22, lvl - 10);
  return {
    meat: Math.round(500 * scale),
    wood: Math.round(500 * scale),
    stone: Math.round(350 * scale),
    fur: Math.round(250 * scale),
  };
}

// Die Produktionsrechnung steht jetzt in src/shared/economySim.ts (gemeinsam mit dem Server).
export { calculateEconomyRates } from '../shared/economySim';

export function getEmberStatus(val) {
  if (val >= 75) return { label: t('ember.blazing', undefined, 'Blazing'), color: '#fb923c' };
  if (val >= 45) return { label: t('ember.warm', undefined, 'Warm'), color: '#f59e0b' };
  if (val >= 15) return { label: t('ember.low', undefined, 'Low'), color: '#fca5a5' };
  return { label: t('ember.frozen', undefined, 'Critical'), color: '#ef4444' };
}
