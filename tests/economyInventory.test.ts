import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import {
  ITEM_CLAIM_LIMITS_PER_HOUR,
  reconcileEconomy,
  sanitizeClaims,
  sanitizeInventory,
  sanitizeLedger,
} from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = 1_800_000_000_000;
const UID = 'guest_rucksack1';

function blob(inventory?: Record<string, number>, extra: Record<string, unknown> = {}) {
  return {
    resources: { meat: 5000, wood: 5000, stone: 5000, fur: 5000 },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: {
      bonfire: { level: 3, workers: 0 },
      hut: { level: 2, workers: 0 },
      hunter: { level: 2, workers: 0 },
      lumber: { level: 2, workers: 0 },
    },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    ...(inventory ? { inventory } : {}),
    ...extra,
  };
}

function first(inv?: Record<string, number>): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(inv), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

function sync(prev: EconomyLedgerDTO, inv: Record<string, number> | undefined, claims: unknown[] = [], now = T0 + 10_000) {
  const r: any = reconcileEconomy(prev, blob(inv), claims, UID, now, { authoritative: true });
  assert.ok(r.ok);
  return r as { ledger: EconomyLedgerDTO; response: any };
}

test('Rucksack: erster Abgleich übernimmt den gemeldeten Bestand einmalig', () => {
  const l = first({ speedup5m: 3, crate_meat: 2 });
  assert.deepEqual(l.inventory, { speedup5m: 3, crate_meat: 2 });
});

test('Rucksack: ohne gemeldeten Rucksack bleibt das Buch ohne Rucksack (alter Browser)', () => {
  const l = first(undefined);
  assert.equal(l.inventory, undefined);
  const r = sync(l, undefined);
  assert.equal(r.ledger.inventory, undefined);
});

test('Rucksack: altes Buch ohne Rucksack übernimmt ihn beim nächsten Abgleich', () => {
  const l = first(undefined);
  const r = sync(l, { speedup5m: 4 });
  assert.deepEqual(r.ledger.inventory, { speedup5m: 4 });
  assert.deepEqual(r.response.inventoryCorrections, {});
});

test('Rucksack: ohne Gutschrift erfundene Gegenstände werden abgelehnt', () => {
  const l = first({ speedup5m: 1 });
  const r = sync(l, { speedup5m: 50, goldenBones: 9 });
  assert.deepEqual(r.ledger.inventory, { speedup5m: 1 });
  assert.equal(r.response.inventoryCorrections.speedup5m, -49);
  assert.equal(r.response.inventoryCorrections.goldenBones, -9);
});

test('Rucksack: weniger gemeldet (verbraucht) wird vom Server übernommen', () => {
  const l = first({ speedup5m: 5 });
  const r = sync(l, { speedup5m: 2 });
  assert.deepEqual(r.ledger.inventory, { speedup5m: 2 });
  const again = sync(r.ledger, { speedup5m: 5 }, [], T0 + 20_000);
  assert.deepEqual(again.ledger.inventory, { speedup5m: 2 }, 'zurückgeholter Bestand wird nicht geglaubt');
});

test('Rucksack: Gutschrift mit Grund-Code wird zugelassen, nur einmal und mit Stundenlimit', () => {
  const l = first({});
  const claim = { id: 'c1', reason: 'hunt_loot', amounts: {}, items: { speedup5m: 3 } };
  const r1 = sync(l, { speedup5m: 3 }, [claim]);
  assert.deepEqual(r1.ledger.inventory, { speedup5m: 3 });
  assert.deepEqual(r1.response.claimResults, [{ id: 'c1', status: 'approved' }]);
  // dieselbe Kennung noch einmal: keine zweite Gutschrift
  const r2 = sync(r1.ledger, { speedup5m: 6 }, [claim], T0 + 20_000);
  assert.equal(r2.response.claimResults[0].status, 'duplicate');
  assert.deepEqual(r2.ledger.inventory, { speedup5m: 3 });
  // Stundenlimit
  const limit = ITEM_CLAIM_LIMITS_PER_HOUR.hunt_loot;
  const big = { id: 'c2', reason: 'hunt_loot', amounts: {}, items: { speedup5m: limit + 100 } };
  const r3 = sync(r2.ledger, { speedup5m: 3 + limit + 100 }, [big], T0 + 30_000);
  assert.equal(r3.response.claimResults[0].status, 'partial');
  assert.equal(r3.ledger.inventory!.speedup5m, 3 + (limit - 3));
});

