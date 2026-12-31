/**
 * Verpasste Spielzeit (Spiel im Hintergrund, Handy gesperrt): Der Browser rechnet sie beim Zurückkommen nach,
 * der Server prüft mit seiner eigenen Rechnung. Vorher galt je Spielschritt höchstens 5 Sekunden, der Rest ging verloren.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BUILDING_RULES } from '../src/shared/buildingRules.ts';
import { calculateEconomyRates } from '../src/shared/economySim.ts';
import { CATCH_UP_MIN_GAP_MS, OFFLINE_CAP_MS, ONLINE_MAX_GAP_MS, catchUpEconomy } from '../src/shared/economyCatchUp.ts';
import { WEATHER_CYCLE_MS, getWeatherAt } from '../src/shared/weather.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS, projectEconomy } from '../src/server/economyShadow.ts';

const T0 = 1_800_000_000_000;
const UID = 'guest_pause1';
const KEYS = ['meat', 'wood', 'stone', 'fur'] as const;
const MIN = 60_000;

function browserState(level: number, workers: number, stock: number, at = T0): any {
  return {
    resources: { meat: stock, wood: stock, stone: stock, fur: stock },
    ember: 90,
    morale: 100,
    pop: { total: 5 * workers + 1, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: {
      hunter: { level, workers },
      lumber: { level, workers },
      quarry: { level, workers },
      tannery: { level, workers },
      bonfire: { level, workers: 1 },
      hut: { level, workers: 0 },
    },
    completedTechs: [],
    activeBuild: null,
    activeBuild2: null,
    activeResearch: null,
    weather: { ...getWeatherAt(UID, at) },
    lastTick: at,
  };
}

const ratesFor = (s: any) =>
  calculateEconomyRates({
    state: s,
    buildingsConfig: BUILDING_RULES,
    hasTech: (id: string) => s.completedTechs.includes(id),
    isOverheatMode: () => false,
    getHeroBonuses: () => NEUTRAL_INPUTS.hero,
    getActiveVolcanoAllianceBuffs: () => NEUTRAL_INPUTS.volcano,
    getVipBonuses: () => ({ resProdPct: 0 }),
    isOwnTribeVolcanoRuler: () => false,
  });

const blob = (s: any) => ({
  ...structuredClone(s),
  fireMode: 'normal',
  economyInputs: { ...structuredClone(NEUTRAL_INPUTS), completedTechs: [...s.completedTechs] },
});
const sync = (ledger: any, s: any, now: number): any =>
  reconcileEconomy(ledger, blob(s), [], UID, now, { authoritative: true, claimsClosed: true });
const catchUp = (s: any, now: number) => catchUpEconomy(s, { uid: UID, now, ratesFor });

for (const [name, level, workers, stock] of [['Anfänger', 2, 2, 150], ['Fortgeschritten', 8, 5, 5000], ['Reich', 15, 8, 200_000]] as const) {
  test(`Pause: ${name} bekommt die volle Produktion, der Server bestätigt sie ohne Korrektur`, () => {
    for (const gap of [10_000, 60_000, ONLINE_MAX_GAP_MS, ONLINE_MAX_GAP_MS + 1000, 5 * MIN, 120 * MIN, 480 * MIN]) {
      // verschiedene Startzeiten, damit Ruhe, Vorwarnung und Sturm vorkommen
      for (let i = 0; i < 30; i++) {
        const start = T0 + i * 13_700;
        const s = browserState(level, workers, stock, start);
        const ledger = sync(undefined, s, start).ledger;
        const expected = projectEconomy(s, NEUTRAL_INPUTS, UID, start, start + gap).state;
        assert.ok(catchUp(s, start + gap));
        const r = sync(ledger, s, start + gap);
        assert.deepEqual(r.diagnostics.spends, {}, `${gap} ms: nichts darf als Ausgabe zählen`);
        assert.deepEqual(r.diagnostics.surplus, {}, `${gap} ms: nichts darf zu viel sein`);
        for (const k of KEYS) {
          assert.ok(Math.abs(s.resources[k] - expected.resources[k]) < 1e-6, `${gap} ms ${k}`);
          assert.ok(Math.abs(r.response.corrections[k]) < 1e-6, `${gap} ms ${k} Korrektur`);
        }
        assert.equal(s.lastTick, start + gap);
      }
    }
  });
}

test('Pause: das Wetter vom Pausenbeginn verfälscht die Rechnung nicht', () => {
  const s = browserState(8, 5, 5000);
  const calm = structuredClone(s);
  s.weather = { phase: 'storm', type: 'ash', phaseEndsAt: 0 };
  calm.weather = { phase: 'calm', type: 'cold', phaseEndsAt: 0 };
  catchUp(s, T0 + 120 * MIN);
  catchUp(calm, T0 + 120 * MIN);
  assert.deepEqual(s.resources, calm.resources);
});

/** Rechnet die Pause Sekunde für Sekunde mit dem echten Wetter, der Rest des Dorfs bleibt wie beim Weggehen. */
function bySeconds(s: any, fromMs: number, toMs: number) {
  const sum = { meat: 0, wood: 0, stone: 0, fur: 0 };
  for (let t = fromMs; t < toMs; t += 1000) {
    const r = ratesFor({ ...s, weather: getWeatherAt(UID, t) });
    for (const k of KEYS) sum[k] += r[`${k}Net` as 'meatNet'] / 60;
  }
  return sum;
}

