import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_RULES } from '../src/shared/buildingRules.ts';
import {
  applyOnlineEconomyTick,
  calcPopMax,
  calculateEconomyRates,
} from '../src/shared/economySim.ts';
import { getWeatherAt, stormTimeBetween } from '../src/shared/weather.ts';
import {
  NEUTRAL_INPUTS,
  SHADOW_OFFLINE_CAP_MS,
  compareShadow,
  projectEconomy,
  type ShadowState,
} from '../src/server/economyShadow.ts';

const T0 = 1_800_000_000_000;
const UID = 'guest_schatten1';

const base = (): ShadowState => ({
  resources: { meat: 100, wood: 100, stone: 50, fur: 20 },
  ember: 80,
  morale: 100,
  pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: {
    hunter: { level: 2, workers: 2 },
    lumber: { level: 3, workers: 2 },
    quarry: { level: 1, workers: 1 },
    bonfire: { level: 2, workers: 1 },
    hut: { level: 2, workers: 0 },
  },
});

test('Online-Vorausrechnung entspricht dem Schritt-für-Schritt-Ablauf des Browsers', () => {
  const projection = projectEconomy(base(), NEUTRAL_INPUTS, UID, T0, T0 + 90_000);
  assert.equal(projection.mode, 'online');

  // Handgerechnete Kontrolle mit denselben gemeinsamen Funktionen
  const s: any = structuredClone(base());
  const popMax = calcPopMax(s);
  let t = T0;
  for (let i = 0; i < 90; i++) {
    t += 1000;
    const w = getWeatherAt(UID, t);
    s.weather = { phase: w.phase, type: w.type, phaseEndsAt: w.phaseEndsAt };
    const rates = calculateEconomyRates({
      state: s,
      buildingsConfig: BUILDING_RULES,
      hasTech: () => false,
      isOverheatMode: () => false,
      getHeroBonuses: () => NEUTRAL_INPUTS.hero,
      getActiveVolcanoAllianceBuffs: () => NEUTRAL_INPUTS.volcano,
      getVipBonuses: () => ({ resProdPct: 0 }),
      isOwnTribeVolcanoRuler: () => false,
    });
    applyOnlineEconomyTick(s, rates, 1, popMax, t);
  }
  delete s.weather;
  assert.deepEqual(projection.state, s);
});

test('Vorausrechnung verändert den Ausgangszustand nicht', () => {
  const b = base();
  const copy = structuredClone(b);
  projectEconomy(b, NEUTRAL_INPUTS, UID, T0, T0 + 60_000);
  assert.deepEqual(b, copy);
});

test('Vergleich: stimmt der gemeldete Stand mit der Rechnung überein, gibt es keine Auffälligkeit', () => {
  const projection = projectEconomy(base(), NEUTRAL_INPUTS, UID, T0, T0 + 60_000);
  const report = compareShadow(projection, structuredClone(projection.state));
  assert.deepEqual(report.flags, []);
  assert.deepEqual(report.gains, {});
  assert.deepEqual(report.spends, {});
});

test('Vergleich: eine normale Ausgabe (50 Holz) wird als Ausgabe erkannt, nicht als Auffälligkeit', () => {
  const projection = projectEconomy(base(), NEUTRAL_INPUTS, UID, T0, T0 + 60_000);
  const reported = structuredClone(projection.state);
  reported.resources.wood -= 50;
  const report = compareShadow(projection, reported);
  assert.deepEqual(report.flags, []);
  assert.ok(Math.abs((report.spends.wood as number) - 50) < 1e-9);
});

test('Vergleich: eine unerklärliche Gutschrift (1.000.000 Holz) wird markiert', () => {
  const projection = projectEconomy(base(), NEUTRAL_INPUTS, UID, T0, T0 + 60_000);
  const reported = structuredClone(projection.state);
  reported.resources.wood += 1_000_000;
  const report = compareShadow(projection, reported);
  assert.ok(report.flags.some((f) => f.startsWith('gain:wood:')));
  assert.ok((report.gains.wood as number) > 999_000);
});

