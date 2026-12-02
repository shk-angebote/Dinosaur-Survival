/**
 * Modulares Postfach-Datenmodell & Helfer ("Nachrichten & Berichte") für "Glut & Basalt".
 *
 * Unterstützt die 5 Haupt-Tabs nach Vorlage (Kriege, Allianz, System, Berichte, Stern)
 * sowie detaillierte Spähberichte und Kampfberichte (OHNE Gouverneur-Ausrüstung & OHNE Experten).
 */

import type { ResourceKey } from './apiTypes';
import { getResourceDisplayLabel } from './i18n';

export type MailCategory = 'combat' | 'scout' | 'gather' | 'alliance' | 'reward' | 'system';

export type MailFilterTab =
  | 'wars'
  | 'alliance'
  | 'system'
  | 'reports'
  | 'starred'
  | 'all'
  | 'rewards_system';

export interface MailCoordinates {
  x: number;
  y: number;
  label?: string;
}

export interface MailRewardItem {
  id: string;
  label: string;
  quantity: number;
}

export interface MailRewardAttachment {
  resources?: Partial<Record<ResourceKey, number>>;
  sapphires?: number;
  items?: MailRewardItem[];
  claimed: boolean;
  claimedAt?: number;
}

export interface MailReportStat {
  label: string;
  value: string;
  tone?: 'default' | 'good' | 'warn' | 'bad';
}

export interface MailHeroSummary {
  id: string;
  name: string;
  role: 'Tank' | 'Nahkampf' | 'Fernkampf' | string;
  level: number;
  rarity: 'rare' | 'epic' | 'legendary' | string;
  skills?: number[];
}

export interface MailTroopBreakdown {
  /** Nahkampf / Infanterie (Keulenschwinger) */
  clubman: number;
  /** Tank / Lanzenträger-Kavallerie (Dinoreiter) */
  dinorider: number;
  /** Fernkampf / Scharfschütze (Steinschleuderer) */
  slinger: number;
  /** Durchschnitts-/Maximal-Tier (1..5) */
  tier: number;
}

export interface MailUnitStatBonusRow {
  label: string;
  valuePct: number;
}

export interface ScoutReportDetail {
  targetName: string;
  allianceTag?: string | null;
  serverTag?: string;
  coordinates: MailCoordinates;
  power: number;
  bonfireLevel: number;
  barricadeLevel: number;
  barricadeDurability: {
    current: number;
    max: number;
  };
  plunderable: Record<ResourceKey, number>;
  totalTroops: number;
  troops: MailTroopBreakdown;
  heroes: MailHeroSummary[];
  statBonuses: MailUnitStatBonusRow[];
  note?: string;
}

export interface CombatSideSummary {
  name: string;
  allianceTag?: string | null;
  coordinates: MailCoordinates;
  power: number;
  powerLost: number;
  squadTotal: number;
  fallen: number;
  injured: number;
  lightlyInjured: number;
  survivors: number;
  infirmaryCapacity?: number;
  barricadeLevel?: number;
  barricadeBonusPct?: number;
  heroes: MailHeroSummary[];
  troops: MailTroopBreakdown;
  statBonuses: MailUnitStatBonusRow[];
}

export interface CombatReportDetail {
  battleType: 'settlement' | 'resource_node' | 'volcano' | 'rally';
  role: 'attacker' | 'defender';
  victory: boolean;
  coordinates: MailCoordinates;
  attacker: CombatSideSummary;
  defender: CombatSideSummary;
  lootResources?: Partial<Record<ResourceKey, number>>;
  ruleSummary: string;
  roundLogs: string[];
}

export interface MailEntry {
  id: string;
  category: MailCategory;
  title: string;
  sender: string;
  summary: string;
  body: string;
  createdAt: number;
  read: boolean;
  starred?: boolean;
  combatRole?: 'attacker' | 'defender';
  coordinates?: MailCoordinates;
  rewards?: MailRewardAttachment;
  stats?: MailReportStat[];
  outcome?: 'victory' | 'defeat' | 'info';
  scoutDetail?: ScoutReportDetail;
  combatDetail?: CombatReportDetail;
  /** Markiert austauschbare Test-/Beispiel-Einträge. */
  isSample?: boolean;
}

export interface CreateMailEntryInput {
  id?: string;
  category: MailCategory;
  title: string;
  sender?: string;
  summary?: string;
  body: string;
  createdAt?: number;
  read?: boolean;
  starred?: boolean;
  combatRole?: 'attacker' | 'defender';
  coordinates?: MailCoordinates;
  rewards?: Omit<MailRewardAttachment, 'claimed' | 'claimedAt'> & {
    claimed?: boolean;
    claimedAt?: number;
  };
  stats?: MailReportStat[];
  outcome?: 'victory' | 'defeat' | 'info';
  scoutDetail?: ScoutReportDetail;
  combatDetail?: CombatReportDetail;
  isSample?: boolean;
}

export interface ClaimMailRewardResult {
  ok: boolean;
  mail?: MailEntry;
  claimedResources: Partial<Record<ResourceKey, number>>;
  claimedSapphires: number;
  claimedItems: MailRewardItem[];
  reason?: string;
}

export interface ClaimAllRewardsResult {
  claimedCount: number;
  totalResources: Record<ResourceKey, number>;
  totalSapphires: number;
  totalItems: MailRewardItem[];
}

export const MAIL_CATEGORY_META: Record<
  MailCategory,
  { label: string; group: 'reports' | 'rewards_system'; defaultSender: string; accent: string }
> = {
  combat: {
    label: 'Kampfbericht',
    group: 'reports',
    defaultSender: 'Kriegsrat',
    accent: '#ef4444',
  },
  scout: {
    label: 'Spähbericht',
    group: 'reports',
    defaultSender: 'Späher-Posten',
    accent: '#38bdf8',
  },
  gather: {
    label: 'Sammelbericht',
    group: 'reports',
    defaultSender: 'Sammeltrupp',
    accent: '#f59e0b',
  },
  alliance: {
    label: 'Allianzbericht',
    group: 'rewards_system',
    defaultSender: 'Allianz-Kriegsrat',
    accent: '#a855f7',
  },
  reward: {
    label: 'Eventbelohnung',
    group: 'rewards_system',
    defaultSender: 'Caldera-Chronik',
    accent: '#10b981',
  },
  system: {
    label: 'Systembrief',
    group: 'rewards_system',
    defaultSender: 'Glut & Basalt',
    accent: '#a8a29e',
  },
};

export const RESOURCE_MAIL_LABELS: Record<ResourceKey, string> = {
  meat: 'Fleisch',
  wood: 'Holz',
  stone: 'Stein',
  fur: 'Fell',
};

for (const rk of ['meat', 'wood', 'stone', 'fur'] as ResourceKey[]) {
  const fallback = RESOURCE_MAIL_LABELS[rk];
  Object.defineProperty(RESOURCE_MAIL_LABELS, rk, {
    enumerable: true,
    configurable: true,
    get() {
      return getResourceDisplayLabel(rk, fallback);
    },
  });
}

const MAILBOX_STORAGE_KEY = 'glut_basalt_mailbox_v2';
const MAILBOX_SEEDED_KEY = 'glut_basalt_mailbox_seeded_v2';
const MAX_STORED_MAILS = 100;

/**
 * Erzeugt die 12 Stat-Boni-Zeilen für die 3 Einheitentypen von "Glut & Basalt"
 * (Keulenschwinger / Infanterie, Dinoreiter / Kavallerie-Tank, Steinschleuderer / Fernkampf)
 * skaliert anhand von Signalfeuer-Stufe, Kampfkraft und Barrikaden-Bonus.
 */
export function buildUnitStatBonuses(opts: {
  level?: number;
  power?: number;
  barricadeBonusPct?: number;
  heroCount?: number;
  seedOffset?: number;
}): MailUnitStatBonusRow[] {
  const lvl = Math.max(1, Math.min(25, Math.round(Number(opts.level || 5))));
  const pwr = Math.max(100, Number(opts.power || 1200));
  const barPct = Math.max(0, Number(opts.barricadeBonusPct || 0));
  const hCnt = Math.max(0, Math.min(3, Number(opts.heroCount ?? 2)));
  const off = Number(opts.seedOffset || 0);

  const baseScale = lvl * 14.5 + Math.sqrt(pwr) * 0.42 + hCnt * 18.4;
  const round1 = (v: number) => Math.round(Math.max(12, v) * 10) / 10;

  return [
    { label: 'Keulenschwinger-Angriff', valuePct: round1(baseScale * 1.12 + off * 3.1) },
    {
      label: 'Keulenschwinger-Verteidigung',
      valuePct: round1(baseScale * 1.18 + barPct * 1.4 + off * 2.4),
    },
    { label: 'Keulenschwinger-Tödlichkeit', valuePct: round1(baseScale * 0.74 + off * 1.8) },
    { label: 'Keulenschwinger-Gesundheit', valuePct: round1(baseScale * 0.79 + barPct + off * 2.1) },
    { label: 'Dinoreiter-Angriff', valuePct: round1(baseScale * 1.04 + off * 2.7) },
    {
      label: 'Dinoreiter-Verteidigung',
      valuePct: round1(baseScale * 1.24 + barPct * 1.6 + off * 2.9),
    },
    { label: 'Dinoreiter-Tödlichkeit', valuePct: round1(baseScale * 0.68 + off * 1.5) },
    { label: 'Dinoreiter-Gesundheit', valuePct: round1(baseScale * 0.85 + barPct * 1.2 + off * 1.9) },
    { label: 'Steinschleuderer-Angriff', valuePct: round1(baseScale * 1.22 + off * 3.4) },
    {
      label: 'Steinschleuderer-Verteidigung',
      valuePct: round1(baseScale * 0.96 + barPct * 1.1 + off * 2.0),
    },
    { label: 'Steinschleuderer-Tödlichkeit', valuePct: round1(baseScale * 0.88 + off * 2.6) },
    { label: 'Steinschleuderer-Gesundheit', valuePct: round1(baseScale * 0.72 + barPct * 0.8 + off * 1.4) },
  ];
}

