/** Saphir-Laden und VIP-Laden im Server-Buch. Waren und Preise stehen in src/shared/shopGoods.ts. */
import type { EconomyCommandRequest, EconomyLedgerDTO } from '../shared/apiTypes.ts';
import { SAPPHIRE_GOODS, SHOP_MAX_COUNT, VIP_GOODS, vipGoodLeft } from '../shared/shopGoods.ts';
import { traderUnit, type TraderResource } from '../shared/traderRules.ts';
import { getVipRule } from '../shared/vipRules.ts';
import { weekIndex } from '../shared/weeklyRules.ts';

export interface ShopBoughtDTO { item?: string; res?: TraderResource; n: number }
type Result = { ok: true; shopBought: ShopBoughtDTO; sapphiresSpent: number } | { ok: false; code: string; error: string };
const no = (code: string, error: string): Result => ({ ok: false, code, error });

/** Prüft erst alles und verändert das Buch dann. */
export function runShopCommand(ledger: EconomyLedgerDTO, cmd: EconomyCommandRequest, nowMs: number): Result {
  const inv = ledger.inventory;
  if (!inv || typeof ledger.sapphires !== 'number') return no('not_synced', 'Rucksack ist noch nicht abgeglichen.');
  const count = Number(cmd.count ?? 1);
  if (!Number.isInteger(count) || count < 1 || count > SHOP_MAX_COUNT) return no('invalid_count', 'Ungültige Anzahl.');

  let got: ShopBoughtDTO;
  let price: number;
  if (cmd.type === 'vip_shop_buy') {
    const good = VIP_GOODS.find((g) => g.id === cmd.targetId);
    if (!good) return no('invalid_offer', 'Unbekanntes Angebot.');
    if (!ledger.vip) return no('no_vip', 'VIP-Konto noch nicht abgeglichen.');
    if (getVipRule(ledger.vip.points).level < good.minVip) return no('vip_level', 'Deine VIP-Stufe reicht dafür noch nicht.');
    if (vipGoodLeft(good, ledger.vipShop, nowMs) < count) return no('sold_out', 'So viele gibt es diese Woche nicht mehr.');
    price = good.price * count;
    got = good.res ? { res: good.res, n: traderUnit(ledger.buildings.bonfire?.level ?? 1) * count } : { item: good.item, n: good.n! * count };
  } else {
    const good = SAPPHIRE_GOODS.find((g) => g.item === cmd.targetId);
    if (!good) return no('invalid_offer', 'Unbekanntes Angebot.');
    price = good.price * count;
    got = { item: good.item, n: good.n * count };
  }
  if (ledger.sapphires < price) return no('sapphires', 'Nicht genügend Saphire.');

  ledger.sapphires -= price;
  if (got.res) ledger.resources[got.res] += got.n;
  else inv[got.item!] = (inv[got.item!] || 0) + got.n;
  if (cmd.type === 'vip_shop_buy') {
    const week = weekIndex(nowMs);
    const bought = ledger.vipShop?.week === week ? ledger.vipShop.bought : {};
    ledger.vipShop = { week, bought: { ...bought, [cmd.targetId!]: (bought[cmd.targetId!] || 0) + count } };
  }
  return { ok: true, shopBought: got, sapphiresSpent: price };
}