test('Rucksack: unbekannter Grund-Code zählt als "other" mit kleinem Limit', () => {
  const l = first({});
  const claim = { id: 'x1', reason: 'erfunden', amounts: {}, items: { goldenBones: 1000 } };
  const r = sync(l, { goldenBones: 1000 }, [claim]);
  assert.equal(r.ledger.inventory!.goldenBones, ITEM_CLAIM_LIMITS_PER_HOUR.other);
});

test('Rucksack: Beschleuniger-Befehl braucht den Gegenstand und verbraucht ihn', () => {
  let l = first({ speedup5m: 1 });
  const s: any = executeEconomyCommand(l, UID, { type: 'build_start', buildingId: 'quarry' }, {}, T0 + 1000);
  assert.equal(s.response.ok, true);
  l = s.ledger;
  const a: any = executeEconomyCommand(l, UID, { type: 'build_speedup_item', itemId: 'speedup5m', buildingId: 'quarry' }, {}, T0 + 2000);
  assert.equal(a.response.ok, true);
  assert.equal(a.ledger.inventory.speedup5m ?? 0, 0);
  // zweiter Versuch ohne Gegenstand
  const l2 = executeEconomyCommand(a.ledger, UID, { type: 'build_start', buildingId: 'hunter' }, {}, T0 + 3000);
  const b: any = executeEconomyCommand(l2.ledger, UID, { type: 'build_speedup_item', itemId: 'speedup5m', buildingId: 'hunter' }, {}, T0 + 4000);
  if (l2.response.ok) {
    assert.equal(b.response.ok, false);
    assert.equal(b.response.code, 'no_item');
  }
});

test('Rucksack: Beschleuniger ohne Rucksack-Eintrag wird abgelehnt (nicht erfunden)', () => {
  const l = first({ crate_meat: 1 });
  const s: any = executeEconomyCommand(l, UID, { type: 'build_start', buildingId: 'quarry' }, {}, T0 + 1000);
  const a: any = executeEconomyCommand(s.ledger, UID, { type: 'build_speedup_item', itemId: 'speedup5m', buildingId: 'quarry' }, {}, T0 + 2000);
  assert.equal(a.response.ok, false);
  assert.equal(a.response.code, 'no_item');
  assert.equal(a.ledger.build.slot1.buildingId, 'quarry', 'Bau läuft unverändert weiter');
});

test('Rucksack: Bau-Belohnung (Knochen, Goldener Knochen, Beschleuniger) landet im Server-Rucksack', () => {
  let l = first({});
  const s: any = executeEconomyCommand(l, UID, { type: 'build_start', buildingId: 'quarry' }, {}, T0 + 1000);
  const endsAt = s.ledger.build.slot1.endsAt;
  const r = sync(s.ledger, {}, [], endsAt + 1000);
  assert.equal(r.response.completed.length, 1);
  assert.equal(r.ledger.inventory!.bones, 1);
  assert.equal(r.response.inventory.bones, 1);
  // Browser kennt die Belohnung beim Bericht noch nicht: das ist keine Ausgabe, die Belohnung bleibt
  assert.deepEqual(r.response.inventoryCorrections, {});
  // Browser meldet sie im nächsten Abgleich
  const r2 = sync(r.ledger, { bones: 1 }, [], endsAt + 11_000);
  assert.equal(r2.ledger.inventory!.bones, 1);
});

test('Rucksack: Feuerschalter aus verändert den Rucksack nicht', () => {
  const l = first({ speedup5m: 2 });
  const r: any = reconcileEconomy(l, blob({ speedup5m: 99 }), [], UID, T0 + 10_000, { authoritative: false });
  assert.deepEqual(r.ledger.inventory, { speedup5m: 2 });
  assert.equal(r.response.inventory, undefined);
});