/**
 * Austauschbare Beispiel-Briefe zum Testen aller Tabs & Detailansichten (Kriege, Spähbericht,
 * Kampfbericht für Siedlung & Sammelstelle, Allianz, System/Belohnung).
 */
export function createSampleMailboxEntries(nowMs = Date.now()): MailEntry[] {
  const min = 60 * 1000;
  return [
    {
      id: 'sample_combat_settlement_win',
      category: 'combat',
      combatRole: 'attacker',
      title: 'Angreifer Sieg',
      sender: 'Kriegsrat',
      summary: 'Du hast [VUL] Glutklauen-Lager besiegt!',
      body: 'Dein Sturmtrupp hat die Barrikade von [VUL] Glutklauen-Lager bei [X:618 Y:542] durchbrochen und reiche Vorräte erbeutet.',
      createdAt: nowMs - 6 * min,
      read: false,
      starred: true,
      outcome: 'victory',
      coordinates: { x: 618, y: 542, label: '[VUL] Glutklauen-Lager' },
      combatDetail: {
        battleType: 'settlement',
        role: 'attacker',
        victory: true,
        coordinates: { x: 618, y: 542, label: '[VUL] Glutklauen-Lager' },
        lootResources: { meat: 245, wood: 210, stone: 165, fur: 120 },
        ruleSummary:
          'Siedlungs-Kampfregel: Angreifer erleidet Verletzte (22) & Verluste (12). Verteidiger erhält zuerst Verletzte fürs Krankenzelt (68/68 Betten) und erst bei vollem Krankenzelt Verluste (19).',
        roundLogs: [
          'Runde 1: Dinoreiter-Phalanx von Torv prallt gegen die Basalt-Barrikade (St. 8, +18 % Schutz) und bricht das Außentor auf.',
          'Runde 2: Steinschleuderer-Salve von Aurelia trifft die Verteidiger auf dem Wall für 4.820 Schaden.',
          'Runde 3: Keulenschwinger von Rexar stürmen den Lagerkern — 68 Verteidiger werden ins Krankenzelt gebracht, 19 fallen nach Überlastung der Lazarettbetten.',
          'Runde 4: Sieg! Plündertrupp sichert +245 Fleisch, +210 Holz, +165 Stein und +120 Fell.',
        ],
        attacker: {
          name: 'Dein Glutstamm',
          allianceTag: 'G&B',
          coordinates: { x: 240, y: 940 },
          power: 34820,
          powerLost: 1680,
          squadTotal: 360,
          fallen: 12,
          injured: 22,
          lightlyInjured: 38,
          survivors: 288,
          heroes: [
            { id: 'torv', name: 'Torv Eisenhorn', role: 'Tank', level: 12, rarity: 'legendary', skills: [4, 3, 3] },
            { id: 'rexar', name: 'Rexar Glutklaue', role: 'Nahkampf', level: 11, rarity: 'epic', skills: [3, 3, 2] },
            { id: 'aurelia', name: 'Aurelia Aschepfeil', role: 'Fernkampf', level: 10, rarity: 'epic', skills: [3, 2, 2] },
          ],
          troops: { clubman: 130, dinorider: 110, slinger: 120, tier: 3 },
          statBonuses: buildUnitStatBonuses({ level: 10, power: 34820, heroCount: 3, seedOffset: 4 }),
        },
        defender: {
          name: 'Glutklauen-Lager',
          allianceTag: 'VUL',
          coordinates: { x: 618, y: 542 },
          power: 28450,
          powerLost: 3190,
          squadTotal: 310,
          fallen: 19,
          injured: 68,
          lightlyInjured: 44,
          survivors: 179,
          infirmaryCapacity: 68,
          barricadeLevel: 8,
          barricadeBonusPct: 18,
          heroes: [
            { id: 'krag', name: 'Krag Felsbrecher', role: 'Tank', level: 9, rarity: 'epic', skills: [2, 2, 2] },
            { id: 'mira', name: 'Mira Feuerzahn', role: 'Nahkampf', level: 8, rarity: 'rare', skills: [2, 2, 1] },
            { id: 'sera', name: 'Sera Sturmauge', role: 'Fernkampf', level: 8, rarity: 'rare', skills: [2, 1, 1] },
          ],
          troops: { clubman: 115, dinorider: 85, slinger: 110, tier: 2 },
          statBonuses: buildUnitStatBonuses({
            level: 8,
            power: 28450,
            barricadeBonusPct: 18,
            heroCount: 3,
            seedOffset: 1,
          }),
        },
      },
      isSample: true,
    },
    {
      id: 'sample_scout_enemy_camp',
      category: 'scout',
      title: 'Spähen erfolgreich',
      sender: 'Späher-Posten',
      summary: 'Du hast die Siedlung von [VUL] Glutklauen-Lager gespäht',
      body: 'Unsere Späher haben das fremde Lager unentdeckt aus dem Aschegrat ausgekundschaftet. Die Barrikade (St. 8) ist intakt, und im Lager liegen ungeschützte Vorräte bereit.',
      createdAt: nowMs - 14 * min,
      read: false,
      outcome: 'info',
      coordinates: { x: 618, y: 542, label: '[VUL] Glutklauen-Lager' },
      scoutDetail: {
        targetName: 'Glutklauen-Lager',
        allianceTag: 'VUL',
        serverTag: '#1',
        coordinates: { x: 618, y: 542, label: '[VUL] Glutklauen-Lager' },
        power: 28450,
        bonfireLevel: 8,
        barricadeLevel: 8,
        barricadeDurability: { current: 5550, max: 5550 },
        plunderable: { meat: 1840, wood: 1620, stone: 1190, fur: 780 },
        totalTroops: 310,
        troops: { clubman: 115, dinorider: 85, slinger: 110, tier: 2 },
        heroes: [
          { id: 'krag', name: 'Krag Felsbrecher', role: 'Tank', level: 9, rarity: 'epic' },
          { id: 'mira', name: 'Mira Feuerzahn', role: 'Nahkampf', level: 8, rarity: 'rare' },
          { id: 'sera', name: 'Sera Sturmauge', role: 'Fernkampf', level: 8, rarity: 'rare' },
        ],
        statBonuses: buildUnitStatBonuses({
          level: 8,
          power: 28450,
          barricadeBonusPct: 18,
          heroCount: 3,
          seedOffset: 1,
        }),
      },
      isSample: true,
    },
    {
      id: 'sample_combat_node_defense',
      category: 'combat',
      combatRole: 'defender',
      title: 'Defensive Sieg',
      sender: 'Kriegsrat',
      summary: 'Du hast deine Sammlungsschwadron bei Basalt-Steinbruch verteidigt!',
      body: 'Ein feindlicher Trupp von [OBS] Schattenkamm griff deinen Sammeltrupp am Basalt-Steinbruch an. Nach der Sammelstellen-Regel entstanden ausschließlich Verletzte und 0 Verluste.',
      createdAt: nowMs - 32 * min,
      read: false,
      outcome: 'victory',
      coordinates: { x: 332, y: 440, label: 'Basalt-Steinbruch (St. 4)' },
      combatDetail: {
        battleType: 'resource_node',
        role: 'defender',
        victory: true,
        coordinates: { x: 332, y: 440, label: 'Basalt-Steinbruch (St. 4)' },
        ruleSummary:
          'Sammelstellen-Regel: Beim Kampf um ein Ressourcenfeld entstehen ausschließlich Verletzte fürs Krankenzelt und KEINE Verluste (0 Gefallene auf beiden Seiten).',
        roundLogs: [
          'Runde 1: [OBS] Schattenkamm greift deinen Sammeltrupp am Basalt-Steinbruch überraschend an.',
          'Runde 2: Deine Dinoreiter und Keulenschwinger bilden einen Schildwall um die Steinader.',
          'Runde 3: Der Angreifer zieht sich mit 34 Verletzten zurück. Deine 14 Verletzten werden direkt im Krankenzelt versorgt (0 Verluste).',
        ],
        attacker: {
          name: 'Schattenkamm',
          allianceTag: 'OBS',
          coordinates: { x: 412, y: 508 },
          power: 14200,
          powerLost: 0,
          squadTotal: 150,
          fallen: 0,
          injured: 34,
          lightlyInjured: 26,
          survivors: 90,
          heroes: [
            { id: 'brak', name: 'Brak Knochenspalter', role: 'Nahkampf', level: 7, rarity: 'rare', skills: [2, 1, 1] },
          ],
          troops: { clubman: 60, dinorider: 35, slinger: 55, tier: 2 },
          statBonuses: buildUnitStatBonuses({ level: 7, power: 14200, heroCount: 1, seedOffset: 2 }),
        },
        defender: {
          name: 'Dein Glutstamm',
          allianceTag: 'G&B',
          coordinates: { x: 332, y: 440 },
          power: 19650,
          powerLost: 0,
          squadTotal: 185,
          fallen: 0,
          injured: 14,
          lightlyInjured: 21,
          survivors: 150,
          heroes: [
            { id: 'torv', name: 'Torv Eisenhorn', role: 'Tank', level: 10, rarity: 'legendary', skills: [3, 3, 2] },
            { id: 'zara', name: 'Zara Funkenflug', role: 'Fernkampf', level: 9, rarity: 'epic', skills: [3, 2, 2] },
          ],
          troops: { clubman: 65, dinorider: 55, slinger: 65, tier: 3 },
          statBonuses: buildUnitStatBonuses({ level: 9, power: 19650, heroCount: 2, seedOffset: 3 }),
        },
      },
      isSample: true,
    },
    {
      id: 'sample_alliance_notice',
      category: 'alliance',
      title: 'Allianz-Kriegsrat: Caldera-Sammelpunkt',
      sender: 'Allianz-Kriegsrat',
      summary: 'Alle Stammesführer bereiten ihre Garnisonen und Barrikaden für den Vulkan-Zyklus vor.',
      body: 'Der Allianz-Kriegsrat ruft alle Mitglieder auf, die neue Barrikade auszubauen und das Krankenzelt frei zu halten. Bei gemeinsamen Rallyes und Siedlungsverteidigungen schützt die Barrikade eure Vorräte und senkt die Ausfallrate der Garnison.',
      createdAt: nowMs - 48 * min,
      read: false,
      outcome: 'info',
      coordinates: { x: 600, y: 600, label: 'Vulkan-Zitadelle' },
      stats: [
        { label: 'Allianz-Ziel', value: 'Vulkan-Zitadelle [X:600 Y:600]', tone: 'warn' },
        { label: 'Empfohlene Barrikade', value: 'Mind. Stufe 5', tone: 'good' },
      ],
      isSample: true,
    },
    {
      id: 'sample_reward_caldera_milestone',
      category: 'reward',
      title: 'Caldera-Erwachen: Vorratslieferung',
      sender: 'Caldera-Chronik',
      summary: 'Belohnungstruhe bereit: +450 Fleisch, +400 Holz, +350 Stein, +200 Fell.',
      body: 'Dein Stamm hat das Signalfeuer sicher durch die jüngste Aschewelle gebracht. Als Anerkennung für eure Ausdauer sendet der Rat der Caldera diese Vorratslieferung an euer Dorf.',
      createdAt: nowMs - 75 * min,
      read: false,
      outcome: 'info',
      rewards: {
        resources: {
          meat: 450,
          wood: 400,
          stone: 350,
          fur: 200,
        },
        items: [{ id: 'shaman_totem', label: 'Schamanen-Totem', quantity: 2 }],
        claimed: false,
      },
      stats: [
        { label: 'Event', value: 'Caldera-Erwachen' },
        { label: 'Rang-Stufe', value: 'Meilenstein III', tone: 'good' },
      ],
      isSample: true,
    },
    {
      id: 'sample_gather_basalt_quarry',
      category: 'gather',
      title: 'Sammelbericht: Basalt-Steinbruch (St. 3)',
      sender: 'Sammeltrupp',
      summary: '110 Stein erfolgreich abgebaut und ins Dorflager gebracht.',
      body: 'Der Sammeltrupp ist wohlbehalten aus dem Basalt-Steinbruch zurückgekehrt. Die komplette Ader wurde ohne feindliche Störung abgebaut.',
      createdAt: nowMs - 140 * min,
      read: true,
      outcome: 'info',
      coordinates: { x: 332, y: 440, label: 'Basalt-Steinbruch' },
      stats: [
        { label: 'Ressource', value: '110 Stein', tone: 'good' },
        { label: 'Sammeldauer', value: '01:20 Min' },
        { label: 'Ausfälle', value: 'Keine' },
      ],
      isSample: true,
    },
  ];
}

