import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_RULES } from '../src/shared/buildingRules.ts';
import { calculateEconomyRates } from '../src/shared/economySim.ts';
import { getTroopTrainingDurationSec, getTroopUpgradeDurationSec } from '../src/shared/troopRules.ts';
import { calcHealing } from '../src/shared/healRules.ts';
import { NEUTRAL_INPUTS, projectEconomy, type ShadowState } from '../src/server/economyShadow.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NO_ALLIANCE_BONUS } from '../src/shared/allianceEconomy.ts';

const state = (): any => ({
  resources: { meat: 100, wood: 100, stone: 50, fur: 20 },
  ember: 80,
  morale: 100,
  pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  weather: { phase: 'calm', type: 'ash' },
  buildings: {
    hunter: { level: 2, workers: 2 },
    lumber: { level: 3, workers: 2 },
    quarry: { level: 1, workers: 1 },
    bonfire: { level: 2, workers: 1 },
    hut: { level: 2, workers: 0 },
  },
});

const rates = (alliance?: { woodStonePct: number; meatFurPct: number }) =>
  calculateEconomyRates({
    state: state(),
    buildingsConfig: BUILDING_RULES,
    hasTech: () => false,
    isOverheatMode: () => false,
    getHeroBonuses: () => ({ meat: 0, fur: 0, wood: 0, stone: 0, fireSave: 0 }),
    getActiveVolcanoAllianceBuffs: () => ({ active: false, resourceProdPct: 0 }),
    getVipBonuses: () => ({}),
    isOwnTribeVolcanoRuler: () => false,
    ...(alliance ? { getAllianceBonuses: () => alliance } : {}),
  });

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('Produktion: ohne Allianz-Eingang ist alles wie vorher', () => {
  assert.deepEqual(rates(), rates({ woodStonePct: 0, meatFurPct: 0 }));
});

test('Produktion: Holz/Stein und Fleisch/Fell steigen genau um ihren Prozentwert', () => {
  const base = rates();
  const r = rates({ woodStonePct: 20, meatFurPct: 10 });
  near(r.woodProd, base.woodProd * 1.2);
  near(r.stoneNet, base.stoneNet * 1.2);
  near(r.meatProd, base.meatProd * 1.1);
  near(r.furNet, base.furNet * 1.1);
  near(r.meatCons, base.meatCons); // Verbrauch und Holzverbrauch ändern sich nicht
  near(r.woodBurn, base.woodBurn);
});

test('Ausbildung: Allianz-Bonus verkürzt die Dauer, über 30 % (Allianz 25, Obsidianvulkan 5) zählt nicht mehr', () => {
  const base = getTroopTrainingDurationSec('slinger', 20, 5, []);
  const with10 = getTroopTrainingDurationSec('slinger', 20, 5, [], 10);
  const with25 = getTroopTrainingDurationSec('slinger', 20, 5, [], 25);
  const with999 = getTroopTrainingDurationSec('slinger', 20, 5, [], 999);
  assert.ok(with10 < base && with25 < with10);
  assert.equal(with999, getTroopTrainingDurationSec('slinger', 20, 5, [], 30));
  assert.equal(getTroopTrainingDurationSec('slinger', 20, 5, [], -50), base);
  assert.ok(getTroopUpgradeDurationSec('slinger', 1, 3, 20, 5, [], 25) < getTroopUpgradeDurationSec('slinger', 1, 3, 20, 5, []));
});

test('Heilung: Allianz-Bonus verkürzt die Dauer, Kosten bleiben gleich, über 30 % zählt nicht mehr', () => {
  const base = calcHealing(50, 5, 1, []);
  const with20 = calcHealing(50, 5, 1, [], 20);
  const with999 = calcHealing(50, 5, 1, [], 999);
  assert.ok(with20.durationSec < base.durationSec);
  assert.deepEqual(with20.cost, base.cost);
  assert.equal(with999.durationSec, calcHealing(50, 5, 1, [], 30).durationSec);
});

