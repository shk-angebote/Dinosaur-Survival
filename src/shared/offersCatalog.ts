/**
 * Zentrale Paket-Definitionen, Kauf-Limit-Verwaltung & Kaufabwicklung
 * für den "Angebote"-Shop in "Glut & Basalt".
 *
 * - Nutzt ausschließlich bestehende Ressourcen-, Saphir- und Inventar-Item-IDs.
 * - Speichert Kaufzähler sauber pro PlayerID (z. B. "1× pro Spieler" bei Starterpaketen).
 * - Liefert ein MailRewardGrantPayload zur sofortigen Direktgutschrift ins Lager & Inventar
 *   (ohne Brief im Postfach).
 */

import type { ResourceKey } from './apiTypes';
import type { MailRewardItem } from './mailboxStore';
import {
  getHeroDisplayShortName,
  getInventoryItemDisplay,
  getLanguage,
  getOfferPackageDisplayMeta,
  getResourceDisplayLabel,
  t,
} from './i18n';
import { tm } from './mailI18n';

export type OfferTabId = 'starter' | 'growth' | 'special';

export interface OfferTabDefinition {
  id: OfferTabId;
  label: string;
  subtitle: string;
  accentColor: string;
}

/** Vorerst sind alle Angebote gratis (Entscheidung 17.12.2026). Vor echten Zahlungen auf `false` stellen, siehe docs/shop-bezahlung.md. */
export const SHOP_FREE: boolean = true;

/**
 * Darf ein Angebot ohne Bezahlung gebucht werden? Im Livebetrieb nur, solange alles gratis ist.
 * Steht SHOP_FREE auf `false`, macht der Live-Shop von selbst zu: Der Server lehnt ab, der Knopf im Spiel ist aus.
 */
export function isShopOpen(free: boolean, production: boolean, testShop: boolean): boolean {
  return free || !production || testShop;
}

export interface OfferPackageDefinition {
  id: string;
  tab: OfferTabId;
  title: string;
  subtitle: string;
  priceEur: number;
  priceLabel: string;
  highlight?: string;
  valueBadge?: string;
  accentTone: 'ember' | 'copper' | 'gold' | 'crimson';
  /** null = unbegrenzt kaufbar, Zahl >= 1 = festes Kauf-Limit pro Spieler */
  purchaseLimit: number | null;
  limitLabel: string;
  sapphires?: number;
  resources?: Partial<Record<ResourceKey, number>>;
  items?: MailRewardItem[];
  /** Eigene Heldensplitter je Held (nur Shop-Helden wie Kaya, docs/kaya.md). */
  heroShards?: Record<string, number>;
  /** Schaltet Bauschleife 2 dauerhaft für diese PlayerID frei */
  unlocksSecondBuildQueue?: boolean;
}

export const SECOND_BUILD_QUEUE_OFFER_ID = 'special_second_build_queue_perm';

export const OFFER_TABS: OfferTabDefinition[] = [
  {
    id: 'starter',
    label: 'Starterpakete',
    subtitle: 'Einmalige Gründer- & Aufbruchspakete für den schnellen Siedlungsstart',
    accentColor: '#f97316',
  },
  {
    id: 'growth',
    label: 'Ausbau & Ressourcen',
    subtitle: 'Bau-, Forschungs-Beschleuniger & volle Vorratslager für dein Signalfeuer',
    accentColor: '#f59e0b',
  },
  {
    id: 'special',
    label: 'Spezialangebote',
    subtitle: 'Heldensplitter, Goldene Knochen, Ausrüstung & Kriegsvorräte',
    accentColor: '#fbbf24',
  },
];

for (const tab of OFFER_TABS) {
  Object.defineProperties(tab, {
    label: {
      get: () => t(`offers.tab.${tab.id}`),
      enumerable: true,
    },
    subtitle: {
      get: () => t(`offers.tab.${tab.id}.sub`),
      enumerable: true,
    },
  });
}

