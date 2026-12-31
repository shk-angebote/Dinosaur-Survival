/** Spielerverwaltung für die Verwaltungs-Webseite: suchen, sperren, stummschalten, beschenken. Fehler nur als Code, die Texte stehen in panel/. */
import type { EconomyLedgerDTO, PendingGiftDTO, ResourceKey } from '../shared/apiTypes.ts';
import { accountUidOf, isSecondCharacterUid } from '../shared/characterRules.ts';
import { RESOURCE_KEYS } from '../shared/economyClaims.ts';
import { ADMIN_GIFT_PREFIX, GIFT_LIMITS, PANEL_GIFTS } from '../shared/giftItems.ts';
import type { PanelGiftCode, PanelPlayer } from '../shared/panelTypes.ts';
import type { MailEntry } from '../shared/mailboxStore.ts';
import { giftCodeActive, type GiftCodeRegistry, MAX_PENDING_GIFTS, trimPendingGifts } from './giftCodeRegistry.ts';
import { MAX_REASON, type Moderation } from './moderation.ts';

const SHOWN = 50;
/** Längste befristete Strafe: ein Jahr. Darüber nur „ohne Ende“. */
const MAX_MINUTES = 365 * 24 * 60;

export interface PanelPlayerSource {
  saves: () => Iterable<{ uid: string; tribeName?: string; updatedAt: number; state?: Record<string, unknown> }>;
  settlement: (uid: string) => { tribeName: string; bonfireLevel: number; power: number } | undefined;
  allianceTag: (uid: string) => string | undefined;
  isOnline: (accountUid: string) => boolean;
  moderation: Moderation;
  /** Offene Verbindungen des Kontos schließen. */
  disconnect: (accountUid: string) => void;
  ledger: (uid: string) => EconomyLedgerDTO | undefined;
  putLedger: (uid: string, ledger: EconomyLedgerDTO) => void;
  /** Sicherung des ganzen Weltstands vor dem Zurücksetzen. Wirft, wenn sie nicht klappt. */
  resetBackup: (label: string, nowMs: number) => string;
  resetVillage: (uid: string, nowMs: number) => void;
  /** Brief ins Postfach; dieselbe Kennung kommt nie zweimal an. */
  mail: (uid: string, mail: MailEntry) => void;
  codes: GiftCodeRegistry;
  announce: (text: string, nowMs: number) => void;
}

const playerIdOf = (state: Record<string, unknown> | undefined) => (typeof state?.playerId === 'string' ? state.playerId.trim().toUpperCase().slice(0, 40) : '');
const digits = (s: string) => s.replace(/[^A-Z0-9]/g, '');

/** Leere Suche = zuletzt aktive Spieler. Gesucht wird im Namen und in der Spieler-ID (auch ohne Striche), dazu nach der genauen Kennung. */
export function searchPlayers(src: PanelPlayerSource, query: string, nowMs: number): { players: PanelPlayer[]; total: number } {
  const q = query.trim().toLowerCase();
  const id = digits(q.toUpperCase());
  const hits = [...src.saves()].filter((s) => {
    if (!q || s.uid === query) return true;
    const name = src.settlement(s.uid)?.tribeName ?? s.tribeName ?? '';
    return name.toLowerCase().includes(q) || (id.length >= 3 && digits(playerIdOf(s.state)).includes(id));
  });
  hits.sort((a, b) => b.updatedAt - a.updatedAt);
  const strip = (p: { until: number | null; reason: string } | null) => (p ? { until: p.until, reason: p.reason } : null);
  return {
    total: hits.length,
    players: hits.slice(0, SHOWN).map((s) => {
      const village = src.settlement(s.uid);
      return {
        uid: s.uid,
        playerId: playerIdOf(s.state),
        name: village?.tribeName ?? s.tribeName ?? '',
        bonfire: village?.bonfireLevel ?? 0,
        power: village?.power ?? 0,
        alliance: src.allianceTag(s.uid) ?? '',
        lastSeen: s.updatedAt,
        online: src.isOnline(accountUidOf(s.uid)),
        second: isSecondCharacterUid(s.uid),
        ban: strip(src.moderation.ban(s.uid, nowMs)),
        mute: strip(src.moderation.mute(s.uid, nowMs)),
      };
    }),
  };
}

export type PanelResult = { ok: true; sent?: number; skipped?: number } | { ok: false; code: string };
const no = (code: string): PanelResult => ({ ok: false, code });
const known = (src: PanelPlayerSource, uid: unknown): uid is string => typeof uid === 'string' && [...src.saves()].some((s) => s.uid === uid);