let cachedEntries: MailEntry[] | null = null;
const listeners = new Set<() => void>();

function notifyMailboxListeners(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

function sanitizeResources(
  raw?: Partial<Record<ResourceKey, number>>
): Partial<Record<ResourceKey, number>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<ResourceKey, number>> = {};
  let hasAny = false;
  for (const key of ['meat', 'wood', 'stone', 'fur'] as ResourceKey[]) {
    const amt = Math.max(0, Math.floor(Number(raw[key] || 0)));
    if (amt > 0) {
      out[key] = amt;
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

function normalizeMailEntry(raw: MailEntry): MailEntry {
  const category: MailCategory =
    raw.category && MAIL_CATEGORY_META[raw.category] ? raw.category : 'system';
  const meta = MAIL_CATEGORY_META[category];
  const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now();
  const body = String(raw.body || '').trim();
  const summary =
    String(raw.summary || '').trim() ||
    (body.length > 92 ? `${body.slice(0, 89)}…` : body) ||
    meta.label;

  let coordinates: MailCoordinates | undefined;
  if (
    raw.coordinates &&
    Number.isFinite(Number(raw.coordinates.x)) &&
    Number.isFinite(Number(raw.coordinates.y))
  ) {
    coordinates = {
      x: Math.max(0, Math.min(1199, Math.round(Number(raw.coordinates.x)))),
      y: Math.max(0, Math.min(1199, Math.round(Number(raw.coordinates.y)))),
      label: raw.coordinates.label ? String(raw.coordinates.label).trim() : undefined,
    };
  }

  let rewards: MailRewardAttachment | undefined;
  if (raw.rewards && typeof raw.rewards === 'object') {
    const resources = sanitizeResources(raw.rewards.resources);
    const sapphires = Math.max(0, Math.floor(Number(raw.rewards.sapphires || 0)));
    const items = Array.isArray(raw.rewards.items)
      ? raw.rewards.items
          .filter((it) => it && Number(it.quantity) > 0 && String(it.label || '').trim())
          .map((it) => ({
            id: String(it.id || it.label),
            label: String(it.label).trim(),
            quantity: Math.max(1, Math.floor(Number(it.quantity))),
          }))
      : undefined;

    if (resources || sapphires > 0 || (items && items.length > 0)) {
      rewards = {
        resources,
        sapphires: sapphires > 0 ? sapphires : undefined,
        items: items && items.length > 0 ? items : undefined,
        claimed: Boolean(raw.rewards.claimed),
        claimedAt: raw.rewards.claimedAt ? Number(raw.rewards.claimedAt) : undefined,
      };
    }
  }

  return {
    id: String(raw.id || `mail_${createdAt}_${Math.floor(Math.random() * 100000)}`),
    category,
    title: String(raw.title || meta.label).trim(),
    sender: String(raw.sender || meta.defaultSender).trim(),
    summary,
    body,
    createdAt,
    read: Boolean(raw.read),
    starred: Boolean(raw.starred),
    combatRole: raw.combatRole || raw.combatDetail?.role,
    coordinates,
    rewards,
    stats: Array.isArray(raw.stats) ? raw.stats : undefined,
    outcome: raw.outcome,
    scoutDetail: raw.scoutDetail,
    combatDetail: raw.combatDetail,
    isSample: Boolean(raw.isSample),
  };
}

function loadFromStorage(): MailEntry[] {
  if (typeof window === 'undefined') {
    return createSampleMailboxEntries();
  }
  try {
    const raw = window.localStorage.getItem(MAILBOX_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => normalizeMailEntry(item as MailEntry))
          .sort((a, b) => b.createdAt - a.createdAt);
      }
    }
    const alreadySeeded = window.localStorage.getItem(MAILBOX_SEEDED_KEY) === '1';
    if (!alreadySeeded) {
      const samples = createSampleMailboxEntries();
      window.localStorage.setItem(MAILBOX_STORAGE_KEY, JSON.stringify(samples));
      window.localStorage.setItem(MAILBOX_SEEDED_KEY, '1');
      return samples;
    }
    return [];
  } catch {
    return createSampleMailboxEntries();
  }
}

function persistEntries(next: MailEntry[]): MailEntry[] {
  const sorted = [...next].sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_STORED_MAILS);
  cachedEntries = sorted;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MAILBOX_STORAGE_KEY, JSON.stringify(sorted));
      window.localStorage.setItem(MAILBOX_SEEDED_KEY, '1');
    } catch {
      // ignore storage quota failures
    }
  }
  notifyMailboxListeners();
  return sorted;
}

/** Liefert alle aktuell gespeicherten Briefe (neueste zuerst). */
export function getMailboxEntries(): MailEntry[] {
  if (!cachedEntries) {
    cachedEntries = loadFromStorage();
  }
  return cachedEntries;
}

/** Abonniert Änderungen am Postfach für reaktive UI-Updates. */
export function subscribeMailbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Prüft, ob ein Brief uneingesammelte Belohnungen enthält. */
export function hasUnclaimedMailReward(mail: MailEntry | null | undefined): boolean {
  return Boolean(mail?.rewards && !mail.rewards.claimed);
}