export const OFFER_PACKAGES: OfferPackageDefinition[] = [
  // ==================== TAB 1: STARTERPAKETE ====================
  {
    id: 'starter_ember_spark',
    tab: 'starter',
    title: 'Glut-Starterpaket',
    subtitle: 'Idealer Einstieg für Signalfeuer, erste Helden und zügigen Ausbau',
    priceEur: 4.99,
    priceLabel: '4,99 €',
    highlight: 'Bestseller',
    valueBadge: '+350% Wert',
    accentTone: 'ember',
    purchaseLimit: 1,
    limitLabel: '1× pro Spieler',
    sapphires: 600,
    resources: {
      meat: 1500,
      wood: 1500,
      stone: 1000,
      fur: 500,
    },
    items: [
      { id: 'speedup_build_1h', label: 'Bau-Beschleuniger (1 Std.)', quantity: 3 },
      { id: 'bones', label: 'Urzeit-Knochen', quantity: 2 },
      { id: 'gearChest', label: 'Ausrüstungskiste', quantity: 2 },
      { id: 'vipToken100', label: 'VIP-Marke (+100 VIP)', quantity: 2 },
    ],
  },
  {
    id: 'starter_chieftain_oath',
    tab: 'starter',
    title: 'Häuptlings-Aufbruch',
    subtitle: 'Starker Schub für Kaserne, Forschung und epische Stammes-Helden',
    priceEur: 9.99,
    priceLabel: '9,99 €',
    highlight: 'Empfohlen',
    valueBadge: '+420% Wert',
    accentTone: 'copper',
    purchaseLimit: 1,
    limitLabel: '1× pro Spieler',
    sapphires: 1500,
    resources: {
      meat: 3500,
      wood: 3500,
      stone: 2500,
      fur: 1500,
    },
    items: [
      { id: 'speedup_general_8h', label: 'Allgemein-Beschleuniger (8 Std.)', quantity: 2 },
      { id: 'speedup_build_1h', label: 'Bau-Beschleuniger (1 Std.)', quantity: 3 },
      { id: 'goldenBones', label: 'Goldene Knochen', quantity: 5 },
      { id: 'hero_shard_epic', label: 'Allgemeiner Heldensplitter (Lila)', quantity: 10 },
      { id: 'gearChest', label: 'Ausrüstungskiste', quantity: 3 },
    ],
  },
  {
    id: 'starter_obsidian_vault',
    tab: 'starter',
    title: 'Obsidian-Gründertruhe',
    subtitle: 'Große Gründer-Ausstattung mit legendären Splittern & 24h-Beschleunigern',
    priceEur: 19.99,
    priceLabel: '19,99 €',
    highlight: 'Exklusiv',
    valueBadge: '+500% Wert',
    accentTone: 'gold',
    purchaseLimit: 1,
    limitLabel: '1× pro Spieler',
    sapphires: 3800,
    resources: {
      meat: 8000,
      wood: 8000,
      stone: 6000,
      fur: 4000,
    },
    items: [
      { id: 'speedup_general_24h', label: 'Allgemein-Beschleuniger (24 Std.)', quantity: 2 },
      { id: 'goldenBones', label: 'Goldene Knochen', quantity: 10 },
      { id: 'hero_shard_legendary', label: 'Allgemeiner Heldensplitter (Gold)', quantity: 10 },
      { id: 'gearChest', label: 'Ausrüstungskiste', quantity: 6 },
      { id: 'vipToken500', label: 'VIP-Marke (+500 VIP)', quantity: 2 },
      { id: 'teleportItem', label: 'Siedlungs-Teleport', quantity: 1 },
      { id: 'march_boost_50', label: 'Marsch-Tempo 50 %', quantity: 3 },
    ],
  },

  // ==================== TAB 2: AUSBAU & RESSOURCEN ====================
  {
    id: 'growth_basalt_builders',
    tab: 'growth',
    title: 'Basalt-Baumeister-Set',
    subtitle: 'Bau-Beschleuniger sowie Holz & Stein für mehrere Signalfeuer-Stufen',
    priceEur: 4.99,
    priceLabel: '4,99 €',
    valueBadge: 'Ausbau',
    accentTone: 'copper',
    purchaseLimit: 3,
    limitLabel: 'Max. 3× pro Spieler',
    sapphires: 500,
    resources: {
      wood: 3000,
      stone: 3000,
    },
    items: [
      { id: 'speedup_build_1h', label: 'Bau-Beschleuniger (1 Std.)', quantity: 5 },
      { id: 'speedup_build_8h', label: 'Bau-Beschleuniger (8 Std.)', quantity: 1 },
      { id: 'crateWood', label: 'Holz-Vorratskiste', quantity: 3 },
      { id: 'crateStone', label: 'Basalt-Vorratskiste', quantity: 3 },
    ],
  },
  {
    id: 'growth_shaman_archive',
    tab: 'growth',
    title: 'Schamanen-Forschungspaket',
    subtitle: 'Beschleunigt Technologien in der Werkstatt und füllt alle Lager',
    priceEur: 9.99,
    priceLabel: '9,99 €',
    valueBadge: 'Forschung',
    accentTone: 'ember',
    purchaseLimit: 3,
    limitLabel: 'Max. 3× pro Spieler',
    sapphires: 1200,
    resources: {
      meat: 2500,
      wood: 2500,
      stone: 2500,
      fur: 1500,
    },
    items: [
      { id: 'speedup_research_1h', label: 'Forschungs-Beschleuniger (1 Std.)', quantity: 6 },
      { id: 'speedup_research_8h', label: 'Forschungs-Beschleuniger (8 Std.)', quantity: 2 },
      { id: 'speedup_general_1h', label: 'Allgemein-Beschleuniger (1 Std.)', quantity: 2 },
    ],
  },
  {
    id: 'growth_caldera_reserves',
    tab: 'growth',
    title: 'Großes Caldera-Lager',
    subtitle: 'Massive Rohstoff-Lieferung plus 24-Stunden-Beschleuniger ohne Limit',
    priceEur: 19.99,
    priceLabel: '19,99 €',
    valueBadge: 'Vorrat',
    accentTone: 'gold',
    purchaseLimit: null,
    limitLabel: 'Unbegrenzt',
    sapphires: 2600,
    resources: {
      meat: 12000,
      wood: 12000,
      stone: 10000,
      fur: 6000,
    },
    items: [
      { id: 'speedup_build_24h', label: 'Bau-Beschleuniger (24 Std.)', quantity: 1 },
      { id: 'speedup_research_24h', label: 'Forschungs-Beschleuniger (24 Std.)', quantity: 1 },
      { id: 'crateMeat', label: 'Fleisch-Vorratskiste', quantity: 6 },
      { id: 'crateWood', label: 'Holz-Vorratskiste', quantity: 6 },
      { id: 'crateStone', label: 'Basalt-Vorratskiste', quantity: 6 },
      { id: 'crateFur', label: 'Fell-Vorratskiste', quantity: 6 },
    ],
  },

  // ==================== TAB 3: SPEZIALANGEBOTE ====================
  {
    id: SECOND_BUILD_QUEUE_OFFER_ID,
    tab: 'special',
    title: '2. Bauschleife (Dauerhaft)',
    subtitle: 'Schaltet den zweiten Bauslot dauerhaft für diese PlayerID frei — baue zwei Gebäude gleichzeitig aus!',
    priceEur: 3.49,
    priceLabel: '3,49 €',
    highlight: 'Permanent',
    valueBadge: 'Bauschleife 2',
    accentTone: 'gold',
    purchaseLimit: 1,
    limitLabel: '1× pro Spieler',
    unlocksSecondBuildQueue: true,
    items: [
      { id: 'speedup_build_1h', label: 'Bau-Beschleuniger (1 Std.)', quantity: 2 },
    ],
  },
  {
    id: 'special_hero_relics',
    tab: 'special',
    title: 'Helden-Reliquiar',
    subtitle: 'Allgemeine Heldensplitter aller Stufen & Goldene Knochen für die Heldenhöhle',
    priceEur: 9.99,
    priceLabel: '9,99 €',
    highlight: 'Helden',
    valueBadge: '+380% Wert',
    accentTone: 'ember',
    purchaseLimit: 2,
    limitLabel: 'Max. 2× pro Spieler',
    sapphires: 1200,
    items: [
      { id: 'hero_shard_rare', label: 'Allgemeiner Heldensplitter (Blau)', quantity: 20 },
      { id: 'hero_shard_epic', label: 'Allgemeiner Heldensplitter (Lila)', quantity: 12 },
      { id: 'hero_shard_legendary', label: 'Allgemeiner Heldensplitter (Gold)', quantity: 5 },
      { id: 'goldenBones', label: 'Goldene Knochen', quantity: 6 },
    ],
  },
  // ---- Kaya die Säbelzahnreiterin (bezahlte Heldin, docs/kaya.md). Preise sind Platzhalter. ----
  {
    id: 'special_kaya_awakening',
    tab: 'special',
    title: 'Kaya erwacht',
    subtitle: 'Die Säbelzahnreiterin schließt sich dir an: 10 eigene Splitter schalten sie frei',
    priceEur: 14.99,
    priceLabel: '14,99 €',
    highlight: 'Neue Heldin',
    valueBadge: 'Legendär',
    accentTone: 'crimson',
    purchaseLimit: 1,
    limitLabel: '1× pro Spieler',
    heroShards: { kaya: 10 },
    items: [
      { id: 'gearChest', label: 'Ausrüstungskiste', quantity: 2 },
      { id: 'heroXp', label: 'Helden-XP', quantity: 500 },
    ],
  },
  {
    id: 'special_kaya_shards_s',
    tab: 'special',
    title: 'Kayas Splitter (klein)',
    subtitle: 'Eigene Splitter für Kayas Sterne',
    priceEur: 4.99,
    priceLabel: '4,99 €',
    accentTone: 'crimson',
    purchaseLimit: null,
    limitLabel: 'Unbegrenzt',
    heroShards: { kaya: 10 },
  },
  {
    id: 'special_kaya_shards_m',
    tab: 'special',
    title: 'Kayas Splitter (mittel)',
    subtitle: 'Eigene Splitter für Kayas Sterne',
    priceEur: 14.99,
    priceLabel: '14,99 €',
    accentTone: 'crimson',
    purchaseLimit: null,
    limitLabel: 'Unbegrenzt',
    heroShards: { kaya: 40 },
  },
  {
    id: 'special_kaya_shards_l',
    tab: 'special',
    title: 'Kayas Splitter (groß)',
    subtitle: 'Eigene Splitter für Kayas Sterne',
    priceEur: 39.99,
    priceLabel: '39,99 €',
    accentTone: 'crimson',
    purchaseLimit: null,
    limitLabel: 'Unbegrenzt',
    heroShards: { kaya: 120 },
  },
  {
    id: 'special_warband_mobilize',
    tab: 'special',
    title: 'Kriegszug-Ausrüstung',
    subtitle: 'Rüstet deine Truppen & Helden für Vulkan-Schlachten und Dinojagden',
    priceEur: 14.99,
    priceLabel: '14,99 €',
    highlight: 'Kampfkraft',
    valueBadge: '+400% Wert',
    accentTone: 'crimson',
    purchaseLimit: 2,
    limitLabel: 'Max. 2× pro Spieler',
    sapphires: 2000,
    items: [
      { id: 'gearChest', label: 'Ausrüstungskiste', quantity: 8 },
      { id: 'amethystLarge', label: 'Urzeit-Amethyst (+100 XP)', quantity: 10 },
      { id: 'speedup_train_8h', label: 'Ausbildungs-Beschleuniger (8 Std.)', quantity: 4 },
      { id: 'speedup_heal_8h', label: 'Heilungs-Beschleuniger (8 Std.)', quantity: 3 },
      { id: 'teleportItem', label: 'Siedlungs-Teleport', quantity: 2 },
      { id: 'march_boost_25', label: 'Marsch-Tempo 25 %', quantity: 8 },
      { id: 'march_boost_50', label: 'Marsch-Tempo 50 %', quantity: 5 },
    ],
  },
  {
    id: 'special_volcano_sovereign',
    tab: 'special',
    title: 'Souverän der Asche',
    subtitle: 'Das größte Elite-Paket mit 6.500 Saphiren, legendären Splittern & 24h-Schub',
    priceEur: 29.99,
    priceLabel: '29,99 €',
    highlight: 'Premium',
    valueBadge: '+550% Wert',
    accentTone: 'gold',
    purchaseLimit: 1,
    limitLabel: '1× pro Spieler',
    sapphires: 6500,
    items: [
      { id: 'hero_shard_legendary', label: 'Allgemeiner Heldensplitter (Gold)', quantity: 25 },
      { id: 'goldenBones', label: 'Goldene Knochen', quantity: 20 },
      { id: 'gearChest', label: 'Ausrüstungskiste', quantity: 15 },
      { id: 'speedup_general_24h', label: 'Allgemein-Beschleuniger (24 Std.)', quantity: 3 },
      { id: 'vipToken500', label: 'VIP-Marke (+500 VIP)', quantity: 4 },
    ],
  },
];

