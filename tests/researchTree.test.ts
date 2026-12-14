import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESEARCH_RULES, calcResearchDuration, checkResearchRequirements } from '../src/shared/researchRules.ts';
import { RESEARCH_LINES, RESEARCH_GREAT, researchBonus, researchTreeOf } from '../src/shared/researchTree.ts';
import { RESEARCH_TREE_IDS, researchText } from '../src/shared/i18nResearch.ts';
import { gatherCarryCapacity, gatherSpeedMult } from '../src/shared/gatherRules.ts';
import { HUD_ICONS } from '../src/game/hudIcons.ts';
import { getTechDisplayMeta } from '../src/shared/i18nBuildingsAndUnits.ts';
import { setLanguage } from '../src/shared/i18n.ts';

const OLD = ['smoking', 'tanning', 'flint', 'axes', 'wedges', 'traps', 'nets'];
const has = (...ids: string[]) => (id: string) => ids.includes(id);
const upTo = (key: string, n: number) => Array.from({ length: n }, (_, i) => `${key}_${i + 1}`);

test('jede Stufenforschung hat 5 Stufen, die aufeinander aufbauen', () => {
  for (const line of RESEARCH_LINES) {
    assert.deepEqual(RESEARCH_RULES[`${line.key}_1`].reqTechs, line.gate);
    for (let n = 2; n <= 5; n++) assert.deepEqual(RESEARCH_RULES[`${line.key}_${n}`].reqTechs, [`${line.key}_${n - 1}`]);
    assert.equal(RESEARCH_RULES[`${line.key}_6`], undefined);
  }
});

test('der Wirtschaftsbaum dauert rund vier Monate Grundzeit, die großen Forschungen 40 Tage', () => {
  const days = Object.keys(RESEARCH_RULES)
    .filter((id) => researchTreeOf(id) === 'economy')
    .reduce((sum, id) => sum + RESEARCH_RULES[id].duration, 0) / 86400;
  assert.ok(days > 120 && days < 140, `${days} Tage`);
  for (const g of RESEARCH_GREAT) assert.equal(RESEARCH_RULES[g.key].duration, 40 * 86400);
});

test('alle alten Forschungen liegen im Wirtschaftsbaum und jede Forschung ist erreichbar', () => {
  for (const id of OLD) assert.equal(researchTreeOf(id), 'economy', id);
  const done: string[] = [];
  let grew = true;
  while (grew) {
    grew = false;
    for (const id of Object.keys(RESEARCH_RULES)) {
      if (!done.includes(id) && checkResearchRequirements(id, 25, done) === null) { done.push(id); grew = true; }
    }
  }
  assert.equal(done.length, Object.keys(RESEARCH_RULES).length);
});

test('Boni wachsen je Stufe, die großen Forschungen kommen obendrauf', () => {
  assert.equal(researchBonus(has()).wood, 0);
  assert.equal(researchBonus(has(...upTo('eco_wood', 3))).wood, 0.12);
  const all = researchBonus(has(...upTo('eco_wood', 5), ...upTo('eco_carry', 5), 'eco_harvest', 'eco_caravan'));
  assert.equal(all.wood, 0.4);
  assert.equal(all.meat, 0.2);
  assert.equal(all.carry, 0.55);
  assert.equal(all.gatherSpeed, 0.25);
});

test('Forscherwissen verkürzt neue Forschungen', () => {
  assert.equal(calcResearchDuration('eco_wood_5', 0, 0, 0), 4 * 86400);
  assert.equal(calcResearchDuration('eco_wood_5', 0, 0, 0, upTo('eco_study', 5)), Math.round((4 * 86400) / 1.4));
});

test('Sammeln wird schneller und trägt mehr', () => {
  const base = gatherSpeedMult('wood', 0, 0, 0, []);
  assert.equal(gatherSpeedMult('wood', 0, 0, 0, upTo('eco_gather', 2)), base + 0.1);
  assert.equal(gatherCarryCapacity(100000, 2, {}, []), 110);
  assert.equal(gatherCarryCapacity(100000, 2, {}, upTo('eco_carry', 5)), 143);
});

test('jede Forschung hat Name und Wirkung in allen 8 Sprachen und ein Symbol', () => {
  for (const id of RESEARCH_TREE_IDS) {
    for (const lang of ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) {
      const text = researchText(id, lang)!;
      assert.ok(text.name && text.effect, `${id} ${lang}`);
    }
    assert.notEqual(researchText(id, 'en')!.effect, researchText(id, 'de')!.effect);
  }
  assert.equal(RESEARCH_TREE_IDS.length, RESEARCH_LINES.length * 5 + RESEARCH_GREAT.length);
  for (const x of [...RESEARCH_LINES, ...RESEARCH_GREAT]) assert.ok(HUD_ICONS[x.icon], x.icon);
});

test('die Beschreibungen der alten Forschungen nennen die wirklichen Werte', () => {
  const numbers: Record<string, string> = { smoking: '25', tanning: '50', flint: '30', axes: '25', wedges: '25', traps: '1', nets: '20' };
  for (const lang of ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) {
    setLanguage(lang);
    for (const [id, n] of Object.entries(numbers)) {
      assert.match(getTechDisplayMeta(id).effect, new RegExp(`(^|\\D)${n}(\\D|$)`), `${lang} ${id}: ${getTechDisplayMeta(id).effect}`);
    }
  }
  setLanguage('de');
});
