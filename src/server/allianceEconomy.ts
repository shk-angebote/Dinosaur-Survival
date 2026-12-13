/**
 * Bezahlen und Gutschreiben für Allianz-Aktionen (Spenden, Handelsforum) im Server-Wirtschaftsbuch.
 * Der Browser darf solche Abzüge nicht selbst bestimmen: Kleine Abweichungen stellt der Abgleich zurück.
 * Reine Funktionen, die Eingabe bleibt unverändert.
 */
import type { AllianceTradePostDTO, EconomyLedgerDTO, ResourceKey } from '../shared/apiTypes.ts';

export type ResourceAmounts = Partial<Record<ResourceKey, number>>;
const KEYS: readonly ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];
const TOLERANCE = 1;

/** Zieht die Kosten ab; `null`, wenn der Vorrat nicht reicht oder ein Betrag ungültig ist. */
export function chargeLedger(ledger: EconomyLedgerDTO, cost: ResourceAmounts): EconomyLedgerDTO | null {
  const next = structuredClone(ledger);
  for (const key of KEYS) {
    const n = cost[key] ?? 0;
    if (!Number.isFinite(n) || n < 0) return null;
    if ((next.resources[key] ?? 0) + TOLERANCE < n) return null;
    next.resources[key] = Math.max(0, (next.resources[key] ?? 0) - n);
  }
  return next;
}

/** Gutschrift, die der Spieler mit seinem nächsten Abgleich erhält (auch wenn er gerade offline ist). */
export function creditLedger(ledger: EconomyLedgerDTO, gain: ResourceAmounts): EconomyLedgerDTO {
  const next = structuredClone(ledger);
  for (const key of KEYS) {
    const n = Math.floor(gain[key] ?? 0);
    if (n > 0) next.pendingCredits = { ...next.pendingCredits, [key]: (next.pendingCredits?.[key] || 0) + n };
  }
  return next;
}

/** Schließt die offenen Handelsanfragen eines Spielers (Austritt); `refund` ist die hinterlegte Ware. */
export function closeOpenPosts(posts: AllianceTradePostDTO[], uid: string, nowMs: number): { posts: AllianceTradePostDTO[]; refund: ResourceAmounts } {
  const refund: ResourceAmounts = {};
  const next = posts.map((post) => {
    if (post.creatorUid !== uid || post.status !== 'open') return post;
    refund[post.offerResource] = (refund[post.offerResource] || 0) + post.offerAmount;
    return { ...post, status: 'cancelled' as const, completedAt: nowMs };
  });
  return { posts: next, refund };
}