for (const pkg of OFFER_PACKAGES) {
  const german = {
    title: pkg.title,
    subtitle: pkg.subtitle,
    highlight: pkg.highlight || '',
    valueBadge: pkg.valueBadge || '',
    limitLabel: pkg.limitLabel,
  };
  // Ohne eigenen Textschlüssel gelten die Zeilen aus uiTextShop.ts
  const display = () => {
    const fallback = { ...german };
    for (const key of Object.keys(german) as (keyof typeof german)[]) fallback[key] = tm(german[key]);
    return getOfferPackageDisplayMeta(pkg.id, fallback);
  };
  Object.defineProperties(pkg, {
    title: {
      get: () => display().title,
      enumerable: true,
    },
    subtitle: {
      get: () => display().subtitle,
      enumerable: true,
    },
    highlight: {
      get: () => display().highlight,
      enumerable: true,
    },
    valueBadge: {
      get: () => display().valueBadge,
      enumerable: true,
    },
    limitLabel: {
      get: () => display().limitLabel,
      enumerable: true,
    },
  });
  if (pkg.items) {
    for (const item of pkg.items) {
      const fbLabel = item.label;
      Object.defineProperty(item, 'label', {
        get: () => getInventoryItemDisplay({ id: item.id, name: fbLabel }).name,
        enumerable: true,
      });
    }
  }
}

