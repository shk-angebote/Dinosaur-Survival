/**
 * Spieler-Handel im Server-Wirtschaftsbuch (M5). Reine Funktionen.
 * Beim zweiten Bestätigen bucht der Server beide Bücher um: Die abgegebene Ware wird sofort abgezogen
 * (der Browser sieht das als Korrektur), die erhaltene Ware wartet als `pendingCredits` und wird mit der
 * nächsten Antwort einmalig gemeldet. Der Browser bucht bei `settledByServer` selbst nichts mehr.
 */
import type { EconomyLedgerDTO, ResourceKey } from '../shared/apiTypes.ts';

const VALID: readonly ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];
const TOLERANCE = 1;

export interface TradeTerms {
  offerResource: ResourceKey;
  offerAmount: number;
  requestResource: ResourceKey;
  requestAmount: number;
}

export type SettleResult =
  | { ok: true; from: EconomyLedgerDTO; to: EconomyLedgerDTO }
  | { ok: false; who: 'from' | 'to' | 'invalid' };

export function settleTradeLedgers(fromLedger: EconomyLedgerDTO, toLedger: EconomyLedgerDTO, t: TradeTerms): SettleResult {
  if (!VALID.includes(t.offerResource) || !VALID.includes(t.requestResource) || t.offerResource === t.requestResource) {
    return { ok: false, who: 'invalid' };
  }
  const offer = Math.floor(t.offerAmount);
  const request = Math.floor(t.requestAmount);
  if (!(offer >= 1 && offer <= 5000 && request >= 1 && request <= 5000)) return { ok: false, who: 'invalid' };
  if ((fromLedger.resources[t.offerResource] ?? 0) + TOLERANCE < offer) return { ok: false, who: 'from' };
  if ((toLedger.resources[t.requestResource] ?? 0) + TOLERANCE < request) return { ok: false, who: 'to' };

  const from = structuredClone(fromLedger);
  const to = structuredClone(toLedger);
  from.resources[t.offerResource] = Math.max(0, from.resources[t.offerResource] - offer);
  to.resources[t.requestResource] = Math.max(0, to.resources[t.requestResource] - request);
  from.pendingCredits = { ...from.pendingCredits, [t.requestResource]: (from.pendingCredits?.[t.requestResource] || 0) + request };
  to.pendingCredits = { ...to.pendingCredits, [t.offerResource]: (to.pendingCredits?.[t.offerResource] || 0) + offer };
  return { ok: true, from, to };
}
