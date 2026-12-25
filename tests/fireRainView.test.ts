import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRE_RAIN, visibleFireChunks, type FireRainDTO } from '../src/shared/fireRain.ts';
import {
  fireAshLeft, fireChunkProblem, fireChunksLeft, fireLoot, fireLootList, fireRainBar, freeFireChunks, isFireRaining, mergeFireChunk, nextFireChunk,
  smallestSquad,
} from '../src/game/fireRainView.ts';
import { setLanguage } from '../src/shared/i18n.ts';
import { ASH_ITEM } from '../src/shared/volcanicAsh.ts';

const START = Date.UTC(2027, 0, 10, 11);
const END = START + FIRE_RAIN.durationMs;
const HOME = { xPct: 10, yPct: 10 };
const nameOf = (id: string) => `<${id}>`;

/** Drei Brocken: nah, weit und einer, zu dem schon ein Trupp unterwegs ist. */
const rain = (): FireRainDTO => ({
  active: true, startsAt: START, endsAt: END, nextStartsAt: START + 7 * 3_600_000,
  chunks: [
    { id: 'fire_x_1', xPct: 60, yPct: 10 },
    { id: 'fire_x_2', xPct: 12, yPct: 10 },
    { id: 'fire_x_3', xPct: 11, yPct: 10, takenUntil: END + 60_000 },
  ],
});
const ids = (list: { id: string }[]) => list.map((c) => c.id);

test('Es regnet genau vom Beginn bis zum Ende, ohne Daten nie', () => {
  assert.equal(isFireRaining(rain(), START - 1), false);
  assert.equal(isFireRaining(rain(), START), true);
  assert.equal(isFireRaining(rain(), END - 1), true);
  assert.equal(isFireRaining(rain(), END), false);
  assert.equal(isFireRaining(null, START), false);
});

test('Sichtbar: freie Brocken bis zum Ende, vergebene bis der Trupp sie geladen hat', () => {
  assert.deepEqual(ids(visibleFireChunks(rain(), END - 1)), ['fire_x_1', 'fire_x_2', 'fire_x_3']);
  assert.deepEqual(ids(visibleFireChunks(rain(), END)), ['fire_x_3']);
  assert.deepEqual(ids(visibleFireChunks(rain(), END + 60_000)), []);
  assert.deepEqual(visibleFireChunks(null, START), []);
  assert.deepEqual(visibleFireChunks(undefined, START), []);
});

test('Freie Brocken: nächster zuerst, vergebene fehlen, nach dem Ende keiner', () => {
  assert.deepEqual(ids(freeFireChunks(rain(), START, HOME)), ['fire_x_2', 'fire_x_1']);
  assert.deepEqual(ids(freeFireChunks(rain(), START, { xPct: 90, yPct: 10 })), ['fire_x_1', 'fire_x_2']);
  assert.deepEqual(freeFireChunks(rain(), END, HOME), []);
  assert.deepEqual(freeFireChunks(null, START, HOME), []);
});

test('Zum nächsten Brocken: reihum, ohne Auswahl beim nächsten beginnen', () => {
  const free = freeFireChunks(rain(), START, HOME);
  assert.equal(nextFireChunk(free, null)?.id, 'fire_x_2');
  assert.equal(nextFireChunk(free, 'fire_x_2')?.id, 'fire_x_1');
  assert.equal(nextFireChunk(free, 'fire_x_1')?.id, 'fire_x_2');
  assert.equal(nextFireChunk(free, 'fire_x_3')?.id, 'fire_x_2', 'inzwischen vergeben');
  assert.equal(nextFireChunk([], 'fire_x_1'), null);
});

test('Meldung zu einem Brocken: ersetzt ihn, ändert den alten Stand nicht, neue kommen dazu', () => {
  const before = rain();
  const after = mergeFireChunk(before, { id: 'fire_x_2', xPct: 12, yPct: 10, takenUntil: START + 5 });
  assert.equal(after?.chunks.length, 3);
  assert.equal(after?.chunks.find((c) => c.id === 'fire_x_2')?.takenUntil, START + 5);
  assert.equal(before.chunks[1].takenUntil, undefined);
  assert.equal(mergeFireChunk(before, { id: 'fire_x_9', xPct: 1, yPct: 1 })?.chunks.length, 4);
  assert.equal(mergeFireChunk(null, { id: 'fire_x_9', xPct: 1, yPct: 1 }), null);
});

test('Wie viele darf ich noch: nur der laufende Regen zählt', () => {
  const tally = (rainAt: number, chunks: number) => ({ rainAt, chunks, ashDay: 0, ash: 0 });
  assert.equal(fireChunksLeft(rain(), tally(START, 1), START), 2);
  assert.equal(fireChunksLeft(rain(), tally(START, 3), START), 0);
  assert.equal(fireChunksLeft(rain(), tally(START, 9), START), 0, 'nie unter 0');
  assert.equal(fireChunksLeft(rain(), tally(START - 7 * 3_600_000, 3), START), 3, 'alter Regen');
  assert.equal(fireChunksLeft(rain(), undefined, START), 3);
  assert.equal(fireChunksLeft(null, undefined, START), 0);
});