export function penalize(src: PanelPlayerSource, body: Record<string, unknown>, nowMs: number): PanelResult {
  const { uid, action, minutes } = body;
  if (!known(src, uid)) return no('unknown_player');
  const reason = typeof body.reason === 'string' ? body.reason.replace(/[\u0000-\u001F\u007F]+/g, ' ').slice(0, MAX_REASON) : '';
  if (action === 'unban') src.moderation.lift('bans', uid, nowMs);
  else if (action === 'unmute') src.moderation.lift('mutes', uid, nowMs);
  else if (action === 'kick') {
    src.moderation.kick(uid, reason, nowMs);
    src.disconnect(accountUidOf(uid));
  } else if (action === 'ban' || action === 'mute') {
    if (minutes !== null && !(Number.isInteger(minutes) && Number(minutes) >= 1 && Number(minutes) <= MAX_MINUTES)) return no('bad_duration');
    src.moderation.set(action === 'ban' ? 'bans' : 'mutes', uid, minutes === null ? null : Number(minutes) * 60_000, reason, nowMs);
    if (action === 'ban') src.disconnect(accountUidOf(uid));
  } else return no('bad_action');
  return { ok: true };
}

/** Dorf zurücksetzen: nur mit abgetippter Spieler-ID (ohne ID der Name) und nur, wenn die Sicherung davor geklappt hat. */
export function resetVillage(src: PanelPlayerSource, body: Record<string, unknown>, nowMs: number): PanelResult {
  const { uid } = body;
  if (!known(src, uid)) return no('unknown_player');
  const save = [...src.saves()].find((s) => s.uid === uid)!;
  const id = playerIdOf(save.state);
  const idKey = digits(id);
  const name = src.settlement(uid)?.tribeName ?? save.tribeName ?? '';
  const typed = typeof body.confirm === 'string' ? body.confirm.trim() : '';
  const same = idKey ? digits(typed.toUpperCase()) === idKey : typed !== '' && typed === name.trim();
  if (!same) return no('bad_confirm');
  try {
    src.resetBackup(`dorf-${id || uid}`, nowMs);
  } catch (err) {
    console.error('[PanelAPI] Reset backup failed:', (err as Error).message);
    return no('backup_failed');
  }
  src.resetVillage(uid, nowMs);
  return { ok: true };
}

const amount = (v: unknown, max: number): number | null => (Number.isInteger(v) && Number(v) >= 1 && Number(v) <= max ? Number(v) : null);

type Rewards = PendingGiftDTO['rewards'];
/** Prüft die gewählten Mengen. Ein Text ist der Fehlercode. */
function parseRewards(body: Record<string, unknown>): Rewards | string {
  const resources: Partial<Record<ResourceKey, number>> = {};
  for (const [key, value] of Object.entries((body.resources ?? {}) as Record<string, unknown>)) {
    const n = amount(value, GIFT_LIMITS.resource);
    if (!(RESOURCE_KEYS as readonly string[]).includes(key) || n === null) return 'bad_amount';
    resources[key as ResourceKey] = n;
  }
  const sapphires = body.sapphires ? amount(body.sapphires, GIFT_LIMITS.sapphires) : 0;
  if (sapphires === null) return 'bad_amount';
  const items: Rewards['items'] = [];
  for (const [itemId, value] of Object.entries((body.items ?? {}) as Record<string, unknown>)) {
    const item = PANEL_GIFTS.find((i) => i.id === itemId);
    const n = amount(value, item?.max ?? GIFT_LIMITS.item);
    if (!item || n === null) return 'bad_amount';
    items.push({ id: item.id, label: item.name, quantity: n });
  }
  return items.length > GIFT_LIMITS.kinds ? 'too_many_kinds' : { resources, sapphires, items };
}
const isEmpty = (r: Rewards) => !r.items.length && !r.sapphires && !Object.keys(r.resources).length;
const messageOf = (body: Record<string, unknown>) => (typeof body.message === 'string' ? body.message.replace(/[^\S\n]+/g, ' ').trim().slice(0, GIFT_LIMITS.message) : '');
const GREETING = 'Die Spielleitung hat dir etwas geschickt.';

/** Brief oder Geschenk; die Kennung kommt von der Webseite, damit ein Doppelklick nicht zweimal schenkt. */
function parseParcel(body: Record<string, unknown>): { id: string; rewards: Rewards; message: string } | string {
  if (typeof body.id !== 'string' || !/^[A-Z0-9]{8,32}$/.test(body.id)) return 'bad_gift';
  const rewards = parseRewards(body);
  if (typeof rewards === 'string') return rewards;
  const message = messageOf(body);
  return isEmpty(rewards) && !message ? 'empty_gift' : { id: body.id, rewards, message };
}

/**
 * Ohne Inhalt ein Brief, sonst ein Geschenk: Der Server merkt es sich im Buch des Spielers und rechnet es beim nächsten Abgleich
 * genau einmal dazu (derselbe Weg wie Weltboss und Bot).
 */
