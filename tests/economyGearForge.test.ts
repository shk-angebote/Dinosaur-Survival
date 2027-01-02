import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { gearEnhanceXpRequired, gearMasteryDodoRequired, gearMasteryGoldRequired, gearReforgeRefund, simulateEnhance, gearFodderXp } from '../src/shared/gearRules.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_forge1';
const g = (id: string, rarity = 'grey', extra: Record<string, unknown> = {}) => ({ id, slot: 'waffe', role: 'ranged', rarity, level: 1, ...extra });

function blob(over: Record<string, unknown> = {}, inv: Record<string, number> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 10, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, vipPoints: 0,
    inventory: { amethystSmall: 50, amethystLarge: 5, dodoEssence: 100, heroXp: 0, ...inv },
    heroes: { zara: { unlocked: true } },
    equipmentBag: [g('t', 'blue'), g('f1', 'grey'), g('f2', 'green'), g('gold1', 'gold'), g('gold2', 'gold'), g('gold3', 'gold')],
    ...over,
  };
}
function first(over: Record<string, unknown> = {}, inv: Record<string, number> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over, inv), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;

test('Regeln: Kosten, Opfer-Zahlen, Aufstiegsrechnung', () => {
  assert.equal(gearEnhanceXpRequired(1), 10);
  assert.equal(gearEnhanceXpRequired(3), 40);
  assert.deepEqual([1, 9, 10, 24, 25, 49, 50, 74, 75].map(gearMasteryGoldRequired), [1, 1, 2, 2, 3, 3, 4, 4, 5]);
  assert.deepEqual([1, 5, 6, 100].map(gearMasteryDodoRequired), [10, 10, 20, 200]);
  assert.deepEqual(simulateEnhance(1, 0, 9), { level: 1, xp: 9 });
  assert.deepEqual(simulateEnhance(1, 0, 10), { level: 2, xp: 0 });
  assert.deepEqual(simulateEnhance(1, 5, 40), { level: 3, xp: 10 });
  assert.equal(gearFodderXp('blue', 30), 100);
  assert.deepEqual(gearReforgeRefund(1, 0, 0, 0), { canReforge: false, refundLarge: 0, refundSmall: 0, refundDodo: 0 });
  assert.deepEqual(gearReforgeRefund(5, 3, 500, 20), { canReforge: true, refundLarge: 2, refundSmall: 5, refundDodo: 10 });
});

test('Verstärken: Amethysten und Opfer-Teile geben XP, Stufe steigt, Material weg', () => {
  const l = first();
  const r = cmd(l, { type: 'gear_enhance', itemId: 't', smallAmethyst: 5, largeAmethyst: 1, itemIds: ['f1', 'f2'] });
  assert.ok(r.response.ok, JSON.stringify(r.response));
  // 5*10 + 100 + 15 + 35 = 200 XP: Stufe 1->? Summe Kosten 10,25,40,55,70 = 200 -> Stufe 6, Rest 0
  assert.equal(r.ledger.gear.t.level, 6);
  assert.equal(r.ledger.gear.t.enhanceXp, 0);
  assert.equal(r.ledger.gear.t.investedXp, 200);
  assert.equal(r.ledger.inventory.amethystSmall, 45);
  assert.equal(r.ledger.inventory.amethystLarge, 4);
  assert.equal(r.ledger.gear.f1, undefined);
  assert.equal(r.ledger.gear.f2, undefined);
});

test('Verstärken: Ablehnungen (zu viel Material, nichts, fremdes/angelegtes/doppeltes Opfer, Maximum)', () => {
  const l = first();
  assert.equal(cmd(l, { type: 'gear_enhance', itemId: 't', smallAmethyst: 999 }).response.code, 'no_item');
  assert.equal(cmd(l, { type: 'gear_enhance', itemId: 't' }).response.code, 'nothing_selected');
  assert.equal(cmd(l, { type: 'gear_enhance', itemId: 't', itemIds: ['fake'] }).response.code, 'invalid_fodder');
  assert.equal(cmd(l, { type: 'gear_enhance', itemId: 't', itemIds: ['t'] }).response.code, 'invalid_fodder');
  assert.equal(cmd(l, { type: 'gear_enhance', itemId: 't', itemIds: ['f1', 'f1'] }).response.code, 'invalid_fodder');
  assert.equal(cmd(l, { type: 'gear_enhance', itemId: 'fake', smallAmethyst: 1 }).response.code, 'unknown_item');
  const eq = cmd(l, { type: 'gear_equip', heroId: 'zara', itemId: 'f1' });
  assert.equal(cmd(eq.ledger, { type: 'gear_enhance', itemId: 't', itemIds: ['f1'] }).response.code, 'in_use');
  const maxed = first({ equipmentBag: [g('m', 'blue', { level: 100 })] });
  assert.equal(cmd(maxed, { type: 'gear_enhance', itemId: 'm', smallAmethyst: 1 }).response.code, 'max_level');
});

