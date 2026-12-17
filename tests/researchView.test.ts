import test from 'node:test';
import assert from 'node:assert/strict';
import { activeBonuses, familyOf, recommendResearch, treeLayout } from '../src/game/researchView.ts';
import { RESEARCH_GREAT, RESEARCH_LINES, BASE_RESEARCH_IDS, researchTreeOf } from '../src/shared/researchTree.ts';
import { RESEARCH_RULES } from '../src/shared/researchRules.ts';

test('familyOf fasst die fünf Stufen zusammen', () => {
  assert.equal(familyOf('eco_wood_3'), 'eco_wood');
  assert.equal(familyOf('eco_harvest'), 'eco_harvest');
  assert.equal(familyOf('nets'), 'nets');
});

test('jeder Baum zeigt jede Forschung genau einmal, höchstens fünf je Reihe', () => {
  for (const tree of ['settlement', 'battle', 'economy'] as const) {
    const expected = new Set(Object.keys(RESEARCH_RULES).filter((id) => researchTreeOf(id) === tree).map(familyOf));
    const { rows } = treeLayout(tree);
    const all = rows.flat();
    assert.equal(all.length, expected.size);
    assert.deepEqual(new Set(all), expected);
    assert.ok(rows.every((r) => r.length >= 1 && r.length <= 5));
  }
});

test('Verbindungen laufen immer von oben nach unten', () => {
  for (const tree of ['settlement', 'battle', 'economy'] as const) {
    const { rows, edges } = treeLayout(tree);
    const rowOf = (k: string) => rows.findIndex((r) => r.includes(k));
    for (const [from, to] of edges) assert.ok(rowOf(from) < rowOf(to), `${from} -> ${to}`);
  }
  const eco = treeLayout('economy').edges.map((e) => e.join('>'));
  assert.ok(eco.includes('smoking>flint'));
  assert.ok(eco.includes('eco_wood>eco_harvest'));
  assert.equal(eco.filter((e) => e === 'eco_wood>eco_harvest').length, 1);
  assert.ok(RESEARCH_LINES.length + RESEARCH_GREAT.length + BASE_RESEARCH_IDS.length > 0);
});

test('Empfehlung: die kürzeste Forschung, die startbar ist', () => {
  assert.equal(recommendResearch([{ id: 'a', canStart: false, duration: 1 }, { id: 'b', canStart: true, duration: 50 }, { id: 'c', canStart: true, duration: 20 }]), 'c');
  assert.equal(recommendResearch([{ id: 'a', canStart: false, duration: 1 }]), null);
});

test('Meine Boni: Summe je Wirkung, nur was größer als null ist', () => {
  assert.deepEqual(activeBonuses([]), []);
  assert.deepEqual(activeBonuses(['eco_wood_1', 'eco_wood_2', 'set_rally_1']), [
    { effect: 'wood', value: 8, percent: true, sign: '+' },
    { effect: 'rally', value: 26000, percent: false, sign: '+' },
  ]);
  assert.deepEqual(activeBonuses(['war_losses_1']), [{ effect: 'lossCut', value: 4, percent: true, sign: '−' }]);
});