const OFFER_PURCHASES_STORAGE_KEY = 'glut_basalt_offer_purchases_v1';
const OFFER_SEEN_VERSION_KEY = 'glut_basalt_offers_seen_v1';
const CURRENT_OFFERS_CATALOG_VERSION = '2026-v1';

function normalizePlayerKey(playerId?: string | null): string {
  const clean = String(playerId || 'LOCAL_PLAYER').trim().toUpperCase();
  return clean || 'LOCAL_PLAYER';
}

function loadAllPurchaseCounts(): Record<string, Record<string, number>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(OFFER_PURCHASES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, Record<string, number>>;
  } catch {
    return {};
  }
}

function saveAllPurchaseCounts(data: Record<string, Record<string, number>>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFER_PURCHASES_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function getOfferPurchaseCounts(playerId?: string | null): Record<string, number> {
  const key = normalizePlayerKey(playerId);
  const all = loadAllPurchaseCounts();
  const entry = all[key];
  if (!entry || typeof entry !== 'object') return {};
  const clean: Record<string, number> = {};
  for (const [pkgId, cnt] of Object.entries(entry)) {
    clean[pkgId] = Math.max(0, Math.floor(Number(cnt || 0)));
  }
  return clean;
}

export function isOfferPackageSoldOut(
  pkg: OfferPackageDefinition,
  counts: Record<string, number>
): boolean {
  if (pkg.purchaseLimit === null) return false;
  return (counts[pkg.id] || 0) >= pkg.purchaseLimit;
}

export function getOfferRemainingCount(
  pkg: OfferPackageDefinition,
  counts: Record<string, number>
): number | null {
  if (pkg.purchaseLimit === null) return null;
  return Math.max(0, pkg.purchaseLimit - (counts[pkg.id] || 0));
}

export function hasUnseenOffersCatalog(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(OFFER_SEEN_VERSION_KEY) !== CURRENT_OFFERS_CATALOG_VERSION;
  } catch {
    return false;
  }
}