test('Server-Projektion: mit Allianz-Bonus liegt der Bestand nach einer Minute höher', () => {
  const s: ShadowState = { resources: { meat: 100, wood: 100, stone: 50, fur: 20 }, ember: 80, morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings: state().buildings };
  const T = 1_800_000_000_000;
  const plain = projectEconomy(structuredClone(s), { ...NEUTRAL_INPUTS }, 'u', T, T + 60_000).state.resources;
  const boosted = projectEconomy(structuredClone(s), { ...NEUTRAL_INPUTS, alliance: { woodStonePct: 25, meatFurPct: 25, trainingPct: 0, healingPct: 0 } }, 'u', T, T + 60_000).state.resources;
  assert.ok(boosted.stone > plain.stone && boosted.fur > plain.fur && boosted.wood > plain.wood && boosted.meat > plain.meat);
});

test('Wirtschaftsbuch: der Server bestimmt den Allianz-Bonus, nicht die Meldung des Browsers', () => {
  const blob: any = {
    resources: { meat: 100, wood: 100, stone: 50, fur: 20 }, ember: 80, morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings: state().buildings,
    completedTechs: [], fireMode: 'normal',
    economyInputs: { ...NEUTRAL_INPUTS, alliance: { woodStonePct: 25, meatFurPct: 25, trainingPct: 25, healingPct: 25 } },
  };
  const T = 1_800_000_000_000;
  const opts = { authoritative: true, claimsClosed: true };
  const noAli: any = reconcileEconomy(undefined, blob, [], 'u', T, { ...opts, allianceBonus: NO_ALLIANCE_BONUS });
  assert.deepEqual(noAli.ledger.inputs.alliance, NO_ALLIANCE_BONUS);
  const withAli: any = reconcileEconomy(undefined, blob, [], 'u', T, { ...opts, allianceBonus: { ...NO_ALLIANCE_BONUS, woodStonePct: 9999, meatFurPct: 5 } });
  assert.deepEqual(withAli.ledger.inputs.alliance, { ...NO_ALLIANCE_BONUS, woodStonePct: 25, meatFurPct: 5 });
  // Zweiter Abgleich: der Wert wird auch dort vom Server gesetzt
  const second: any = reconcileEconomy(noAli.ledger, blob, [], 'u', T + 10_000, { ...opts, allianceBonus: { ...NO_ALLIANCE_BONUS, woodStonePct: 7 } });
  assert.equal(second.ledger.inputs.alliance.woodStonePct, 7);
});

// ------------------------------------------------------------ Befehle im Server

import { executeEconomyCommand } from '../src/server/economyCommands.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const tiers = (a: Record<number, number> = {}) => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, ...a });
function troopLedger(): any {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 50000, wood: 50000, stone: 50000, fur: 50000 }, ember: 80, morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 }, hut: { level: 2, workers: 0 }, slinger: { level: 8, workers: 0 }, clubman: { level: 8, workers: 0 }, dinorider: { level: 1, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 100, inventory: {}, vipPoints: 0,
    troopTiers: { slinger: tiers({ 1: 20 }), clubman: tiers({ 1: 10 }), dinorider: tiers({ 1: 2 }) },
    activeTrainings: { slinger: null, clubman: null, dinorider: null },
  }, [], 'u', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

test('Befehl troop_train: Der Server rechnet die Dauer mit dem Allianz-Bonus, auch bei übergroßer Meldung', () => {
  const l = troopLedger();
  const dur = (ctx: any) => {
    const r: any = executeEconomyCommand(l, 'u', { type: 'troop_train', troopType: 'slinger', count: 60 } as any, ctx, T0 + 1000);
    assert.equal(r.response.ok, true);
    return r.ledger.troops.jobs.slinger.endsAt - (T0 + 1000);
  };
  const plain = dur({});
  assert.equal(plain, getTroopTrainingDurationSec('slinger', 60, 8, []) * 1000);
  assert.equal(dur({ allianceBonus: { woodStonePct: 0, meatFurPct: 0, trainingPct: 20, healingPct: 0 } }), getTroopTrainingDurationSec('slinger', 60, 8, [], 20) * 1000);
  assert.equal(dur({ allianceBonus: { woodStonePct: 0, meatFurPct: 0, trainingPct: 9999, healingPct: 0 } }), getTroopTrainingDurationSec('slinger', 60, 8, [], 25) * 1000);
  assert.ok(dur({ allianceBonus: { woodStonePct: 0, meatFurPct: 0, trainingPct: 25, healingPct: 0 } }) < plain);
});
