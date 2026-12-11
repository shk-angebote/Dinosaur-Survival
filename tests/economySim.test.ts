/**
 * Wirtschafts-Simulation (M1, Teil 3): Der Umzug der Rechenschritte in src/shared/economySim.ts darf nichts verändern.
 *
 * Die "legacy"-Funktionen unten sind wörtliche Kopien der alten Rechnung aus gameRuntime.js (gameTick und
 * runOfflineSimulation) vor dem Umzug. Die Tests führen alte Kopie und neue Funktion über viele Zustände aus und
 * vergleichen den kompletten Spielzustand nach jedem Schritt.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore (untypisiertes JavaScript)
import { BUILDINGS, calcPopMax as browserCalcPopMax } from '../src/game/villageBuildings.js';
// @ts-ignore (untypisiertes JavaScript)
import { calculateEconomyRates as browserRates } from '../src/game/staminaAndResources.js';
import {
  applyOfflineEmberAndPopulation,
  applyOfflineResources,
  applyOnlineEconomyTick,
  calcPopMax,
  calculateEconomyRates,
} from '../src/shared/economySim.ts';

// ------------------------------------------------------------ alte Rechnung (Kopie)

function legacyOnlineTick(state: any, rates: any, dtSec: number, popMax: number, now: number) {
  const dtMin = dtSec / 60;
  const events = { newResident: false, injuredHealed: false };
  state.morale = rates.targetMorale;

  state.resources.meat = Math.max(0, state.resources.meat + rates.meatNet * dtMin);
  state.resources.wood = Math.max(0, state.resources.wood + rates.woodNet * dtMin);
  state.resources.stone = Math.max(0, state.resources.stone + rates.stoneNet * dtMin);
  state.resources.fur = Math.max(0, state.resources.fur + rates.furNet * dtMin);

  state.ember = Math.max(0, Math.min(100, state.ember + rates.emberDeltaPerMin * dtMin));

  if (state.pop.total < popMax && state.resources.meat >= 12 && state.ember >= 40) {
    state.pop.growthProgress += dtSec;
    if (state.pop.growthProgress >= 55) {
      state.pop.growthProgress = 0;
      state.pop.total += 1;
      events.newResident = true;
    }
  }

  if (state.pop.injured > 0 && now >= state.pop.injuryHealsAt) {
    state.pop.injured = 0;
    state.pop.injuryHealsAt = 0;
    events.injuredHealed = true;
  }
  return events;
}

function legacyOfflineResources(state: any, rates: any, elapsedSec: number) {
  const gained: any = { meat: 0, wood: 0, stone: 0, fur: 0 };
  const mins = elapsedSec / 60;
  const before = { ...state.resources };

  state.resources.meat = Math.max(0, state.resources.meat + rates.meatNet * mins);
  state.resources.wood = Math.max(0, state.resources.wood + rates.woodNet * mins);
  state.resources.stone = Math.max(0, state.resources.stone + rates.stoneNet * mins);
  state.resources.fur = Math.max(0, state.resources.fur + rates.furNet * mins);

  for (const k of ['meat', 'wood', 'stone', 'fur']) {
    gained[k] = Math.round(state.resources[k] - before[k]);
  }
  return gained;
}

function legacyOfflineEmberAndPopulation(state: any, rates: any, elapsedSec: number, popMax: number) {
  const mins = elapsedSec / 60;
  let newVillagers = 0;
  state.ember = Math.max(28, Math.min(100, state.ember + rates.emberDeltaPerMin * Math.min(mins, 12)));

  if (state.pop.total < popMax && state.resources.meat > 10) {
    const possibleNew = Math.floor(elapsedSec / 95);
    const added = Math.min(popMax - state.pop.total, possibleNew);
    if (added > 0) {
      state.pop.total += added;
      newVillagers = added;
    }
  }
  return newVillagers;
}

// ------------------------------------------------------------ Testzustände

const NOW = 1_800_000_000_000;

function* states() {
  for (const meat of [0, 5, 11.9, 12, 50, 1000]) {
    for (const wood of [0, 0.01, 100]) {
      for (const ember of [0, 27, 39.9, 40, 70, 100]) {
        for (const total of [1, 5]) {
          for (const growthProgress of [0, 50, 54.5]) {
            for (const injured of [0, 3]) {
              yield {
                morale: 80,
                ember,
                resources: { meat, wood, stone: 30, fur: 0 },
                pop: { total, growthProgress, injured, injuryHealsAt: injured ? NOW - 1 : 0 },
              };
            }
          }
        }
      }
    }
  }
}

const RATE_SETS: any[] = [
  { targetMorale: 100, meatNet: 17.4, woodNet: 31.6, stoneNet: 6.5, furNet: 9.8, emberDeltaPerMin: 11 },
  { targetMorale: 67, meatNet: -25, woodNet: -4.4, stoneNet: 0, furNet: 0, emberDeltaPerMin: -22 },
  { targetMorale: 30, meatNet: -1000, woodNet: -1000, stoneNet: 5, furNet: 7, emberDeltaPerMin: -12 },
  { targetMorale: 85, meatNet: 0, woodNet: 0, stoneNet: 0, furNet: 0, emberDeltaPerMin: 0 },
];

// ------------------------------------------------------------ Vergleiche

test('Online-Schritt: neue Funktion verhält sich exakt wie die alte Rechnung', () => {
  let count = 0;
  for (const base of states()) {
    for (const rates of RATE_SETS) {
      for (const dtSec of [0.5, 1, 5]) {
        for (const popMax of [5, 10]) {
          const a = structuredClone(base);
          const b = structuredClone(base);
          const expectedEvents = legacyOnlineTick(a, rates, dtSec, popMax, NOW);
          const actualEvents = applyOnlineEconomyTick(b, rates, dtSec, popMax, NOW);
          assert.deepEqual(b, a, 'Zustand');
          assert.deepEqual(actualEvents, expectedEvents, 'Ereignisse');
          count++;
        }
      }
    }
  }
  assert.ok(count > 10000, `getestete Fälle: ${count}`);
});

test('Offline-Ressourcen: neue Funktion verhält sich exakt wie die alte Rechnung', () => {
  for (const base of states()) {
    for (const rates of RATE_SETS) {
      for (const elapsedSec of [5, 30, 600, 7200, 604800]) {
        const a = structuredClone(base);
        const b = structuredClone(base);
        const expectedGain = legacyOfflineResources(a, rates, elapsedSec);
        const actualGain = applyOfflineResources(b, rates, elapsedSec);
        assert.deepEqual(b, a, 'Zustand');
        assert.deepEqual(actualGain, expectedGain, 'Zugewinn');
      }
    }
  }
});

test('Offline-Glut und Bevölkerung: neue Funktion verhält sich exakt wie die alte Rechnung', () => {
  for (const base of states()) {
    for (const rates of RATE_SETS) {
      for (const elapsedSec of [5, 94, 95, 600, 7200, 604800]) {
        for (const popMax of [1, 5, 10, 40]) {
          const a = structuredClone(base);
          const b = structuredClone(base);
          const expectedAdded = legacyOfflineEmberAndPopulation(a, rates, elapsedSec, popMax);
          const actualAdded = applyOfflineEmberAndPopulation(b, rates, elapsedSec, popMax);
          assert.deepEqual(b, a, 'Zustand');
          assert.equal(actualAdded, expectedAdded);
        }
      }
    }
  }
});

// ------------------------------------------------------------ Eigenschaften, die immer gelten müssen

test('Online-Schritt: Ressourcen werden nie negativ, Glut bleibt zwischen 0 und 100', () => {
  for (const base of states()) {
    for (const rates of RATE_SETS) {
      const s = structuredClone(base);
      applyOnlineEconomyTick(s, rates, 5, 10, NOW);
      for (const v of Object.values<number>(s.resources)) assert.ok(v >= 0);
      assert.ok(s.ember >= 0 && s.ember <= 100);
    }
  }
});

test('Online-Schritt: neuer Bewohner nur mit Platz, Fleisch (ab 12) und Glut (ab 40)', () => {
  const make = (meat: number, ember: number, total: number) => ({
    morale: 80, ember, resources: { meat, wood: 10, stone: 0, fur: 0 },
    pop: { total, growthProgress: 54.5, injured: 0, injuryHealsAt: 0 },
  });
  const flat = { targetMorale: 100, meatNet: 0, woodNet: 0, stoneNet: 0, furNet: 0, emberDeltaPerMin: 0 } as any;
  assert.equal(applyOnlineEconomyTick(make(50, 70, 3), flat, 1, 5, NOW).newResident, true);
  assert.equal(applyOnlineEconomyTick(make(11, 70, 3), flat, 1, 5, NOW).newResident, false, 'zu wenig Fleisch');
  assert.equal(applyOnlineEconomyTick(make(50, 39, 3), flat, 1, 5, NOW).newResident, false, 'zu wenig Glut');
  assert.equal(applyOnlineEconomyTick(make(50, 70, 5), flat, 1, 5, NOW).newResident, false, 'kein Platz');
});

test('Offline: Glut sinkt nie unter 28 %, Bevölkerung wächst höchstens bis zum Maximum', () => {
  const s: any = { ember: 5, resources: { meat: 100, wood: 0, stone: 0, fur: 0 }, pop: { total: 3 } };
  const rates: any = { emberDeltaPerMin: -22 };
  const added = applyOfflineEmberAndPopulation(s, rates, 604800, 8);
  assert.equal(s.ember, 28);
  assert.equal(s.pop.total, 8);
  assert.equal(added, 5);
});

// ------------------------------------------------------------ Einbindung

test('Browser und Server benutzen dieselbe Produktionsrechnung', () => {
  assert.equal(browserRates, calculateEconomyRates);
});

test('Maximale Bewohnerzahl: gleiche Werte wie die alte Rechnung auf allen Stufen', () => {
  assert.equal(browserCalcPopMax, calcPopMax);
  for (let lvl = 0; lvl <= 26; lvl++) {
    const state = { buildings: { hut: { level: lvl } } };
    assert.equal(calcPopMax(state), (BUILDINGS as any).hut.popCap(lvl), `Hütte Stufe ${lvl}`);
  }
});
