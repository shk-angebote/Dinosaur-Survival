import test from 'node:test';
import assert from 'node:assert/strict';
import { calcDeployedHeroIds } from '../src/game/worldHuntAndCombat.js';

test('Helden in einer Rally gelten als unterwegs', () => {
  const state = { worldMarches: [], inRallyTroops: { r1: { kept: true, heroes: ['rexar'] }, r2: { kept: true } } };
  assert.deepEqual([...calcDeployedHeroIds(state)], ['rexar']);
});

test('Helden und Vulkan-Kennzeichen überleben das Einlesen im Browser', async () => {
  const { parseRallyDoc } = await import('../src/services/rallyService.ts');
  const rally = parseRallyDoc('r', {
    target: { targetId: 'volcano', type: 'volcano' },
    volcanoBooked: true,
    participants: [{ playerId: 'a', troops: {}, heroIds: ['rexar'], heroNames: ['Rexar'], skillPct: 5, leadSkillPct: 2.5, leadHeroPower: 460 }],
  });
  const p = rally.participants[0];
  assert.deepEqual([p.heroIds, p.heroNames, p.skillPct, p.leadSkillPct, p.leadHeroPower], [['rexar'], ['Rexar'], 5, 2.5, 460]);
  assert.equal(rally.volcanoBooked, true);
  assert.equal(rally.target.type, 'volcano');
});

test('Besatzung in Nestern und Märsche dorthin binden Helden und Truppen', async () => {
  const { calcDeployedTroops } = await import('../src/game/worldHuntAndCombat.js');
  const state = {
    worldMarches: [{ kind: 'nest', heroes: ['zara'], troops: { slinger: 3 } }],
    nestGarrisons: { nest_1: { heroIds: ['mira'], troops: { slinger: 4, clubman: 1, dinorider: 0 } } },
  };
  assert.deepEqual([...calcDeployedHeroIds(state)].sort(), ['mira', 'zara']);
  assert.equal(calcDeployedTroops(state).slinger, 7);
});
