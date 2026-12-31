/** Roulette und Herrscherpunkte im Server-Buch. Zahlen stehen in src/shared/rouletteRules.ts. */
import { randomInt } from 'node:crypto';
import type { EconomyCommandRequest, EconomyLedgerDTO } from '../shared/apiTypes.ts';
import {
  ROULETTE, RULER_GOODS, addSpins, emptyRoulette, isRouletteColor, rouletteSpinsLeft, rouletteStakeable, rulerGoodLeft, spinRoulette,
  type RouletteSpin, type RouletteView,
} from '../shared/rouletteRules.ts';
import { SKIN_CHOICES, chooseSkin } from '../shared/skinRules.ts';
import { getVipRule } from '../shared/vipRules.ts';
import { weekIndex } from '../shared/weeklyRules.ts';

type Result =
  | { ok: true; rouletteSpins?: RouletteSpin[]; shopBought?: { item: string; n: number } }
  | { ok: false; code: string; error: string };
const no = (code: string, error: string): Result => ({ ok: false, code, error });

export const rouletteOff = (): boolean => process.env.ROULETTE === 'off';

/** Stand für den Browser. Auch ohne Eintrag im Buch, damit er weiß, ob das Rad offen ist. */
export const rouletteView = (ledger: EconomyLedgerDTO): RouletteView => ({
  ...structuredClone(ledger.roulette ?? emptyRoulette()),
  ...(rouletteOff() ? { off: true } : {}),
});

/** Zufall, den niemand aus früheren Drehungen vorausberechnen kann. */
const fairRandom = (): number => randomInt(2 ** 40) / 2 ** 40;

/** Marschskin kaufen, verdiente Skins an- und ablegen. */
function runSkinCommand(ledger: EconomyLedgerDTO, cmd: EconomyCommandRequest): Result {
  const state = ledger.roulette ?? emptyRoulette();
  if (cmd.type === 'ruler_skin_buy') {
    if (state.ownsMarch) return no('owned', 'Dieser Skin gehört dir schon.');
    if (state.points < ROULETTE.marchSkin) return no('ruler_points', 'Nicht genügend Herrscherpunkte.');
    ledger.roulette = { ...state, points: state.points - ROULETTE.marchSkin, ownsMarch: true, wearsMarch: true };
    return { ok: true };
  }
  const choice = SKIN_CHOICES.find((c) => c === cmd.targetId);
  if (!choice) return no('invalid_offer', 'Unbekannter Skin.');
  const next = chooseSkin(state, choice);
  if (!next) return no('skin_locked', 'Dieser Skin ist noch nicht freigeschaltet.');
  ledger.roulette = next;
  return { ok: true };
}

/** Prüft erst alles und verändert das Buch dann. */
export function runRouletteCommand(ledger: EconomyLedgerDTO, cmd: EconomyCommandRequest, nowMs: number, rand: () => number = fairRandom): Result {
  if (cmd.type === 'ruler_skin_buy' || cmd.type === 'skin_select') return runSkinCommand(ledger, cmd);
  if (!ledger.vip) return no('no_vip', 'VIP-Konto noch nicht abgeglichen.');
  if (getVipRule(ledger.vip.points).level < ROULETTE.minVip) return no('vip_level', 'Deine VIP-Stufe reicht dafür noch nicht.');
  const count = Number(cmd.count ?? 1);
  if (!Number.isInteger(count) || count < 1 || count > ROULETTE.maxCount) return no('invalid_count', 'Ungültige Anzahl.');
  const state = ledger.roulette ?? emptyRoulette();

  if (cmd.type === 'ruler_shop_buy') {
    const good = RULER_GOODS.find((g) => g.item === cmd.targetId);
    if (!good) return no('invalid_offer', 'Unbekanntes Angebot.');
    if (!ledger.inventory) return no('not_synced', 'Rucksack ist noch nicht abgeglichen.');
    if (rulerGoodLeft(good, state, nowMs) < count) return no('sold_out', 'So viele gibt es diese Woche nicht mehr.');
    if (state.points < good.price * count) return no('ruler_points', 'Nicht genügend Herrscherpunkte.');
    const week = weekIndex(nowMs);
    const bought = state.week === week ? state.bought : {};
    ledger.roulette = { ...state, points: state.points - good.price * count, week, bought: { ...bought, [good.item]: (bought[good.item] || 0) + count } };
    ledger.inventory[good.item] = (ledger.inventory[good.item] || 0) + good.n * count;
    return { ok: true, shopBought: { item: good.item, n: good.n * count } };
  }

  if (rouletteOff()) return no('roulette_off', 'Das Roulette ist zurzeit geschlossen.');
  if (!isRouletteColor(cmd.targetId)) return no('invalid_offer', 'Unbekanntes Angebot.');
  if (rouletteSpinsLeft(state, nowMs) < count) return no('daily_limit', 'So viele Drehungen hast du heute nicht mehr.');
  if (rouletteStakeable(ledger.vip.points) < ROULETTE.stake * count) return no('vip_points', 'Nicht genügend einsetzbare VIP-Punkte.');
  const next = addSpins(state, count, nowMs);
  const spins: RouletteSpin[] = [];
  for (let i = 0; i < count; i++) {
    const spin = spinRoulette(cmd.targetId, next.fragments, rand);
    next.points += spin.points;
    next.fragments += spin.fragments;
    spins.push(spin);
  }
  ledger.vip.points -= ROULETTE.stake * count;
  ledger.roulette = next;
  return { ok: true, rouletteSpins: spins };
}
