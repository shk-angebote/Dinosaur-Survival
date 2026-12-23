import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_DENSITY, countActivePlayers, missingCounts, worldTargets } from '../src/shared/worldDensity.ts';

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

test('Zielzahl: ohne Spieler der heutige Bestand, dann 2 Dinos und 2 Stellen je aktivem Spieler', () => {
  assert.deepEqual(worldTargets(0), { dinos: 40, nodes: 48 });
  assert.deepEqual(worldTargets(1), { dinos: 42, nodes: 50 });
  assert.deepEqual(worldTargets(20), { dinos: 80, nodes: 88 });
});

test('Zielzahl: Obergrenze und ungültige Eingaben', () => {
  assert.deepEqual(worldTargets(100000), { dinos: WORLD_DENSITY.maxDinos, nodes: WORLD_DENSITY.maxNodes });
  assert.deepEqual(worldTargets(-5), { dinos: 40, nodes: 48 });
  assert.deepEqual(worldTargets(NaN), { dinos: 40, nodes: 48 });
  assert.deepEqual(worldTargets(2.9), { dinos: 44, nodes: 52 });
});

test('Fehlende Anzahl: nie negativ, es wird nichts abgebaut', () => {
  assert.deepEqual(missingCounts(40, 48, 20), { dinos: 40, nodes: 40 });
  assert.deepEqual(missingCounts(80, 88, 20), { dinos: 0, nodes: 0 });
  assert.deepEqual(missingCounts(200, 300, 3), { dinos: 0, nodes: 0 }, 'Spieler gehen, die Welt behält ihre Dinos');
  assert.deepEqual(missingCounts(-3, 0, 0), { dinos: 40, nodes: 48 });
});

test('Aktive Spieler: nur die der letzten 7 Tage, ohne kaputte oder zukünftige Werte', () => {
  const seen = [NOW - 1000, NOW - 6 * DAY, NOW - 8 * DAY, 0, NaN, -5, NOW + 10 * DAY];
  assert.equal(countActivePlayers(seen, NOW), 2);
  assert.equal(countActivePlayers([], NOW), 0);
  assert.equal(countActivePlayers([NOW - 2 * DAY], NOW, DAY), 0, 'eigenes Zeitfenster');
});
