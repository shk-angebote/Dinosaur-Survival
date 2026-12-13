/**
 * Modulares Geschenkcode-System & neue Item-Definitionen für "Glut & Basalt".
 *
 * - Nutzt für Ausrüstungskisten ('gearChest'), Urzeit-Knochen ('bones') und
 *   Goldene Knochen ('goldenBones') die bereits im Spiel vorhandenen Item-IDs.
 * - Definiert NUR die neu hinzugefügten allgemeinen Heldensplitter und Beschleuniger.
 * - Jeder Geschenkcode kann pro unveränderlicher PlayerID exakt 1× eingelöst werden.
 * - Belohnungen werden NICHT direkt gutgeschrieben, sondern als Belohnungsbrief ins Postfach gelegt.
 */

import type { ResourceKey } from './apiTypes';
import { addMailEntry, type MailEntry, type MailRewardItem } from './mailboxStore';

export type SpeedupTargetKind = 'general' | 'build' | 'train' | 'research' | 'heal';

export interface NewInventoryItemDef {
  id: string;
  name: string;
  shortLabel: string;
  category: 'boosts' | 'other';
  accent: string;
  tileTone: 'blue' | 'purple' | 'gold';
  desc: string;
  actionType: 'speedup' | 'goto_heroes';
  seconds?: number;
  speedupTarget?: SpeedupTargetKind;
  shardRarity?: 'rare' | 'epic' | 'legendary';
}

export const NEW_HERO_SHARD_ITEM_DEFS: NewInventoryItemDef[] = [
  {
    id: 'hero_shard_rare',
    name: 'Allgemeiner Heldensplitter (Blau)',
    shortLabel: 'Splitter Blau',
    category: 'other',
    accent: '#38bdf8',
    tileTone: 'blue',
    shardRarity: 'rare',
    desc: 'Allgemeiner seltener Heldensplitter (Blau) zur Stern-Aufwertung bereits freigeschalteter seltener Helden.',
    actionType: 'goto_heroes',
  },
  {
    id: 'hero_shard_epic',
    name: 'Allgemeiner Heldensplitter (Lila)',
    shortLabel: 'Splitter Lila',
    category: 'other',
    accent: '#c084fc',
    tileTone: 'purple',
    shardRarity: 'epic',
    desc: 'Allgemeiner epischer Heldensplitter (Lila) zur Stern-Aufwertung bereits freigeschalteter epischer Helden.',
    actionType: 'goto_heroes',
  },
  {
    id: 'hero_shard_legendary',
    name: 'Allgemeiner Heldensplitter (Gold)',
    shortLabel: 'Splitter Gold',
    category: 'other',
    accent: '#facc15',
    tileTone: 'gold',
    shardRarity: 'legendary',
    desc: 'Allgemeiner legendärer Heldensplitter (Gold) zur Stern-Aufwertung bereits freigeschalteter legendärer Helden.',
    actionType: 'goto_heroes',
  },
];

const SPEEDUP_CATEGORIES: Array<{
  target: SpeedupTargetKind;
  namePrefix: string;
  shortPrefix: string;
  accent: string;
  descTarget: string;
}> = [
  {
    target: 'general',
    namePrefix: 'Allgemein-Beschleuniger',
    shortPrefix: 'Allg.',
    accent: '#2dd4bf',
    descTarget: 'laufenden Bau, Forschung, Ausbildung oder Heilung',
  },
  {
    target: 'build',
    namePrefix: 'Bau-Beschleuniger',
    shortPrefix: 'Bau',
    accent: '#f59e0b',
    descTarget: 'einen laufenden Gebäude-Ausbau',
  },
  {
    target: 'train',
    namePrefix: 'Ausbildungs-Beschleuniger',
    shortPrefix: 'Ausb.',
    accent: '#fb7185',
    descTarget: 'eine laufende Truppen-Ausbildung',
  },
  {
    target: 'research',
    namePrefix: 'Forschungs-Beschleuniger',
    shortPrefix: 'Forsch.',
    accent: '#60a5fa',
    descTarget: 'eine laufende Technologie-Forschung',
  },
  {
    target: 'heal',
    namePrefix: 'Heilungs-Beschleuniger',
    shortPrefix: 'Heil.',
    accent: '#4ade80',
    descTarget: 'eine laufende Heilung im Krankenzelt',
  },
];

const SPEEDUP_DURATIONS: Array<{
  suffix: '1h' | '8h' | '24h';
  label: string;
  seconds: number;
  tileTone: 'blue' | 'purple' | 'gold';
}> = [
  { suffix: '1h', label: '1 Std.', seconds: 3600, tileTone: 'blue' },
  { suffix: '8h', label: '8 Std.', seconds: 28800, tileTone: 'purple' },
  { suffix: '24h', label: '24 Std.', seconds: 86400, tileTone: 'gold' },
];

