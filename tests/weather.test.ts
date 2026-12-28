import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEATHER_CALM_MS,
  WEATHER_CYCLE_MS,
  WEATHER_STORM_MS,
  WEATHER_WARNING_MS,
  getWeatherAt,
  stormTimeBetween,
} from '../src/shared/weather.ts';

const T0 = 1_800_000_000_000;

test('Wetter: gleiche Kennung und Zeit ergeben immer dasselbe Wetter', () => {
  for (let i = 0; i < 50; i++) {
    const t = T0 + i * 12_345;
    assert.deepEqual(getWeatherAt('guest_abc123', t), getWeatherAt('guest_abc123', t));
  }
});

test('Wetter: festgelegte Längen (Ruhe 187,5 s, Vorwarnung 75 s, Sturm 105 s)', () => {
  // Feste Zahlen, nicht die Konstanten selbst, damit eine versehentliche Änderung auffällt.
  assert.equal(WEATHER_CALM_MS, 187_500);
  assert.equal(WEATHER_WARNING_MS, 75_000);
  assert.equal(WEATHER_STORM_MS, 105_000);
  assert.equal(WEATHER_CYCLE_MS, 367_500);
});

test('Wetter: Zyklus aus Ruhe, Vorwarnung und Sturm mit den festgelegten Längen', () => {
  assert.equal(WEATHER_CYCLE_MS, WEATHER_CALM_MS + WEATHER_WARNING_MS + WEATHER_STORM_MS);
  const id = 'guest_zyklus';
  // Beginn einer Ruhephase finden: eine Millisekunde nach dem Ende eines Sturms
  let t = T0;
  while (getWeatherAt(id, t).phase !== 'storm') t += 1000;
  t = getWeatherAt(id, t).phaseEndsAt; // Beginn der Ruhe
  const calm = getWeatherAt(id, t);
  assert.equal(calm.phase, 'calm');
  assert.equal(calm.phaseEndsAt - t, WEATHER_CALM_MS);
  const warning = getWeatherAt(id, calm.phaseEndsAt);
  assert.equal(warning.phase, 'warning');
  assert.equal(warning.phaseEndsAt - calm.phaseEndsAt, WEATHER_WARNING_MS);
  const storm = getWeatherAt(id, warning.phaseEndsAt);
  assert.equal(storm.phase, 'storm');
  assert.equal(storm.phaseEndsAt - warning.phaseEndsAt, WEATHER_STORM_MS);
  assert.equal(getWeatherAt(id, storm.phaseEndsAt).phase, 'calm');
});

test('Wetter: der Typ bleibt während Vorwarnung und Sturm gleich', () => {
  const id = 'guest_typ';
  let t = T0;
  for (let i = 0; i < 200; i++) {
    const w = getWeatherAt(id, t);
    if (w.phase === 'warning') {
      const storm = getWeatherAt(id, w.phaseEndsAt);
      assert.equal(storm.phase, 'storm');
      assert.equal(storm.type, w.type);
    }
    t += 30_000;
  }
});

test('Wetter: Kälte und Asche kommen etwa gleich oft vor', () => {
  const id = 'guest_verteilung';
  let cold = 0;
  const cycles = 4000;
  for (let c = 0; c < cycles; c++) {
    const w = getWeatherAt(id, T0 + c * WEATHER_CYCLE_MS + WEATHER_CALM_MS + 1000);
    if (w.type === 'cold') cold++;
  }
  const share = cold / cycles;
  assert.ok(share > 0.45 && share < 0.55, `Anteil Kälte: ${share}`);
});

test('Wetter: verschiedene Spieler haben verschiedene Zeitversätze', () => {
  const phases = new Set<string>();
  const offsets = new Set<number>();
  for (let i = 0; i < 40; i++) {
    const w = getWeatherAt(`guest_spieler_${i}`, T0);
    phases.add(w.phase);
    offsets.add(w.phaseEndsAt - T0);
  }
  assert.ok(offsets.size > 30, 'Phasenenden unterscheiden sich');
  assert.ok(phases.size >= 2, 'nicht alle Spieler haben zur gleichen Zeit dieselbe Phase');
});

test('Wetter: phaseEndsAt liegt immer in der Zukunft und höchstens einen Zyklus entfernt', () => {
  for (let i = 0; i < 300; i++) {
    const t = T0 + i * 7_919;
    const w = getWeatherAt('guest_grenzen', t);
    assert.ok(w.phaseEndsAt > t && w.phaseEndsAt - t <= WEATHER_CALM_MS);
  }
});

test('Wetter: funktioniert auch für sehr alte und sehr neue Zeiten', () => {
  for (const t of [0, 1, T0, 4_102_444_800_000]) {
    const w = getWeatherAt('guest_x', t);
    assert.ok(['calm', 'warning', 'storm'].includes(w.phase));
    assert.ok(['cold', 'ash'].includes(w.type));
  }
});

test('Sturmzeit: zählt je Sturmart, wie lange sie im Zeitraum geherrscht hat', () => {
  const id = 'guest_sturm';
  for (const [from, length] of [[T0, 100_000], [T0 + 77_123, 350_000], [T0 + 5.5, 3 * 3_600_000], [T0 + 250_000, WEATHER_CYCLE_MS]]) {
    const counted = { cold: 0, ash: 0 };
    for (let t = from; t < from + length; t += 100) {
      const w = getWeatherAt(id, t);
      if (w.phase === 'storm') counted[w.type] += 100;
    }
    const storm = stormTimeBetween(id, from, from + length);
    const changes = Math.ceil(length / WEATHER_CYCLE_MS) * 2 + 2;
    for (const type of ['cold', 'ash'] as const) assert.ok(Math.abs(storm[type] - counted[type]) <= changes * 100, `${type}: ${storm[type]} statt ${counted[type]}`);
  }
});

test('Sturmzeit: ein voller Zyklus hat genau einen Sturm, zwei Hälften ergeben das Ganze', () => {
  const id = 'guest_sturm2';
  for (let i = 0; i < 40; i++) {
    const from = T0 + i * 41_000;
    const whole = stormTimeBetween(id, from, from + WEATHER_CYCLE_MS);
    assert.equal(Math.round(whole.cold + whole.ash), WEATHER_STORM_MS);
    const a = stormTimeBetween(id, from, from + 123_456);
    const b = stormTimeBetween(id, from + 123_456, from + WEATHER_CYCLE_MS);
    assert.equal(a.cold + b.cold, whole.cold);
    assert.equal(a.ash + b.ash, whole.ash);
  }
  assert.deepEqual(stormTimeBetween(id, T0, T0), { cold: 0, ash: 0 });
  assert.deepEqual(stormTimeBetween(id, T0, T0 - 5000), { cold: 0, ash: 0 });
});
