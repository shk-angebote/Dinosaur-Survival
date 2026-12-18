/**
 * Handel im Marktplatz (18.12.2026): reine Hilfsfunktionen für die Reiter „Allianz“ und „Spieler suchen“.
 * Die Oberfläche steht in marketTrade.js, die Regeln prüft der Server.
 */
import type { ResourceKey, WorldSettlementDTO, WorldTradeDTO } from '../shared/apiTypes';

/** Handel ist ab der Freischaltung der Allianzen offen (Signalfeuer Stufe 6). */
export const TRADE_MIN_BONFIRE = 6;
export const isTradeUnlocked = (bonfireLevel: number): boolean => Number(bonfireLevel) >= TRADE_MIN_BONFIRE;

/** Mengen im Allianz-Handelsforum und beim direkten Tausch (wie im Server und in der Bridge). */
export const FORUM_AMOUNT = { min: 10, max: 25_000 } as const;
export const DIRECT_AMOUNT = { min: 1, max: 5_000 } as const;
export const MAX_SEARCH_RESULTS = 8;

export interface PlayerHit { uid: string; tribeName: string; bonfireLevel: number; power: number; distance: number }

/** Spieler nach Namen suchen (ohne dich selbst), nächste zuerst. Leere Suche liefert die nächsten Spieler. */
export function searchPlayers(
  settlements: readonly Pick<WorldSettlementDTO, 'uid' | 'tribeName' | 'bonfireLevel' | 'power' | 'tileX' | 'tileY'>[],
  query: string,
  myUid: string,
  home: { x: number; y: number },
  limit: number = MAX_SEARCH_RESULTS
): PlayerHit[] {
  const q = String(query || '').trim().toLocaleLowerCase('de');
  return settlements
    .filter((s) => s.uid && s.uid !== myUid && (q === '' || String(s.tribeName || '').toLocaleLowerCase('de').includes(q)))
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
  kind: 'forum' | 'direct',
  giveRes: ResourceKey, giveAmount: unknown, wantRes: ResourceKey, wantAmount: unknown, stock: number
): OfferCheck {
  const lim = kind === 'forum' ? FORUM_AMOUNT : DIRECT_AMOUNT;
  const give = Math.floor(Number(giveAmount) || 0);
  const want = Math.floor(Number(wantAmount) || 0);
  if (giveRes === wantRes) return { ok: false, error: 'Gib und Wunsch müssen verschiedene Rohstoffe sein.' };
  if (give < lim.min || want < lim.min || give > lim.max || want > lim.max) {
    return { ok: false, error: `Die Mengen müssen zwischen ${lim.min} und ${lim.max} liegen.` };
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