test('Meisterschaft: Dodoeier plus genau die geforderten Mythischen Teile', () => {
  const l = first();
  const r = cmd(l, { type: 'gear_mastery', itemId: 't', itemIds: ['gold1'] });
  assert.ok(r.response.ok);
  assert.equal(r.ledger.gear.t.level, 2);
  assert.equal(r.ledger.gear.t.investedDodo, 10);
  assert.equal(r.ledger.inventory.dodoEssence, 90);
  assert.equal(r.ledger.gear.gold1, undefined);
  assert.equal(cmd(l, { type: 'gear_mastery', itemId: 't', itemIds: ['f1'] }).response.code, 'invalid_fodder', 'nicht Mythisch');
  assert.equal(cmd(l, { type: 'gear_mastery', itemId: 't', itemIds: ['gold1', 'gold2'] }).response.code, 'invalid_fodder', 'zu viele');
  assert.equal(cmd(l, { type: 'gear_mastery', itemId: 't' }).response.code, 'invalid_fodder', 'zu wenige');
  assert.equal(cmd(first({}, { dodoEssence: 5 }), { type: 'gear_mastery', itemId: 't', itemIds: ['gold1'] }).response.code, 'no_item');
});

test('Neu-Schmieden: setzt auf Stufe 1 und erstattet die Hälfte', () => {
  const l = first({ equipmentBag: [g('x', 'blue', { level: 5, enhanceXp: 3, investedEnhanceXp: 500, investedDodoEssence: 20 })] }, { amethystSmall: 0, amethystLarge: 0, dodoEssence: 0 });
  const r = cmd(l, { type: 'gear_reforge', itemId: 'x' });
  assert.ok(r.response.ok);
  assert.deepEqual(r.response.gearRefund, { large: 2, small: 5, dodo: 10 });
  assert.equal(r.ledger.gear.x.level, 1);
  assert.equal(r.ledger.gear.x.investedXp, 0);
  assert.equal(r.ledger.inventory.amethystLarge, 2);
  assert.equal(r.ledger.inventory.dodoEssence, 10);
  assert.equal(cmd(r.ledger, { type: 'gear_reforge', itemId: 'x' }).response.code, 'nothing_to_reforge');
});

test('Übernahme: Stufen kommen einmalig aus dem Bericht; erfundene Stufen danach ignoriert', () => {
  const l = first({ equipmentBag: [g('x', 'blue', { level: 7, enhanceXp: 4 })] });
  assert.equal(l.gear!.x.level, 7);
  const r: any = reconcileEconomy(l, blob({ equipmentBag: [g('x', 'blue', { level: 100 })] }), [], UID, T0 + 5000, { authoritative: true });
  assert.equal(r.response.gear.x.level, 7);
});

test('Späte Übernahme: Verzeichnis ohne Stufen bekommt sie einmalig', () => {
  const l = first({ equipmentBag: [g('x', 'blue', { level: 7 })] });
  delete (l.gear!.x as any).level;
  const r: any = reconcileEconomy(l, blob({ equipmentBag: [g('x', 'blue', { level: 9 })] }), [], UID, T0 + 5000, { authoritative: true });
  assert.equal(r.response.gear.x.level, 9);
  const r2: any = reconcileEconomy(r.ledger, blob({ equipmentBag: [g('x', 'blue', { level: 50 })] }), [], UID, T0 + 9000, { authoritative: true });
  assert.equal(r2.response.gear.x.level, 9);
});

test('Meisterschaft auf Höchststufe: abgelehnt, Runen und Opfer-Teile bleiben', () => {
  const golds = ['a', 'b', 'c', 'd', 'e'];
  const l = first({ equipmentBag: [g('m', 'gold', { level: 100 }), ...golds.map((id) => g(id, 'gold'))] }, { dodoEssence: 11000 });
  const r = cmd(l, { type: 'gear_mastery', itemId: 'm', itemIds: golds });
  assert.equal(r.response.code, 'max_level');
  assert.equal(r.ledger.inventory.dodoEssence, 11000);
  for (const id of golds) assert.ok(r.ledger.gear[id]);
});