test('Vulkanasche heute: Limit zählt je Tag', () => {
  const today = Math.floor(START / 86_400_000);
  assert.equal(fireAshLeft({ rainAt: START, chunks: 2, ashDay: today, ash: 2 }, START), 1);
  assert.equal(fireAshLeft({ rainAt: START, chunks: 2, ashDay: today, ash: 7 }, START), 0);
  assert.equal(fireAshLeft({ rainAt: START, chunks: 2, ashDay: today - 1, ash: 3 }, START), 3);
  assert.equal(fireAshLeft(undefined, START), 3);
});

test('Beute im Fenster: Stein aus der eigenen Produktion, Chancen aus den Regeln', () => {
  setLanguage('de');
  assert.deepEqual(fireLoot(7236, 3, nameOf), {
    sure: ['1.206\u00A0Stein', '3×\u00A0<amethystSmall>'],
    luck: [`<${ASH_ITEM}> 50 %`, '<amethystLarge> 25 %', '<speedup5m> 20 %', '<goldenBones> 10 %'],
  });
  assert.deepEqual(fireLoot(0, 3, nameOf).sure, ['400\u00A0Stein', '3×\u00A0<amethystSmall>']);
  assert.deepEqual(fireLoot(0, 0, nameOf).luck, ['<amethystLarge> 25 %', '<speedup5m> 20 %', '<goldenBones> 10 %'], 'Asche-Limit erreicht');
});

test('Rückkehr: zählt alles auf', () => {
  setLanguage('de');
  assert.deepEqual(
    fireLootList(1206, { amethystSmall: 3, [ASH_ITEM]: 1, goldenBones: 1 }, nameOf),
    ['1.206\u00A0Stein', '3×\u00A0<amethystSmall>', `1×\u00A0<${ASH_ITEM}>`, '1×\u00A0<goldenBones>']
  );
  assert.deepEqual(fireLootList(400, {}, nameOf), ['400\u00A0Stein']);
});

test('Warum gerade kein Trupp losziehen kann: der wichtigste Grund zuerst', () => {
  const [free] = rain().chunks;
  const taken = { ...free, takenUntil: END };
  assert.equal(fireChunkProblem(free, 1, 1, true), '');
  assert.match(fireChunkProblem(undefined, 0, 0, false), /nicht mehr da/);
  assert.match(fireChunkProblem(taken, 0, 0, false), /schon ein Trupp unterwegs/);
  assert.match(fireChunkProblem(free, 0, 0, false), /schon 3 Brocken/);
  assert.match(fireChunkProblem(free, 1, 0, false), /Marschwarteschlangen belegt/);
  assert.match(fireChunkProblem(free, 1, 1, false), /Kein Held und kein Soldat/);
});

test('Vorgeschlagener Trupp: ein Soldat, sonst der erste freie Held, sonst niemand', () => {
  assert.deepEqual(smallestSquad({ slinger: 0, clubman: 7, dinorider: 2 }, ['kaya']), { heroIds: [], troops: { slinger: 0, clubman: 1, dinorider: 0 } });
  assert.deepEqual(smallestSquad({ slinger: 0, clubman: 0, dinorider: 0 }, ['kaya', 'zara']), { heroIds: ['kaya'], troops: { slinger: 0, clubman: 0, dinorider: 0 } });
  assert.deepEqual(smallestSquad({ slinger: 0 }, []), { heroIds: [], troops: { slinger: 0 } });
});

test('Leiste: Restzeit, Zähler und ob der Knopf passt', () => {
  const tally = { rainAt: START, chunks: 1, ashDay: 0, ash: 0 };
  assert.deepEqual(fireRainBar(rain(), tally, END - 65_000, HOME), { leftSec: 65, used: 1, max: 3, next: 'go' });
  assert.equal(fireRainBar(rain(), { ...tally, chunks: 3 }, START, HOME)?.next, 'limit');
  const allTaken = rain();
  allTaken.chunks = allTaken.chunks.map((c) => ({ ...c, takenUntil: END }));
  assert.equal(fireRainBar(allTaken, tally, START, HOME)?.next, 'none_free');
  assert.equal(fireRainBar(allTaken, { ...tally, chunks: 3 }, START, HOME)?.next, 'limit', 'das eigene Limit ist der wichtigere Hinweis');
  assert.equal(fireRainBar(rain(), tally, END, HOME), null);
  assert.equal(fireRainBar(null, tally, START, HOME), null);
});