test('Lange Pause: Jedes Wetter zählt so lange, wie es geherrscht hat, egal bei welchem Wetter man zurückkommt', () => {
  const calm = { ...browserState(8, 5, 500_000), ember: 60 };
  const seen = new Set<string>();
  for (let i = 0; i < 24; i++) {
    const from = T0 + i * 61_000;
    for (const gap of [ONLINE_MAX_GAP_MS + 30_000, 7 * MIN, 90 * MIN, 480 * MIN]) {
      const s = { ...structuredClone(calm), lastTick: from };
      const expected = bySeconds(s, from, from + gap);
      catchUp(s, from + gap);
      const back = getWeatherAt(UID, from + gap);
      seen.add(back.phase === 'storm' ? back.type : 'ruhig');
      for (const k of KEYS) {
        const got = s.resources[k] - 500_000;
        // Der Vergleich zählt in ganzen Sekunden, ein Wetterwechsel liegt dazwischen: höchstens zwei Sekunden je Wechsel
        const slack = 0.5 + Math.abs(expected[k]) * 0.004;
        assert.ok(Math.abs(got - expected[k]) < slack, `${gap / MIN} min ${k}: ${got} statt ${expected[k]}`);
      }
    }
  }
  assert.deepEqual([...seen].sort(), ['ash', 'cold', 'ruhig'], 'alle Fälle sind vorgekommen');
});

test('Lange Pause: Wer im Sturm zurückkommt, hat nicht weniger Glut als jemand, der bei Ruhe zurückkommt', () => {
  let storm = T0;
  while (getWeatherAt(UID, storm).phase !== 'storm') storm += 1000;
  const calm = getWeatherAt(UID, storm).phaseEndsAt + 1000;
  assert.equal(getWeatherAt(UID, calm).phase, 'calm');
  const back = (at: number) => {
    const s = { ...browserState(8, 5, 500_000), ember: 60, lastTick: at - 20 * WEATHER_CYCLE_MS };
    catchUp(s, at);
    return s;
  };
  assert.equal(back(storm).ember, 100);
  assert.equal(back(calm).ember, 100);
});

test('Pause: Ein Ausbau, der dabei fertig wird, zählt ab seinem Ende mit, die Stufe liefert weiter der Server', () => {
  const s = browserState(3, 3, 300);
  s.activeBuild = { buildingId: 'lumber', targetLevel: 4, startedAt: T0 - MIN, endsAt: T0 + 30 * MIN };
  s.activeBuild2 = { buildingId: 'quarry', targetLevel: 4, startedAt: T0 - MIN, endsAt: T0 + 70 * MIN };
  const without = browserState(3, 3, 300);
  const ledger = sync(undefined, s, T0).ledger;
  catchUp(s, T0 + 120 * MIN);
  catchUp(without, T0 + 120 * MIN);
  assert.ok(s.resources.wood > without.resources.wood + 10, 'höhere Holzfäller-Stufe bringt mehr Holz');
  assert.ok(s.resources.stone > without.resources.stone + 10, 'höhere Steinbruch-Stufe bringt mehr Stein');
  assert.equal(s.buildings.lumber.level, 3);
  assert.equal(s.buildings.quarry.level, 3);
  assert.ok(s.activeBuild && s.activeBuild2);
  const r = sync(ledger, s, T0 + 120 * MIN);
  assert.equal(r.response.completed.length, 2);
  assert.deepEqual(r.diagnostics.spends, {});
  for (const k of KEYS) assert.ok(Math.abs(r.response.corrections[k]) < 1e-6, k);
});

test('Pause: Eine Forschung, die dabei fertig wird, zählt ab ihrem Ende mit', () => {
  const s = browserState(6, 4, 2000);
  s.activeResearch = { techId: 'axes', startedAt: T0 - MIN, endsAt: T0 + 20 * MIN };
  const ledger = sync(undefined, s, T0).ledger;
  const without = browserState(6, 4, 2000);
  catchUp(s, T0 + 180 * MIN);
  catchUp(without, T0 + 180 * MIN);
  assert.ok(s.resources.wood > without.resources.wood + 10, 'Steinäxte bringen mehr Holz');
  assert.deepEqual(s.completedTechs, []);
  const r = sync(ledger, s, T0 + 180 * MIN);
  assert.deepEqual(r.diagnostics.spends, {});
  assert.deepEqual(r.diagnostics.surplus, {});
  for (const k of KEYS) assert.ok(Math.abs(r.response.corrections[k]) < 1e-6, k);
});

