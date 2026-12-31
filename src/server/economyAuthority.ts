/**
 * Wirtschaftsbuch des Servers (M2b). Reine Rechenlogik ohne Netzwerk und ohne Speicher.
 *
 * Der Server kennt für jeden Spieler den maßgeblichen Bestand an Fleisch, Holz, Stein und Fell. Bei jedem Abgleich:
 *   1. Produktion seit dem letzten Abgleich nachrechnen (gemeinsame Regeln, Serverzeit, deterministisches Wetter),
 *   2. angemeldete Gutschriften prüfen (Grund-Code, Obergrenze pro Stunde, keine Doppelzählung),
 *   3. gemeldeten Bestand vergleichen: weniger = Ausgabe (Server folgt), mehr = unerklärter Überschuss (abgelehnt).
 * Glut, Moral, Bevölkerung, Gebäude und die Eingaben der Produktion kommen vorläufig vom Browser.
 */

import { checkFreshImport } from './economyImport.ts';
import { sanitizePendingGifts } from './giftCodeRegistry.ts';
import { getVipRule } from '../shared/vipRules.ts';
import type {
  DailyLoginDTO,
  VipAccountDTO,
  EconomyClaimDTO,
  EconomyClaimStatus,
  EconomyLedgerDTO,
  TroopStateDTO,
  EconomySyncResponse,
  GiftRedeemDTO,
  PendingGiftDTO,
  ResourceKey,
} from '../shared/apiTypes.ts';
import { SHADOW_ONLINE_MAX_GAP_MS, projectEconomy, tolerance, type ShadowInputs, type ShadowState } from './economyShadow.ts';
import { extractShadowSnapshot } from './economyShadowTracker.ts';
import { applyPendingCasualties, compareTroops, extractTroopReport, sanitizeTroopState, seedAway, tierDifference } from './economyTroops.ts';
import { OTHER_PLACE_CODE, isPlayedElsewhere, pageIdOf } from './onePlace.ts';
import { explorationRestartGift, extractExplorationReport, sanitizeExplorationState } from './economyExploration.ts';
import { extractHeroCaveReport, sanitizeHeroCave } from './economyHeroCave.ts';
import { extractWorldReport, sanitizeWorld, tickWorld, worldFromReport } from './economyHunt.ts';
import { ensureEquipped, adoptLateEquipment, extractHeroesReport, sanitizeHeroes, validateEquipment } from './economyHeroes.ts';
import { adoptGearStats, extractGearReport, sanitizeGearRegistry } from './economyGear.ts';
import { extractExpeditionReport, sanitizeExpeditionState } from './economyExpeditions.ts';
import { sanitizeAllianceBonus, type AllianceEconomyBonus } from '../shared/allianceEconomy.ts';
import { sanitizeTrader } from '../shared/traderRules.ts';
import { sanitizeVipShop } from '../shared/shopGoods.ts';
import { addRouletteGift, isRouletteGift, sanitizeRoulette } from '../shared/rouletteRules.ts';
import { rouletteView } from './economyRoulette.ts';
import { NAME_TOKEN_GIFT, sanitizeDropTally } from '../shared/playDrops.ts';
import { sanitizeCompanions } from '../shared/companionRules.ts';
import { sanitizeRallyAuto } from '../shared/rallyAuto.ts';
import { HERO_ROSTER } from '../shared/heroRules.ts';
import { WEEKLY_GOALS, WEEKLY_TIERS, type WeeklyState } from '../shared/weeklyRules.ts';
import { advanceLedger, sanitizeBuildState, sanitizeResearchState, type AdvanceResult } from './economyCommands.ts';

export const RESOURCE_KEYS: readonly ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];

/** Obergrenzen für angemeldete Gutschriften pro Rohstoff und Stunde (Übergangslösung bis M3 bis M5). */
export const CLAIM_LIMITS_PER_HOUR: Record<string, number> = {
  crate: 25_000,
  hunt_loot: 5_000,
  expedition_loot: 5_000,
  world_loot: 5_000,
  gift_code: 0,
  trade: 5_000,
  daily_reward: 5_000,
  refund: 5_000,
  volcano_loot: 5_000,
  hero_cave: 5_000,
  mailbox: 500,
  research_reward: 500,
  other: 500,
};

/** Obergrenzen für gutgeschriebene Gegenstände pro Grund-Code, Gegenstand und Stunde (M3b, Übergangslösung bis M5). */
export const ITEM_CLAIM_LIMITS_PER_HOUR: Record<string, number> = {
  crate: 50,
  hunt_loot: 200,
  expedition_loot: 200,
  world_loot: 200,
  gift_code: 0,
  trade: 200,
  daily_reward: 50,
  refund: 200,
  volcano_loot: 100,
  hero_cave: 200,
  mailbox: 10,
  research_reward: 50,
  other: 20,
};
/** Gegenstände mit hohen Mengen (Heldenerfahrung): Mindestgrenze pro Stunde, unabhängig vom Grund-Code. */
export const ITEM_LIMIT_FLOOR: Record<string, number> = { heroXp: 200_000 };
/** Obergrenzen für gutgeschriebene Saphire pro Grund-Code und Stunde (M3c, Übergangslösung bis M5). */
export const SAPPHIRE_CLAIM_LIMITS_PER_HOUR: Record<string, number> = {
  daily_reward: 300,
  mailbox: 0,
  gift_code: 0,
  research_reward: 20,
  expedition_loot: 100,
  world_loot: 100,
  volcano_loot: 100,
  hunt_loot: 100,
  trade: 0,
  crate: 0,
  hero_cave: 0,
  refund: 500,
  other: 10,
};
export const MAX_ITEM_KINDS = 300;
const MAX_ITEM_QTY = 1_000_000;
const ITEM_ID_PATTERN = /^[A-Za-z0-9_-]{1,48}$/;

/** Liest einen Rucksack defensiv ein: gültige Kennungen, ganze Zahlen von 1 bis 1.000.000. */
export function sanitizeInventory(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(raw as Record<string, unknown>).slice(0, MAX_ITEM_KINDS)) {
    if (!ITEM_ID_PATTERN.test(id)) continue;
    const n = Math.floor(Number(v));
    if (Number.isFinite(n) && n > 0) out[id] = Math.min(n, MAX_ITEM_QTY);
  }
  return out;
}

export const CLAIM_WINDOW_MS = 3_600_000;
export const MAX_CLAIMS_PER_REQUEST = 50;
export const MAX_SEEN_CLAIM_IDS = 100;
const MAX_CLAIM_AMOUNT = 1e9;

