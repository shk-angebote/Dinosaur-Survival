/** Spielerverwaltung für die Verwaltungs-Webseite: suchen, sperren, stummschalten, beschenken. Fehler nur als Code, die Texte stehen in panel/. */
import type { EconomyLedgerDTO, PendingGiftDTO, ResourceKey } from '../shared/apiTypes.ts';
import { accountUidOf, isSecondCharacterUid } from '../shared/characterRules.ts';
import { RESOURCE_KEYS } from '../shared/economyClaims.ts';
import { ADMIN_GIFT_PREFIX, GIFT_LIMITS, GIFT_ITEMS } from '../shared/giftItems.ts';
import type { PanelPlayer } from '../shared/panelTypes.ts';
import { MAX_PENDING_GIFTS, trimPendingGifts } from './giftCodeRegistry.ts';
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

export type PanelResult = { ok: true } | { ok: false; code: string };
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

const amount = (v: unknown, max: number): number | null => (Number.isInteger(v) && Number(v) >= 1 && Number(v) <= max ? Number(v) : null);

/**
 * Geschenk ins Postfach. Der Server merkt es sich im Buch des Spielers und rechnet es beim nächsten Abgleich genau einmal dazu
 * (derselbe Weg wie Weltboss und Bot). `id` kommt von der Webseite, damit ein Doppelklick nicht zweimal schenkt.
 */
export function sendGift(src: PanelPlayerSource, body: Record<string, unknown>, nowMs: number): PanelResult {
  const { uid, id } = body;
  if (!known(src, uid)) return no('unknown_player');
  if (typeof id !== 'string' || !/^[A-Z0-9]{8,32}$/.test(id)) return no('bad_gift');
  const resources: Partial<Record<ResourceKey, number>> = {};
  for (const [key, value] of Object.entries((body.resources ?? {}) as Record<string, unknown>)) {
    const n = amount(value, GIFT_LIMITS.resource);
    if (!(RESOURCE_KEYS as readonly string[]).includes(key) || n === null) return no('bad_amount');
    resources[key as ResourceKey] = n;
  }
  let sapphires = 0;
  if (body.sapphires) {
    const n = amount(body.sapphires, GIFT_LIMITS.sapphires);
    if (n === null) return no('bad_amount');
    sapphires = n;
  }
  const items: PendingGiftDTO['rewards']['items'] = [];
  for (const [itemId, value] of Object.entries((body.items ?? {}) as Record<string, unknown>)) {
    const item = GIFT_ITEMS.find((i) => i.id === itemId);
    const n = amount(value, GIFT_LIMITS.item);
    if (!item || n === null) return no('bad_amount');
    items.push({ id: item.id, label: item.name, quantity: n });
  }
  if (!items.length && !sapphires && !Object.keys(resources).length) return no('empty_gift');
  if (items.length > GIFT_LIMITS.kinds) return no('too_many_kinds');

  const ledger = src.ledger(uid);
  if (!ledger) return no('not_synced');
  const code = ADMIN_GIFT_PREFIX + id;
  const waiting = trimPendingGifts(ledger.pendingGifts ?? [], nowMs);
  if ((ledger.giftCodes ?? []).includes(code) || waiting.some((g) => g.code === code)) return { ok: true }; // schon verschickt
  if (waiting.length >= MAX_PENDING_GIFTS) return no('mailbox_full');
  const message = typeof body.message === 'string' ? body.message.replace(/[^\S\n]+/g, ' ').trim().slice(0, GIFT_LIMITS.message) : '';
  const next = structuredClone(ledger);
  next.pendingGifts = [...waiting, {
    code,
    title: 'Geschenk der Spielleitung',
    summary: 'Die Spielleitung hat dir etwas geschickt.',
    body: message || 'Die Spielleitung hat dir etwas geschickt.',
    sender: 'Spielleitung',
    rewards: { resources, sapphires, items },
    grantedAt: nowMs,
  }];
  src.putLedger(uid, next);
  return { ok: true };
}