test('Rucksack: Speichern und Laden (sanitizeLedger), kaputte Einträge fliegen raus', () => {
  const l = first({ speedup5m: 2 });
  const back = sanitizeLedger(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(back!.inventory, { speedup5m: 2 });
  assert.deepEqual(sanitizeInventory({ ok_1: 3, 'böse id': 5, neg: -2, nan: 'x', flt: 2.9 }), { ok_1: 3, flt: 2 });
  assert.equal(sanitizeInventory([1, 2]), undefined);
  assert.equal(sanitizeInventory(null), undefined);
  const claims = sanitizeClaims([{ id: 'a', reason: 'crate', amounts: {}, items: { x: 2, 'y z': 1 } }]);
  assert.deepEqual(claims[0].items, { x: 2 });
});

test('Rucksack: Bau-Belohnung kommt auch zustande, wenn ein Befehl den Ausbau abschließt', () => {
  const l = first({ speedup5m: 1 });
  const s: any = executeEconomyCommand(l, UID, { type: 'build_start', buildingId: 'quarry' }, {}, T0 + 1000);
  const endsAt = s.ledger.build.slot1.endsAt;
  const hunter: any = executeEconomyCommand(s.ledger, UID, { type: 'build_start', buildingId: 'hunter' }, {}, endsAt + 1000);
  assert.equal(hunter.response.completed.length, 1);
  assert.equal(hunter.ledger.inventory.bones, 1);
  assert.equal(hunter.response.inventory.bones, 1);
  assert.equal(hunter.ledger.inventory.speedup5m, 1);
});

test('open_crate: Server zählt die Kisten ab und schreibt Rohstoffe gut', () => {
  const l = first({ crateWood: 3 });
  const r: any = executeEconomyCommand(l, UID, { type: 'open_crate', itemId: 'crateWood', count: 2 }, {}, T0 + 1000);
  assert.equal(r.response.ok, true);
  assert.equal(r.response.crateCount, 2);
  assert.deepEqual(r.response.crateGain, { wood: 240 });
  assert.equal(r.ledger.inventory.crateWood, 1);
  assert.ok(r.ledger.resources.wood >= 5000 + 240 - 1, 'Holz wurde gutgeschrieben');
  assert.ok(r.ledger.resources.wood <= l.resources.wood + 240 + 50);
});

test('open_crate: mehr als vorhanden wird auf den Bestand begrenzt, ohne Kiste abgelehnt', () => {
  const l = first({ crateStone: 1 });
  const r: any = executeEconomyCommand(l, UID, { type: 'open_crate', itemId: 'crateStone', count: 99 }, {}, T0 + 1000);
  assert.equal(r.response.crateCount, 1);
  assert.deepEqual(r.response.crateGain, { stone: 100 });
  const again: any = executeEconomyCommand(r.ledger, UID, { type: 'open_crate', itemId: 'crateStone', count: 1 }, {}, T0 + 2000);
  assert.equal(again.response.ok, false);
  assert.equal(again.response.code, 'no_item');
});

test('open_crate: unbekannte Kiste, Beschleuniger als Kiste und fehlender Rucksack werden abgelehnt', () => {
  const l = first({ crateFur: 1, speedup5m: 5 });
  assert.equal((executeEconomyCommand(l, UID, { type: 'open_crate', itemId: 'goldenBones' }, {}, T0 + 1000) as any).response.code, 'invalid_item');
  assert.equal((executeEconomyCommand(l, UID, { type: 'open_crate', itemId: 'speedup5m' }, {}, T0 + 1000) as any).response.code, 'invalid_item');
  const noInv = first(undefined);
  assert.equal((executeEconomyCommand(noInv, UID, { type: 'open_crate', itemId: 'crateFur' }, {}, T0 + 1000) as any).response.code, 'no_inventory');
});

test('Heldenerfahrung: große Mengen pro Stunde sind erlaubt (Mindestgrenze)', () => {
  const l = first({});
  const claim = { id: 'xp1', reason: 'expedition_loot', amounts: {}, items: { heroXp: 5000 } };
  const r = sync(l, { heroXp: 5000 }, [claim]);
  assert.equal(r.ledger.inventory!.heroXp, 5000);
});