export const NEW_SPEEDUP_ITEM_DEFS: NewInventoryItemDef[] = SPEEDUP_CATEGORIES.flatMap((cat) =>
  SPEEDUP_DURATIONS.map((dur) => ({
    id: `speedup_${cat.target}_${dur.suffix}`,
    name: `${cat.namePrefix} (${dur.label})`,
    shortLabel: `${dur.suffix} ${cat.shortPrefix}`,
    category: 'boosts' as const,
    accent: cat.accent,
    tileTone: dur.tileTone,
    seconds: dur.seconds,
    speedupTarget: cat.target,
    desc: `Verkürzt ${cat.descTarget} um ${dur.label}.`,
    actionType: 'speedup' as const,
  }))
);

export const NEW_INVENTORY_ITEM_DEFS: NewInventoryItemDef[] = [
  ...NEW_HERO_SHARD_ITEM_DEFS,
  ...NEW_SPEEDUP_ITEM_DEFS,
];

export interface GiftCodeDefinition {
  code: string;
  title: string;
  summary: string;
  body: string;
  sender: string;
  resources?: Partial<Record<ResourceKey, number>>;
  sapphires?: number;
  items?: MailRewardItem[];
}

const ADMIN_TEST_ITEMS: MailRewardItem[] = [
  // 3 neue allgemeine Heldensplitter (je 1000x)
  { id: 'hero_shard_rare', label: 'Allgemeiner Heldensplitter (Blau)', quantity: 1000 },
  { id: 'hero_shard_epic', label: 'Allgemeiner Heldensplitter (Lila)', quantity: 1000 },
  { id: 'hero_shard_legendary', label: 'Allgemeiner Heldensplitter (Gold)', quantity: 1000 },
  // 3 bereits bestehende Spiel-Items (je 1000x)
  { id: 'gearChest', label: 'Ausrüstungskiste', quantity: 1000 },
  { id: 'bones', label: 'Urzeit-Knochen', quantity: 1000 },
  { id: 'goldenBones', label: 'Goldene Knochen', quantity: 1000 },
  // Alle 15 Beschleuniger (Allgemein, Bauen, Ausbildung, Forschung, Heilung × 1h/8h/24h, je 1000x)
  ...NEW_SPEEDUP_ITEM_DEFS.map((def) => ({
    id: def.id,
    label: def.name,
    quantity: 1000,
  })),
];

export const GIFT_CODE_CATALOG: Record<string, GiftCodeDefinition> = {
  BASALT2026: {
    code: 'BASALT2026',
    title: 'Geschenkcode eingelöst: BASALT2026',
    summary: 'Starterpaket: 500 Saphire, Basalt, Nahrung & Holz',
    sender: 'Geschenkcode-System',
    body:
      'Dein Geschenkcode „BASALT2026“ wurde erfolgreich bestätigt!\n\n' +
      'Im Anhang findest du dein kleines Starterpaket mit 500 Saphiren sowie Vorräten an Basalt, Nahrung und Holz.\n\n' +
      'Klicke unten auf „Belohnung einsammeln“ (oder „Lesen & Alles Nehmen“ in der Nachrichtenliste), um die Inhalte deinem Lager gutzuschreiben.',
    sapphires: 500,
    resources: {
      stone: 500,
      meat: 500,
      wood: 500,
    },
  },
  ADMINTEST2026: {
    code: 'ADMINTEST2026',
    title: 'Admin-Testpaket: ADMINTEST2026',
    summary: '1.000× Heldensplitter, Kisten, Knochen & alle 15 Beschleuniger',
    sender: 'Geschenkcode-System',
    body:
      'Dein Geschenkcode „ADMINTEST2026“ wurde erfolgreich bestätigt!\n\n' +
      'Dieses Admin-Testpaket enthält jeweils 1.000 Stück aller allgemeinen Heldensplitter (Blau, Lila, Gold), Ausrüstungskisten, Urzeit-Knochen, Goldenen Knochen sowie sämtlicher Beschleuniger (Allgemein, Bauen, Ausbildung, Forschung, Heilung in 1h, 8h und 24h).\n\n' +
      'Erst beim Klick auf „Belohnung einsammeln“ (oder „Lesen & Alles Nehmen“) werden die Gegenstände deinem Spielerinventar gutgeschrieben.',
    items: ADMIN_TEST_ITEMS,
  },
  TEMPO2026: {
    code: 'TEMPO2026',
    title: 'Testpaket: TEMPO2026',
    summary: '10× Marsch-Tempo 25 % und 10× Marsch-Tempo 50 %',
    sender: 'Geschenkcode-System',
    body: 'Dein Testpaket mit Tempo-Items für laufende Märsche.',
    items: [
      { id: 'march_boost_25', label: 'Marsch-Tempo 25 %', quantity: 10 },
      { id: 'march_boost_50', label: 'Marsch-Tempo 50 %', quantity: 10 },
    ],
  },
};

