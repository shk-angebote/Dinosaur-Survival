import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tm } from '../src/shared/mailI18n.ts';
import { RESEARCH_RULES } from '../src/shared/researchRules.ts';
import { researchBonus, researchTreeOf } from '../src/shared/researchTree.ts';
import { researchText } from '../src/shared/i18nResearch.ts';
import { fitTroops, marchCapacity, rallyCapacity, rallyShareCapacity, heroMarchCapacity } from '../src/shared/marchSize.ts';
import { getTroopMaxBatchSize, getTroopTrainingCost, getTroopTrainingDurationSec, getTroopUpgradeCost } from '../src/shared/troopRules.ts';
import { calcHealing, calcInfirmaryCapacity } from '../src/shared/healRules.ts';

const has = (...ids: string[]) => (id: string) => ids.includes(id);
const upTo = (key: string, n: number) => Array.from({ length: n }, (_, i) => `${key}_${i + 1}`);
const hero = (level = 1, stars = 1) => ({ unlocked: true, level, stars, starTier: 0, shards: 0, skills: { pve: [], pvp: [] } }) as any;

test('der Siedlungsbaum hat 7 Stufenforschungen und 2 große, zusammen rund vier Monate', () => {
  const ids = Object.keys(RESEARCH_RULES).filter((id) => researchTreeOf(id) === 'settlement');
  assert.equal(ids.length, 7 * 5 + 2);
  const days = ids.reduce((sum, id) => sum + RESEARCH_RULES[id].duration, 0) / 86400;
  assert.ok(days > 120 && days < 140, `${days} Tage`);
  assert.match(researchText('set_rally_1', 'de')!.effect, /26\.000/);
  assert.match(researchText('set_march_1', 'de')!.effect, /\+5 %/);
});

test('Marschgröße: 300 ohne Helden, je Held nach Seltenheit, Stufe und Sternen', () => {
  assert.equal(marchCapacity([], {}, has()), 300);
  const heroes = { krag: hero(), valkor: hero(), rexar: hero() };
  assert.equal(heroMarchCapacity('krag', heroes.krag), 300);
  assert.equal(heroMarchCapacity('valkor', heroes.valkor), 500);
  assert.equal(heroMarchCapacity('rexar', heroes.rexar), 800);
  assert.equal(heroMarchCapacity('krag', hero(50, 5)), 832);
  assert.equal(heroMarchCapacity('rexar', hero(50, 5)), 2218);
  assert.equal(marchCapacity(['krag', 'valkor', 'rexar'], heroes, has()), 1900);
  assert.equal(marchCapacity(['krag'], { krag: { ...hero(), unlocked: false } }, has()), 300);
});

test('Forschung vergrößert Märsche um bis zu 50 %', () => {
  assert.equal(marchCapacity([], {}, has(...upTo('set_march', 2))), 330);
  assert.equal(marchCapacity([], {}, has(...upTo('set_march', 5), 'set_host')), 450);
});

test('Rallye-Größe wächst von 20.000 auf 150.000; der eigene Anteil zählt die drei stärksten freien Helden', () => {
  assert.equal(rallyCapacity(has()), 20000);
  assert.equal(rallyCapacity(has(...upTo('set_rally', 5))), 150000);
  const heroes = { krag: hero(), valkor: hero(), zara: hero(), rexar: hero() };
  assert.equal(rallyShareCapacity(heroes, new Set(), has()), 300 + 800 + 500 + 500);
  assert.equal(rallyShareCapacity(heroes, new Set(['rexar']), has()), 300 + 500 + 500 + 300);
});

test('Ausbildung wird größer, schneller und günstiger', () => {
  const none = upTo('x', 0);
  const all = [...upTo('set_batch', 5), ...upTo('set_train_speed', 5), ...upTo('set_train_cost', 5)];
  assert.equal(getTroopMaxBatchSize('slinger', 1, all), Math.round(getTroopMaxBatchSize('slinger', 1, none) * 1.4));
  assert.equal(getTroopTrainingCost('slinger', 600, 1, all).meat, Math.round(getTroopTrainingCost('slinger', 600, 1, none).meat * 0.8));
  assert.equal(getTroopTrainingDurationSec('slinger', 600, 1, all), Math.round((600 * 4.5) / 1.4));
  assert.equal(getTroopUpgradeCost('slinger', 1, 2, 600, all).meat, Math.round(getTroopUpgradeCost('slinger', 1, 2, 600, none).meat * 0.8));
});

test('Heilung wird schneller und günstiger zu fassen: mehr Betten', () => {
  const all = [...upTo('set_heal_speed', 5), ...upTo('set_beds', 5)];
  assert.equal(researchBonus((id) => all.includes(id)).beds, 0.5);
  assert.equal(calcInfirmaryCapacity(5, all), Math.round(calcInfirmaryCapacity(5) * 1.5));
  assert.ok(calcHealing(1000, 5, 0, all).durationSec < calcHealing(1000, 5, 0).durationSec);
  assert.deepEqual(calcHealing(1000, 5, 0, all).cost, calcHealing(1000, 5, 0).cost);
});

test('Auswahl wird auf die Marschgröße gekürzt, die stärksten Truppen bleiben', () => {
  assert.deepEqual(fitTroops({ slinger: 500, clubman: 200, dinorider: 50 }, 300), { slinger: 50, clubman: 200, dinorider: 50 });
  assert.deepEqual(fitTroops({ slinger: 10, clubman: 0, dinorider: 0 }, 300), { slinger: 10, clubman: 0, dinorider: 0 });
});

test('die Zeile zur Marschgröße behält beide Zahlen in jeder Sprache', () => {
  assert.equal(tm('Marschgröße: 774 von 1900 Soldaten', 'en'), 'March size: 774 of 1900 soldiers');
});
