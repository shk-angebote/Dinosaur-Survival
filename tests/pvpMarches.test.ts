import test from 'node:test';
import assert from 'node:assert/strict';
import { advancePvpMarch, pvpMarch, syncPvpMarches } from '../src/shared/pvpMarches.ts';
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
