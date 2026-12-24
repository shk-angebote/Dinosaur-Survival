import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FIRE_RAIN, fireChunkCount, fireChunkStone, fireRainTally, fireRainWindow, isFireChunkId, rollFireChunk, testFireRainWindow,
} from '../src/shared/fireRain.ts';
import { VOLCANO_BATTLE_DURATION_MS, VOLCANO_CYCLE_INTERVAL_MS, firstVolcanoBattleAt } from '../src/shared/volcanoSchedule.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const D0 = Date.UTC(2027, 0, 10); // Mitternacht Weltzeit

test('Zeitplan: 11 und 18 Uhr Weltzeit, je genau eine Stunde', () => {
  const at = (h: number, ms = 0) => fireRainWindow(D0 + h * HOUR + ms);
  assert.equal(at(11, -1).active, false);
  assert.equal(at(11, -1).nextStartsAt, D0 + 11 * HOUR);
  assert.deepEqual(at(11), { active: true, startsAt: D0 + 11 * HOUR, endsAt: D0 + 12 * HOUR, nextStartsAt: D0 + 18 * HOUR });
  assert.equal(at(12, -1).active, true);
  assert.equal(at(12).active, false);
  assert.equal(at(12).nextStartsAt, D0 + 18 * HOUR);
  assert.deepEqual(at(18, 5 * MIN), { active: true, startsAt: D0 + 18 * HOUR, endsAt: D0 + 19 * HOUR, nextStartsAt: D0 + 35 * HOUR });
});

test('Zeitplan: nach Mitternacht ist der letzte Regen der vom Vorabend', () => {
  assert.deepEqual(fireRainWindow(D0 + 30 * MIN), { active: false, startsAt: D0 - 6 * HOUR, endsAt: D0 - 5 * HOUR, nextStartsAt: D0 + 11 * HOUR });
  assert.equal(fireRainWindow(D0 + 23 * HOUR).nextStartsAt, D0 + 35 * HOUR);
});

test('Zeitplan: nie zugleich mit dem Vulkankampf', () => {
  const first = firstVolcanoBattleAt(D0);
  for (let c = 0; c < 4; c++) {
    const start = first + c * VOLCANO_CYCLE_INTERVAL_MS;
    for (let t = start; t < start + VOLCANO_BATTLE_DURATION_MS; t += 5 * MIN) {
      assert.equal(fireRainWindow(t).active, false, new Date(t).toISOString());
    }
  }
});

test('Testschalter: ab Serverstart ohne Pause, jede Stunde ein neuer Regen', () => {
  const s = D0 + 3 * HOUR + 17_123;
  assert.deepEqual(testFireRainWindow(s, s), { active: true, startsAt: s, endsAt: s + HOUR, nextStartsAt: s + HOUR });
  assert.equal(testFireRainWindow(s, s + HOUR - 1).startsAt, s);
  assert.deepEqual(testFireRainWindow(s, s + HOUR), { active: true, startsAt: s + HOUR, endsAt: s + 2 * HOUR, nextStartsAt: s + 2 * HOUR });
});

test('Anzahl: 10 plus 2 je aktivem Spieler, höchstens 120', () => {
  assert.equal(fireChunkCount(0), 10);
  assert.equal(fireChunkCount(1), 12);
  assert.equal(fireChunkCount(10), 10 * FIRE_RAIN.chunksPerPlayerAndRain, 'bis 10 Spieler reicht es für alle');
  assert.equal(fireChunkCount(55), 120);
  assert.equal(fireChunkCount(1000), 120);
  for (const bad of [NaN, -5, Infinity]) assert.equal(fireChunkCount(bad), 10);
});

test('Stein: 10 Minuten der eigenen Produktion, mindestens 400', () => {
  assert.equal(fireChunkStone(0), 400);
  assert.equal(fireChunkStone(2400), 400);
  assert.equal(fireChunkStone(2406), 401);
  assert.equal(fireChunkStone(7236), 1206);
  for (const bad of [NaN, -100]) assert.equal(fireChunkStone(bad), 400);
  assert.equal(fireChunkStone(1e12), FIRE_RAIN.maxStone);
});

test('Beute: Sicheres immer, Seltenes genau nach den Chancen', () => {
  assert.deepEqual(rollFireChunk(7236, 3, () => 0), {
    stone: 1206,
    items: { amethystSmall: 3, volcanicAsh: 1, amethystLarge: 1, speedup5m: 1, goldenBones: 1 },
  });
  assert.deepEqual(rollFireChunk(0, 3, () => 0.999), { stone: 400, items: { amethystSmall: 3 } });
  const rare = (roll: number) => Object.keys(rollFireChunk(0, 3, () => roll).items).filter((k) => k !== 'amethystSmall');
  assert.deepEqual(rare(0.0999), ['volcanicAsh', 'amethystLarge', 'speedup5m', 'goldenBones']);
  assert.deepEqual(rare(0.1), ['volcanicAsh', 'amethystLarge', 'speedup5m']);
  assert.deepEqual(rare(0.2), ['volcanicAsh', 'amethystLarge']);
  assert.deepEqual(rare(0.25), ['volcanicAsh']);
  assert.deepEqual(rare(0.5), []);
});

test('Beute: ist das Asche-Limit erreicht, fällt nur die Asche weg', () => {
  assert.deepEqual(Object.keys(rollFireChunk(0, 0, () => 0).items), ['amethystSmall', 'amethystLarge', 'speedup5m', 'goldenBones']);
  assert.equal(rollFireChunk(0, 1, () => 0).items.volcanicAsh, 1);
});

test('Beute: der Rucksack im Browser kennt jeden Gegenstand', () => {
  const game = fs.readFileSync('src/game/gameRuntime.js', 'utf8');
  for (const id of Object.keys(rollFireChunk(0, 3, () => 0).items)) assert.ok(game.includes(`id: '${id}',`), id);
});

test('Zähler: jeder Regen beginnt bei 0 Brocken, die Asche zählt je Tag', () => {
  const noon = D0 + 11 * HOUR;
  const evening = D0 + 18 * HOUR;
  const day = D0 / DAY;
  assert.deepEqual(fireRainTally(undefined, noon, noon), { rainAt: noon, chunks: 0, ashDay: day, ash: 0 });
  const t = { rainAt: noon, chunks: 3, ashDay: day, ash: 2 };
  assert.deepEqual(fireRainTally(t, noon, noon + MIN), t);
  assert.deepEqual(fireRainTally(t, evening, evening), { rainAt: evening, chunks: 0, ashDay: day, ash: 2 });
  assert.deepEqual(fireRainTally(t, noon + DAY, noon + DAY), { rainAt: noon + DAY, chunks: 0, ashDay: day + 1, ash: 0 });
});

test('Zähler: kaputte Werte zählen als 0', () => {
  const noon = D0 + 11 * HOUR;
  const empty = { rainAt: noon, chunks: 0, ashDay: D0 / DAY, ash: 0 };
  for (const bad of [null, 'x', 7, [], { rainAt: noon, chunks: 'viele', ashDay: D0 / DAY, ash: NaN }, { rainAt: noon, chunks: -4, ashDay: D0 / DAY, ash: -1 }]) {
    assert.deepEqual(fireRainTally(bad, noon, noon), empty);
  }
});

test('Kennung: Brocken und Sammelstellen lassen sich nie verwechseln', () => {
  assert.equal(isFireChunkId('fire_abc_1'), true);
  for (const id of ['wood_south', 'node_49', 'dino_1', '', undefined, 5]) assert.equal(isFireChunkId(id), false);
});
