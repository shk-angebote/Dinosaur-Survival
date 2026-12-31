/** Wanderhändler im Server-Buch: neue Auslage, Aktualisieren und Kaufen. Zahlen stehen in src/shared/traderRules.ts. */
import type { EconomyCommandRequest, EconomyLedgerDTO } from '../shared/apiTypes.ts';
import { isTraderFresh, rollTrader, traderDay, traderRefreshCost, type TraderOffer } from '../shared/traderRules.ts';
import { hasStable } from './economyCompanions.ts';

type Result = { ok: true; traderBought?: TraderOffer; sapphiresSpent?: number } | { ok: false; code: string; error: string };
const no = (code: string, error: string): Result => ({ ok: false, code, error });

/** Prüft erst alles und verändert das Buch dann. */
export function runTraderCommand(ledger: EconomyLedgerDTO, cmd: EconomyCommandRequest, nowMs: number, rand: () => number): Result {
  const inv = ledger.inventory;
  if (!inv || typeof ledger.sapphires !== 'number') return no('not_synced', 'Rucksack ist noch nicht abgeglichen.');
  const input = { bonfire: ledger.buildings.bonfire?.level ?? 1, hasStable: hasStable(ledger) };
  const today = ledger.trader?.day === traderDay(nowMs) ? ledger.trader.refreshes : 0;
  const fresh = isTraderFresh(ledger.trader, nowMs);

  if (cmd.type === 'trader_open') {
    if (!fresh) ledger.trader = rollTrader(ledger.trader, { ...input, refreshes: today }, nowMs, rand);
    return { ok: true };
  }

  if (cmd.type === 'trader_refresh') {
    const cost = traderRefreshCost(ledger.trader, nowMs);
    // Der Spieler zahlt nur, was auf dem Knopf stand (anderes Gerät, Tageswechsel)
    if ((Number(cmd.points) || 0) !== cost) return no('price_changed', 'Der Preis hat sich geändert. Bitte noch einmal versuchen.');
    if (ledger.sapphires < cost) return no('sapphires', 'Nicht genügend Saphire.');
    ledger.sapphires -= cost;
    ledger.trader = rollTrader(ledger.trader, { ...input, refreshes: today + 1 }, nowMs, rand);
    return { ok: true, sapphiresSpent: cost };
  }

  const trader = ledger.trader;
  if (!fresh || !trader || Number(cmd.targetId) !== trader.roll) return no('stale', 'Der Händler hat neue Waren.');
  const offer = Number.isInteger(cmd.idx) ? trader.offers[cmd.idx!] : undefined;
  if (!offer) return no('invalid_offer', 'Unbekanntes Angebot.');
  if (offer.sold) return no('sold_out', 'Diese Ware hast du schon gekauft.');
  if (offer.pay === 'sapphires') {
    if (ledger.sapphires < offer.price) return no('sapphires', 'Nicht genügend Saphire.');
    ledger.sapphires -= offer.price;
  } else {
    if (ledger.resources[offer.pay] < offer.price) return no('cost', 'Nicht genügend Rohstoffe.');
    ledger.resources[offer.pay] -= offer.price;
  }
  if (offer.res) ledger.resources[offer.res] += offer.n;
  else if (offer.item) inv[offer.item] = (inv[offer.item] || 0) + offer.n;
  const bought = { ...offer, sold: true };
  ledger.trader = { ...trader, offers: trader.offers.map((o) => (o === offer ? bought : o)) };
  return { ok: true, traderBought: bought };
}