export function markOffersCatalogSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFER_SEEN_VERSION_KEY, CURRENT_OFFERS_CATALOG_VERSION);
  } catch {
    // ignore
  }
}

export function getAvailableStarterOfferCount(counts: Record<string, number>): number {
  return OFFER_PACKAGES.filter(
    (pkg) => pkg.tab === 'starter' && !isOfferPackageSoldOut(pkg, counts)
  ).length;
}

export function hasPurchasedPermanentSecondBuildQueue(playerId?: string | null): boolean {
  const counts = getOfferPurchaseCounts(playerId);
  return (counts[SECOND_BUILD_QUEUE_OFFER_ID] || 0) >= 1;
}

export interface OfferPurchaseResult {
  ok: boolean;
  message: string;
  pkg?: OfferPackageDefinition;
  nextCounts: Record<string, number>;
  unlocksSecondBuildQueue?: boolean;
  rewardPayload?: {
    resources?: Partial<Record<ResourceKey, number>>;
    sapphires?: number;
    items?: MailRewardItem[];
  };
}

export function formatOfferRewardSummaryLines(pkg: OfferPackageDefinition): string[] {
  const lines: string[] = [];
  if (pkg.unlocksSecondBuildQueue) {
    lines.push(`${t('offers.slot2Tag')} (${t('offers.confirmPermanent')})`);
  }
  if (pkg.sapphires && pkg.sapphires > 0) {
    lines.push(`${pkg.sapphires.toLocaleString('de-DE')} ${t('offers.sapphires')}`);
  }
  if (pkg.resources) {
    for (const [resKey, amount] of Object.entries(pkg.resources)) {
      const qty = Math.max(0, Math.floor(Number(amount || 0)));
      if (qty > 0) {
        lines.push(`${qty.toLocaleString('de-DE')} ${getResourceDisplayLabel(resKey)}`);
      }
    }
  }
  if (pkg.heroShards) {
    for (const [heroId, n] of Object.entries(pkg.heroShards)) {
      if (n > 0) lines.push(`${n.toLocaleString('de-DE')}× ${t('offers.heroShards', { hero: getHeroDisplayShortName({ id: heroId }) })}`);
    }
  }
  if (pkg.items) {
    for (const it of pkg.items) {
      if (it.quantity > 0) {
        lines.push(`${it.quantity.toLocaleString('de-DE')}× ${it.label}`);
      }
    }
  }
  return lines;
}

