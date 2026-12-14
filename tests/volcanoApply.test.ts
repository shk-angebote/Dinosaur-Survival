import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGarrison } from '../src/server/volcanoApply.ts';
import { computeVolcanoAllianceBuffs } from '../src/shared/volcanoBuffs.ts';

test('Die gemerkten Boni enthalten die Helden des Eroberers', () => {
  const v = { phase: 'battle', holderUid: 'a', holderSide: 'u:a', garrisonHeroIds: [], garrisonHeroNames: ['Vulkan-Wächter'], garrisonTroops: { slinger: 0, clubman: 0, dinorider: 0 }, garrisonPower: 380 } as never as Parameters<typeof applyGarrison>[0];
  applyGarrison(v, [{ uid: 'a', name: 'A', heroIds: ['rexar'], heroNames: ['Rexar'], troops: { slinger: 0, clubman: 100, dinorider: 0 }, heroBase: 460, troopBase: 1000, pvpPct: 0, leadSkillPct: 0, leadHeroPower: 460, vipPct: 0 }]);
  const live = computeVolcanoAllianceBuffs(v);
  assert.ok(live.heroResourceProdPct > 0);
  assert.equal(v.peakBuffs?.['u:a'].resourceProdPct, live.resourceProdPct);
  assert.equal(v.peakBuffs?.['u:a'].troopSpeedPct, live.troopSpeedPct);
});