const zero = (): Record<ResourceKey, number> => ({ meat: 0, wood: 0, stone: 0, fur: 0 });

// ------------------------------------------------------------ Gutschriften einlesen

export function sanitizeClaims(raw: unknown): EconomyClaimDTO[] {
  if (!Array.isArray(raw)) return [];
  const out: EconomyClaimDTO[] = [];
  for (const item of raw.slice(0, MAX_CLAIMS_PER_REQUEST)) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    if (typeof c.id !== 'string' || c.id.length === 0 || c.id.length > 64) continue;
    const reason = typeof c.reason === 'string' ? c.reason.slice(0, 40) : 'other';
    const amounts: Partial<Record<ResourceKey, number>> = {};
    const rawAmounts = c.amounts && typeof c.amounts === 'object' ? (c.amounts as Record<string, unknown>) : {};
    for (const key of RESOURCE_KEYS) {
      const n = Number(rawAmounts[key]);
      if (Number.isFinite(n) && n > 0) amounts[key] = Math.min(n, MAX_CLAIM_AMOUNT);
    }
    const items = sanitizeInventory(c.items);
    const sapN = Math.floor(Number(c.sapphires));
    out.push({
      id: c.id,
      reason,
      amounts,
      ...(items && Object.keys(items).length > 0 ? { items } : {}),
      ...(Number.isFinite(sapN) && sapN > 0 ? { sapphires: Math.min(sapN, MAX_ITEM_QTY) } : {}),
    });
  }
  return out;
}

// ------------------------------------------------------------ Buch anlegen, prüfen, umwandeln

type Snapshot = NonNullable<ReturnType<typeof extractShadowSnapshot>>;

function ledgerFromSnapshot(snap: Snapshot, nowMs: number): EconomyLedgerDTO {
  return {
    atMs: nowMs,
    resources: { ...snap.state.resources },
    ember: snap.state.ember,
    morale: snap.state.morale,
    pop: { ...snap.state.pop },
    buildings: structuredClone(snap.state.buildings),
    inputs: structuredClone(snap.inputs),
    usage: {},
    seenClaimIds: [],
  };
}

/** Einmaliges Geschenk ab Signalfeuer 5. Der gemerkte Code verhindert ein zweites Mal. */
const nameTokenGift = (nowMs: number): PendingGiftDTO => ({
  code: NAME_TOKEN_GIFT.code,
  title: 'Ein Name für deinen Stamm',
  summary: 'Geschenk: 1 Namens-Token',
  body: `Dein Signalfeuer hat Stufe ${NAME_TOKEN_GIFT.bonfire} erreicht. Mit dem Namens-Token kannst du deinen Anzeigenamen einmal kostenlos ändern (im Profil).`,
  sender: 'Stammeswache',
  rewards: { resources: {}, sapphires: 0, items: [{ id: 'nameToken', label: 'Namens-Token', quantity: 1 }] },
  grantedAt: nowMs,
});

function ledgerToShadowState(ledger: EconomyLedgerDTO): ShadowState {
  return {
    resources: { ...ledger.resources },
    ember: ledger.ember,
    morale: ledger.morale,
    pop: { ...ledger.pop },
    buildings: structuredClone(ledger.buildings),
  };
}

/**
 * Prüft ein aus der Weltdatei geladenes Buch. Gibt null zurück, wenn es unbrauchbar ist
 * (dann beginnt das Buch beim nächsten Abgleich neu).
 */
