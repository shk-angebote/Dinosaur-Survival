/** Kampfkraft der Gebäude: Hohe Stufen zählen viel mehr, ein voll ausgebautes Dorf bringt rund 8 Mio. (Wunsch des Auftraggebers, 30.12.2026). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as rules from '../src/shared/powerRules.ts';
import { BUILDING_RULES, STABLE_BONFIRE, maxLevelOf } from '../src/shared/buildingRules.ts';

const { buildingPower, buildingsPower, playerPower } = rules;
const ids = Object.keys(BUILDING_RULES);
const village = (levelOf: (id: string) => number) => Object.fromEntries(ids.map((id) => [id, { level: levelOf(id) }]));

test('Alles auf der letzten Stufe bringt rund 8 bis 8,5 Mio.', () => {
  const total = buildingsPower(village(maxLevelOf));
  assert.ok(total > 7_900_000 && total < 8_600_000, String(total));
});

test('Kein Gebäude zählt weniger als vor der Umstellung', () => {
  const old = (id: string, l: number) =>
    id === 'barricade' ? 120 + (l - 1) * 95 : (id === 'stable' ? STABLE_BONFIRE[l - 1] : l) * (id === 'bonfire' ? 180 : 65);
  for (const id of ids) for (let l = 1; l <= maxLevelOf(id); l++) assert.ok(buildingPower(id, l) >= old(id, l), `${id} ${l}`);
});

test('Jede Stufe bringt mehr als die davor, das Signalfeuer am meisten', () => {
  for (const id of ids) {
    assert.equal(buildingPower(id, 0), 0);
    let gain = 0;
    for (let l = 1; l <= maxLevelOf(id); l++) {
      const next = buildingPower(id, l) - buildingPower(id, l - 1);
      if (id !== 'stable') assert.ok(next > gain, `${id} ${l}`);
      assert.ok(next > 0);
      gain = next;
    }
    if (id !== 'bonfire') assert.ok(buildingPower('bonfire', 25) > buildingPower(id, maxLevelOf(id)));
  }
});

test('Unbekannte Gebäude und kaputte Stufen zählen nicht, zu hohe Stufen nur bis zur letzten', () => {
  assert.equal(buildingsPower({ haus: { level: 9 }, hut: { level: -3 }, lumber: { level: 'x' }, quarry: null } as never), 0);
  assert.equal(buildingsPower(undefined), 0);
  assert.equal(buildingPower('hut', 999), buildingPower('hut', 25));
});

test('Server und Anzeige im Spiel benutzen dieselbe Funktion', () => {
  const buildings = village((id) => Math.min(5, maxLevelOf(id)));
  assert.equal(playerPower({ buildings } as never).buildings, buildingsPower(buildings));
  const src = readFileSync(new URL('../src/game/gameRuntime.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('function getPlayerCombatPowerBreakdown()'), src.indexOf('function fmtPowerHud('));
  assert.match(body, /const buildings = buildingsPower\(state\.buildings\)/);
});
