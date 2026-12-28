/**
 * Handel im Marktplatz (18.12.2026): reine Hilfsfunktionen für die Reiter „Allianz“ und „Spieler suchen“.
 * Die Oberfläche steht in marketTrade.js, die Regeln prüft der Server.
 */
import type { ResourceKey, WorldSettlementDTO, WorldTradeDTO } from '../shared/apiTypes';
import { isSameAccount } from '../shared/characterRules';

import { MARKET_POST_RULES, TRADE_MIN_BONFIRE, isFairRatio } from '../shared/marketRules';

export { TRADE_MIN_BONFIRE };
export const isTradeUnlocked = (bonfireLevel: number): boolean => Number(bonfireLevel) >= TRADE_MIN_BONFIRE;

/** Mengen im Allianz-Handelsforum und beim direkten Tausch (wie im Server und in der Bridge). */
export const FORUM_AMOUNT = { min: 10, max: 25_000 } as const;
export const DIRECT_AMOUNT = { min: 1, max: 5_000 } as const;
export const MAX_SEARCH_RESULTS = 8;

export interface PlayerHit { uid: string; tribeName: string; bonfireLevel: number; power: number; distance: number }

/** Spieler nach Namen suchen (ohne dich und deinen anderen Charakter), nächste zuerst. Leere Suche liefert die nächsten Spieler. */
export function searchPlayers(
  settlements: readonly Pick<WorldSettlementDTO, 'uid' | 'tribeName' | 'bonfireLevel' | 'power' | 'tileX' | 'tileY'>[],
  query: string,
  myUid: string,
  home: { x: number; y: number },
  limit: number = MAX_SEARCH_RESULTS
): PlayerHit[] {
  const q = String(query || '').trim().toLocaleLowerCase('de');
  return settlements
    .filter((s) => s.uid && !isSameAccount(s.uid, myUid) && (q === '' || String(s.tribeName || '').toLocaleLowerCase('de').includes(q)))
    .map((s) => ({
      uid: s.uid, tribeName: s.tribeName, bonfireLevel: s.bonfireLevel, power: s.power,
      distance: Math.round(Math.hypot(s.tileX - home.x, s.tileY - home.y)),
    }))
    .sort((a, b) => a.distance - b.distance || a.tribeName.localeCompare(b.tribeName))
    .slice(0, Math.max(1, limit));
}

export type OfferCheck = { ok: true; give: number; want: number } | { ok: false; error: string };

/** Angebot prüfen (gleiche Grenzen wie der Server). `stock` = was du von der Ware abgeben kannst. */
export function checkOffer(
  kind: 'forum' | 'direct' | 'market',
  giveRes: ResourceKey, giveAmount: unknown, wantRes: ResourceKey, wantAmount: unknown, stock: number
): OfferCheck {
  const lim = kind === 'direct' ? DIRECT_AMOUNT : FORUM_AMOUNT;
  const give = Math.floor(Number(giveAmount) || 0);
  const want = Math.floor(Number(wantAmount) || 0);
  if (giveRes === wantRes) return { ok: false, error: 'Gib und Wunsch müssen verschiedene Rohstoffe sein.' };
  if (give < lim.min || want < lim.min || give > lim.max || want > lim.max) {
    return { ok: false, error: `Die Mengen müssen zwischen ${lim.min} und ${lim.max} liegen.` };
  }
  if (kind === 'market' && !isFairRatio(give, want)) {
    return { ok: false, error: 'Das Tauschverhältnis ist zu unausgeglichen (erlaubt: von 1:2 bis 2:1).' };
  }
  if (Math.floor(stock) < give) return { ok: false, error: 'Du hast nicht genug davon im Lager.' };
  return { ok: true, give, want };
}

/** Meine laufenden Tauschangebote: erst die, die auf meine Bestätigung warten. */
export function openTradesFor(trades: readonly WorldTradeDTO[], myUid: string): Array<WorldTradeDTO & { waitingForMe: boolean }> {
  return trades
    .filter((t) => t.status === 'pending' && (t.fromUid === myUid || t.toUid === myUid))
    .map((t) => ({ ...t, waitingForMe: t.fromUid === myUid ? !t.fromConfirmed : !t.toConfirmed }))
    .sort((a, b) => Number(b.waitingForMe) - Number(a.waitingForMe));
}

/** Restzeit eines Handelspostens als Zahl und Einheit ('h' Stunden, 'm' Minuten, 'd' Tage). */
export function timeLeft(expiresAt: number, nowMs: number): { n: number; unit: 'd' | 'h' | 'm' } {
  const ms = Math.max(0, expiresAt - nowMs);
  if (ms >= 86_400_000) return { n: Math.floor(ms / 86_400_000), unit: 'd' };
  if (ms >= 3_600_000) return { n: Math.floor(ms / 3_600_000), unit: 'h' };
  return { n: Math.max(1, Math.ceil(ms / 60_000)), unit: 'm' };
}

/** Handelsposten für die Liste: erst fremde offene (neueste zuerst), dann meine offenen. Abgeschlossene bleiben draußen. */
export function marketListFor<T extends { status: string; creatorUid: string; createdAt: number }>(posts: readonly T[], myUid: string): { others: T[]; mine: T[] } {
  const open = posts.filter((p) => p.status === 'open').sort((a, b) => b.createdAt - a.createdAt);
  return { others: open.filter((p) => p.creatorUid !== myUid), mine: open.filter((p) => p.creatorUid === myUid) };
}

export { MARKET_POST_RULES };