export function sanitizeLedger(raw: unknown): EconomyLedgerDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>;
  const state = {
    resources: r.resources,
    ember: r.ember,
    morale: r.morale,
    pop: r.pop,
    buildings: r.buildings,
    economyInputs: r.inputs,
  };
  const snap = extractShadowSnapshot(state);
  if (!snap || !Number.isFinite(Number(r.atMs)) || Number(r.atMs) <= 0) return null;
  const ledger = ledgerFromSnapshot(snap, Number(r.atMs));

  if (r.usage && typeof r.usage === 'object') {
    for (const [reason, u] of Object.entries<any>(r.usage).slice(0, 20)) {
      if (!u || typeof u !== 'object') continue;
      const used = zero();
      for (const key of RESOURCE_KEYS) {
        const n = Number(u.used?.[key]);
        used[key] = Number.isFinite(n) && n > 0 ? n : 0;
      }
      const start = Number(u.windowStartMs);
      const itemsUsed = sanitizeInventory(u.items);
      const sapUsed = Math.floor(Number(u.sapphires));
      if (Number.isFinite(start) && start > 0) {
        ledger.usage[reason.slice(0, 40)] = {
          windowStartMs: start,
          used,
          ...(Number.isFinite(sapUsed) && sapUsed > 0 ? { sapphires: sapUsed } : {}),
          ...(itemsUsed && Object.keys(itemsUsed).length > 0 ? { items: itemsUsed } : {}),
        };
      }
    }
  }
  if (r.build) ledger.build = sanitizeBuildState(r.build);
  if (Number.isFinite(Number(r.sapphires)) && Number(r.sapphires) >= 0) ledger.sapphires = Math.floor(Number(r.sapphires));
  const inv = sanitizeInventory(r.inventory);
  if (inv) ledger.inventory = inv;
  if (Number.isFinite(Number(r.shieldUntil)) && Number(r.shieldUntil) > 0) ledger.shieldUntil = Number(r.shieldUntil);
  if (Number.isFinite(Number(r.shieldLockUntil)) && Number(r.shieldLockUntil) > 0) ledger.shieldLockUntil = Number(r.shieldLockUntil);
  const page = pageIdOf(r.page);
  if (page) ledger.page = page;
  const vipS = sanitizeVip(r.vip);
  if (vipS) ledger.vip = vipS;
  const dailyS = sanitizeDaily(r.daily);
  if (dailyS) ledger.daily = dailyS;
  if (r.research && typeof r.research === 'object') ledger.research = sanitizeResearchState(r.research);
  if (r.troops && typeof r.troops === 'object') ledger.troops = sanitizeTroopState(r.troops);
  if (r.expeditions && typeof r.expeditions === 'object') ledger.expeditions = sanitizeExpeditionState(r.expeditions);
  if (r.exploration && typeof r.exploration === 'object') ledger.exploration = sanitizeExplorationState(r.exploration, Date.now());
  if (r.ashDaily && Number(r.ashDaily.day) > 0 && Number(r.ashDaily.count) >= 0) ledger.ashDaily = { day: Math.floor(Number(r.ashDaily.day)), count: Math.floor(Number(r.ashDaily.count)) };
  const drops = sanitizeDropTally(r.playDrops);
  if (drops) ledger.playDrops = drops;
  const trader = sanitizeTrader(r.trader);
  if (trader) ledger.trader = trader;
  const vipShop = sanitizeVipShop(r.vipShop);
  if (vipShop) ledger.vipShop = vipShop;
  const roulette = sanitizeRoulette(r.roulette);
  if (roulette) ledger.roulette = roulette;
  if (r.heroCave && typeof r.heroCave === 'object') ledger.heroCave = sanitizeHeroCave(r.heroCave, Date.now());
  if (r.world && typeof r.world === 'object') ledger.world = sanitizeWorld(r.world, Date.now());
  if (r.heroes && typeof r.heroes === 'object') ledger.heroes = sanitizeHeroes(r.heroes);
  if (r.gear && typeof r.gear === 'object') ledger.gear = sanitizeGearRegistry(r.gear);
  if (r.companions && typeof r.companions === 'object') ledger.companions = sanitizeCompanions(r.companions);
  if (typeof r.profileHero === 'string' && Object.hasOwn(HERO_ROSTER, r.profileHero)) ledger.profileHero = r.profileHero;
  if (r.rallyAuto && typeof r.rallyAuto === 'object') ledger.rallyAuto = sanitizeRallyAuto(r.rallyAuto);
  if (r.shopPurchases && typeof r.shopPurchases === 'object') {
    ledger.shopPurchases = Object.fromEntries(
      Object.entries(r.shopPurchases as Record<string, unknown>)
        .map(([id, n]) => [id, Math.floor(Number(n))] as const)
        .filter(([id, n]) => ITEM_ID_PATTERN.test(id) && n > 0)
        .slice(0, MAX_ITEM_KINDS)
    );
  }
  if (r.weekly && typeof r.weekly === 'object' && Number.isFinite(Number(r.weekly.week))) {
    const counts: Record<string, number> = {};
    for (const g of WEEKLY_GOALS) {
      const n = Math.floor(Number((r.weekly.counts as Record<string, unknown> | undefined)?.[g.id]));
      if (Number.isFinite(n) && n > 0) counts[g.id] = Math.min(1_000_000, n);
    }
    const weekly: WeeklyState = { week: Math.floor(Number(r.weekly.week)), counts };
    const claimedRaw: unknown = (r.weekly as { claimed?: unknown }).claimed;
    if (Array.isArray(claimedRaw)) {
      const claimed = [...new Set(claimedRaw.map((n) => Math.floor(Number(n))).filter((n) => n >= 0 && n < WEEKLY_TIERS.length))].sort((a, b) => a - b);
      if (claimed.length) weekly.claimed = claimed;
    }
    ledger.weekly = weekly;
  }
  // Alle eingelösten Codes behalten: Ein vergessener Code ließe sich ein zweites Mal einlösen. Die Liste kann nicht
  // beliebig wachsen, denn hinein kommen nur Codes, die es wirklich gibt.
  if (Array.isArray(r.giftCodes)) {
    ledger.giftCodes = r.giftCodes.filter((c: unknown): c is string => typeof c === 'string' && c.length > 0 && c.length <= 60);
  }
  if (Array.isArray(r.pendingGifts)) {
    const pg = sanitizePendingGifts(r.pendingGifts);
    if (pg.length) ledger.pendingGifts = pg;
  }
  const restart = explorationRestartGift(r.exploration, Date.now());
  if (restart) ledger.pendingGifts = [...(ledger.pendingGifts ?? []), restart];
  if (r.pendingCredits && typeof r.pendingCredits === 'object') {
    const pc: Partial<Record<ResourceKey, number>> = {};
    for (const key of RESOURCE_KEYS) {
      const n = Math.floor(Number((r.pendingCredits as Record<string, unknown>)[key]));
      if (Number.isFinite(n) && n > 0) pc[key] = Math.min(n, 1_000_000);
    }
    if (Object.keys(pc).length > 0) ledger.pendingCredits = pc;
  }
  if (r.pendingDebits && typeof r.pendingDebits === 'object') {
    const pd: Partial<Record<ResourceKey, number>> = {};
    for (const key of RESOURCE_KEYS) {
      const n = Math.floor(Number((r.pendingDebits as Record<string, unknown>)[key]));
      if (Number.isFinite(n) && n > 0) pd[key] = Math.min(n, 1_000_000);
    }
    if (Object.keys(pd).length > 0) ledger.pendingDebits = pd;
  }
  if (Array.isArray(r.seenClaimIds)) {
    ledger.seenClaimIds = r.seenClaimIds
      .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64)
      .slice(-MAX_SEEN_CLAIM_IDS);
  }
  return ledger;
}

// ------------------------------------------------------------ Bauschleifen aus dem Browser-Bericht

/** Bauschleifen und Saphire, wie der Browser sie meldet. Gilt nur für die einmalige Übernahme (M3a). */
function extractBuildReport(blob: unknown) {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : {};
  const build = sanitizeBuildState({
    slot1: o.activeBuild,
    slot2: o.activeBuild2,
    secondQueueUntil: o.secondBuildQueueUnlockedUntil,
    secondQueuePermanent: o.isSecondBuildQueuePermanent,
  });
  const sap = Number(o.sapphires);
  const sapphires = Number.isFinite(sap) && sap >= 0 ? Math.floor(sap) : undefined;
  const vp = Math.floor(Number(o.vipPoints));
  const vip =
    Number.isFinite(vp) && vp >= 0
      ? { points: Math.min(vp, 1e9), dailyClaimDay: typeof o.vipDailyClaimDate === 'string' ? o.vipDailyClaimDate.slice(0, 10) : null }
      : undefined;
  const dl = o.dailyLogin && typeof o.dailyLogin === 'object' ? (o.dailyLogin as Record<string, unknown>) : undefined;
  const daily = dl
    ? {
        lastClaimDay: typeof dl.lastClaimDate === 'string' ? dl.lastClaimDate.slice(0, 10) : null,
        streak: Math.min(100000, Math.max(0, Math.floor(Number(dl.streak) || 0))),
        total: Math.min(100000, Math.max(0, Math.floor(Number(dl.totalClaimedDays) || 0))),
      }
    : undefined;
  const research =
    Array.isArray(o.completedTechs) || o.activeResearch
      ? sanitizeResearchState({ active: o.activeResearch, completed: o.completedTechs })
      : undefined;
  return { build, sapphires, inventory: sanitizeInventory(o.inventory), vip, daily, research, troops: extractTroopReport(blob), expeditions: extractExpeditionReport(blob), exploration: extractExplorationReport(blob, Number.MAX_SAFE_INTEGER), heroCave: extractHeroCaveReport(blob), world: extractWorldReport(blob), heroes: extractHeroesReport(blob), gear: extractGearReport(blob) };
}