const REDEEMED_CODES_STORAGE_KEY = 'glut_basalt_redeemed_gift_codes_v1';

export function normalizeGiftCode(rawCode: string): string {
  return String(rawCode || '')
    .trim()
    .toUpperCase();
}

function normalizePlayerId(playerId: string): string {
  return String(playerId || 'UNKNOWN')
    .trim()
    .toUpperCase();
}

function loadRedeemedCodeMap(): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(REDEEMED_CODES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, string[]> = {};
    for (const [pid, list] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      const normPid = normalizePlayerId(pid);
      const unique = Array.from(
        new Set(list.map((c) => normalizeGiftCode(String(c || ''))).filter(Boolean))
      );
      clean[normPid] = unique;
    }
    return clean;
  } catch {
    return {};
  }
}

function saveRedeemedCodeMap(map: Record<string, string[]>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REDEEMED_CODES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function getRedeemedGiftCodesForPlayer(
  playerId: string,
  stateRedeemedCodes?: string[] | null
): string[] {
  const normPid = normalizePlayerId(playerId);
  const map = loadRedeemedCodeMap();
  const fromStorage = Array.isArray(map[normPid]) ? map[normPid] : [];
  const fromState = Array.isArray(stateRedeemedCodes)
    ? stateRedeemedCodes.map((c) => normalizeGiftCode(String(c || ''))).filter(Boolean)
    : [];
  return Array.from(new Set([...fromStorage, ...fromState]));
}

export interface RedeemGiftCodeResult {
  ok: boolean;
  code: string;
  message: string;
  mail?: MailEntry;
  redeemedCodes: string[];
}

/**
 * Prüft und löst einen Geschenkcode für die unveränderliche PlayerID ein.
 * - Exakt 1× pro PlayerID (case-insensitive & getrimmt).
 * - Generiert automatisch einen Belohnungsbrief im Postfach (Kategorie 'reward' -> Tab System/Belohnungen).
 * - Führt KEINE direkte Gutschrift ins Inventar aus.
 */
export function redeemGiftCodeForPlayer(opts: {
  playerId: string;
  rawCode: string;
  stateRedeemedCodes?: string[] | null;
}): RedeemGiftCodeResult {
  const normPid = normalizePlayerId(opts.playerId);
  const normalized = normalizeGiftCode(opts.rawCode);
  const alreadyRedeemed = getRedeemedGiftCodesForPlayer(normPid, opts.stateRedeemedCodes);

  if (!normalized) {
    return {
      ok: false,
      code: '',
      message: 'Bitte gib einen Geschenkcode ein.',
      redeemedCodes: alreadyRedeemed,
    };
  }

  const def = GIFT_CODE_CATALOG[normalized];
  if (!def) {
    return {
      ok: false,
      code: normalized,
      message: `Geschenkcode „${normalized}“ ist ungültig oder abgelaufen.`,
      redeemedCodes: alreadyRedeemed,
    };
  }

  if (alreadyRedeemed.includes(normalized)) {
    return {
      ok: false,
      code: normalized,
      message: `Der Code „${normalized}“ wurde für deine PlayerID (${opts.playerId}) bereits eingelöst.`,
      redeemedCodes: alreadyRedeemed,
    };
  }

  const nextRedeemed = [...alreadyRedeemed, normalized];
  const map = loadRedeemedCodeMap();
  map[normPid] = nextRedeemed;
  saveRedeemedCodeMap(map);

  const mail = addMailEntry({
    category: 'reward',
    title: def.title,
    sender: def.sender,
    summary: def.summary,
    body: def.body,
    read: false,
    rewards: {
      resources: def.resources ? { ...def.resources } : undefined,
      sapphires: def.sapphires,
      items: def.items ? def.items.map((it) => ({ ...it })) : undefined,
      claimed: false,
    },
  });

  return {
    ok: true,
    code: normalized,
    mail,
    redeemedCodes: nextRedeemed,
    message: `Code „${normalized}“ eingelöst! Dein Belohnungsbrief liegt im Postfach (Tab „System“) zum Einsammeln bereit.`,
  };
}
