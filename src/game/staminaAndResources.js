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

export function calculateEconomyRates({
  state,
  buildingsConfig,
  hasTech,
  isOverheatMode,
  getHeroBonuses,
  getActiveVolcanoAllianceBuffs,
  getVipBonuses,
  isOwnTribeVolcanoRuler,
}) {
  const ember = state.ember;
  const coldRes = hasTech('tanning') ? 0.5 : 1.0;
  const overheat = isOverheatMode();
  const hasWoodStock = state.resources.wood > 0.05;
  const overheatEffective = overheat && hasWoodStock;
  const heroBonus = getHeroBonuses();

  // Arbeitsmoral hängt von Feuer-Glut & Fleischversorgung ab
  let targetMorale = 100;
  if (ember < 50) {
    const deficit = (50 - ember) / 50; // 0..1
    targetMorale -= Math.round(deficit * 48 * coldRes);
  }
  if (state.resources.meat <= 0.1) {
    targetMorale -= 25;
  }
  if (
    state.weather.phase === 'storm' &&
    state.weather.type === 'cold' &&
    !overheatEffective &&
    ember < 70
  ) {
    targetMorale -= Math.round(14 * coldRes);
  }
  targetMorale = Math.max(30, Math.min(100, targetMorale));
  const volcBuffs = getActiveVolcanoAllianceBuffs();
  const volcanoProdBonus = volcBuffs.active ? volcBuffs.resourceProdPct / 100 : 0;
  const vipProdBonus = (getVipBonuses().resProdPct || 0) / 100;
  const sovereignProdMult =
    (isOwnTribeVolcanoRuler() ? 1.2 : 1.0) + volcanoProdBonus + vipProdBonus;
  const prodMult = (0.5 + (targetMorale / 100) * 0.5) * sovereignProdMult; // 65%..100% + Vulkan-Allianz- & VIP-Buffs

  // Jagdhütte (Fleisch & Fell)
  const hLvl = state.buildings.hunter.level;
  const hWorkers = state.buildings.hunter.workers;
  const flintMult = hasTech('flint') ? 1.3 : 1.0;
  // Fallenbau: Passive Fleischproduktion auch mit 1 Arbeiter weniger im Slot (+1 effektiver Jäger für Fleisch)
  const effectiveMeatHunters = hLvl > 0 ? hWorkers + (hasTech('traps') ? 1 : 0) : 0;
  const meatProd =
    hLvl > 0
      ? effectiveMeatHunters *
        buildingsConfig.hunter.meatPerWorkerPerMin(hLvl) *
        flintMult *
        (1 + heroBonus.meat) *
        prodMult
      : 0;
  const furProd =
    hLvl > 0
      ? hWorkers *
        buildingsConfig.hunter.furPerWorkerPerMin(hLvl) *
        flintMult *
        (1 + heroBonus.fur) *
        prodMult
      : 0;

  // Fleischverbrauch der Bewohner (-25% mit Räuchern)
  const meatPerPop = 1.6 * (hasTech('smoking') ? 0.75 : 1.0);
  const meatCons = state.pop.total * meatPerPop;

  // Holzfäller-Camp (+25% mit Steinbeilen + Helden-Boni)
  const lLvl = state.buildings.lumber.level;
  const lWorkers = state.buildings.lumber.workers;
  const woodProd =
    lLvl > 0
      ? lWorkers *
        buildingsConfig.lumber.prodPerWorkerPerMin(lLvl) *
        (hasTech('axes') ? 1.25 : 1.0) *
        (1 + heroBonus.wood) *
        prodMult
      : 0;

  // Signalfeuer automatischer Holzverbrauch (legt stetig automatisch nach, solange Holz da ist)
  const bfLvl = state.buildings.bonfire.level;
  const bfWorkers = state.buildings.bonfire.workers;
  const keeperReduction = Math.max(0.4, 1 - bfWorkers * 0.1 - heroBonus.fireSave);
  let weatherWoodMult = 1.0;
  if (state.weather.phase === 'storm') {
    weatherWoodMult = state.weather.type === 'ash' ? 1.55 : 1.45;
  }
  const heatMult = overheat ? 1.8 : 1.0;
  const woodBurn =
    bfLvl <= 0
      ? 0
      : (3.4 + (bfLvl - 1) * 1.45) * keeperReduction * weatherWoodMult * heatMult;

  // Steinbruch (+25% mit Schlägel & Keile + Helden-Boni)
  const qLvl = state.buildings.quarry.level;
  const qWorkers = state.buildings.quarry.workers;
  const stoneProd =
    qLvl > 0
      ? qWorkers *
        buildingsConfig.quarry.prodPerWorkerPerMin(qLvl) *
        (hasTech('wedges') ? 1.25 : 1.0) *
        (1 + heroBonus.stone) *
        prodMult
      : 0;

  // Automatisches Holz-Nachlegen hält & füllt Feuer-Glut solange Holz im Bestand oder laufend produziert wird
  const autoFeedActive = hasWoodStock || woodProd >= woodBurn;
  let emberDeltaPerMin = 0;
  if (autoFeedActive) {
    let baseGain = overheat ? 24 : 8.5;
    baseGain += bfWorkers * 2.5;
    let stormDrain = 0;
    if (state.weather.phase === 'storm') {
      stormDrain = state.weather.type === 'cold' ? 13.0 : 11.5;
      if (hasTech('tanning')) stormDrain *= 0.82;
    }
    emberDeltaPerMin = baseGain - stormDrain;
  } else {
    // Kein Holz mehr im Bestand: Automatisches Nachlegen pausiert -> Glut sinkt
    emberDeltaPerMin = state.weather.phase === 'storm' ? -22 : -12;
  }

  return {
    targetMorale,
    meatProd,
    meatCons,
    meatNet: meatProd - meatCons,
    woodProd,
    woodBurn,
    woodNet: woodProd - woodBurn,
    stoneNet: stoneProd,
    furNet: furProd,
    emberDeltaPerMin,
    autoFeedActive,
  };
}

export function getEmberStatus(val) {
  if (val >= 75) return { label: t('ember.blazing', undefined, 'Blazing'), color: '#fb923c' };
  if (val >= 45) return { label: t('ember.warm', undefined, 'Warm'), color: '#f59e0b' };
  if (val >= 15) return { label: t('ember.low', undefined, 'Low'), color: '#fca5a5' };
  return { label: t('ember.frozen', undefined, 'Critical'), color: '#ef4444' };
}
