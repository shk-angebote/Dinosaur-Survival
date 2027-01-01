import { chestsOpenable, clampChests } from '../src/game/chestMarkup.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { extractGearReport, sanitizeGearRegistry } from '../src/server/economyGear.ts';
import { GEAR_RARITY_TABLE, gearDismantleXp, rollGearItem } from '../src/shared/gearRules.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_gear1';
const seq = (...v: number[]) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };

function blob(over: Record<string, unknown> = {}, bonfire = 10) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: bonfire, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, vipPoints: 0,
    inventory: { gearChest: 12, heroXp: 100 },
    heroes: {},
    equipmentBag: [{ id: 'a1', slot: 'waffe', role: 'melee', rarity: 'gold', name: 'x' }, { id: 'a2', slot: 'helm', role: 'tank', rarity: 'grey' }],
    ...over,
  };
}
function first(over: Record<string, unknown> = {}, bonfire = 10): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over, bonfire), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;

test('Regeln: Würfel-Schwellen der Seltenheit und Rolle/Platz', () => {
  const rar = (roll: number) => rollGearItem('x', seq(0, 0, roll)).rarity;
  assert.deepEqual([0.44, 0.46, 0.74, 0.76, 0.89, 0.91, 0.97, 0.99].map(rar), ['grey', 'green', 'green', 'blue', 'blue', 'purple', 'purple', 'gold'].map((x, i) => x));
  const it = rollGearItem('x', seq(0.5, 0.99, 0));
  assert.equal(it.role, 'tank');
  assert.equal(it.slot, 'amulett');
  assert.equal(it.name, 'Felsbrocken-Totem (Gewöhnlich)');
  assert.deepEqual(GEAR_RARITY_TABLE.map((r) => gearDismantleXp(r.key)), [15, 35, 70, 140, 280]);
  assert.equal(gearDismantleXp('x'), 0);
});

test('Übernahme: Tasche und angelegte Teile werden einmalig erfasst, Müll fällt weg', () => {
  const reg = extractGearReport({
    equipmentBag: [{ id: 'b1', slot: 'helm', role: 'melee', rarity: 'blue' }, { id: 'b1', slot: 'helm', role: 'melee', rarity: 'gold' }, { id: 'q', slot: 'x', role: 'melee', rarity: 'blue' }],
    heroes: { zara: { equipped: { waffe: { id: 'e1', slot: 'waffe', role: 'ranged', rarity: 'purple' }, helm: null } } },
  })!;
  assert.deepEqual(Object.keys(reg).sort(), ['b1', 'e1']);
  assert.equal(reg.b1.rarity, 'blue');
  assert.equal(Object.keys(sanitizeGearRegistry({ a: { id: 'z', slot: 'waffe', role: 'melee', rarity: 'gold' } })).length, 1);
  const l = first();
  assert.deepEqual(Object.keys(l.gear!).sort(), ['a1', 'a2']);
});

test('Kiste: Server würfelt, zieht Kisten ab, bucht in Verzeichnis', () => {
  const l = first();
  const r = cmd(l, { type: 'gear_open_chest', count: 3 });
  assert.ok(r.response.ok);
  assert.equal(r.response.gearDrops.length, 3);
  assert.equal(r.ledger.inventory.gearChest, 9);
  assert.equal(Object.keys(r.ledger.gear).length, 5);
  for (const d of r.response.gearDrops) assert.ok(r.ledger.gear[d.id]);
});

test('Kiste: Obergrenze 100, begrenzt auf Vorrat, Signalfeuer-Stufe, keine Kisten', () => {
  const many = cmd(first({ inventory: { gearChest: 250, heroXp: 0 } }), { type: 'gear_open_chest', count: 9999 });
  assert.equal(many.response.gearDrops.length, 100);
  assert.equal(new Set(many.response.gearDrops.map((d: { id: string }) => d.id)).size, 100);
  assert.equal(many.ledger.inventory.gearChest, 150);
  assert.equal(cmd(first({ inventory: { gearChest: 2, heroXp: 0 } }), { type: 'gear_open_chest', count: 10 }).response.gearDrops.length, 2);
  assert.equal(cmd(first({}, 9), { type: 'gear_open_chest', count: 1 }).response.code, 'locked');
  assert.equal(cmd(first({ inventory: { gearChest: 0, heroXp: 0 } }), { type: 'gear_open_chest', count: 1 }).response.code, 'no_item');
});

test('Kistenfenster: höchstens Vorrat, 100 und freier Platz; Eingabe bleibt im Rahmen', () => {
  assert.equal(chestsOpenable(7, 0), 7);
  assert.equal(chestsOpenable(300, 0), 100);
  assert.equal(chestsOpenable(300, 480), 20);
  assert.equal(chestsOpenable(5, 510), 0);
  assert.equal(clampChests('40', 20), 20);
  assert.equal(clampChests('0', 20), 1);
  assert.equal(clampChests('quatsch', 20), 1);
});

test('Zerlegen: XP nach Seltenheit vom Server, Gegenstand weg, zweites Mal abgelehnt', () => {
  const l = first();
  const r = cmd(l, { type: 'gear_dismantle', itemId: 'a1' });
  assert.equal(r.response.gearXp, 280);
  assert.equal(r.ledger.inventory.heroXp, 380);
  assert.equal(r.ledger.gear.a1, undefined);
  assert.equal(cmd(r.ledger, { type: 'gear_dismantle', itemId: 'a1' }).response.code, 'unknown_item');
  assert.equal(cmd(l, { type: 'gear_dismantle', itemId: 'erfunden' }).response.code, 'unknown_item');
});

test('Abgleich: erfundene Gegenstände nach der Übernahme werden ignoriert', () => {
  const l = first();
  const r: any = reconcileEconomy(l, blob({ equipmentBag: [{ id: 'cheat', slot: 'waffe', role: 'melee', rarity: 'gold' }] }), [], UID, T0 + 5000, { authoritative: true });
  assert.ok(r.ok);
  assert.equal(r.response.gear.cheat, undefined);
  assert.ok(r.response.gear.a1);
});