test('Vergleich: kleine Rundungsunterschiede lösen keinen Alarm aus', () => {
  const projection = projectEconomy(base(), NEUTRAL_INPUTS, UID, T0, T0 + 60_000);
  const reported = structuredClone(projection.state);
  reported.resources.meat += 2.5;
  reported.resources.stone -= 2.5;
  assert.deepEqual(compareShadow(projection, reported).flags, []);
});

test('Offline-Vorausrechnung (2 Stunden): Ruhe, Kälte- und Aschesturm zählen nach ihrer Dauer', () => {
  const to = T0 + 2 * 3600 * 1000;
  // Wenig Glut und niemand am Feuer: Die Glut darf im Test nicht an der Obergrenze landen
  const start = (): ShadowState => ({ ...base(), ember: 28, buildings: { ...base().buildings, bonfire: { level: 2, workers: 0 } } });
  const projection = projectEconomy(start(), NEUTRAL_INPUTS, UID, T0, to);
  assert.equal(projection.mode, 'offline');

  // Handgerechnete Kontrolle: Ertrag je Wetter mal Dauer, Glut mit dem Mittelwert über höchstens 12 Minuten
  const storm = stormTimeBetween(UID, T0, to);
  assert.ok(storm.cold > 0 && storm.ash > 0);
  const minutes = { calm: (to - T0 - storm.cold - storm.ash) / 60_000, cold: storm.cold / 60_000, ash: storm.ash / 60_000 };
  const ratesIn = (weather: 'calm' | 'cold' | 'ash') => calculateEconomyRates({
    state: { ...start(), weather: { phase: weather === 'calm' ? 'calm' : 'storm', type: weather === 'ash' ? 'ash' : 'cold', phaseEndsAt: 0 } },
    buildingsConfig: BUILDING_RULES,
    hasTech: () => false,
    isOverheatMode: () => false,
    getHeroBonuses: () => NEUTRAL_INPUTS.hero,
    getActiveVolcanoAllianceBuffs: () => NEUTRAL_INPUTS.volcano,
    getVipBonuses: () => ({ resProdPct: 0 }),
    isOwnTribeVolcanoRuler: () => false,
  });
  const total = (pick: (r: ReturnType<typeof ratesIn>) => number) =>
    (['calm', 'cold', 'ash'] as const).reduce((sum, w) => sum + pick(ratesIn(w)) * minutes[w], 0);
  const s = start();
  const got = projection.state;
  const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a} statt ${b}`);
  near(got.resources.meat, Math.max(0, s.resources.meat + total((r) => r.meatNet)), 'Fleisch');
  near(got.resources.wood, Math.max(0, s.resources.wood + total((r) => r.woodNet)), 'Holz');
  near(got.resources.stone, s.resources.stone + total((r) => r.stoneNet), 'Stein');
  near(got.resources.fur, s.resources.fur + total((r) => r.furNet), 'Fell');
  assert.ok(got.ember > 40 && got.ember < 99, String(got.ember));
  near(got.ember, Math.min(100, Math.max(28, s.ember + (total((r) => r.emberDeltaPerMin) / 120) * 12)), 'Glut');
  assert.equal(got.pop.total, Math.min(calcPopMax(s), s.pop.total + Math.floor(7200 / 95)));
});

test('Offline-Vorausrechnung ist auf 7 Tage begrenzt', () => {
  const projection = projectEconomy(base(), NEUTRAL_INPUTS, UID, T0, T0 + 30 * 24 * 3600 * 1000);
  assert.equal(projection.intervalMs, SHADOW_OFFLINE_CAP_MS);
});

test('Forschung und VIP erhöhen die berechnete Produktion', () => {
  const plain = projectEconomy(base(), NEUTRAL_INPUTS, UID, T0, T0 + 60_000).state.resources;
  const boosted = projectEconomy(
    base(),
    { ...NEUTRAL_INPUTS, completedTechs: ['flint', 'axes', 'wedges'], vipResProdPct: 10 },
    UID,
    T0,
    T0 + 60_000
  ).state.resources;
  assert.ok(boosted.meat > plain.meat && boosted.wood > plain.wood && boosted.stone > plain.stone);
});

test('Zeit rückwärts oder gleich: keine Änderung', () => {
  const projection = projectEconomy(base(), NEUTRAL_INPUTS, UID, T0, T0 - 5000);
  assert.deepEqual(projection.state, base());
});
