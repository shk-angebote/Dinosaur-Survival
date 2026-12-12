import test from 'node:test';
import assert from 'node:assert/strict';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { evaluateVolcanoSquad, volcanoReservation } from '../src/server/economyVolcano.ts';
import { sanitizeNodeWorld } from '../src/server/nodeWorld.ts';
import { sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import { heroPower, volcanoSquadPower } from '../src/shared/combatPower.ts';
import { TROOP_RULES, TROOP_TYPES } from '../src/shared/troopRules.ts';
import type { Reservation } from '../src/server/economyGather.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const calcGatherSquadPower = (BrowserModule as any).calcGatherSquadPower;

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_volc1';
const NONE: Reservation = { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } };

function ledger(): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 }, marketplace: { level: 2, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, inventory: {}, vipPoints: 0,
    troopTiers: { slinger: { 1: 100 }, clubman: { 1: 40 }, dinorider: {} },
    heroes: {
      zara: { unlocked: true, level: 3, stars: 2, skills: { pvp: [3, 1, 1], pve: [1, 1, 1] } },
      rexar: { unlocked: true, level: 1, stars: 1 },
      aurelia: { unlocked: false, level: 1, stars: 1 },
    },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0,
  }, [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const squad = (heroIds: unknown, troops: unknown, l = ledger(), reserved = NONE, isRuler = false) => evaluateVolcanoSquad(l, heroIds, troops, reserved, isRuler) as any;

test('Vulkan-Kraft: dieselbe Zahl wie im Browser, auch mit Herrscher-Bonus', () => {
  const l = ledger();
  const troops = { slinger: 57, clubman: 13, dinorider: 0 };
  const troopDefs = Object.fromEntries(TROOP_TYPES.map((t) => [t, { powerPerUnit: TROOP_RULES[t].powerPerUnit }]));
  for (const isRuler of [false, true]) {
    for (const vip of [0, 7]) {
      const browser = calcGatherSquadPower({
        heroIds: ['zara', 'rexar', 'aurelia'], troops, fallbackWorkers: 0, state: { heroes: l.heroes },
        heroesList: [{ id: 'zara' }, { id: 'rexar' }, { id: 'aurelia' }], troopDefs,
        getHeroPower: (def: any) => heroPower(def.id, l.heroes![def.id], l.gear), isVolcanoRuler: isRuler, vipPowerPct: vip,
      }).total;
      assert.equal(volcanoSquadPower(['zara', 'rexar', 'aurelia'], troops, l.heroes!, l.gear, vip, isRuler), browser);
    }
  }
  const normal = squad(['zara'], troops);
  assert.equal(normal.ok, true);
  assert.ok(squad(['zara'], troops, l, NONE, true).power > normal.power);
});

test('Vulkan-Trupp: nur freigeschaltete Helden und vorhandene Soldaten', () => {
  assert.equal(squad(['zara', 'rexar'], { slinger: 100, clubman: 40 }).ok, true);
  assert.equal(squad([], { slinger: 1 }).ok, true);
  assert.equal(squad(['zara'], {}).ok, true);
  assert.equal(squad([], {}).code, 'no_squad');
  assert.equal(squad(['aurelia'], { slinger: 1 }).code, 'invalid_heroes');
  assert.equal(squad(['erfunden'], { slinger: 1 }).code, 'invalid_heroes');
  assert.equal(squad(['zara', 'zara'], {}).code, 'invalid_heroes');
  assert.equal(squad(['zara', 'rexar', 'a', 'b'], {}).code, 'invalid_heroes');
  assert.equal(squad([], { slinger: 101 }).code, 'invalid_troops');
  assert.equal(squad([], { slinger: -5, clubman: 1 }).code, 'invalid_troops');
});

test('Vulkan-Trupp: wer jagt oder in der Besatzung steht, fehlt', () => {
  const l = ledger();
  l.world!.hunts.push({ id: 'h', heroIds: ['zara'], troops: { slinger: 60, clubman: 0, dinorider: 0 } } as any);
  assert.equal(squad(['zara'], {}, l).code, 'invalid_heroes');
  assert.equal(squad([], { slinger: 41 }, l).code, 'invalid_troops');
  const res = volcanoReservation({ holderUid: UID, garrisonHeroIds: ['rexar'], garrisonTroops: { slinger: 30, clubman: 40, dinorider: 0 } }, UID);
  assert.equal(squad(['rexar'], {}, l, res).code, 'invalid_heroes');
  assert.equal(squad([], { slinger: 11 }, l, res).code, 'invalid_troops');
  assert.equal(squad([], { clubman: 1 }, l, res).code, 'invalid_troops');
  assert.equal(squad([], { slinger: 10 }, l, res).ok, true);
});

test('Besatzung zählt nur beim Herrscher selbst', () => {
  const v = { holderUid: 'jemand', garrisonHeroIds: ['rexar'], garrisonTroops: { slinger: 30, clubman: 0, dinorider: 0 } };
  assert.deepEqual(volcanoReservation(v, UID), NONE);
  assert.equal(volcanoReservation(v, 'jemand').troops.slinger, 30);
});

test('Jagd: Besatzung im Vulkan steht nicht zur Verfügung', () => {
  const reserved = { heroIds: ['rexar'], troops: { slinger: 80, clubman: 0, dinorider: 0 } };
  const hunt = (o: any) => (executeEconomyCommand(ledger(), UID, { type: 'hunt_start', expeditionId: 'h1', targetId: 'dino_1', speciesId: 'compsognathus', dinoLevel: 1, huntTroops: { slinger: 20 }, itemIds: [], travelSec: 60, ...o } as any, { reserved }, T0 + 1000) as any).response;
  assert.equal(hunt({}).ok, true);
  assert.equal(hunt({ huntTroops: { slinger: 21 } }).code, 'invalid_troops');
  assert.equal(hunt({ itemIds: ['rexar'] }).code, 'invalid_heroes');
});

test('Sammeln: Besatzung im Vulkan steht nicht zur Verfügung', () => {
  const reserved = { heroIds: ['rexar'], troops: { slinger: 80, clubman: 0, dinorider: 0 } };
  const gather = (o: any) => (executeEconomyCommand(ledger(), UID, { type: 'gather_start', expeditionId: 'g1', targetId: 'wood_south', huntTroops: { slinger: 20 }, itemIds: [], travelSec: 60, ...o } as any, { reserved }, T0 + 1000, sanitizeDinoWorld(undefined, T0), sanitizeNodeWorld(undefined)) as any).response;
  assert.equal(gather({}).ok, true);
  assert.equal(gather({ huntTroops: { slinger: 21 } }).code, 'invalid_troops');
  assert.equal(gather({ itemIds: ['rexar'] }).code, 'invalid_heroes');
});