function deliver(src: PanelPlayerSource, uid: string, parcel: { id: string; rewards: Rewards; message: string }, nowMs: number): PanelResult {
  const { id, rewards, message } = parcel;
  if (isEmpty(rewards)) {
    src.mail(uid, {
      id: `srv_leitung_${id}`, category: 'system', title: 'Nachricht der Spielleitung', sender: 'Spielleitung', summary: message.replace(/\s+/g, ' ').slice(0, 100),
      body: message, createdAt: nowMs, read: false, starred: false, outcome: 'info',
    });
    return { ok: true };
  }
  const ledger = src.ledger(uid);
  if (!ledger) return no('not_synced');
  const code = ADMIN_GIFT_PREFIX + id;
  const waiting = trimPendingGifts(ledger.pendingGifts ?? [], nowMs);
  if ((ledger.giftCodes ?? []).includes(code) || waiting.some((g) => g.code === code)) return { ok: true }; // schon verschickt
  if (waiting.length >= MAX_PENDING_GIFTS) return no('mailbox_full');
  const next = structuredClone(ledger);
  next.pendingGifts = [...waiting, { code, title: 'Geschenk der Spielleitung', summary: GREETING, body: message || GREETING, sender: 'Spielleitung', rewards: structuredClone(rewards), grantedAt: nowMs }];
  src.putLedger(uid, next);
  return { ok: true };
}

export function sendGift(src: PanelPlayerSource, body: Record<string, unknown>, nowMs: number): PanelResult {
  if (!known(src, body.uid)) return no('unknown_player');
  const parcel = parseParcel(body);
  return typeof parcel === 'string' ? no(parcel) : deliver(src, body.uid, parcel, nowMs);
}

/** An jedes Dorf der Welt, das es jetzt gibt. Wiederholen mit derselben Kennung schickt nur an die, die noch fehlen. */
export function sendGiftToAll(src: PanelPlayerSource, body: Record<string, unknown>, nowMs: number): PanelResult {
  const parcel = parseParcel(body);
  if (typeof parcel === 'string') return no(parcel);
  let sent = 0;
  let skipped = 0;
  for (const { uid } of [...src.saves()]) {
    if (deliver(src, uid, parcel, nowMs).ok) sent++;
    else skipped++;
  }
  return { ok: true, sent, skipped };
}

export function listCodes(src: PanelPlayerSource, nowMs: number): PanelGiftCode[] {
  const uses = new Map<string, number>();
  for (const { uid } of src.saves()) for (const c of src.ledger(uid)?.giftCodes ?? []) uses.set(c, (uses.get(c) ?? 0) + 1);
  return src.codes.list().reverse().map((c) => ({
    code: c.code, createdAt: c.createdAt, expiresAt: c.expiresAt ?? null, active: giftCodeActive(c, nowMs), uses: uses.get(c.code) ?? 0,
    resources: c.resources ?? {}, sapphires: c.sapphires ?? 0, items: (c.items ?? []).map((i) => ({ label: i.label, quantity: i.quantity })),
  }));
}

export function createCode(src: PanelPlayerSource, body: Record<string, unknown>, nowMs: number): PanelResult {
  const rewards = parseRewards(body);
  if (typeof rewards === 'string') return no(rewards);
  if (isEmpty(rewards)) return no('empty_code');
  const { days } = body;
  if (days !== null && !(Number.isInteger(days) && Number(days) >= 1 && Number(days) <= 365)) return no('bad_duration');
  const code = String(body.code ?? '').trim().toUpperCase();
  // Dieser Namensraum gehört den Geschenken an einzelne Spieler
  if (code.startsWith(ADMIN_GIFT_PREFIX)) return no('bad_code');
  const made = src.codes.add({
    code, title: `Geschenkcode eingelöst: ${code}`, summary: GREETING, body: messageOf(body) || `Dein Geschenkcode „${code}“ wurde erfolgreich bestätigt!`, sender: 'Spielleitung', ...rewards,
  }, nowMs, days === null ? undefined : nowMs + Number(days) * 86_400_000);
  return made.ok ? { ok: true } : no(made.reason === 'exists' ? 'code_exists' : made.reason === 'storage' ? 'server_error' : 'bad_code');
}

export function stopCode(src: PanelPlayerSource, body: Record<string, unknown>, nowMs: number): PanelResult {
  return src.codes.stop(String(body.code ?? ''), nowMs) ? { ok: true } : no('unknown_code');
}

export function announce(src: PanelPlayerSource, body: Record<string, unknown>, nowMs: number): PanelResult {
  const text = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
  if (!text || text.length > GIFT_LIMITS.announcement) return no('bad_text');
  src.announce(text, nowMs);
  return { ok: true };
}
