import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tm } from '../src/shared/mailI18n.ts';
import { RESEARCH_RULES } from '../src/shared/researchRules.ts';
import { researchBonus, researchTreeOf } from '../src/shared/researchTree.ts';
import { researchText } from '../src/shared/i18nResearch.ts';
import { fitTroops, heroMarchCapacity, ledgerMarchCapacity, ledgerRallyCapacity, marchCapacity, maxMarchCapacity, rallyCapacity, tavernBonus, tavernLevel } from '../src/shared/marchSize.ts';
import { getTroopMaxBatchSize, getTroopTrainingCost, getTroopTrainingDurationSec, getTroopUpgradeCost } from '../src/shared/troopRules.ts';
import { HERO_ROSTER } from '../src/shared/heroRules.ts';
import { COMPANION_CAP, withCompanionCapacity } from '../src/shared/companionRules.ts';
import { calcHealing, calcInfirmaryCapacity } from '../src/shared/healRules.ts';

const has = (...ids: string[]) => (id: string) => ids.includes(id);
const upTo = (key: string, n: number) => Array.from({ length: n }, (_, i) => `${key}_${i + 1}`);
const hero = (level = 1, stars = 1) => ({ unlocked: true, level, stars, starTier: 0, shards: 0, skills: { pve: [], pvp: [] } }) as any;

test('der Siedlungsbaum hat 11 Stufenforschungen und 2 große, zusammen gut fünf Monate', () => {
  const ids = Object.keys(RESEARCH_RULES).filter((id) => researchTreeOf(id) === 'settlement');
  assert.equal(ids.length, 11 * 5 + 2);
  const days = ids.reduce((sum, id) => sum + RESEARCH_RULES[id].duration, 0) / 86400;
  assert.ok(days > 150 && days < 165, `${days} Tage`);
  assert.match(researchText('set_rally_1', 'de')!.effect, /50\.000/);
  assert.match(researchText('set_march_1', 'de')!.effect, /\+5 %/);
});

test('Marschgröße: 1.000 ohne Helden, je Held nach Seltenheit, Stufe und Sternen', () => {
  assert.equal(marchCapacity([], {}, has(), 0), 1000);
  const heroes = { krag: hero(), valkor: hero(), rexar: hero() };
  assert.equal(heroMarchCapacity('krag', heroes.krag), 600);
  assert.equal(heroMarchCapacity('valkor', heroes.valkor), 1000);
  assert.equal(heroMarchCapacity('rexar', heroes.rexar), 1600);
  assert.equal(heroMarchCapacity('krag', hero(50, 5)), 4956);
  assert.equal(heroMarchCapacity('rexar', hero(50, 5)), 13_216);
  assert.equal(marchCapacity(['krag', 'valkor', 'rexar'], heroes, has(), 0), 4200);
  assert.equal(marchCapacity(['krag'], { krag: { ...hero(), unlocked: false } }, has(), 0), 1000);
});

test('Forschung vergrößert Märsche um bis zu 80 %', () => {
  assert.equal(marchCapacity([], {}, has(...upTo('set_march', 2)), 0), 1100);
  assert.equal(marchCapacity([], {}, has(...upTo('set_march', 5), 'set_host'), 0), 1500);
  assert.equal(marchCapacity([], {}, has(...upTo('set_march', 5), ...upTo('set_warband', 5), 'set_host'), 0), 1800);
  assert.deepEqual([RESEARCH_RULES.set_warband_1.reqTechs, RESEARCH_RULES.set_drums_1.reqTechs], [['set_march_5'], ['set_rally_5']]);
});

test('Rallye-Größe: 50.000 am Anfang, 800.000 mit Forschung', () => {
  assert.equal(rallyCapacity(has(), 0), 50_000);
  assert.equal(rallyCapacity(has(...upTo('set_rally', 5), ...upTo('set_drums', 5)), 0), 800_000);
});

test('Taverne: ohne Gebäude nichts, jede Stufe bringt mehr als die davor', () => {
  for (const kind of ['march', 'rally'] as const) {
    const at = Array.from({ length: 26 }, (_, l) => tavernBonus(kind, l));
    assert.equal(at[0], 0);
    for (let l = 2; l <= 25; l++) assert.ok(at[l] - at[l - 1] > at[l - 1] - at[l - 2], `${kind} Stufe ${l}`);
  }
  assert.deepEqual([undefined, {}, { tavern: { level: 7 } }, { tavern: { level: 99 } }].map((b) => tavernLevel(b)), [0, 0, 7, 25]);
});

test('Zielwerte: alles auf Maximum sind rund 256.000 je Marsch und 1.800.000 je Rallye', () => {
  const heroes = Object.fromEntries(Object.keys(HERO_ROSTER).map((id) => [id, hero(50, 5)]));
  const completedTechs = Object.keys(RESEARCH_RULES);
  const march = withCompanionCapacity(maxMarchCapacity(heroes, has(...completedTechs), 25), { capacity: COMPANION_CAP.capacity });
  assert.ok(Math.abs(march - 256_000) < 1000, String(march));
  assert.equal(rallyCapacity(has(...completedTechs), 25), 1_800_000);
  // Der Server rechnet mit dem Buch des Spielers dasselbe
  const ledger = { buildings: { tavern: { level: 25 } }, heroes, inputs: { completedTechs } };
  const best = Object.keys(HERO_ROSTER).filter((id) => HERO_ROSTER[id] === 'legendary').slice(0, 3);
  assert.equal(ledgerMarchCapacity(ledger, best), maxMarchCapacity(heroes, has(...completedTechs), 25));
  assert.equal(ledgerRallyCapacity(ledger), 1_800_000);
  assert.equal(ledgerRallyCapacity(undefined), 50_000);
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
