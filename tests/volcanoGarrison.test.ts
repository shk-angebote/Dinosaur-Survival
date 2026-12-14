import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGarrisonLosses, garrisonPowerOf, garrisonTroopsOf, mergeContribution, type VolcanoContribution } from '../src/shared/volcanoGarrison.ts';

const part = (uid: string, over: Partial<VolcanoContribution> = {}): VolcanoContribution => ({
  uid, name: uid, heroIds: [], heroNames: [], troops: { slinger: 0, clubman: 100, dinorider: 0 },
  heroBase: 0, troopBase: 1000, pvpPct: 0, leadSkillPct: 0, leadHeroPower: 0, vipPct: 0, ...over,
});

test('Vom Eroberer zählen alle Fähigkeiten, wie bisher', () => {
  assert.equal(garrisonPowerOf([part('a', { heroBase: 500, pvpPct: 30, vipPct: 10 })], 'a', null), 2100);
});

test('Von den 4 Mitstreitern mit den stärksten Startheldern zählt je eine Fähigkeit', () => {
  const joiners = [1, 2, 3, 4, 5].map((i) => part(`j${i}`, { leadSkillPct: i * 2, leadHeroPower: 100 - i, pvpPct: 99 }));
  // j1..j4 haben die stärksten Startheldern: 2 + 4 + 6 + 8 = 20 %, j5 (10 %) zählt nicht
  assert.equal(garrisonPowerOf([part('cap'), ...joiners], 'cap', null), Math.round(6000 * 1.2));
});

test('Der Feuerfürst hat seinen Bonus nur auf seinen eigenen Truppen', () => {
  assert.equal(garrisonPowerOf([part('a'), part('b')], 'a', 'b'), 1000 + 1150);
});

test('Nachfüllen legt beim selben Spieler zusammen und behält den Startheld', () => {
  const first = part('a', { heroIds: ['rexar'], heroNames: ['Rexar'], leadHeroPower: 500, leadSkillPct: 5, heroBase: 500 });
  const list = mergeContribution([first], part('a', { heroIds: ['mira'], heroNames: ['Mira'], leadHeroPower: 900, leadSkillPct: 8, heroBase: 900 }));
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].heroIds, ['rexar', 'mira']);
  assert.equal(list[0].leadSkillPct, 5);
  assert.equal(list[0].heroBase, 1400);
  assert.deepEqual(garrisonTroopsOf(list), { slinger: 0, clubman: 200, dinorider: 0 });
});

test('Wer ohne Helden kam, bekommt den Startheld der nächsten Sendung', () => {
  const list = mergeContribution([part('a')], part('a', { heroIds: ['mira'], heroNames: ['Mira'], leadHeroPower: 900, leadSkillPct: 8 }));
  assert.equal(list[0].leadSkillPct, 8);
});

test('Verluste treffen jeden anteilig und senken seine Truppenkraft', () => {
  const { next, lost } = applyGarrisonLosses([part('a'), part('b', { troops: { slinger: 0, clubman: 50, dinorider: 0 }, troopBase: 500 })], () => 0.2);
  assert.deepEqual(lost.a, { slinger: 0, clubman: 20, dinorider: 0 });
  assert.deepEqual(lost.b, { slinger: 0, clubman: 10, dinorider: 0 });
  assert.equal(next[0].troopBase, 800);
  assert.equal(next[1].troopBase, 400);
});

test('Wer weder Truppen noch Helden mehr drin hat, steht nicht mehr in der Besatzung', () => {
  const { next } = applyGarrisonLosses([part('a', { troops: { slinger: 0, clubman: 1, dinorider: 0 } }), part('b', { heroIds: ['mira'] })], () => 0.9);
  assert.deepEqual(next.map((c) => c.uid), ['b']);
});
