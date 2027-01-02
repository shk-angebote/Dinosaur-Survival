import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { gearItemPower } from '../src/shared/combatPower.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { gearEnhanceXpRequired, gearMasteryDodoRequired, gearStages, MAX_FODDER_PER_ACTION, pickFodder, gearReforgeRefund, simulateEnhance, gearFodderXp } from '../src/shared/gearRules.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_forge1';
const g = (id: string, rarity = 'grey', extra: Record<string, unknown> = {}): any => ({ id, slot: 'waffe', role: 'ranged', rarity, plus: 0, mastery: 0, ...extra });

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
  assert.equal(gearEnhanceXpRequired(0), 10);
  assert.equal(gearEnhanceXpRequired(2), 40);
  assert.deepEqual([0, 1, 10, 19].map(gearMasteryDodoRequired), [10, 20, 110, 200]);
  assert.deepEqual(simulateEnhance(0, 0, 9), { plus: 0, xp: 9 });
  assert.deepEqual(simulateEnhance(0, 0, 10), { plus: 1, xp: 0 });
  assert.deepEqual(simulateEnhance(0, 5, 40), { plus: 2, xp: 10 });
  assert.equal(gearFodderXp('blue', 30), 100);
  assert.deepEqual(gearReforgeRefund(0, 0, 0, 0, 0), { canReforge: false, refundLarge: 0, refundSmall: 0, refundDodo: 0 });
  assert.deepEqual(gearReforgeRefund(5, 2, 3, 500, 20), { canReforge: true, refundLarge: 2, refundSmall: 5, refundDodo: 10 });
});

test('Verstärken: Amethysten und Opfer-Teile geben XP, Stufe steigt, Material weg', () => {
  const l = first();
  const r = cmd(l, { type: 'gear_enhance', itemId: 't', smallAmethyst: 5, largeAmethyst: 1, itemIds: ['f1', 'f2'] });
  assert.ok(r.response.ok, JSON.stringify(r.response));
  // 5*10 + 100 + 15 + 35 = 200 XP: Kosten 10,25,40,55,70 = 200 -> +5, Rest 0
  assert.equal(r.ledger.gear.t.plus, 5);
  assert.equal(r.ledger.gear.t.mastery, 0, 'das Level bleibt');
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
  const maxed = first({ equipmentBag: [g('m', 'blue', { plus: 100 })] });
  assert.equal(cmd(maxed, { type: 'gear_enhance', itemId: 'm', smallAmethyst: 1 }).response.code, 'max_level');
});

test('Level: kostet nur Dodo-Runen, keine Teile, und lässt die + Stufe in Ruhe', () => {
  const l = first();
  const r = cmd(l, { type: 'gear_mastery', itemId: 't', itemIds: ['gold1'] });
  assert.ok(r.response.ok);
  assert.equal(r.ledger.gear.t.mastery, 1);
  assert.equal(r.ledger.gear.t.plus, 0);
  assert.equal(r.ledger.gear.t.investedDodo, 10);
  assert.equal(r.ledger.inventory.dodoEssence, 90);
  assert.ok(r.ledger.gear.gold1, 'ein mitgeschicktes Teil (alter Browser) wird nicht geopfert');
  assert.equal(cmd(r.ledger, { type: 'gear_mastery', itemId: 't' }).ledger.inventory.dodoEssence, 70);
  assert.equal(cmd(first({}, { dodoEssence: 5 }), { type: 'gear_mastery', itemId: 't' }).response.code, 'no_item');
});

test('Von Level 0 bis 20: 2.100 Dodo-Runen, danach Schluss ohne Abzug', () => {
  let l = first({}, { dodoEssence: 2_300 });
  for (let i = 0; i < 20; i++) { const r = cmd(l, { type: 'gear_mastery', itemId: 't' }); assert.ok(r.response.ok); l = r.ledger; }
  assert.equal(l.gear!.t.mastery, 20);
  assert.equal(l.inventory!.dodoEssence, 200);
  const r = cmd(l, { type: 'gear_mastery', itemId: 't' });
  assert.equal(r.response.code, 'max_level');
  assert.equal(r.ledger.inventory.dodoEssence, 200);
});

test('Alte Teile: Ihre Zahl wird zur + Stufe, das Level beginnt bei 0, kein Teil wird schwächer', () => {
  assert.deepEqual([undefined, 1, 2, 57, 100].map((level) => gearStages({ level }).plus), [0, 0, 2, 57, 100]);
  for (let level = 1; level <= 100; level++) {
    const before = Math.round(1300 * (1 + (level - 1) * 0.12) * (1 + [[20, 20], [40, 7.5], [60, 30], [80, 15]].reduce((s, [at, pct]) => s + (level >= at ? pct : 0), 0) / 100));
    assert.ok(gearItemPower({ rarity: 'gold', level } as never) >= before, `Level ${level}`);
  }
  const old: any = structuredClone(first());
  old.gear.t = { id: 't', slot: 'waffe', role: 'ranged', rarity: 'blue', name: '', level: 57, enhanceXp: 12, investedXp: 900, investedDodo: 40 };
  const t = sanitizeLedger(old)!.gear!.t;
  assert.deepEqual([t.plus, t.mastery, t.level, t.enhanceXp, t.investedXp, t.investedDodo], [57, 0, undefined, 12, 900, 40]);
  // Ein zweites Laden ändert nichts mehr
  assert.deepEqual(sanitizeLedger(structuredClone({ ...old, gear: { t } }))!.gear!.t, t);
});

