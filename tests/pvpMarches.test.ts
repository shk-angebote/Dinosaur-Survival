import test from 'node:test';
import assert from 'node:assert/strict';
import { advancePvpMarch, pvpMarch, syncPvpMarches , pvpBattleJustEnded } from '../src/shared/pvpMarches.ts';
import { calcDeployedHeroIds, calcDeployedTroops } from '../src/game/worldHuntAndCombat.js';

const own = { attackId: 'p1', defenderName: 'Opfer', targetTile: { tileX: 20, tileY: 30 }, heroIds: ['mira'], troops: { slinger: 40, clubman: 0, dinorider: 2 }, startedAt: 1000, arrivesAt: 61_000, returnsAt: 121_000 };

test('Hin- und Rückweg folgen der Uhr des Servers', () => {
  const m = pvpMarch(own, 2000);
  assert.deepEqual([m.phase, m.startedAt, m.phaseEndsAt, m.travelSec], ['marching_out', 1000, 61_000, 60]);
  assert.equal(advancePvpMarch(m, 70_000), true);
  assert.deepEqual([m.phase, m.startedAt, m.phaseEndsAt], ['marching_back', 61_000, 121_000]);
  assert.equal(advancePvpMarch(m, 121_000), false);
});

test('Abgleich ersetzt nur die Angriffe, fremde Märsche bleiben', () => {
  const other = { id: 'h1', kind: 'hunt' };
  const list = syncPvpMarches([other, { id: 'alt', kind: 'pvp' }], [own], 2000);
  assert.deepEqual(list.map((m) => m.id), ['h1', 'p1']);
  assert.deepEqual(syncPvpMarches(list, [own], 130_000).map((m) => m.id), ['h1']);
});

test('Truppen und Helden auf einem Angriff sind nicht verfügbar', () => {
  const state = { worldMarches: [pvpMarch(own, 2000)] };
  assert.deepEqual(calcDeployedTroops(state), { slinger: 40, clubman: 0, dinorider: 2 });
  assert.deepEqual([...calcDeployedHeroIds(state)], ['mira']);
});

test('Besatzungen in Dino-Höhlen sind nicht verfügbar, und nach dem Kampf wieder frei', () => {
  const inside = (hero: string, slinger: number) => ({ heroIds: [hero], troops: { slinger, clubman: 1, dinorider: 0 } });
  const state = { worldMarches: [pvpMarch(own, 2000)], caveGarrisons: { cave_west: inside('kaya', 5), cave_east: inside('rexar', 7) } };
  assert.deepEqual(calcDeployedTroops(state), { slinger: 52, clubman: 2, dinorider: 2 });
  assert.deepEqual([...calcDeployedHeroIds(state)].sort(), ['kaya', 'mira', 'rexar']);
  assert.deepEqual(calcDeployedTroops({ worldMarches: [], caveGarrisons: {} }), { slinger: 0, clubman: 0, dinorider: 0 });
});

test('Nach jedem Kampf wird das Postfach genau einmal neu geholt', () => {
  const seen = new Set<string>();
  const own = [{ attackId: 'a1', arrivesAt: 10_000 }];
  assert.equal(pvpBattleJustEnded(seen, own, [], [], 12_000), false, 'kurz nach Ankunft ist der Bericht evtl. noch nicht da');
  assert.equal(pvpBattleJustEnded(seen, own, [], [], 14_000), true);
  assert.equal(pvpBattleJustEnded(seen, own, [], [], 24_000), false, 'nicht bei jeder Abfrage wieder');
  assert.equal(pvpBattleJustEnded(seen, [], [{ attackId: 'b1' }], [{ attackId: 'b1' }], 30_000), false, 'Angreifer noch unterwegs');
  assert.equal(pvpBattleJustEnded(seen, [], [{ attackId: 'b1' }], [], 40_000), true, 'Warnung verschwunden: Kampf vorbei');
});

test('Marsch zu einer Dino-Höhle: Umgekehrt wird erst, wenn der Server es sagt', () => {
  const cave = (back: boolean) => ({ ...own, cave: { caveId: 'cave_west', back } });
  const m = pvpMarch(cave(false), 2000);
  assert.deepEqual(m.cave, { caveId: 'cave_west', back: false });
  assert.equal(advancePvpMarch(m, 70_000), true);
  assert.deepEqual([m.phase, m.phaseEndsAt], ['marching_out', 61_000], 'er sitzt vielleicht schon in der Höhle');
  const home = pvpMarch(cave(true), 70_000);
  assert.deepEqual([home.phase, home.startedAt, home.phaseEndsAt], ['marching_back', 61_000, 121_000]);
  assert.equal(pvpMarch(own, 2000).cave, undefined);
});