/**
 * Erstübernahme im Modus 'fresh': Felder, die `checkFreshImport` nicht begrenzt, werden auf Startwerte gesetzt
 * (Bauauftrag, Forschung, Erkundung, Tagesserie, Expeditionen, Helden-Sterne/-Fähigkeiten/-Splitter).
 */
function stripFreshImportReport(report: ReturnType<typeof extractBuildReport>): void {
  report.build = { ...report.build, slot1: null, slot2: null };
  report.research = undefined;
  report.exploration = undefined;
  report.daily = undefined;
  report.expeditions = undefined;
  if (report.heroes) {
    for (const h of Object.values(report.heroes)) {
      h.stars = 1;
      h.starTier = 0;
      h.shards = 0;
      h.skills = { pvp: [1, 1, 1], pve: [1, 1, 1] };
    }
  }
}

function sanitizeVip(raw: unknown): VipAccountDTO | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const pts = Math.floor(Number(r.points));
  if (!Number.isFinite(pts) || pts < 0) return undefined;
  return { points: Math.min(pts, 1e9), dailyClaimDay: typeof r.dailyClaimDay === 'string' ? r.dailyClaimDay.slice(0, 10) : null };
}

function sanitizeDaily(raw: unknown): DailyLoginDTO | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const streak = Math.floor(Number(r.streak));
  const total = Math.floor(Number(r.total));
  if (!Number.isFinite(streak) || !Number.isFinite(total)) return undefined;
  return {
    lastClaimDay: typeof r.lastClaimDay === 'string' ? r.lastClaimDay.slice(0, 10) : null,
    streak: Math.min(100000, Math.max(0, streak)),
    total: Math.min(100000, Math.max(0, total)),
  };
}

/** Bei bekanntem VIP-Konto bestimmt der Server die VIP-Produktionsbonus-Eingabe (nicht der Browser). */
function applyResearchInput(ledger: EconomyLedgerDTO): void {
  if (ledger.research) ledger.inputs.completedTechs = [...ledger.research.completed];
}

/** Der Server bestimmt den Allianz-Bonus aus der Allianz des Spielers, nie aus der Meldung des Browsers. */
function applyAllianceInput(ledger: EconomyLedgerDTO, bonus: AllianceEconomyBonus | undefined): void {
  if (bonus) ledger.inputs.alliance = sanitizeAllianceBonus(bonus);
}

function applyVipInput(ledger: EconomyLedgerDTO): void {
  if (ledger.vip) ledger.inputs.vipResProdPct = getVipRule(ledger.vip.points).resProdPct;
}

function levelsOf(buildings: Record<string, { level: number; workers: number }>): Record<string, number> {
  return Object.fromEntries(Object.entries(buildings).map(([id, b]) => [id, b.level]));
}

// ------------------------------------------------------------ Abgleich

export interface ReconcileDiagnostics {
  mode: 'initial' | 'online' | 'offline';
  /** Rohstoffe, bei denen der Browser weniger gemeldet hat als erwartet (normale Ausgaben). */
  spends: Partial<Record<ResourceKey, number>>;
  /** Überschuss ohne angemeldete Gutschrift: abgelehnt. */
  surplus: Partial<Record<ResourceKey, number>>;
  /** Gutschriften, die nicht vollständig zugelassen wurden. */
  claimIssues: { id: string; reason: string; status: EconomyClaimStatus }[];
}

