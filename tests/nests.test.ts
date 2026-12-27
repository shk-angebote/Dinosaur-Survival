import test from 'node:test';
import assert from 'node:assert/strict';
import { NEST_SPOTS } from '../src/shared/nestSpots.ts';
import { getStaticWorldTileState, generateDenseSpawns } from '../src/shared/worldDinos.ts';
import { createNests, nestReservation, assaultNest } from '../src/server/nests.ts';
import { volcanoGuardianPower } from '../src/shared/volcanoGuardians.ts';
import type { VolcanoContribution } from '../src/shared/volcanoGarrison.ts';

const part = (uid: string, troops: number): VolcanoContribution => ({
  uid, name: uid, heroIds: ['rexar'], heroNames: ['Rexar'], troops: { slinger: troops, clubman: 0, dinorider: 0 },
  heroBase: 100, troopBase: troops * 10, pvpPct: 0, leadSkillPct: 0, leadHeroPower: 100, vipPct: 0,
});
const opts = { leaderUid: 'a', side: { key: 'u:a', name: 'a' }, capacity: 500, lossFactorOf: () => 1, rand: () => 0.5, nowMs: 1000 };

test('Vier Nester rund um den Vulkan, auf unbebaubarem Gelände', () => {
  assert.equal(NEST_SPOTS.length, 4);
  for (const s of NEST_SPOTS) {
    const dist = Math.hypot(s.x - 600, s.y - 600);
    assert.ok(dist > 150 && dist < 220, s.id);
    assert.notEqual(getStaticWorldTileState(s.x, s.y), 0, s.id);
  }
});

test('Die festen Sammelstellen und Dinos liegen nicht auf einem Nest', () => {
  const { nodes, dinos } = generateDenseSpawns();
  for (const p of [...nodes, ...dinos]) {
    for (const s of NEST_SPOTS) assert.ok(Math.hypot(p.xPct * 12 - s.x, p.yPct * 12 - s.y) > 15, `${p.id} auf ${s.id}`);
  }
});

test('Nest erobern: Wächter weg, Truppen und Helden bleiben gebunden, ohne Besetzungszeit', () => {
  const nest = createNests().nest_1;
  const strong = { ...part('a', 100), heroBase: volcanoGuardianPower('nest') * 1.3 };
  const r = assaultNest(nest, [strong], opts);
  assert.equal(r.won, true);
  assert.equal(nest.holderUid, 'a');
  assert.equal(nest.holderSide, 'u:a');
  const res = nestReservation({ nest_1: nest }, 'a');
  assert.deepEqual(res.heroIds, ['rexar']);
  assert.equal(res.troops.slinger, 100 - r.attackerLost.a.slinger);
  assert.equal((nest as any).holds, undefined);
});
