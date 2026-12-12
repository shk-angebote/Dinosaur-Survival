import test from 'node:test';
import assert from 'node:assert/strict';
import { overlayLedgerOnState } from '../src/server/saveOverlay.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
function ledger(): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 1000, wood: 2000, stone: 3000, fur: 4000 }, ember: 80, morale: 90,
    pop: { total: 10, growthProgress: 0.5, injured: 2, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 1 }, marketplace: { level: 2, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 77, inventory: { bones: 3 }, vipPoints: 40,
    troopTiers: { slinger: { 1: 10 }, clubman: {}, dinorider: {} }, heroes: { zara: { unlocked: true, level: 1, stars: 1 } },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0,
  }, [], 'u', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

test('Ohne Buch bleibt der Spielstand unverändert (selbes Objekt)', () => {
  const s = { resources: { wood: 5 }, tribe: 'x' };
  assert.equal(overlayLedgerOnState(s, undefined), s);
});

test('Gefälschter Spielstand: Wirtschaftswerte kommen aus dem Buch, Profil bleibt', () => {
  const l = ledger();
  const forged = {
    tribeProfile: { name: 'Meine Horde' }, settings: { sound: false }, mailbox: [{ id: 1 }],
    resources: { meat: 9e9, wood: 9e9, stone: 9e9, fur: 9e9 }, ember: 1, morale: 1,
    pop: { total: 9999, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    sapphires: 999999, inventory: { bones: 99999 }, vipPoints: 99999, stamina: 900,
    buildings: { bonfire: { level: 30, workers: 99, customFlag: true }, hut: { level: 9, workers: 0 }, zzz_unbekannt: { level: 3, workers: 0 } },
  };
  const out: any = overlayLedgerOnState(forged, l);
  assert.deepEqual(out.resources, l.resources);
  assert.equal(out.ember, l.ember);
  assert.equal(out.morale, 90);
  assert.equal(out.pop.total, 10);
  assert.equal(out.pop.injured, 2);
  assert.equal(out.sapphires, 77);
  assert.deepEqual(out.inventory, { bones: 3 });
  assert.equal(out.vipPoints, 40);
  assert.equal(out.stamina, l.world!.stamina);
  assert.equal(out.buildings.bonfire.level, 5);
  assert.equal(out.buildings.bonfire.workers, 1);
  assert.equal(out.buildings.bonfire.customFlag, true, 'fremde Felder im Gebäude bleiben');
  assert.deepEqual(out.buildings.hut, { level: l.buildings.hut.level, workers: l.buildings.hut.workers }, 'gefälschte Gebäudestufe wird überschrieben');
  assert.equal(l.buildings.hut.level < 9, true);
  assert.deepEqual(out.buildings.zzz_unbekannt, { level: 3, workers: 0 }, 'Gebäude, die das Buch nicht kennt, bleiben');
  assert.deepEqual(out.tribeProfile, { name: 'Meine Horde' });
  assert.deepEqual(out.settings, { sound: false });
  assert.deepEqual(out.mailbox, [{ id: 1 }]);
  assert.equal(forged.resources.meat, 9e9, 'Original wird nicht verändert');
});

test('Zweites Gerät: gespeicherter alter Stand wird auf den Buchstand gehoben', () => {
  const l = ledger();
  l.resources.wood = 5555;
  const out: any = overlayLedgerOnState({ resources: { meat: 1, wood: 1, stone: 1, fur: 1 }, ember: 10, morale: 10, pop: { total: 1 } }, l);
  assert.equal(out.resources.wood, 5555);
  assert.equal(out.pop.total, 10);
});