export type ReconcileResult =
  | { ok: true; ledger: EconomyLedgerDTO; response: EconomySyncResponse; diagnostics: ReconcileDiagnostics }
  | { ok: false; error: string; code?: string };

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function reconcileEconomy(
  prev: EconomyLedgerDTO | undefined,
  stateBlob: unknown,
  rawClaims: unknown,
  uid: string,
  nowMs: number,
  /**
   * claimsClosed: Der Server bucht alle Belohnungen selbst, Meldungen des Browsers werden abgelehnt.
   * page/takeOver: Welche Spielseite meldet, und ob sie das Dorf gerade übernimmt. Dann hat sie noch nichts ausgegeben: Es gilt das Buch.
   */
  options: { authoritative: boolean; importMode?: 'open' | 'fresh'; claimsClosed?: boolean; allianceBonus?: AllianceEconomyBonus; page?: string; takeOver?: boolean }
): ReconcileResult {
  const snap = extractShadowSnapshot(stateBlob);
  if (!snap) return { ok: false, error: 'Ungültige Wirtschaftsdaten.' };
  const claims = sanitizeClaims(rawClaims);
  const reported = snap.state.resources;
  const report = extractBuildReport(stateBlob);
  const bookWins = options.authoritative && options.takeOver === true;
  if (options.authoritative && isPlayedElsewhere(prev, options.page, bookWins)) {
    return { ok: false, error: 'Dein Dorf ist gerade woanders offen', code: OTHER_PLACE_CODE };
  }

  // Erster Abgleich: Der gemeldete Stand wird einmalig übernommen, angemeldete Gutschriften sind darin enthalten.
  if (!prev) {
    // M6b: Im Modus 'fresh' wird nur ein frischer Startstand übernommen
    if (options.authoritative && options.importMode === 'fresh') {
      const fresh = checkFreshImport(stateBlob);
      if (!fresh.ok) return { ok: false, error: fresh.reason, code: 'import_rejected' };
      // Sicherheit (Fund H1): Was ein frischer Spieler nicht haben kann, wird nicht aus dem Browser übernommen.
      stripFreshImportReport(report);
    }
    const ledger = ledgerFromSnapshot(snap, nowMs);
    if (options.authoritative) {
      ledger.build = report.build;
      if (report.sapphires !== undefined) ledger.sapphires = report.sapphires;
      if (report.inventory) ledger.inventory = report.inventory;
      if (report.vip) ledger.vip = report.vip;
      if (report.daily) ledger.daily = report.daily;
      if (report.research) ledger.research = report.research;
      if (report.expeditions) ledger.expeditions = report.expeditions;
      if (report.exploration) ledger.exploration = sanitizeExplorationState(report.exploration, nowMs);
      if (report.heroCave) ledger.heroCave = sanitizeHeroCave(report.heroCave, nowMs);
      if (report.world) { ledger.world = worldFromReport(report.world, nowMs); tickWorld(ledger, nowMs); }
      if (report.heroes) ledger.heroes = report.heroes;
      if (report.gear) { ledger.gear = report.gear; adoptGearStats(ledger.gear, undefined); }
      if (ledger.heroes && ledger.gear) validateEquipment(ledger.heroes, ledger.gear);
      if (report.troops) {
        ledger.troops = sanitizeTroopState({ tiers: report.troops.tiers, jobs: report.troops.jobs, heal: report.troops.heal });
        if (report.troops.awaySeed) seedAway(ledger.troops, report.troops.awaySeed);
      }
      applyVipInput(ledger);
      applyResearchInput(ledger);
    }
    applyAllianceInput(ledger, options.allianceBonus);
    if (options.page) ledger.page = options.page;
    for (const c of claims) ledger.seenClaimIds.push(c.id);
    ledger.seenClaimIds = ledger.seenClaimIds.slice(-MAX_SEEN_CLAIM_IDS);
    return {
      ok: true,
      ledger,
      response: {
        ok: true,
        authoritative: options.authoritative,
        mode: 'initial',
        serverTimeMs: nowMs,
        resources: { ...reported },
        corrections: zero(),
        acknowledgedClaimIds: claims.map((c) => c.id),
        claimResults: claims.map((c) => ({ id: c.id, status: 'approved' as const })),
        ...(options.authoritative
          ? {
              build: ledger.build,
              buildingLevels: levelsOf(ledger.buildings),
              completed: [],
              sapphires: ledger.sapphires,
              ...(ledger.inventory ? { inventory: { ...ledger.inventory }, inventoryCorrections: {} } : {}),
              ...(ledger.vip ? { vip: { ...ledger.vip } } : {}),
              ...(ledger.daily ? { daily: { ...ledger.daily } } : {}),
              ...(ledger.research ? { research: { active: ledger.research.active, completed: [...ledger.research.completed] } } : {}),
              ...(ledger.expeditions ? { expeditions: structuredClone(ledger.expeditions.active) } : {}),
              ...(ledger.exploration ? { exploration: { ...ledger.exploration } } : {}),
              ...(ledger.heroCave ? { heroCave: { ...ledger.heroCave } } : {}),
              ...(ledger.world ? { world: structuredClone(ledger.world) } : {}),
              ...(ledger.heroes ? { heroes: structuredClone(ledger.heroes) } : {}),
              ...(ledger.gear ? { gear: structuredClone(ledger.gear) } : {}),
              ...(ledger.troops ? { troops: { tiers: ledger.troops.tiers, jobs: ledger.troops.jobs, heal: ledger.troops.heal ?? null }, troopCorrections: {} } : {}),
            }
          : {}),
      },
      diagnostics: { mode: 'initial', spends: {}, surplus: {}, claimIssues: [] },
    };
  }

  // 1. Produktion nachrechnen
  // Bei übernommenen Bauschleifen (M3a) schließt der Server Ausbauten selbst ab und rechnet stückweise.
  const managed = options.authoritative && Boolean(prev.build);
  const adv: AdvanceResult | null = managed ? advanceLedger(prev, uid, nowMs) : null;
  const projection = managed
    ? null
    : projectEconomy(ledgerToShadowState(prev), prev.inputs as ShadowInputs, uid, prev.atMs, nowMs);
  const syncMode: 'online' | 'offline' = projection
    ? projection.mode
    : nowMs - prev.atMs > SHADOW_ONLINE_MAX_GAP_MS
      ? 'offline'
      : 'online';
  const expected: Record<ResourceKey, number> = { ...(adv ? adv.ledger.resources : projection!.state.resources) };

  // M3b: Rucksack. Basis = bekannter Bestand; Bau-Belohnungen dieses Abgleichs kommen erst danach dazu,
  // damit ein Bericht, der sie noch nicht kennt, nicht als Ausgabe gewertet wird.
  const invReport = report.inventory;
  const trackInv = options.authoritative && invReport !== undefined;
  const adoptingInv = trackInv && prev.inventory === undefined;
  const baseInv: Record<string, number> | null = trackInv ? { ...(prev.inventory ?? invReport) } : null;
  // M3c: Saphire genauso (Basis + zugelassene Gutschriften; Bau-Belohnungen kommen danach dazu)
  const sapReport = report.sapphires;
  const trackSap = options.authoritative && sapReport !== undefined;
  const adoptingSap = trackSap && prev.sapphires === undefined;
  let baseSap: number | null = trackSap ? (prev.sapphires ?? sapReport!) : null;

  // 2. Gutschriften prüfen
  const usage = structuredClone(prev.usage);
  const seen = new Set(prev.seenClaimIds);
  const seenList = [...prev.seenClaimIds];
  const claimResults: { id: string; status: EconomyClaimStatus }[] = [];
  const claimIssues: ReconcileDiagnostics['claimIssues'] = [];

  const closed = options.authoritative && options.claimsClosed === true;
  for (const claim of claims) {
    if (closed) {
      if (!seen.has(claim.id)) seenList.push(claim.id);
      seen.add(claim.id);
      claimResults.push({ id: claim.id, status: 'rejected' });
      claimIssues.push({ id: claim.id, reason: claim.reason, status: 'rejected' });
      continue;
    }
    if (seen.has(claim.id)) {
      claimResults.push({ id: claim.id, status: 'duplicate' });
      continue;
    }
    seen.add(claim.id);
    seenList.push(claim.id);

    const reasonKey = claim.reason in CLAIM_LIMITS_PER_HOUR ? claim.reason : 'other';
    const limit = CLAIM_LIMITS_PER_HOUR[reasonKey];
    let u = usage[reasonKey];
    if (!u || nowMs - u.windowStartMs >= CLAIM_WINDOW_MS || nowMs < u.windowStartMs) {
      u = { windowStartMs: nowMs, used: zero() };
      usage[reasonKey] = u;
    }

    let wanted = 0;
    let granted = 0;
    if (claim.sapphires) {
      wanted += claim.sapphires;
      if (baseSap === null || adoptingSap) {
        granted += claim.sapphires;
      } else {
        const sapLimit = SAPPHIRE_CLAIM_LIMITS_PER_HOUR[reasonKey] ?? 0;
        const allowedSap = Math.max(0, Math.min(claim.sapphires, sapLimit - (u.sapphires || 0)));
        u.sapphires = (u.sapphires || 0) + allowedSap;
        baseSap += allowedSap;
        granted += allowedSap;
      }
    }
    for (const [itemId, qty] of Object.entries(claim.items || {})) {
      wanted += qty;
      if (!baseInv || adoptingInv) {
        granted += qty; // wird nicht verfolgt oder ist im übernommenen Bericht schon enthalten
        continue;
      }
      const itemLimit = Math.max(ITEM_CLAIM_LIMITS_PER_HOUR[reasonKey], ITEM_LIMIT_FLOOR[itemId] || 0);
      u.items = u.items || {};
      const allowedQty = Math.max(0, Math.min(qty, itemLimit - (u.items[itemId] || 0)));
      u.items[itemId] = (u.items[itemId] || 0) + allowedQty;
      baseInv[itemId] = (baseInv[itemId] || 0) + allowedQty;
      granted += allowedQty;
    }
    for (const key of RESOURCE_KEYS) {
      const want = claim.amounts[key] || 0;
      const allowed = Math.max(0, Math.min(want, limit - u.used[key]));
      wanted += want;
      granted += allowed;
      u.used[key] += allowed;
      expected[key] += allowed;
    }
    const status: EconomyClaimStatus =
      granted >= wanted ? 'approved' : granted <= 0 ? 'rejected' : 'partial';
    claimResults.push({ id: claim.id, status });
    if (status !== 'approved') claimIssues.push({ id: claim.id, reason: claim.reason, status });
  }

  // 3. Vergleichen
  const finalRes = zero();
  const spends: Partial<Record<ResourceKey, number>> = {};
  const surplus: Partial<Record<ResourceKey, number>> = {};
  for (const key of RESOURCE_KEYS) {
    const tol = tolerance(expected[key]);
    if (!options.authoritative) {
      finalRes[key] = reported[key];
    } else if (bookWins) {
      finalRes[key] = expected[key];
    } else if (reported[key] < expected[key] - tol) {
      finalRes[key] = Math.max(0, reported[key]);
      spends[key] = expected[key] - reported[key];
    } else if (reported[key] > expected[key] + tol) {
      finalRes[key] = expected[key];
      surplus[key] = reported[key] - expected[key];
    } else {
      finalRes[key] = expected[key];
    }
  }

  // M3b: Rucksack vergleichen (weniger gemeldet = Ausgabe, mehr = abgelehnt), danach Bau-Belohnungen addieren
  let finalInv: Record<string, number> | undefined;
  const invCorrections: Record<string, number> = {};
  if (baseInv && invReport) {
    finalInv = {};
    for (const id of new Set([...Object.keys(baseInv), ...Object.keys(invReport)])) {
      const rep = invReport[id] || 0;
      const fin = bookWins ? baseInv[id] || 0 : Math.min(rep, baseInv[id] || 0);
      if (fin !== rep) invCorrections[id] = fin - rep;
      if (fin > 0) finalInv[id] = fin;
    }
    for (const c of adv ? adv.completed : []) {
      for (const [id, qty] of Object.entries(c.rewards.items)) finalInv[id] = (finalInv[id] || 0) + qty;
    }
    for (const c of adv?.ledger.research?.justCompleted ?? []) {
      for (const [id, qty] of Object.entries(c.rewards.items)) finalInv[id] = (finalInv[id] || 0) + qty;
    }
  } else if (adv?.ledger.inventory) {
    finalInv = adv.ledger.inventory;
  } else if (prev.inventory) {
    finalInv = { ...prev.inventory };
  }

  // M3c: Saphire vergleichen, danach Bau-Belohnungen addieren
  let finalSap: number | undefined;
  let sapphireCorrection = 0;
  if (baseSap !== null && sapReport !== undefined) {
    const fin = bookWins ? baseSap : Math.min(sapReport, baseSap);
    sapphireCorrection = fin - sapReport;
    finalSap =
      fin +
      (adv ? adv.completed.reduce((a, c) => a + c.rewards.sapphires, 0) : 0) +
      (adv?.ledger.research?.justCompleted ?? []).reduce((a, c) => a + c.rewards.sapphires, 0);
  } else if (typeof adv?.ledger.sapphires === 'number') {
    finalSap = adv.ledger.sapphires;
  } else if (typeof prev.sapphires === 'number') {
    finalSap = prev.sapphires;
  }

  // M3c: VIP-Konto und Login-Belohnung gehören dem Server; nur ein fehlendes Konto wird einmalig übernommen
  const baseVip = adv?.ledger.vip ?? prev.vip;
  const baseDaily = adv?.ledger.daily ?? prev.daily;
  const finalVip = options.authoritative ? (baseVip ?? report.vip) : prev.vip;
  const finalDaily = options.authoritative ? (baseDaily ?? report.daily) : prev.daily;
  // M4b: Truppen. Vergleich gegen den bekannten Stand VOR neu fertigen Aufträgen; deren Truppen kommen danach dazu.
  let finalTroops: TroopStateDTO | undefined;
  let troopCorrections: Record<string, Record<number, number>> = {};
  const trackTroops = options.authoritative && report.troops !== undefined;
  const baseTroopsState = prev.troops ? sanitizeTroopState(prev.troops) : undefined;
  if (trackTroops && baseTroopsState) {
    if (report.troops!.awaySeed) seedAway(baseTroopsState, report.troops!.awaySeed);
    const cmp = compareTroops(baseTroopsState, bookWins ? baseTroopsState.tiers : report.troops!.tiers);
    troopCorrections = (bookWins ? tierDifference(baseTroopsState.tiers, report.troops!.tiers) : cmp.corrections) as Record<string, Record<number, number>>;
    const advTroops = adv?.ledger.troops ?? baseTroopsState;
    finalTroops = {
      tiers: cmp.tiers,
      away: cmp.away,
      jobs: structuredClone(advTroops.jobs),
      heal: structuredClone(advTroops.heal ?? null),
      ...(baseTroopsState.awaySeeded ? { awaySeeded: true } : {}),
    };
    for (const ev of advTroops.justHealed ?? []) {
      for (const tk of ['slinger', 'clubman', 'dinorider'] as const) {
        for (let t = 1; t <= 8; t++) finalTroops.tiers[tk][t] = (finalTroops.tiers[tk][t] || 0) + (ev.byTier[tk][t] || 0);
      }
    }
    finalTroops.justHealed = advTroops.justHealed ?? [];
    for (const ev of advTroops.justCompleted ?? []) {
      finalTroops.tiers[ev.troopType][ev.toTier] = (finalTroops.tiers[ev.troopType][ev.toTier] || 0) + ev.count;
    }
    finalTroops.justCompleted = advTroops.justCompleted ?? [];
    // Server-Verluste erst nach dem Vergleich: der Browser zieht sie mit der Antwort ab
    if (baseTroopsState.casualties) finalTroops.casualties = structuredClone(baseTroopsState.casualties);
    if (baseTroopsState.pending) finalTroops.pending = structuredClone(baseTroopsState.pending);
    finalTroops.justCasualties = applyPendingCasualties(finalTroops);
  } else if (adv?.ledger.troops ?? prev.troops) {
    finalTroops = structuredClone(adv?.ledger.troops ?? prev.troops)!;
  } else if (options.authoritative && report.troops) {
    finalTroops = sanitizeTroopState({ tiers: report.troops.tiers, jobs: report.troops.jobs, heal: report.troops.heal });
    if (report.troops.awaySeed) seedAway(finalTroops, report.troops.awaySeed);
  }
  const baseResearch = adv?.ledger.research ?? prev.research;
  const finalResearch = options.authoritative ? (baseResearch ?? report.research) : prev.research;

  // M5: Gutschriften aus Spieler-Handel kommen nach dem Vergleich dazu und werden einmalig gemeldet
  const pendingIn = options.authoritative ? (adv?.ledger.pendingCredits ?? prev.pendingCredits) : undefined;
  const tradeCredits: Partial<Record<ResourceKey, number>> = {};
  const resultRes = { ...finalRes };
  for (const key of RESOURCE_KEYS) {
    const n = Math.floor(Number(pendingIn?.[key] || 0));
    if (n > 0) {
      tradeCredits[key] = n;
      resultRes[key] += n;
    }
  }
  // M5: Vom Bot reservierte Geschenke werden nach dem Vergleich verrechnet und einmalig gemeldet
  // (derselbe Weg wie Handels-Gutschriften: der Browser rechnet die Meldung selbst nach, er setzt nie Serverwerte)
  const giftsDelivered: GiftRedeemDTO[] = [];
  const giftsLeft: PendingGiftDTO[] = [];
  let finalRoulette = prev.roulette;
  let giftCodesNow = [...(adv?.ledger.giftCodes ?? prev.giftCodes ?? [])];
  const pendingGiftsIn = [...(adv?.ledger.pendingGifts ?? prev.pendingGifts ?? [])];
  if (((adv?.ledger.buildings ?? snap.state.buildings).bonfire?.level ?? 0) >= NAME_TOKEN_GIFT.bonfire && !giftCodesNow.includes(NAME_TOKEN_GIFT.code) && options.authoritative && finalInv) {
    pendingGiftsIn.push(nameTokenGift(nowMs));
  }
  if (options.authoritative) {
    for (const g of pendingGiftsIn) {
      if (giftCodesNow.includes(g.code)) continue; // schon eingelöst: verwerfen, nie doppelt gutschreiben
      const wantsSap = g.rewards.sapphires > 0;
      const wantsItems = g.rewards.items.some((it) => it.quantity > 0);
      if ((wantsSap && finalSap === undefined) || (wantsItems && !finalInv)) {
        giftsLeft.push(g); // Rucksack oder Saphire noch nicht abgeglichen: später nochmal versuchen
        continue;
      }
      for (const key of RESOURCE_KEYS) resultRes[key] += Math.max(0, Math.floor(Number(g.rewards.resources[key] || 0)));
      if (wantsSap && finalSap !== undefined) finalSap += g.rewards.sapphires;
      if (wantsItems && finalInv) {
        finalInv = { ...finalInv };
        for (const it of g.rewards.items) {
          if (it.quantity <= 0) continue;
          if (isRouletteGift(it.id)) finalRoulette = addRouletteGift(finalRoulette, it.id, it.quantity);
          else finalInv[it.id] = (finalInv[it.id] || 0) + it.quantity;
        }
      }
      giftCodesNow = [...giftCodesNow, g.code];
      const { grantedAt: _grantedAt, ...delivered } = g;
      giftsDelivered.push(delivered);
    }
  } else {
    giftsLeft.push(...pendingGiftsIn);
  }
  // Plünderung: erst nach dem Vergleich abziehen, sonst ginge eine gleichzeitige Ausgabe in ihr auf
  const debitsIn = options.authoritative ? (adv?.ledger.pendingDebits ?? prev.pendingDebits) : undefined;
  const debited = zero();
  for (const key of RESOURCE_KEYS) {
    debited[key] = Math.min(resultRes[key], Math.floor(Number(debitsIn?.[key] || 0)));
    resultRes[key] -= debited[key];
  }
  const giftCodes = giftsDelivered.length ? giftCodesNow : adv?.ledger.giftCodes ?? prev.giftCodes;
  const shopPurchases = adv?.ledger.shopPurchases ?? prev.shopPurchases;
  const weekly = adv?.ledger.weekly ?? prev.weekly;
  const baseExp = adv?.ledger.expeditions ?? prev.expeditions;
  const finalExp = options.authoritative ? (baseExp ?? report.expeditions) : prev.expeditions;
  const finalCave = options.authoritative ? ((adv?.ledger.heroCave ?? prev.heroCave) ?? (report.heroCave ? sanitizeHeroCave(report.heroCave, nowMs) : undefined)) : prev.heroCave;
  const finalWorld = options.authoritative ? ((adv?.ledger.world ?? prev.world) ?? (report.world ? worldFromReport(report.world, nowMs) : undefined)) : prev.world;
  const finalHeroes = options.authoritative ? ((adv?.ledger.heroes ?? prev.heroes) ?? report.heroes) : prev.heroes;
  const finalGear = options.authoritative ? ((adv?.ledger.gear ?? prev.gear) ?? report.gear) : prev.gear;
  if (options.authoritative && finalHeroes) {
    // Nur wenn das Buch das Ausrüstungs-Verzeichnis jetzt erst bekommt (altes Buch), wird die Ausrüstung einmalig aus dem Bericht ergänzt.
    if (!(adv?.ledger.gear ?? prev.gear)) adoptLateEquipment(finalHeroes, report.heroes, finalGear);
    ensureEquipped(finalHeroes);
    if (finalGear) adoptGearStats(finalGear, report.gear);
    if (finalGear) validateEquipment(finalHeroes, finalGear);
  }
  const baseExpl = adv?.ledger.exploration ?? prev.exploration;
  const finalExpl = options.authoritative ? (baseExpl ?? report.exploration) : prev.exploration;
  const pendingKept = options.authoritative ? undefined : prev.pendingCredits;
  const debitsKept = options.authoritative ? undefined : prev.pendingDebits;

  const ledger: EconomyLedgerDTO = {
    atMs: nowMs,
    resources: resultRes,
    ember: snap.state.ember,
    morale: snap.state.morale,
    pop: { ...snap.state.pop },
    buildings: adv
      ? Object.fromEntries(
          Object.entries(adv.ledger.buildings).map(([id, b]) => [
            id,
            { level: b.level, workers: snap.state.buildings[id]?.workers ?? b.workers },
          ])
        )
      : structuredClone(snap.state.buildings),
    inputs: structuredClone(snap.inputs),
    usage,
    seenClaimIds: seenList.slice(-MAX_SEEN_CLAIM_IDS),
    ...(finalInv ? { inventory: finalInv } : {}),
    ...(adv
      ? { build: structuredClone(adv.ledger.build) }
      : options.authoritative
        ? { build: report.build } // Übernahme bei alten Büchern ohne Bauschleifen
        : prev.build
          ? { build: structuredClone(prev.build) }
          : {}),
    ...(finalSap !== undefined ? { sapphires: finalSap } : {}),
    ...(finalVip ? { vip: finalVip } : {}),
    ...(finalDaily ? { daily: finalDaily } : {}),
    ...(finalResearch ? { research: finalResearch } : {}),
    ...(finalTroops ? { troops: finalTroops } : {}),
    ...(giftCodes ? { giftCodes: [...giftCodes] } : {}),
    ...(giftsLeft.length ? { pendingGifts: structuredClone(giftsLeft) } : {}),
    ...(shopPurchases ? { shopPurchases: { ...shopPurchases } } : {}),
    ...(weekly ? { weekly: { week: weekly.week, counts: { ...weekly.counts }, ...(weekly.claimed?.length ? { claimed: [...weekly.claimed] } : {}) } } : {}),
    ...(finalExp ? { expeditions: structuredClone(finalExp) } : {}),
    ...(finalExpl ? { exploration: { ...finalExpl } } : {}),
    ...(prev.ashDaily ? { ashDaily: { ...prev.ashDaily } } : {}),
    ...(prev.playDrops ? { playDrops: { ...prev.playDrops } } : {}),
    ...(prev.trader ? { trader: structuredClone(prev.trader) } : {}),
    ...(prev.vipShop ? { vipShop: structuredClone(prev.vipShop) } : {}),
    ...(finalRoulette ? { roulette: structuredClone(finalRoulette) } : {}),
    ...(finalCave ? { heroCave: { ...finalCave } } : {}),
    ...(finalWorld ? { world: structuredClone(finalWorld) } : {}),
    ...(finalHeroes ? { heroes: structuredClone(finalHeroes) } : {}),
    ...(finalGear ? { gear: structuredClone(finalGear) } : {}),
    ...(prev.companions ? { companions: structuredClone(prev.companions) } : {}),
    ...(prev.profileHero ? { profileHero: prev.profileHero } : {}),
    ...(prev.rallyAuto ? { rallyAuto: { ...prev.rallyAuto } } : {}),
    ...(pendingKept ? { pendingCredits: { ...pendingKept } } : {}),
    ...(debitsKept ? { pendingDebits: { ...debitsKept } } : {}),
    ...(prev.shieldUntil ? { shieldUntil: prev.shieldUntil } : {}),
    ...(prev.shieldLockUntil ? { shieldLockUntil: prev.shieldLockUntil } : {}),
    ...(options.page || prev.page ? { page: options.page ?? prev.page } : {}),
  };

  applyVipInput(ledger);
  applyResearchInput(ledger);
  applyAllianceInput(ledger, options.allianceBonus);

  const corrections = zero();
  for (const key of RESOURCE_KEYS) corrections[key] = options.authoritative ? round3(finalRes[key] - reported[key] - debited[key]) : 0;

  return {
    ok: true,
    ledger,
    response: {
      ok: true,
      authoritative: options.authoritative,
      mode: syncMode,
      serverTimeMs: nowMs,
      resources: resultRes,
      corrections,
      acknowledgedClaimIds: claimResults.map((r) => r.id),
      claimResults,
      ...(options.authoritative
        ? {
            build: ledger.build,
            ...(ledger.shopPurchases ? { shopPurchases: { ...ledger.shopPurchases } } : {}),
            buildingLevels: levelsOf(ledger.buildings),
            completed: adv ? adv.completed : [],
            sapphires: ledger.sapphires,
            ...(trackInv && finalInv ? { inventory: { ...finalInv }, inventoryCorrections: invCorrections } : {}),
            ...(trackSap ? { sapphireCorrection } : {}),
            ...(Object.keys(tradeCredits).length > 0 ? { tradeCredits } : {}),
            ...(giftsDelivered.length > 0 ? { giftsDelivered } : {}),
            ...(ledger.expeditions ? { expeditions: structuredClone(ledger.expeditions.active) } : {}),
            ...(ledger.exploration ? { exploration: { ...ledger.exploration } } : {}),
            ...(ledger.heroCave ? { heroCave: { ...ledger.heroCave } } : {}),
            ...(ledger.world ? { world: structuredClone(ledger.world) } : {}),
            ...(ledger.heroes ? { heroes: structuredClone(ledger.heroes) } : {}),
            ...(ledger.gear ? { gear: structuredClone(ledger.gear) } : {}),
            ...(ledger.companions ? { companions: structuredClone(ledger.companions) } : {}),
            ...(ledger.rallyAuto ? { rallyAuto: { ...ledger.rallyAuto } } : {}),
            ...(ledger.trader ? { trader: structuredClone(ledger.trader) } : {}),
            ...(ledger.vipShop ? { vipShop: structuredClone(ledger.vipShop) } : {}),
            roulette: rouletteView(ledger),
            ...(ledger.vip ? { vip: { ...ledger.vip } } : {}),
            ...(ledger.daily ? { daily: { ...ledger.daily } } : {}),
            ...(ledger.research
              ? {
                  research: { active: ledger.research.active, completed: [...ledger.research.completed] },
                  ...(ledger.research.justCompleted?.length ? { completedResearch: ledger.research.justCompleted } : {}),
                }
              : {}),
            ...(ledger.troops
              ? {
                  troops: { tiers: ledger.troops.tiers, jobs: ledger.troops.jobs, heal: ledger.troops.heal ?? null },
                  ...(trackTroops ? { troopCorrections } : {}),
                  ...(ledger.troops.justCompleted?.length ? { completedTraining: ledger.troops.justCompleted } : {}),
                  ...(ledger.troops.justHealed?.length ? { completedHealing: ledger.troops.justHealed } : {}),
                  ...(ledger.troops.justCasualties?.length ? { casualties: ledger.troops.justCasualties } : {}),
                }
              : {}),
          }
        : {}),
    },
    diagnostics: { mode: syncMode, spends, surplus, claimIssues },
  };
}