test('Neu-Schmieden: setzt auf +0 und Level 0 und erstattet die Hälfte', () => {
  const l = first({ equipmentBag: [g('x', 'blue', { plus: 5, mastery: 2, enhanceXp: 3, investedEnhanceXp: 500, investedDodoEssence: 20 })] }, { amethystSmall: 0, amethystLarge: 0, dodoEssence: 0 });
  const r = cmd(l, { type: 'gear_reforge', itemId: 'x' });
  assert.ok(r.response.ok);
  assert.deepEqual(r.response.gearRefund, { large: 2, small: 5, dodo: 10 });
  assert.deepEqual([r.ledger.gear.x.plus, r.ledger.gear.x.mastery], [0, 0]);
  assert.equal(r.ledger.gear.x.investedXp, 0);
  assert.equal(r.ledger.inventory.amethystLarge, 2);
  assert.equal(r.ledger.inventory.dodoEssence, 10);
  assert.equal(cmd(r.ledger, { type: 'gear_reforge', itemId: 'x' }).response.code, 'nothing_to_reforge');
});

test('Übernahme: Stufen kommen einmalig aus dem Bericht; erfundene Stufen danach ignoriert', () => {
  const l = first({ equipmentBag: [g('x', 'blue', { plus: 7, mastery: 3, enhanceXp: 4 })] });
  assert.deepEqual([l.gear!.x.plus, l.gear!.x.mastery], [7, 3]);
  const r: any = reconcileEconomy(l, blob({ equipmentBag: [g('x', 'blue', { plus: 100, mastery: 20 })] }), [], UID, T0 + 5000, { authoritative: true });
  assert.deepEqual([r.response.gear.x.plus, r.response.gear.x.mastery], [7, 3]);
});

test('Späte Übernahme: Verzeichnis ohne Stufen bekommt sie einmalig', () => {
  const l = first({ equipmentBag: [g('x', 'blue', { plus: 7 })] });
  delete l.gear!.x.plus;
  const r: any = reconcileEconomy(l, blob({ equipmentBag: [g('x', 'blue', { plus: 9 })] }), [], UID, T0 + 5000, { authoritative: true });
  assert.equal(r.response.gear.x.plus, 9);
  const r2: any = reconcileEconomy(r.ledger, blob({ equipmentBag: [g('x', 'blue', { plus: 50 })] }), [], UID, T0 + 9000, { authoritative: true });
  assert.equal(r2.response.gear.x.plus, 9);
});

test('Schnellauswahl: einfache Teile zuerst, keine mythischen, keine mit Dodo-Runen, nichts über +100 hinaus', () => {
  const bag = [g('p', 'purple'), g('gold', 'gold'), g('a', 'grey'), g('rune', 'grey', { mastery: 1 }), g('t', 'grey')];
  assert.deepEqual(pickFodder(g('t', 'blue'), bag), ['a', 'p']);
  assert.deepEqual(pickFodder(g('t', 'blue', { plus: 100 }), bag), []);
  // +99 braucht 1.495 XP: ein einziges graues Teil genügt, wenn nur noch wenig fehlt
  assert.deepEqual(pickFodder(g('t', 'blue', { plus: 99, enhanceXp: 1494 }), bag), ['a']);
  assert.equal(pickFodder(g('t', 'blue'), Array.from({ length: 900 }, (_, i) => g(`x${i}`, 'grey'))).length, MAX_FODDER_PER_ACTION);
});

test('Aufwerten: 300 Teile auf einmal zählen alle, wie in der Vorschau', () => {
  const l: any = structuredClone(first());
  for (let i = 0; i < 300; i++) l.gear[`f${i}`] = { ...structuredClone(l.gear.t), id: `f${i}`, rarity: 'purple' };
  const ids = pickFodder(l.gear.t, Object.values<any>(l.gear).filter((x) => String(x.id).startsWith('f')));
  assert.equal(ids.length, 300);
  const want = simulateEnhance(0, 0, 300 * gearFodderXp('purple', 0));
  const r = cmd(l, { type: 'gear_enhance', itemId: 't', itemIds: ids });
  assert.ok(r.response.ok);
  assert.equal(r.ledger.gear.t.plus, want.plus);
});
