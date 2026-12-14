import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseLord, crownWinner, recordPeakBuffs, type VolcanoLordState } from '../src/shared/volcanoLord.ts';
import { garrisonContributions } from '../src/shared/volcanoGarrison.ts';

const buffs = (res: number) => ({ resourceProdPct: res, troopSpeedPct: 0 }) as never;
const state = (): VolcanoLordState => ({ phase: 'peace', holderUid: 'x', holderTribeName: 'X', contributions: [], garrisonPower: 900, garrisonHeroIds: ['mira'], garrisonTroops: { slinger: 5, clubman: 0, dinorider: 0 } });
const alliance = { allianceId: 'a1', members: [{ uid: 'boss', tribeName: 'Chef', rank: 5 }, { uid: 'm', tribeName: 'Mika', rank: 1 }] };

test('Die höchsten Boni einer Seite bleiben gemerkt', () => {
  const v = state();
  recordPeakBuffs(v, 'a:a1', buffs(20));
  recordPeakBuffs(v, 'a:a1', buffs(8));
  assert.equal(v.peakBuffs?.['a:a1'].resourceProdPct, 20);
});

test('Ohne Allianz wird der Spieler Feuerfürst, die Truppen gehen heim', () => {
  const v = state();
  recordPeakBuffs(v, 'u:solo', buffs(12));
  crownWinner(v, { key: 'u:solo', name: 'Einzel' }, null);
  assert.equal(v.lordUid, 'solo');
  assert.equal(v.holderUid, 'solo');
  assert.equal(v.lordBuffs?.resourceProdPct, 12);
  assert.deepEqual(garrisonContributions(v), []);
  assert.deepEqual(v.garrisonTroops, { slinger: 0, clubman: 0, dinorider: 0 });
});

test('Bei einer Allianz trägt zuerst der Anführer den Titel', () => {
  const v = state();
  crownWinner(v, { key: 'a:a1', name: '[PHX] Phoenix' }, alliance);
  assert.equal(v.lordUid, 'boss');
  assert.equal(v.lordName, 'Chef');
  assert.equal(v.lordAllianceId, 'a1');
});

test('Ohne Sieger gibt es keinen Feuerfürsten', () => {
  const v = state();
  crownWinner(v, null, null);
  assert.equal(v.lordUid, null);
  assert.equal(v.holderUid, null);
});

test('Nur der Anführer wählt, nur ein Mitglied und nur einmal', () => {
  const v = state();
  crownWinner(v, { key: 'a:a1', name: '[PHX] Phoenix' }, alliance);
  assert.equal(chooseLord(v, 'm', alliance, 'm').ok, false);
  assert.equal(chooseLord(v, 'boss', alliance, 'fremd').ok, false);
  assert.equal(chooseLord(v, 'boss', alliance, 'm').ok, true);
  assert.equal(v.lordUid, 'm');
  assert.equal(v.holderTribeName, 'Mika');
  assert.equal(chooseLord(v, 'boss', alliance, 'boss').ok, false);
});