/**
 * Filtert Briefe nach Tab:
 * - 'wars' (Kriege): Kampfberichte & Spähberichte
 * - 'alliance' (Allianz): Allianz-Nachrichten & Verstärkungs-/Rallye-Berichte
 * - 'system' (System): Systembriefe & Eventbelohnungen
 * - 'reports' (Berichte): Sammelberichte, Kampfberichte & Spähberichte
 * - 'starred' (Stern): Alle mit Stern markierten Nachrichten
 */
export function filterMailsByTab(entries: MailEntry[], tab: MailFilterTab): MailEntry[] {
  switch (tab) {
    case 'all':
      return entries;
    case 'wars':
      return entries.filter((e) => e.category === 'combat' || e.category === 'scout');
    case 'alliance':
      return entries.filter((e) => e.category === 'alliance');
    case 'system':
    case 'rewards_system':
      return entries.filter((e) => e.category === 'system' || e.category === 'reward');
    case 'reports':
      return entries.filter(
        (e) => e.category === 'gather' || e.category === 'combat' || e.category === 'scout'
      );
    case 'starred':
      return entries.filter((e) => Boolean(e.starred));
    default:
      return entries;
  }
}

/** Zählt ungelesene Briefe (optional gefiltert nach Tab). */
export function countUnreadMails(entries: MailEntry[], tab: MailFilterTab = 'all'): number {
  const list = filterMailsByTab(entries, tab);
  let count = 0;
  for (const item of list) {
    if (!item.read) count += 1;
  }
  return count;
}

/** Zählt Briefe mit offenen, noch nicht eingesammelten Belohnungen. */
export function countUnclaimedRewards(entries: MailEntry[]): number {
  let count = 0;
  for (const item of entries) {
    if (hasUnclaimedMailReward(item)) count += 1;
  }
  return count;
}

/**
 * Fügt einen neuen Brief oder Bericht ins Postfach ein.
 */
export function addMailEntry(input: CreateMailEntryInput): MailEntry {
  const current = getMailboxEntries();
  const createdAt = Number.isFinite(Number(input.createdAt)) ? Number(input.createdAt) : Date.now();
  const entry = normalizeMailEntry({
    id: input.id || `mail_${input.category}_${createdAt}_${Math.floor(Math.random() * 100000)}`,
    category: input.category,
    title: input.title,
    sender: input.sender || MAIL_CATEGORY_META[input.category]?.defaultSender || 'Glut & Basalt',
    summary: input.summary || '',
    body: input.body,
    createdAt,
    read: Boolean(input.read),
    starred: Boolean(input.starred),
    combatRole: input.combatRole || input.combatDetail?.role,
    coordinates: input.coordinates,
    rewards: input.rewards
      ? {
          resources: input.rewards.resources,
          sapphires: input.rewards.sapphires,
          items: input.rewards.items,
          claimed: Boolean(input.rewards.claimed),
          claimedAt: input.rewards.claimedAt,
        }
      : undefined,
    stats: input.stats,
    outcome: input.outcome,
    scoutDetail: input.scoutDetail,
    combatDetail: input.combatDetail,
    isSample: Boolean(input.isSample),
  });

  const withoutDup = current.filter((m) => m.id !== entry.id);
  persistEntries([entry, ...withoutDup]);
  return entry;
}

/** Markiert einen einzelnen Brief als gelesen. */
export function markMailAsRead(mailId: string): MailEntry[] {
  const current = getMailboxEntries();
  let changed = false;
  const next = current.map((m) => {
    if (m.id === mailId && !m.read) {
      changed = true;
      return { ...m, read: true };
    }
    return m;
  });
  return changed ? persistEntries(next) : current;
}

/** Schaltet den Stern-/Favoriten-Status eines Briefes um. */
export function toggleMailStar(mailId: string): MailEntry[] {
  const current = getMailboxEntries();
  let changed = false;
  const next = current.map((m) => {
    if (m.id === mailId) {
      changed = true;
      return { ...m, starred: !m.starred };
    }
    return m;
  });
  return changed ? persistEntries(next) : current;
}

/** Markiert alle Briefe (optional nur im aktiven Filter-Tab) als gelesen. */
export function markAllMailsAsRead(tab: MailFilterTab = 'all'): MailEntry[] {
  const current = getMailboxEntries();
  const inTabIds = new Set(filterMailsByTab(current, tab).map((m) => m.id));
  let changed = false;
  const next = current.map((m) => {
    if ((tab === 'all' || inTabIds.has(m.id)) && !m.read) {
      changed = true;
      return { ...m, read: true };
    }
    return m;
  });
  return changed ? persistEntries(next) : current;
}

/**
 * Sammelt den Belohnungs-Anhang eines Briefes ein und markiert ihn als gelesen & eingesammelt.
 */
export function claimMailReward(mailId: string): ClaimMailRewardResult {
  const current = getMailboxEntries();
  const target = current.find((m) => m.id === mailId);
  if (!target) {
    return {
      ok: false,
      claimedResources: {},
      claimedSapphires: 0,
      claimedItems: [],
      reason: 'Brief nicht gefunden.',
    };
  }
  if (!target.rewards) {
    return {
      ok: false,
      claimedResources: {},
      claimedSapphires: 0,
      claimedItems: [],
      reason: 'Dieser Brief enthält keine Belohnung.',
    };
  }
  if (target.rewards.claimed) {
    return {
      ok: false,
      mail: target,
      claimedResources: {},
      claimedSapphires: 0,
      claimedItems: [],
      reason: 'Belohnung wurde bereits eingesammelt.',
    };
  }

  const now = Date.now();
  const updated: MailEntry = {
    ...target,
    read: true,
    rewards: {
      ...target.rewards,
      claimed: true,
      claimedAt: now,
    },
  };

  persistEntries(current.map((m) => (m.id === mailId ? updated : m)));

  return {
    ok: true,
    mail: updated,
    claimedResources: { ...(target.rewards.resources || {}) },
    claimedSapphires: target.rewards.sapphires || 0,
    claimedItems: target.rewards.items ? [...target.rewards.items] : [],
  };
}

/** Sammelt alle offenen Belohnungen im Postfach gebündelt ein und markiert alle Nachrichten als gelesen. */
export function claimAllMailRewards(markAllReadToo = true): ClaimAllRewardsResult {
  const current = getMailboxEntries();
  const totalResources: Record<ResourceKey, number> = { meat: 0, wood: 0, stone: 0, fur: 0 };
  let totalSapphires = 0;
  const itemMap = new Map<string, MailRewardItem>();
  let claimedCount = 0;
  let readChanged = false;
  const now = Date.now();

  const next = current.map((m) => {
    const nextRead = markAllReadToo ? true : m.read;
    if (nextRead !== m.read) readChanged = true;

    if (!m.rewards || m.rewards.claimed) {
      return nextRead !== m.read ? { ...m, read: nextRead } : m;
    }
    claimedCount += 1;
    if (m.rewards.resources) {
      for (const rk of ['meat', 'wood', 'stone', 'fur'] as ResourceKey[]) {
        totalResources[rk] += Math.max(0, Math.floor(Number(m.rewards.resources[rk] || 0)));
      }
    }
    if (m.rewards.sapphires) {
      totalSapphires += Math.max(0, Math.floor(Number(m.rewards.sapphires)));
    }
    for (const item of m.rewards.items || []) {
      const existing = itemMap.get(item.id);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        itemMap.set(item.id, { ...item });
      }
    }
    return {
      ...m,
      read: true,
      rewards: {
        ...m.rewards,
        claimed: true,
        claimedAt: now,
      },
    };
  });

  if (claimedCount > 0 || readChanged) {
    persistEntries(next);
  }

  return {
    claimedCount,
    totalResources,
    totalSapphires,
    totalItems: Array.from(itemMap.values()),
  };
}

/** Löscht einen einzelnen Brief (schützt optional vor versehentlichem Löschen offener Belohnungen). */
export function deleteMailEntry(
  mailId: string,
  opts: { allowDeleteUnclaimed?: boolean } = {}
): { ok: boolean; entries: MailEntry[]; reason?: string } {
  const current = getMailboxEntries();
  const target = current.find((m) => m.id === mailId);
  if (!target) {
    return { ok: false, entries: current, reason: 'Brief nicht gefunden.' };
  }
  if (!opts.allowDeleteUnclaimed && hasUnclaimedMailReward(target)) {
    return {
      ok: false,
      entries: current,
      reason: 'Bitte sammle zuerst den Belohnungs-Anhang ein.',
    };
  }
  const next = current.filter((m) => m.id !== mailId);
  return { ok: true, entries: persistEntries(next) };
}

/** Löscht alle gelesenen Briefe (standardmäßig werden Briefe mit offenen Belohnungen und Stern-Favoriten geschützt). */
export function deleteReadMails(
  opts: { keepUnclaimedRewards?: boolean; keepStarred?: boolean; tab?: MailFilterTab } = {}
): { removedCount: number; entries: MailEntry[] } {
  const keepUnclaimed = opts.keepUnclaimedRewards !== false;
  const keepStarred = opts.keepStarred !== false;
  const tab = opts.tab || 'all';
  const current = getMailboxEntries();
  const inTabIds = new Set(filterMailsByTab(current, tab).map((m) => m.id));
  let removedCount = 0;

  const next = current.filter((m) => {
    const matchesTab = tab === 'all' || inTabIds.has(m.id);
    if (!matchesTab || !m.read) return true;
    if (keepUnclaimed && hasUnclaimedMailReward(m)) return true;
    if (keepStarred && m.starred && tab !== 'starred') return true;
    removedCount += 1;
    return false;
  });

  if (removedCount === 0) {
    return { removedCount: 0, entries: current };
  }
  return { removedCount, entries: persistEntries(next) };
}

