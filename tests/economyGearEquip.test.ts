import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_equip1';
const g = (id: string, slot: string, role: string, rarity = 'blue') => ({ id, slot, role, rarity });

function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 10, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, vipPoints: 0,
    inventory: { gearChest: 0, heroXp: 0 },
    heroes: { zara: { unlocked: true }, brak: { unlocked: true }, krag: { unlocked: false } }, // zara=ranged, brak/krag=melee
    equipmentBag: [g('w1', 'waffe', 'ranged'), g('w2', 'waffe', 'ranged'), g('h1', 'helm', 'ranged'), g('m1', 'waffe', 'melee')],
    ...over,
  };
}
function first(over: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;

test('Anlegen: passende Rolle, ersetzt den alten Gegenstand im selben Platz', () => {
  let r = cmd(first(), { type: 'gear_equip', heroId: 'zara', itemId: 'w1' });
  assert.ok(r.response.ok);
  assert.equal(r.ledger.heroes.zara.equipped.waffe, 'w1');
  r = cmd(r.ledger, { type: 'gear_equip', heroId: 'zara', itemId: 'w2' });
  assert.equal(r.ledger.heroes.zara.equipped.waffe, 'w2');
});

test('Anlegen: falsche Rolle, gesperrter Held, unbekannt, schon angelegt', () => {
  const l = first();
  assert.equal(cmd(l, { type: 'gear_equip', heroId: 'zara', itemId: 'm1' }).response.code, 'wrong_role');
  assert.equal(cmd(l, { type: 'gear_equip', heroId: 'krag', itemId: 'm1' }).response.code, 'locked');
  assert.equal(cmd(l, { type: 'gear_equip', heroId: 'zara', itemId: 'fake' }).response.code, 'unknown_item');
  assert.equal(cmd(l, { type: 'gear_equip', heroId: 'nix', itemId: 'w1' }).response.code, 'unknown_hero');
  const a = cmd(l, { type: 'gear_equip', heroId: 'brak', itemId: 'm1' });
  assert.ok(a.response.ok);
  assert.equal(cmd(a.ledger, { type: 'gear_equip', heroId: 'brak', itemId: 'm1' }).response.code, 'in_use');
});

test('Ablegen: einzeln und alles; ungültiger Platz', () => {
  let r = cmd(first(), { type: 'gear_equip', heroId: 'zara', itemId: 'w1' });
  r = cmd(r.ledger, { type: 'gear_equip', heroId: 'zara', itemId: 'h1' });
  assert.equal(cmd(r.ledger, { type: 'gear_unequip', heroId: 'zara', slot: 'x' }).response.code, 'invalid_slot');
  const u = cmd(r.ledger, { type: 'gear_unequip', heroId: 'zara', slot: 'waffe' });
  assert.equal(u.ledger.heroes.zara.equipped.waffe, null);
  assert.equal(u.ledger.heroes.zara.equipped.helm, 'h1');
  const all = cmd(u.ledger, { type: 'gear_unequip_all', heroId: 'zara' });
  assert.equal(all.ledger.heroes.zara.equipped.helm, null);
});

test('Zerlegen: angelegter Gegenstand wird abgelehnt', () => {
  const r = cmd(first(), { type: 'gear_equip', heroId: 'zara', itemId: 'w1' });
  assert.equal(cmd(r.ledger, { type: 'gear_dismantle', itemId: 'w1' }).response.code, 'in_use');
  assert.ok(cmd(r.ledger, { type: 'gear_dismantle', itemId: 'w2' }).response.ok);
});

test('Übernahme: Bericht-Ausrüstung wird geprüft (falsche Rolle, doppelt, gesperrter Held)', () => {
  const l = first({
    heroes: {
      zara: { unlocked: true, equipped: { waffe: g('w1', 'waffe', 'ranged'), helm: g('m1', 'helm', 'melee') } },
      mira: { unlocked: true, equipped: { waffe: g('w1', 'waffe', 'ranged') } },
      krag: { unlocked: false, equipped: { waffe: g('m1', 'waffe', 'melee') } },
    },
    equipmentBag: [g('m1', 'waffe', 'melee')],
  });
  assert.equal(l.heroes!.zara.equipped!.waffe, 'w1');
  assert.equal(l.heroes!.zara.equipped!.helm, null, 'falscher Platz/Rolle');
  assert.equal(l.heroes!.mira.equipped!.waffe, null, 'doppelt vergeben');
  assert.equal(l.heroes!.krag.equipped!.waffe, null, 'Held gesperrt');
});

test('Abgleich: erfundene Ausrüstung im Bericht wird nach der Übernahme ignoriert', () => {
  const l = first();
  const r: any = reconcileEconomy(l, blob({ heroes: { zara: { unlocked: true, equipped: { waffe: g('w1', 'waffe', 'ranged') } } } }), [], UID, T0 + 5000, { authoritative: true });
  assert.ok(r.ok);
  assert.ok(r.ok);
});

test('Späte Übernahme: Buch ohne Ausrüstungsfeld bekommt sie einmalig aus dem Bericht', () => {
  const l = first();
  delete (l as any).gear;
  for (const h of Object.values(l.heroes!)) delete (h as any).equipped;
  const r: any = reconcileEconomy(l, blob({ heroes: { zara: { unlocked: true, equipped: { waffe: g('w1', 'waffe', 'ranged') } } } }), [], UID, T0 + 5000, { authoritative: true });
  assert.equal(r.response.heroes.zara.equipped.waffe, 'w1');
});

test('Übernahme: richtiger Platz, aber falsche Rolle wird entfernt', () => {
  const l = first({
    heroes: { zara: { unlocked: true, equipped: { waffe: g('m1', 'waffe', 'melee') } } },
    equipmentBag: [g('m1', 'waffe', 'melee')],
  });
  assert.equal(l.heroes!.zara.equipped!.waffe, null);
});

test('Kein Nachtrag: Buch MIT Verzeichnis übernimmt keine Ausrüstung aus späteren Berichten', () => {
  const l = first();
  for (const h of Object.values(l.heroes!)) delete (h as any).equipped;
  const r: any = reconcileEconomy(l, blob({ heroes: { zara: { unlocked: true, equipped: { waffe: g('w1', 'waffe', 'ranged') } } } }), [], UID, T0 + 5000, { authoritative: true });
  assert.equal(r.response.heroes.zara.equipped.waffe, null);
  assert.ok(r.response.heroes.brak.equipped, 'leeres Feld wird ergänzt');
});
