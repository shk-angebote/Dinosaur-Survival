import test from 'node:test';
import assert from 'node:assert/strict';
import { assaultVolcano, refillVolcano } from '../src/server/volcanoAssault.ts';
import type { VolcanoContribution } from '../src/shared/volcanoGarrison.ts';

const part = (uid: string, troops: number, over: Partial<VolcanoContribution> = {}): VolcanoContribution => ({
  uid, name: uid, heroIds: [], heroNames: [], troops: { slinger: troops, clubman: 0, dinorider: 0 },
  heroBase: 0, troopBase: troops * 10, pvpPct: 0, leadSkillPct: 0, leadHeroPower: 0, vipPct: 0, ...over,
});
const volcano = (over = {}) => ({
  phase: 'battle', cycleNumber: 1, battleEndsAt: 10_000_000, holderUid: null, holderTribeName: null, garrisonPower: 380, recentBattles: [], ...over,
}) as any;
const opts = { leaderUid: 'lead', side: { key: 'a:1', name: '[A] Alli' }, capacity: 20_000, lossFactorOf: () => 1, rand: () => 0.5, nowMs: 1000 };

test('Rally erobert: Anführer ist Besetzer, alle behalten ihre Truppen abzüglich Verluste', () => {
  const v = volcano();
  const r = assaultVolcano(v, [part('lead', 100), part('j', 100)], opts);
  assert.equal(r.won, true);
  assert.equal(v.holderUid, 'lead');
  assert.equal(v.holderSide, 'a:1');
  assert.equal(v.garrisonCapacity, 20_000);
  assert.deepEqual(v.contributions.map((c: VolcanoContribution) => c.uid), ['lead', 'j']);
  assert.equal(v.contributions[1].troops.slinger, 100 - r.attackerLost.j.slinger);
  assert.ok(r.attackerLost.j.slinger > 0);
});

test('Rally verliert: Verteidiger bleibt, Verluste auf beiden Seiten je Spieler', () => {
  const v = volcano({ holderUid: 'def', holderTribeName: 'Def', holderSide: 'u:def', contributions: [part('def', 1000)], garrisonPower: 10_000 });
  const r = assaultVolcano(v, [part('lead', 100)], opts);
  assert.equal(r.won, false);
  assert.equal(v.holderUid, 'def');
  assert.ok(r.attackerLost.lead.slinger > 0 && r.defenderLost.def.slinger > 0);
  assert.equal(v.contributions[0].troops.slinger, 1000 - r.defenderLost.def.slinger);
});

test('Nachfüllen nimmt nur, was Platz hat; der Rest bleibt daheim', () => {
  const v = volcano({ holderUid: 'lead', holderSide: 'a:1', garrisonCapacity: 250, contributions: [part('lead', 100)] });
  refillVolcano(v, [part('a', 100), part('b', 100)]);
  assert.deepEqual(v.contributions.map((c: VolcanoContribution) => [c.uid, c.troops.slinger]), [['lead', 100], ['a', 100], ['b', 50]]);
  assert.equal(v.garrisonTroops.slinger, 250);
});