test('Pause: Ein Ausbau, der noch läuft, bringt keinen Vorteil', () => {
  const s = browserState(3, 3, 300);
  const without = structuredClone(s);
  s.activeBuild = { buildingId: 'lumber', targetLevel: 4, startedAt: T0 - MIN, endsAt: T0 + 121 * MIN };
  s.activeResearch = { techId: 'axes', startedAt: T0 - MIN, endsAt: T0 + 121 * MIN };
  catchUp(s, T0 + 120 * MIN);
  catchUp(without, T0 + 120 * MIN);
  assert.deepEqual(s.resources, without.resources);
  assert.equal(s.lastTick, T0 + 120 * MIN);
});

test('Pause: Die Glut läuft mit und fällt bei langer Abwesenheit nicht unter 28 %', () => {
  for (const gap of [60_000, 120 * MIN]) {
    const s = browserState(3, 0, 0); // kein Holz, niemand arbeitet: das Feuer brennt herunter
    const expected = projectEconomy(s, NEUTRAL_INPUTS, UID, T0, T0 + gap).state;
    catchUp(s, T0 + gap);
    assert.ok(s.ember < 90);
    assert.equal(s.ember, expected.ember);
    assert.equal(s.morale, expected.morale);
    if (gap > ONLINE_MAX_GAP_MS) assert.equal(s.ember, 28);
  }
});

test('Kurze Abstände bleiben beim normalen Spielschritt', () => {
  const s = browserState(3, 3, 300);
  const before = structuredClone(s);
  assert.equal(catchUp(s, T0 + CATCH_UP_MIN_GAP_MS), null);
  assert.equal(catchUp(s, T0 - 10_000), null);
  assert.deepEqual(s, before);
  assert.ok(catchUp(s, T0 + CATCH_UP_MIN_GAP_MS + 1));
});

test('Mehr als 7 Tage bringen nicht mehr als 7 Tage', () => {
  const a = browserState(8, 5, 5000);
  const b = browserState(8, 5, 5000);
  const now = T0 + 30 * 24 * 60 * MIN;
  catchUp(a, now);
  b.lastTick = now - OFFLINE_CAP_MS;
  catchUp(b, now);
  for (const k of KEYS) assert.ok(Math.abs(a.resources[k] - b.resources[k]) < 1e-6, k);
});

test('Der Bericht nennt Zugewinn und neue Bewohner', () => {
  const s = browserState(5, 2, 1000);
  const before = structuredClone(s);
  const r = catchUp(s, T0 + 60 * MIN)!;
  assert.equal(r.elapsedSec, 3600);
  for (const k of KEYS) assert.equal(r.gained[k], Math.round(s.resources[k] - before.resources[k]));
  assert.equal(r.newVillagers, s.pop.total - before.pop.total);
  assert.ok(r.newVillagers > 0);
});

test('Schummeln lohnt sich nicht: Wer mehr meldet als der Server ausrechnet, wird zurückgesetzt', () => {
  const s = browserState(8, 5, 5000);
  const ledger = sync(undefined, s, T0).ledger;
  const honest = structuredClone(s);
  catchUp(honest, T0 + 60 * MIN);
  s.lastTick = T0 - 24 * 60 * MIN; // angeblich einen ganzen Tag länger weg
  catchUp(s, T0 + 60 * MIN);
  const r = sync(ledger, s, T0 + 60 * MIN);
  for (const k of KEYS) assert.ok(Math.abs(r.ledger.resources[k] - honest.resources[k]) < 1e-6, k);
});

// ------------------------------------------------------------ Einbau ins Spiel

test('Einbau: Vor jeder Meldung an den Server ist die verpasste Zeit nachgerechnet', () => {
  const src = fs.readFileSync('src/game/gameRuntime.js', 'utf8');
  const payload = src.slice(src.indexOf('getPayload() {'), src.indexOf('setLink(link, managed)'));
  const call = payload.indexOf('catchUpMissedTime(');
  assert.ok(call > 0 && call < payload.indexOf('resources: { ...state.resources }'));
  const tick = src.slice(src.indexOf('function gameTick() {'), src.indexOf('Fertige Bauten beider Bauschleifen'));
  assert.ok(tick.includes('catchUpMissedTime('));
  const reopen = src.slice(src.indexOf('function runOfflineSimulation('), src.indexOf('function gameTick() {'));
  assert.ok(reopen.includes('catchUpMissedTime('));
  // Die Raten müssen die Forschung des gerechneten Stands lesen, sonst zählt eine in der Pause fertige Forschung nicht mit
  const rates = src.slice(src.indexOf('function computeEconomyRates('), src.indexOf('function catchUpMissedTime('));
  assert.ok(rates.includes('simState.completedTechs.includes('));
});

test('Einbau: Der gemeldete Stand entsteht erst direkt vor dem Senden, nicht vor dem Warten auf die Anmeldung', () => {
  const src = fs.readFileSync('src/multiplayerBridge.ts', 'utf8');
  const fn = src.slice(src.indexOf('private async runEconomySyncInner()'), src.indexOf('sendEconomyCommand('));
  const lastAwaitBefore = fn.lastIndexOf('await ', fn.indexOf('postEconomySync(token') - 'await '.length - 1);
  assert.ok(fn.indexOf('const payload = adapter.getPayload()') > lastAwaitBefore);
});