/**
 * Führt den Test-Kauf für ein Paket durch:
 * - Prüft das Kauf-Limit (z. B. 1× pro Spieler)
 * - Persistiert den aktualisierten Kaufzähler pro PlayerID
 * - Gibt das rewardPayload für die sofortige Direktgutschrift ins Spielerinventar
 *   und die Spielerressourcen zurück (ohne Postfach-Brief)
 */
export function executeOfferTestPurchase(opts: {
  playerId?: string | null;
  packageId: string;
}): OfferPurchaseResult {
  const key = normalizePlayerKey(opts.playerId);
  const all = loadAllPurchaseCounts();
  const currentCounts: Record<string, number> = { ...(all[key] || {}) };

  const pkg = OFFER_PACKAGES.find((p) => p.id === opts.packageId);
  if (!pkg) {
    return {
      ok: false,
      message: t('offers.feedback.notAvailable'),
      nextCounts: currentCounts,
    };
  }

  const alreadyBought = Math.max(0, Math.floor(Number(currentCounts[pkg.id] || 0)));
  if (pkg.purchaseLimit !== null && alreadyBought >= pkg.purchaseLimit) {
    return {
      ok: false,
      message: t('offers.feedback.limitReached', { title: pkg.title }),
      pkg,
      nextCounts: currentCounts,
    };
  }

  const nextCounts: Record<string, number> = {
    ...currentCounts,
    [pkg.id]: alreadyBought + 1,
  };
  all[key] = nextCounts;
  saveAllPurchaseCounts(all);

  const rewardPayload = {
    sapphires: pkg.sapphires,
    resources: pkg.resources ? { ...pkg.resources } : undefined,
    items: pkg.items ? pkg.items.map((it) => ({ ...it })) : undefined,
  };

  return {
    ok: true,
    message: pkg.unlocksSecondBuildQueue
      ? `„${pkg.title}“${t('offers.feedback.successSlot2', { sap: pkg.sapphires ?? 0 })}`
      : `„${pkg.title}“${t('offers.feedback.successNormal', { sap: pkg.sapphires ?? 0 })}`,
    pkg,
    nextCounts,
    unlocksSecondBuildQueue: Boolean(pkg.unlocksSecondBuildQueue),
    rewardPayload,
  };
}