/** Entfernt gezielt alle markierten Beispiel-/Demo-Briefe. */
export function removeSampleMails(): MailEntry[] {
  const current = getMailboxEntries();
  const next = current.filter((m) => !m.isSample);
  if (next.length === current.length) return current;
  return persistEntries(next);
}

/** Formatiert den Zeitstempel exakt im Stil der Referenz-Screenshots: "30. 11. 2026. 16:54:31". */
export function formatFullMailDateTime(ts: number): string {
  const d = new Date(Number.isFinite(ts) ? ts : Date.now());
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}. ${mm}. ${yyyy}. ${hh}:${mi}:${ss}`;
}

/** Formatiert den Zeitstempel eines Briefes kompakt oder vollständig auf Deutsch. */
export function formatMailTimestamp(ts: number): string {
  return formatFullMailDateTime(ts);
}

export interface ScoutReportInput {
  targetName: string;
  allianceTag?: string | null;
  coordinates: MailCoordinates;
  power: number;
  bonfireLevel: number;
  barricadeLevel?: number;
  plunderable?: Partial<Record<ResourceKey, number>>;
  troops?: Partial<MailTroopBreakdown>;
  heroes?: MailHeroSummary[];
  createdAt?: number;
}

/**
 * Erstellt beim Abschluss einer Spähen-Aktion einen vollständigen Spähbericht im Postfach
 * (inkl. Plünderbar-Block, Barrikaden-Haltbarkeit, Schwadron-Übersicht und 12 Stat-Boni-Zeilen).
 */
export function addScoutReportToMailbox(input: ScoutReportInput): MailEntry {
  const createdAt = Number.isFinite(Number(input.createdAt)) ? Number(input.createdAt) : Date.now();
  const lvl = Math.max(1, Math.min(25, Math.round(Number(input.bonfireLevel || 1))));
  const barLvl = Math.max(1, Math.min(25, Math.round(Number(input.barricadeLevel ?? lvl))));
  const pwr = Math.max(150, Math.round(Number(input.power || 250)));
  const coordX = Math.max(0, Math.min(1199, Math.round(Number(input.coordinates?.x ?? 0))));
  const coordY = Math.max(0, Math.min(1199, Math.round(Number(input.coordinates?.y ?? 0))));
  const barMax = 1000 + (barLvl - 1) * 650;
  const barBonusPct = 4 + (barLvl - 1) * 2;

  const estTotalTroops = Math.max(24, Math.round(pwr / 22));
  const clubman = Math.max(
    8,
    Math.round(Number(input.troops?.clubman ?? estTotalTroops * 0.38))
  );
  const dinorider = Math.max(
    6,
    Math.round(Number(input.troops?.dinorider ?? estTotalTroops * 0.28))
  );
  const slinger = Math.max(
    8,
    Math.round(Number(input.troops?.slinger ?? estTotalTroops * 0.34))
  );
  const totalTroops = clubman + dinorider + slinger;
  const tier = Math.max(1, Math.min(5, Math.round(Number(input.troops?.tier ?? Math.ceil(lvl / 5)))));

  const plunderable: Record<ResourceKey, number> = {
    meat: Math.max(0, Math.round(Number(input.plunderable?.meat ?? 260 + lvl * 185))),
    wood: Math.max(0, Math.round(Number(input.plunderable?.wood ?? 240 + lvl * 165))),
    stone: Math.max(0, Math.round(Number(input.plunderable?.stone ?? 180 + lvl * 135))),
    fur: Math.max(0, Math.round(Number(input.plunderable?.fur ?? 120 + lvl * 95))),
  };

  const defaultHeroes: MailHeroSummary[] =
    input.heroes && input.heroes.length > 0
      ? input.heroes
      : [
          {
            id: 'krag',
            name: 'Krag Felsbrecher',
            role: 'Tank',
            level: Math.max(1, Math.min(25, lvl)),
            rarity: lvl >= 12 ? 'legendary' : 'epic',
          },
          {
            id: 'mira',
            name: 'Mira Feuerzahn',
            role: 'Nahkampf',
            level: Math.max(1, Math.min(25, lvl - 1)),
            rarity: 'epic',
          },
          {
            id: 'sera',
            name: 'Sera Sturmauge',
            role: 'Fernkampf',
            level: Math.max(1, Math.min(25, lvl - 1)),
            rarity: 'rare',
          },
        ].slice(0, lvl >= 6 ? 3 : lvl >= 3 ? 2 : 1);

  const statBonuses = buildUnitStatBonuses({
    level: lvl,
    power: pwr,
    barricadeBonusPct: barBonusPct,
    heroCount: defaultHeroes.length,
    seedOffset: (coordX + coordY) % 5,
  });

  const displayTarget = input.allianceTag
    ? `[${input.allianceTag}] ${input.targetName}`
    : input.targetName;

  const scoutDetail: ScoutReportDetail = {
    targetName: input.targetName,
    allianceTag: input.allianceTag || null,
    serverTag: '#1',
    coordinates: { x: coordX, y: coordY, label: displayTarget },
    power: pwr,
    bonfireLevel: lvl,
    barricadeLevel: barLvl,
    barricadeDurability: { current: barMax, max: barMax },
    plunderable,
    totalTroops,
    troops: { clubman, dinorider, slinger, tier },
    heroes: defaultHeroes,
    statBonuses,
  };

  return addMailEntry({
    category: 'scout',
    title: 'Spähen erfolgreich',
    sender: 'Späher-Posten',
    summary: `Du hast die Siedlung von ${displayTarget} gespäht`,
    body: `Aufklärung von ${displayTarget} bei [X:${coordX} Y:${coordY}] abgeschlossen. Signalfeuer St. ${lvl}, Barrikade St. ${barLvl} (${barMax.toLocaleString('de-DE')}/${barMax.toLocaleString('de-DE')} SP), Schwadron insgesamt ${totalTroops.toLocaleString('de-DE')} Einheiten.`,
    createdAt,
    read: false,
    outcome: 'info',
    coordinates: { x: coordX, y: coordY, label: displayTarget },
    scoutDetail,
  });
}

export interface PvpCombatReportInput {
  battleType: 'settlement' | 'resource_node' | 'volcano' | 'rally';
  role: 'attacker' | 'defender';
  victory: boolean;
  attackerName: string;
  attackerAllianceTag?: string | null;
  attackerCoords?: MailCoordinates;
  defenderName: string;
  defenderAllianceTag?: string | null;
  attackerPower?: number;
  defenderPower?: number;
  attackerLevel?: number;
  defenderLevel?: number;
  barricadeLevel?: number;
  barricadeDefenseBonusPct?: number;
  coordinates: MailCoordinates;
  attackerInjured: number;
  attackerFallen: number;
  defenderInjured: number;
  defenderFallen: number;
  defenderInfirmaryCap?: number;
  attackerTroops?: Partial<MailTroopBreakdown>;
  defenderTroops?: Partial<MailTroopBreakdown>;
  attackerHeroes?: MailHeroSummary[];
  defenderHeroes?: MailHeroSummary[];
  lootResources?: Partial<Record<ResourceKey, number>>;
  resultNote?: string;
  createdAt?: number;
}

/**
 * Erstellt nach einem PvP-Angriff (Siedlung, Sammelstelle, Vulkan oder Rally) einen vollständigen
 * Kampfbericht im Postfach (inkl. Schlachtübersicht links/rechts, Heldenvergleich,
 * Truppenkraft-Vergleich und Stat-Boni-Vergleich — OHNE Gouverneur-Ausrüstung & OHNE Experten).
 */
export function addPvpCombatReportToMailbox(report: PvpCombatReportInput): MailEntry {
  const createdAt = Number.isFinite(Number(report.createdAt)) ? Number(report.createdAt) : Date.now();
  const isSettlement = report.battleType === 'settlement';
  const isResourceNode = report.battleType === 'resource_node';
  const isAttacker = report.role === 'attacker';
  const coordX = Math.max(0, Math.min(1199, Math.round(Number(report.coordinates?.x ?? 0))));
  const coordY = Math.max(0, Math.min(1199, Math.round(Number(report.coordinates?.y ?? 0))));
  const targetLabel =
    report.coordinates?.label || (isSettlement ? report.defenderName : 'Sammelstelle');

  const atkPwr = Math.max(50, Math.round(Number(report.attackerPower || 1200)));
  const defPwr = Math.max(50, Math.round(Number(report.defenderPower || 1200)));
  const atkLvl = Math.max(1, Math.min(25, Math.round(Number(report.attackerLevel || 6))));
  const defLvl = Math.max(
    1,
    Math.min(25, Math.round(Number(report.defenderLevel || report.barricadeLevel || 5)))
  );

  // Truppen-Aufschlüsselung Angreifer
  const atkEstTotal = Math.max(
    report.attackerInjured + report.attackerFallen + 6,
    Math.round(atkPwr / 20)
  );
  const atkClub = Math.max(
    0,
    Math.round(Number(report.attackerTroops?.clubman ?? atkEstTotal * 0.38))
  );
  const atkDino = Math.max(
    0,
    Math.round(Number(report.attackerTroops?.dinorider ?? atkEstTotal * 0.28))
  );
  const atkSling = Math.max(
    0,
    Math.round(Number(report.attackerTroops?.slinger ?? atkEstTotal * 0.34))
  );
  const atkSquadTotal = Math.max(
    report.attackerInjured + report.attackerFallen,
    atkClub + atkDino + atkSling
  );
  const atkRemaining = Math.max(
    0,
    atkSquadTotal - report.attackerFallen - report.attackerInjured
  );
  const atkLightlyInjured = Math.min(
    atkRemaining,
    Math.round((report.attackerInjured + report.attackerFallen) * 0.45)
  );
  const atkSurvivors = Math.max(0, atkRemaining - atkLightlyInjured);
  const atkPowerLost = Math.round(report.attackerFallen * 24 + report.attackerInjured * 8);

  // Truppen-Aufschlüsselung Verteidiger
  const defEstTotal = Math.max(
    report.defenderInjured + report.defenderFallen + 6,
    Math.round(defPwr / 20)
  );
  const defClub = Math.max(
    0,
    Math.round(Number(report.defenderTroops?.clubman ?? defEstTotal * 0.38))
  );
  const defDino = Math.max(
    0,
    Math.round(Number(report.defenderTroops?.dinorider ?? defEstTotal * 0.28))
  );
  const defSling = Math.max(
    0,
    Math.round(Number(report.defenderTroops?.slinger ?? defEstTotal * 0.34))
  );
  const defSquadTotal = Math.max(
    report.defenderInjured + report.defenderFallen,
    defClub + defDino + defSling
  );
  const defRemaining = Math.max(
    0,
    defSquadTotal - report.defenderFallen - report.defenderInjured
  );
  const defLightlyInjured = Math.min(
    defRemaining,
    Math.round((report.defenderInjured + report.defenderFallen) * 0.45)
  );
  const defSurvivors = Math.max(0, defRemaining - defLightlyInjured);
  const defPowerLost = Math.round(report.defenderFallen * 24 + report.defenderInjured * 8);

  const atkHeroes: MailHeroSummary[] =
    report.attackerHeroes && report.attackerHeroes.length > 0
      ? report.attackerHeroes
      : [
          {
            id: 'torv',
            name: 'Torv Eisenhorn',
            role: 'Tank',
            level: atkLvl,
            rarity: 'legendary',
            skills: [3, 3, 2],
          },
          {
            id: 'rexar',
            name: 'Rexar Glutklaue',
            role: 'Nahkampf',
            level: Math.max(1, atkLvl - 1),
            rarity: 'epic',
            skills: [3, 2, 2],
          },
          {
            id: 'aurelia',
            name: 'Aurelia Aschepfeil',
            role: 'Fernkampf',
            level: Math.max(1, atkLvl - 1),
            rarity: 'epic',
            skills: [2, 2, 2],
          },
        ];

  const defHeroes: MailHeroSummary[] =
    report.defenderHeroes && report.defenderHeroes.length > 0
      ? report.defenderHeroes
      : [
          {
            id: 'krag',
            name: 'Krag Felsbrecher',
            role: 'Tank',
            level: defLvl,
            rarity: 'epic',
            skills: [2, 2, 2],
          },
          {
            id: 'mira',
            name: 'Mira Feuerzahn',
            role: 'Nahkampf',
            level: Math.max(1, defLvl - 1),
            rarity: 'rare',
            skills: [2, 2, 1],
          },
        ];

  const atkStatBonuses = buildUnitStatBonuses({
    level: atkLvl,
    power: atkPwr,
    heroCount: atkHeroes.length,
    seedOffset: 3,
  });
  const defStatBonuses = buildUnitStatBonuses({
    level: defLvl,
    power: defPwr,
    barricadeBonusPct: report.barricadeDefenseBonusPct || 0,
    heroCount: defHeroes.length,
    seedOffset: 1,
  });

  // Titel & Kurztext wie in den Referenz-Screenshots ("Angreifer Sieg", "Angreifer Niederlage", "Defensive Sieg", "Defensive Niederlage")
  const title = isAttacker
    ? report.victory
      ? 'Angreifer Sieg'
      : 'Angreifer Niederlage'
    : report.victory
    ? 'Defensive Sieg'
    : 'Defensive Niederlage';

  const opponentName = isAttacker ? report.defenderName : report.attackerName;
  const summary = isAttacker
    ? report.victory
      ? `Du hast ${opponentName} besiegt!`
      : `Du wurdest von ${opponentName} besiegt!`
    : report.victory
    ? `Du hast den Angriff von ${opponentName} abgewehrt!`
    : `${opponentName} hat deine Schwadron bei ${targetLabel} besiegt!`;

  const ruleSummary = isResourceNode
    ? `Sammelstellen-Regel: Beim Kampf um „${targetLabel}“ entstehen ausschließlich Verletzte (Angreifer: ${report.attackerInjured}, Verteidiger: ${report.defenderInjured}) und KEINE Verluste (0 Gefallene).`
    : `Siedlungs-Kampfregel: Angreifer (${report.attackerName}) erhält Verletzte (${report.attackerInjured}) & Verluste (${report.attackerFallen}). Verteidiger (${report.defenderName}) erhält zuerst Verletzte fürs Krankenzelt (${report.defenderInjured}${
        report.defenderInfirmaryCap ? `/${report.defenderInfirmaryCap}` : ''
      }) und nur bei vollem Krankenzelt Verluste (${report.defenderFallen}).`;

  const lootParts: string[] = [];
  if (report.lootResources) {
    for (const rk of ['meat', 'wood', 'stone', 'fur'] as ResourceKey[]) {
      const val = Math.max(0, Math.floor(Number(report.lootResources[rk] || 0)));
      if (val > 0) {
        lootParts.push(`+${val.toLocaleString('de-DE')} ${RESOURCE_MAIL_LABELS[rk]}`);
      }
    }
  }
  const lootText =
    lootParts.length > 0
      ? lootParts.join(', ')
      : report.resultNote || (report.victory ? 'Ziel gesichert' : 'Keine Beute');

  const roundLogs: string[] = [
    `Aufmarsch bei [X:${coordX} Y:${coordY}] (${targetLabel}): ${report.attackerName} (${atkPwr.toLocaleString('de-DE')} KK) trifft auf ${report.defenderName} (${defPwr.toLocaleString('de-DE')} KK).`,
    isSettlement && (report.barricadeLevel || 0) > 0
      ? `Siedlungs-Barrikade St. ${report.barricadeLevel} gewährt dem Verteidiger +${report.barricadeDefenseBonusPct || 0} % Verteidigungsbonus und Plünderungsschutz.`
      : `Gefecht im offenen Gelände um „${targetLabel}“.`,
    ruleSummary,
    `Kampfausgang: ${title} · Ergebnis/Beute: ${lootText}.`,
  ];

  const combatDetail: CombatReportDetail = {
    battleType: report.battleType,
    role: report.role,
    victory: report.victory,
    coordinates: { x: coordX, y: coordY, label: targetLabel },
    lootResources: report.lootResources,
    ruleSummary,
    roundLogs,
    attacker: {
      name: report.attackerName,
      allianceTag: report.attackerAllianceTag || null,
      coordinates: report.attackerCoords || { x: 240, y: 940 },
      power: atkPwr,
      powerLost: atkPowerLost,
      squadTotal: atkSquadTotal,
      fallen: report.attackerFallen,
      injured: report.attackerInjured,
      lightlyInjured: atkLightlyInjured,
      survivors: atkSurvivors,
      heroes: atkHeroes,
      troops: {
        clubman: atkClub,
        dinorider: atkDino,
        slinger: atkSling,
        tier: Math.max(1, Math.min(5, Number(report.attackerTroops?.tier || Math.ceil(atkLvl / 5)))),
      },
      statBonuses: atkStatBonuses,
    },
    defender: {
      name: report.defenderName,
      allianceTag: report.defenderAllianceTag || null,
      coordinates: { x: coordX, y: coordY },
      power: defPwr,
      powerLost: defPowerLost,
      squadTotal: defSquadTotal,
      fallen: report.defenderFallen,
      injured: report.defenderInjured,
      lightlyInjured: defLightlyInjured,
      survivors: defSurvivors,
      infirmaryCapacity: report.defenderInfirmaryCap,
      barricadeLevel: report.barricadeLevel,
      barricadeBonusPct: report.barricadeDefenseBonusPct,
      heroes: defHeroes,
      troops: {
        clubman: defClub,
        dinorider: defDino,
        slinger: defSling,
        tier: Math.max(1, Math.min(5, Number(report.defenderTroops?.tier || Math.ceil(defLvl / 5)))),
      },
      statBonuses: defStatBonuses,
    },
  };

  return addMailEntry({
    category: 'combat',
    combatRole: report.role,
    title,
    sender: 'Kriegsrat',
    summary,
    body: `${summary}\n\n${ruleSummary}\n\nErgebnis / Beute: ${lootText}.`,
    createdAt,
    read: false,
    outcome: report.victory ? 'victory' : 'defeat',
    coordinates: { x: coordX, y: coordY, label: targetLabel },
    combatDetail,
  });
}

/**
 * Strukturierte Berichtsdaten zum Teilen von Späh- und Kampfberichten im Welt- oder Allianz-Chat
 * (OHNE Gouverneur-Ausrüstung und OHNE Experten).
 */
export interface SharedReportPayload {
  reportId: string;
  reportType: 'scout' | 'combat';
  title: string;
  summary: string;
  body: string;
  sender: string;
  createdAt: number;
  sharedBy?: string;
  combatRole?: 'attacker' | 'defender';
  outcome?: 'victory' | 'defeat' | 'info';
  coordinates?: MailCoordinates;
  scoutDetail?: ScoutReportDetail;
  combatDetail?: CombatReportDetail;
}

const SHARED_REPORTS_STORAGE_KEY = 'glut_basalt_shared_reports_v1';
const MAX_SHARED_REPORTS = 80;
const sharedReportMemoryCache = new Map<string, SharedReportPayload>();
const openSharedReportListeners = new Set<(payload: SharedReportPayload) => void>();

function loadSharedReportRegistry(): Record<string, SharedReportPayload> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SHARED_REPORTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, SharedReportPayload>;
    }
    return {};
  } catch {
    return {};
  }
}

/**
 * Speichert einen geteilten Bericht im lokalen Register, damit er jederzeit aus Chat-Nachrichten
 * mit allen Details geöffnet werden kann — auch wenn er im eigenen Postfach gelöscht wurde
 * oder von einem anderen Spieler stammt.
 */
export function registerSharedReport(payload: SharedReportPayload): void {
  if (!payload || !payload.reportId) return;
  sharedReportMemoryCache.set(payload.reportId, payload);
  if (typeof window === 'undefined') return;
  try {
    const current = loadSharedReportRegistry();
    current[payload.reportId] = payload;
    const keys = Object.keys(current);
    if (keys.length > MAX_SHARED_REPORTS) {
      const sortedKeys = keys.sort(
        (a, b) => (current[b]?.createdAt || 0) - (current[a]?.createdAt || 0)
      );
      const trimmed: Record<string, SharedReportPayload> = {};
      for (const k of sortedKeys.slice(0, MAX_SHARED_REPORTS)) {
        trimmed[k] = current[k];
      }
      window.localStorage.setItem(SHARED_REPORTS_STORAGE_KEY, JSON.stringify(trimmed));
    } else {
      window.localStorage.setItem(SHARED_REPORTS_STORAGE_KEY, JSON.stringify(current));
    }
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Erzeugt aus einem Postfach-Eintrag (Späh- oder Kampfbericht) das vollständige
 * SharedReportPayload-Objekt zum Anhängen an eine Chat-Nachricht.
 */
export function buildSharedReportPayload(
  mail: MailEntry,
  sharedBy?: string
): SharedReportPayload | null {
  if (!mail) return null;
  if (!mail.scoutDetail && !mail.combatDetail) return null;
  const reportType: 'scout' | 'combat' = mail.scoutDetail ? 'scout' : 'combat';
  const payload: SharedReportPayload = {
    reportId: mail.id,
    reportType,
    title: mail.title,
    summary: mail.summary,
    body: mail.body,
    sender: mail.sender,
    createdAt: mail.createdAt,
    sharedBy,
    combatRole: mail.combatRole || mail.combatDetail?.role,
    outcome: mail.outcome,
    coordinates: mail.coordinates || mail.scoutDetail?.coordinates || mail.combatDetail?.coordinates,
    scoutDetail: mail.scoutDetail,
    combatDetail: mail.combatDetail,
  };
  registerSharedReport(payload);
  return payload;
}

/**
 * Sucht einen geteilten Bericht anhand seiner ID im Speicher, in localStorage oder im eigenen Postfach.
 */
export function getSharedReportById(reportId: string): SharedReportPayload | null {
  if (!reportId) return null;
  const fromMem = sharedReportMemoryCache.get(reportId);
  if (fromMem) return fromMem;

  const registry = loadSharedReportRegistry();
  if (registry[reportId]) {
    sharedReportMemoryCache.set(reportId, registry[reportId]);
    return registry[reportId];
  }

  const fromMailbox = getMailboxEntries().find((m) => m.id === reportId);
  if (fromMailbox && (fromMailbox.scoutDetail || fromMailbox.combatDetail)) {
    return buildSharedReportPayload(fromMailbox);
  }
  return null;
}

/**
 * Wandelt ein SharedReportPayload in ein vollwertiges MailEntry-Objekt um,
 * damit exakt dieselben Detailansicht-Komponenten (MailboxScoutReportView / MailboxCombatReportView)
 * für Postfach und Chat verwendet werden können.
 */
export function sharedReportToMailEntry(payload: SharedReportPayload): MailEntry {
  const existing = getMailboxEntries().find((m) => m.id === payload.reportId);
  if (existing && (existing.scoutDetail || existing.combatDetail)) {
    return existing;
  }
  return normalizeMailEntry({
    id: payload.reportId || `shared_${payload.reportType}_${payload.createdAt || Date.now()}`,
    category: payload.reportType === 'scout' ? 'scout' : 'combat',
    title: payload.title || (payload.reportType === 'scout' ? 'Spähhen erfolgreich' : 'Kampfbericht'),
    sender: payload.sender || (payload.reportType === 'scout' ? 'Späher-Posten' : 'Kriegsrat'),
    summary: payload.summary || '',
    body: payload.body || payload.summary || '',
    createdAt: payload.createdAt || Date.now(),
    read: true,
    starred: false,
    combatRole: payload.combatRole || payload.combatDetail?.role,
    outcome: payload.outcome,
    coordinates:
      payload.coordinates ||
      payload.scoutDetail?.coordinates ||
      payload.combatDetail?.coordinates,
    scoutDetail: payload.scoutDetail,
    combatDetail: payload.combatDetail,
  });
}

/**
 * Öffnet einen geteilten Späh- oder Kampfbericht aus dem Chat direkt in der Postfach-Detailansicht.
 */
export function openSharedReportInModal(payload: SharedReportPayload): void {
  if (!payload) return;
  registerSharedReport(payload);
  for (const listener of openSharedReportListeners) {
    try {
      listener(payload);
    } catch {
      // ignore listener errors
    }
  }
}

/**
 * Abonniert Klicks auf geteilte Berichtskarten im Welt- oder Allianz-Chat.
 */
export function subscribeOpenSharedReport(
  listener: (payload: SharedReportPayload) => void
): () => void {
  openSharedReportListeners.add(listener);
  return () => {
    openSharedReportListeners.delete(listener);
  };
}

const SHARED_REPORT_TOKEN_REGEX = /^\[BERICHT:(scout|combat):([a-zA-Z0-9_.-]+)\]\s*/i;

/**
 * Entfernt das interne [BERICHT:...]-Präfix aus einem Nachrichtentext für die kompakte Vorschau.
 */
export function stripSharedReportToken(text: string): string {
  if (!text) return '';
  return text.replace(SHARED_REPORT_TOKEN_REGEX, '').trim();
}

/**
 * Formatiert einen Späh- oder Kampfbericht als kompakte Nachricht zum Teilen im Welt- oder Allianz-Chat.
 */
export function formatMailShareText(mail: MailEntry): string {
  const coords = mail.coordinates
    ? `[X:${mail.coordinates.x} Y:${mail.coordinates.y}]`
    : '[X:600 Y:600]';
  if (mail.scoutDetail) {
    const s = mail.scoutDetail;
    const tag = s.allianceTag ? `[${s.allianceTag}] ` : '';
    return `[BERICHT:scout:${mail.id}] 🔭 Spähbericht ${coords} ${tag}${s.targetName} · KK ${s.power.toLocaleString('de-DE')} · Barrikade St.${s.barricadeLevel} · Schwadron ${s.totalTroops.toLocaleString('de-DE')}`;
  }
  if (mail.combatDetail) {
    const c = mail.combatDetail;
    const resLabel = c.victory ? 'SIEG' : 'NIEDERLAGE';
    return `[BERICHT:combat:${mail.id}] ⚔️ ${mail.title} (${resLabel}) ${coords} ${c.attacker.name} vs. ${c.defender.name} · Verluste: ${c.attacker.fallen}/${c.defender.fallen} · Verletzt: ${c.attacker.injured}/${c.defender.injured}`;
  }
  return `📜 ${mail.title} ${coords} — ${mail.summary}`;
}

/**
 * Extrahiert einen geteilten Späh- oder Kampfbericht aus einer Chat-Nachricht:
 * 1. Nutzt direkt `msg.sharedReport`, falls am Nachrichten-Objekt vorhanden.
 * 2. Sucht anhand eines `[BERICHT:type:id]`-Tokens im lokalen Register / Postfach.
 * 3. Rekonstruiert bei reinen Text-Nachrichten (z. B. über Firestore) ein vollständiges
 *    SharedReportPayload-Objekt, damit der Klick im Chat immer fehlerfrei dieselbe Detailansicht öffnet.
 */
export function extractSharedReportFromChatMessage(msg: {
  messageId?: string;
  text?: string;
  sharedReport?: SharedReportPayload | null;
  createdAt?: number;
  tribeName?: string;
}): SharedReportPayload | null {
  if (!msg) return null;
  if (msg.sharedReport && (msg.sharedReport.scoutDetail || msg.sharedReport.combatDetail)) {
    registerSharedReport(msg.sharedReport);
    return msg.sharedReport;
  }

  const rawText = String(msg.text || '').trim();
  if (!rawText) return null;

  const tokenMatch = SHARED_REPORT_TOKEN_REGEX.exec(rawText);
  const cleanText = stripSharedReportToken(rawText);

  if (tokenMatch) {
    const reportId = tokenMatch[2];
    const cached = getSharedReportById(reportId);
    if (cached) return cached;
  }

  const isScoutText =
    (tokenMatch && tokenMatch[1].toLowerCase() === 'scout') ||
    cleanText.startsWith('🔭 Spähbericht');
  const isCombatText =
    (tokenMatch && tokenMatch[1].toLowerCase() === 'combat') ||
    (cleanText.startsWith('⚔️') && cleanText.includes(' vs. '));

  if (!isScoutText && !isCombatText) return null;

  const coordMatch = /\[X:(\d{1,4})\s+Y:(\d{1,4})\]/.exec(cleanText);
  const coordX = coordMatch ? Math.max(0, Math.min(1199, parseInt(coordMatch[1], 10))) : 600;
  const coordY = coordMatch ? Math.max(0, Math.min(1199, parseInt(coordMatch[2], 10))) : 600;
  const createdAt = Number.isFinite(Number(msg.createdAt)) ? Number(msg.createdAt) : Date.now();
  const fallbackId =
    (tokenMatch && tokenMatch[2]) ||
    `chat_shared_${msg.messageId || createdAt}`;

  if (isScoutText) {
    const pwrMatch = /KK\s+([\d.]+)/.exec(cleanText);
    const barMatch = /Barrikade\s+St\.(\d+)/.exec(cleanText);
    const nameMatch = /\]\s+([^·]+?)\s*·\s*KK/.exec(cleanText);
    const targetFull = nameMatch ? nameMatch[1].trim() : 'Fremdstamm';
    const tagMatch = /^\[([A-Z0-9]{2,5})\]\s*(.+)$/.exec(targetFull);
    const allianceTag = tagMatch ? tagMatch[1] : null;
    const targetName = tagMatch ? tagMatch[2].trim() : targetFull;
    const pwr = pwrMatch ? Math.max(150, parseInt(pwrMatch[1].replace(/\./g, ''), 10) || 1800) : 1800;
    const barLvl = barMatch ? Math.max(1, Math.min(25, parseInt(barMatch[1], 10) || 5)) : 5;
    const barMax = 1000 + (barLvl - 1) * 650;
    const estTroops = Math.max(24, Math.round(pwr / 22));
    const clubman = Math.round(estTroops * 0.38);
    const dinorider = Math.round(estTroops * 0.28);
    const slinger = Math.max(8, estTroops - clubman - dinorider);
    const tier = Math.max(1, Math.min(5, Math.ceil(barLvl / 5)));
    const heroes: MailHeroSummary[] = [
      { id: 'krag', name: 'Krag Felsbrecher', role: 'Tank', level: barLvl, rarity: 'epic' },
      { id: 'mira', name: 'Mira Feuerzahn', role: 'Nahkampf', level: Math.max(1, barLvl - 1), rarity: 'rare' },
    ];
    const scoutDetail: ScoutReportDetail = {
      targetName,
      allianceTag,
      serverTag: '#1',
      coordinates: { x: coordX, y: coordY, label: targetFull },
      power: pwr,
      bonfireLevel: barLvl,
      barricadeLevel: barLvl,
      barricadeDurability: { current: barMax, max: barMax },
      plunderable: {
        meat: 260 + barLvl * 185,
        wood: 240 + barLvl * 165,
        stone: 180 + barLvl * 135,
        fur: 120 + barLvl * 95,
      },
      totalTroops: clubman + dinorider + slinger,
      troops: { clubman, dinorider, slinger, tier },
      heroes,
      statBonuses: buildUnitStatBonuses({
        level: barLvl,
        power: pwr,
        barricadeBonusPct: 4 + (barLvl - 1) * 2,
        heroCount: heroes.length,
        seedOffset: (coordX + coordY) % 5,
      }),
    };
    const reconstructed: SharedReportPayload = {
      reportId: fallbackId,
      reportType: 'scout',
      title: 'Spähen erfolgreich',
      summary: `Spähbericht über ${targetFull}`,
      body: cleanText,
      sender: 'Späher-Posten',
      createdAt,
      sharedBy: msg.tribeName,
      outcome: 'info',
      coordinates: { x: coordX, y: coordY, label: targetFull },
      scoutDetail,
    };
    registerSharedReport(reconstructed);
    return reconstructed;
  }

  // Rekonstruiere Kampfbericht aus Text, falls keine vollständige Struktur vorlag
  const victory = cleanText.includes('(SIEG)') || cleanText.includes('Sieg');
  const vsMatch = /\]\s+(.+?)\s+vs\.\s+([^·]+?)(?:\s*·|$)/.exec(cleanText);
  const attackerName = vsMatch ? vsMatch[1].trim() : msg.tribeName || 'Angreifer';
  const defenderName = vsMatch ? vsMatch[2].trim() : 'Verteidiger';
  const fallenMatch = /Verluste:\s*(\d+)\/(\d+)/.exec(cleanText);
  const injuredMatch = /Verletzt:\s*(\d+)\/(\d+)/.exec(cleanText);
  const atkFallen = fallenMatch ? parseInt(fallenMatch[1], 10) || 0 : 0;
  const defFallen = fallenMatch ? parseInt(fallenMatch[2], 10) || 0 : 0;
  const atkInjured = injuredMatch ? parseInt(injuredMatch[1], 10) || 6 : 6;
  const defInjured = injuredMatch ? parseInt(injuredMatch[2], 10) || 8 : 8;
  const atkSquad = Math.max(60, (atkFallen + atkInjured) * 4);
  const defSquad = Math.max(60, (defFallen + defInjured) * 4);
  const atkPwr = atkSquad * 22;
  const defPwr = defSquad * 22;
  const isDefenderRole = cleanText.includes('Defensive');
  const title = isDefenderRole
    ? victory
      ? 'Defensive Sieg'
      : 'Defensive Niederlage'
    : victory
      ? 'Angreifer Sieg'
      : 'Angreifer Niederlage';

  const atkHeroes: MailHeroSummary[] = [
    { id: 'torv', name: 'Torv Eisenhorn', role: 'Tank', level: 8, rarity: 'legendary', skills: [3, 3, 2] },
    { id: 'rexar', name: 'Rexar Glutklaue', role: 'Nahkampf', level: 7, rarity: 'epic', skills: [3, 2, 2] },
  ];
  const defHeroes: MailHeroSummary[] = [
    { id: 'krag', name: 'Krag Felsbrecher', role: 'Tank', level: 7, rarity: 'epic', skills: [2, 2, 2] },
    { id: 'mira', name: 'Mira Feuerzahn', role: 'Nahkampf', level: 6, rarity: 'rare', skills: [2, 2, 1] },
  ];

  const combatDetail: CombatReportDetail = {
    battleType: 'settlement',
    role: isDefenderRole ? 'defender' : 'attacker',
    victory,
    coordinates: { x: coordX, y: coordY, label: defenderName },
    ruleSummary: `Geteilter Kampfbericht aus dem Chat (${attackerName} gegen ${defenderName}).`,
    roundLogs: [cleanText],
    attacker: {
      name: attackerName,
      coordinates: { x: Math.max(0, coordX - 6), y: Math.max(0, coordY - 6) },
      power: atkPwr,
      powerLost: atkFallen * 24 + atkInjured * 8,
      squadTotal: atkSquad,
      fallen: atkFallen,
      injured: atkInjured,
      lightlyInjured: Math.round((atkFallen + atkInjured) * 0.35),
      survivors: Math.max(0, atkSquad - atkFallen - atkInjured),
      heroes: atkHeroes,
      troops: {
        clubman: Math.round(atkSquad * 0.38),
        dinorider: Math.round(atkSquad * 0.28),
        slinger: Math.max(8, atkSquad - Math.round(atkSquad * 0.38) - Math.round(atkSquad * 0.28)),
        tier: 2,
      },
      statBonuses: buildUnitStatBonuses({ level: 7, power: atkPwr, heroCount: 2, seedOffset: 2 }),
    },
    defender: {
      name: defenderName,
      coordinates: { x: coordX, y: coordY },
      power: defPwr,
      powerLost: defFallen * 24 + defInjured * 8,
      squadTotal: defSquad,
      fallen: defFallen,
      injured: defInjured,
      lightlyInjured: Math.round((defFallen + defInjured) * 0.35),
      survivors: Math.max(0, defSquad - defFallen - defInjured),
      heroes: defHeroes,
      troops: {
        clubman: Math.round(defSquad * 0.38),
        dinorider: Math.round(defSquad * 0.28),
        slinger: Math.max(8, defSquad - Math.round(defSquad * 0.38) - Math.round(defSquad * 0.28)),
        tier: 2,
      },
      statBonuses: buildUnitStatBonuses({ level: 7, power: defPwr, heroCount: 2, seedOffset: 1 }),
    },
  };

  const reconstructed: SharedReportPayload = {
    reportId: fallbackId,
    reportType: 'combat',
    title,
    summary: `${attackerName} vs. ${defenderName}`,
    body: cleanText,
    sender: 'Kriegsrat',
    createdAt,
    sharedBy: msg.tribeName,
    combatRole: combatDetail.role,
    outcome: victory ? 'victory' : 'defeat',
    coordinates: { x: coordX, y: coordY, label: defenderName },
    combatDetail,
  };
  registerSharedReport(reconstructed);
  return reconstructed;
}

