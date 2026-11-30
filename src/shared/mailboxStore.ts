/**
 * Modulares Postfach-Datenmodell & Helfer ("Briefe & Berichte") für "Glut & Basalt".
 *
 * Einheitliches Format für Kampfberichte, Sammelberichte, Spähberichte,
 * Eventbelohnungen und Systembriefe — komplett entkoppelt von Spiel- und Serverregeln,
 * sodass zukünftige Systeme (Spähen, Angriffe/Rallyes, Sammeln, Events) direkt über
 * `addMailEntry(...)` Briefe zustellen können.
 */

import type { ResourceKey } from './apiTypes';

export type MailCategory = 'combat' | 'gather' | 'scout' | 'reward' | 'system';

export type MailFilterTab = 'all' | 'reports' | 'rewards_system';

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

export interface MailEntry {
  id: string;
  category: MailCategory;
  title: string;
  sender: string;
  summary: string;
  body: string;
  createdAt: number;
  read: boolean;
  coordinates?: MailCoordinates;
  rewards?: MailRewardAttachment;
  stats?: MailReportStat[];
  outcome?: 'victory' | 'defeat' | 'info';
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
  coordinates?: MailCoordinates;
  rewards?: Omit<MailRewardAttachment, 'claimed' | 'claimedAt'> & {
    claimed?: boolean;
    claimedAt?: number;
  };
  stats?: MailReportStat[];
  outcome?: 'victory' | 'defeat' | 'info';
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
  gather: {
    label: 'Sammelbericht',
    group: 'reports',
    defaultSender: 'Sammeltrupp',
    accent: '#f59e0b',
  },
  scout: {
    label: 'Spähbericht',
    group: 'reports',
    defaultSender: 'Späher-Posten',
    accent: '#38bdf8',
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

const MAILBOX_STORAGE_KEY = 'glut_basalt_mailbox_v1';
const MAILBOX_SEEDED_KEY = 'glut_basalt_mailbox_seeded_v1';
const MAX_STORED_MAILS = 100;

/**
 * Austauschbare Beispiel-Briefe zum Testen des Postfachs.
 * Können über `removeSampleMails()` entfernt oder jederzeit durch echte Spiel-Events ersetzt werden.
 */
export function createSampleMailboxEntries(nowMs = Date.now()): MailEntry[] {
  const min = 60 * 1000;
  return [
    {
      id: 'sample_reward_caldera_milestone',
      category: 'reward',
      title: 'Caldera-Erwachen: Meilenstein erreicht',
      sender: 'Caldera-Chronik',
      summary: 'Belohnungstruhe bereit: +450 Fleisch, +400 Holz, +350 Stein, +200 Fell.',
      body: 'Dein Stamm hat das Signalfeuer sicher durch die jüngste Aschewelle gebracht. Als Anerkennung für eure Ausdauer sendet der Rat der Caldera diese Vorratslieferung an euer Dorf.',
      createdAt: nowMs - 8 * min,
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
      id: 'sample_scout_enemy_camp',
      category: 'scout',
      title: 'Spähbericht: [VUL] Glutklauen-Lager',
      sender: 'Späher-Posten',
      summary: 'Aufklärung erfolgreich · Signalfeuer St. 8 · Geschätzte Kraft 28.450.',
      body: 'Unsere Späher haben das fremde Lager unentdeckt aus dem Aschegrat ausgekundschaftet. Die Palisaden werden derzeit verstärkt, jedoch sind Teile der Dinoreiter auf einem Sammelzug gebunden.',
      createdAt: nowMs - 24 * min,
      read: false,
      outcome: 'info',
      coordinates: { x: 618, y: 542, label: '[VUL] Glutklauen-Lager' },
      stats: [
        { label: 'Signalfeuer', value: 'Stufe 8' },
        { label: 'Geschätzte Kraft', value: '28.450', tone: 'warn' },
        { label: 'Garnison (ca.)', value: '420 Krieger' },
        { label: 'Geschätzte Beute', value: 'Reichlich Stein & Holz', tone: 'good' },
      ],
      isSample: true,
    },
    {
      id: 'sample_combat_spinosaurus',
      category: 'combat',
      title: 'Sieg gegen Lavastrom-Spinosaurus (St. 18)',
      sender: 'Kriegsrat',
      summary: 'Sieg · 284 Überlebende · 18 Verwundete im Krankenzelt · 4 Gefallene.',
      body: 'Dein Trupp hat den Lavastrom-Spinosaurus am Rand des Nordkraters gestellt und bezwungen. Die Dinoreiter hielten die Frontlinie standhaft, während die Steinschleuderer den entscheidenden Treffer landeten.',
      createdAt: nowMs - 55 * min,
      read: false,
      outcome: 'victory',
      coordinates: { x: 751, y: 197, label: 'Nord-Caldera-Fluss' },
      stats: [
        { label: 'Kampfausgang', value: 'Sieg', tone: 'good' },
        { label: 'Kraftverhältnis', value: '1,32× Überlegenheit', tone: 'good' },
        { label: 'Überlebende Truppen', value: '284 Einheiten' },
        { label: 'Krankenzelt (Verwundet)', value: '18 Einheiten', tone: 'warn' },
        { label: 'Friedhof (Gefallen)', value: '4 Einheiten', tone: 'bad' },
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
        { label: 'Verluste', value: 'Keine' },
      ],
      isSample: true,
    },
    {
      id: 'sample_system_welcome',
      category: 'system',
      title: 'Postfach „Briefe & Berichte“ eingerichtet',
      sender: 'Glut & Basalt',
      summary: 'Hier findest du künftig alle Kampf-, Späh- und Sammelberichte sowie Belohnungen.',
      body: 'Alle zukünftigen Berichte aus Weltkarten-Kämpfen, Rallyes, Spähaktionen, Sammelzügen und Server-Events laufen geordnet hier ein. Anhänge mit Ressourcen kannst du direkt einsammeln, und hinterlegte Koordinaten führen dich per Klick unmittelbar auf die Weltkarte.',
      createdAt: nowMs - 260 * min,
      read: true,
      outcome: 'info',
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
    coordinates,
    rewards,
    stats: Array.isArray(raw.stats) ? raw.stats : undefined,
    outcome: raw.outcome,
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

/** Filtert Briefe nach Tab ("Alle", "Berichte", "Belohnungen & System"). */
export function filterMailsByTab(entries: MailEntry[], tab: MailFilterTab): MailEntry[] {
  if (tab === 'all') return entries;
  return entries.filter((entry) => {
    const meta = MAIL_CATEGORY_META[entry.category] || MAIL_CATEGORY_META.system;
    return meta.group === tab;
  });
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
 * Ideal als einheitlicher Einstiegspunkt für Kampf-, Späh-, Sammel-, Rallye- und Event-Systeme.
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

/** Markiert alle Briefe (optional nur im aktiven Filter-Tab) als gelesen. */
export function markAllMailsAsRead(tab: MailFilterTab = 'all'): MailEntry[] {
  const current = getMailboxEntries();
  let changed = false;
  const next = current.map((m) => {
    const matchesTab = tab === 'all' || MAIL_CATEGORY_META[m.category]?.group === tab;
    if (matchesTab && !m.read) {
      changed = true;
      return { ...m, read: true };
    }
    return m;
  });
  return changed ? persistEntries(next) : current;
}

/**
 * Sammelt den Belohnungs-Anhang eines Briefes ein und markiert ihn als gelesen & eingesammelt.
 * Gibt die eingesammelten Ressourcen/Items zurück, damit der Aufrufer sie direkt gutschreiben kann.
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

/** Sammelt alle offenen Belohnungen im Postfach gebündelt ein. */
export function claimAllMailRewards(): ClaimAllRewardsResult {
  const current = getMailboxEntries();
  const totalResources: Record<ResourceKey, number> = { meat: 0, wood: 0, stone: 0, fur: 0 };
  let totalSapphires = 0;
  const itemMap = new Map<string, MailRewardItem>();
  let claimedCount = 0;
  const now = Date.now();

  const next = current.map((m) => {
    if (!m.rewards || m.rewards.claimed) return m;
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

  if (claimedCount > 0) {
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

/** Löscht alle gelesenen Briefe (standardmäßig werden Briefe mit offenen Belohnungen geschützt). */
export function deleteReadMails(
  opts: { keepUnclaimedRewards?: boolean; tab?: MailFilterTab } = {}
): { removedCount: number; entries: MailEntry[] } {
  const keepUnclaimed = opts.keepUnclaimedRewards !== false;
  const tab = opts.tab || 'all';
  const current = getMailboxEntries();
  let removedCount = 0;

  const next = current.filter((m) => {
    const matchesTab = tab === 'all' || MAIL_CATEGORY_META[m.category]?.group === tab;
    if (!matchesTab || !m.read) return true;
    if (keepUnclaimed && hasUnclaimedMailReward(m)) return true;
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

/** Formatiert den Zeitstempel eines Briefes kompakt auf Deutsch. */
export function formatMailTimestamp(ts: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Gerade eben';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Vor ${diffMin} Min.`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `Vor ${diffHrs} Std.`;
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}. ${hh}:${mi}`;
}

export interface PvpCombatReportInput {
  battleType: 'settlement' | 'resource_node';
  role: 'attacker' | 'defender';
  victory: boolean;
  attackerName: string;
  defenderName: string;
  attackerPower?: number;
  defenderPower?: number;
  barricadeLevel?: number;
  barricadeDefenseBonusPct?: number;
  coordinates: MailCoordinates;
  attackerInjured: number;
  attackerFallen: number;
  defenderInjured: number;
  defenderFallen: number;
  defenderInfirmaryCap?: number;
  lootResources?: Partial<Record<ResourceKey, number>>;
  resultNote?: string;
  createdAt?: number;
}

/**
 * Erstellt nach einem PvP-Angriff (Siedlung oder Sammelstelle) einen strukturierten Kampfbericht
 * (Angreifer, Verteidiger, Koordinaten, Verletzte, Verluste, Beute/Ergebnis) und legt ihn
 * in der Kategorie "Berichte" (`category: 'combat'`) des Postfachs ab.
 */
export function addPvpCombatReportToMailbox(report: PvpCombatReportInput): MailEntry {
  const createdAt = Number.isFinite(Number(report.createdAt)) ? Number(report.createdAt) : Date.now();
  const isSettlement = report.battleType === 'settlement';
  const isAttacker = report.role === 'attacker';
  const coordX = Math.max(0, Math.min(1199, Math.round(Number(report.coordinates?.x ?? 0))));
  const coordY = Math.max(0, Math.min(1199, Math.round(Number(report.coordinates?.y ?? 0))));
  const targetLabel = report.coordinates?.label || (isSettlement ? report.defenderName : 'Sammelstelle');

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

  const titlePrefix = report.victory ? 'Sieg' : 'Niederlage';
  const title = isSettlement
    ? isAttacker
      ? `${titlePrefix}: Siedlungsangriff auf ${report.defenderName}`
      : `${titlePrefix}: Siedlungsverteidigung gegen ${report.attackerName}`
    : isAttacker
    ? `${titlePrefix}: Angriff auf Sammelstelle „${targetLabel}“`
    : `${titlePrefix}: Verteidigung bei „${targetLabel}“`;

  const ownInjured = isAttacker ? report.attackerInjured : report.defenderInjured;
  const ownFallen = isAttacker ? report.attackerFallen : report.defenderFallen;

  const summary = `${titlePrefix} bei [X:${coordX} Y:${coordY}] · Eigene Verletzte: ${ownInjured.toLocaleString('de-DE')} · Eigene Verluste: ${ownFallen.toLocaleString('de-DE')} · ${lootText}`;

  const ruleExplanation = isSettlement
    ? `Siedlungs-Kampfregel: Der Angreifer (${report.attackerName}) erleidet sowohl Verletzte (${report.attackerInjured.toLocaleString('de-DE')}) als auch Verluste (${report.attackerFallen.toLocaleString('de-DE')}). Der Verteidiger (${report.defenderName}) erhält zuerst Verletzte fürs Krankenzelt (${report.defenderInjured.toLocaleString('de-DE')}${
        report.defenderInfirmaryCap ? ` / Kapazität ${report.defenderInfirmaryCap.toLocaleString('de-DE')}` : ''
      }) und erst bei vollem Krankenzelt Verluste (${report.defenderFallen.toLocaleString('de-DE')}).`
    : `Sammelstellen-Kampfregel: Beim Kampf um das Ressourcenfeld „${targetLabel}“ entstehen ausschließlich Verletzte (Angreifer: ${report.attackerInjured.toLocaleString('de-DE')}, Verteidiger: ${report.defenderInjured.toLocaleString('de-DE')}) und keinerlei Verluste (0 Gefallene).`;

  const barricadeNote =
    isSettlement && (report.barricadeLevel || 0) > 0
      ? ` Die Barrikade (St. ${report.barricadeLevel}, +${report.barricadeDefenseBonusPct || 0} % Verteidigung) stärkte den Schutzwall der Siedlung.`
      : '';

  const body = `Gefecht zwischen Angreifer ${report.attackerName} und Verteidiger ${report.defenderName} bei [X:${coordX} Y:${coordY}] (${targetLabel}).${barricadeNote}\n\n${ruleExplanation}\n\nErgebnis / Beute: ${lootText}.`;

  const stats: MailReportStat[] = [
    {
      label: 'Kampfausgang',
      value: report.victory ? 'Sieg' : 'Niederlage',
      tone: report.victory ? 'good' : 'bad',
    },
    {
      label: 'Angreifer',
      value: report.attackerPower
        ? `${report.attackerName} (${report.attackerPower.toLocaleString('de-DE')} KK)`
        : report.attackerName,
    },
    {
      label: 'Verteidiger',
      value: report.defenderPower
        ? `${report.defenderName} (${report.defenderPower.toLocaleString('de-DE')} KK)`
        : report.defenderName,
    },
    {
      label: 'Koordinaten',
      value: `X:${coordX} Y:${coordY} (${targetLabel})`,
    },
    {
      label: 'Angreifer (Verletzt / Verluste)',
      value: `${report.attackerInjured.toLocaleString('de-DE')} verletzt · ${report.attackerFallen.toLocaleString('de-DE')} Verluste`,
      tone: report.attackerFallen > 0 ? 'bad' : report.attackerInjured > 0 ? 'warn' : 'good',
    },
    {
      label: 'Verteidiger (Verletzt / Verluste)',
      value: `${report.defenderInjured.toLocaleString('de-DE')} verletzt · ${report.defenderFallen.toLocaleString('de-DE')} Verluste`,
      tone: report.defenderFallen > 0 ? 'bad' : report.defenderInjured > 0 ? 'warn' : 'good',
    },
    {
      label: 'Beute / Ergebnis',
      value: lootText,
      tone: report.victory ? 'good' : 'warn',
    },
  ];

  if (isSettlement && (report.barricadeLevel || 0) > 0) {
    stats.splice(3, 0, {
      label: 'Barrikade (Verteidiger)',
      value: `Stufe ${report.barricadeLevel} (+${report.barricadeDefenseBonusPct || 0} % Schutz)`,
      tone: 'warn',
    });
  }

  return addMailEntry({
    category: 'combat',
    title,
    sender: 'Kriegsrat',
    summary,
    body,
    createdAt,
    read: false,
    outcome: report.victory ? 'victory' : 'defeat',
    coordinates: { x: coordX, y: coordY, label: targetLabel },
    stats,
  });
}

