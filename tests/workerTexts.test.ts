/** Was ein Arbeiter laut Text bringt, muss zur Rechnung passen, in jeder Sprache. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILDING_RULES } from '../src/shared/buildingRules.ts';
import { EXPEDITION_RULES, calcExpeditionDuration } from '../src/shared/expeditionRules.ts';
import { healSpeedMult } from '../src/shared/healRules.ts';
import { BUILDINGS_I18N } from '../src/shared/i18nBuildingsAndUnits.ts';
import { RESEARCH_RULES, calcResearchDuration } from '../src/shared/researchRules.ts';
import { buildingFacts } from '../wiki/buildings.ts';

const expedition = Object.values(EXPEDITION_RULES).sort((a, b) => b.duration - a.duration)[0];
const trip = (trackers: number) => calcExpeditionDuration(expedition, { trackers, heroMarch: 0, volcanoSpeed: 0, vipMarchPct: 0, hasNets: false });
const [techId] = Object.entries(RESEARCH_RULES).sort((a, b) => b[1].duration - a[1].duration)[0];
const study = (shamans: number) => calcResearchDuration(techId, shamans, 0, 0);
// Der Holzverbrauch steckt mitten in calculateEconomyRates, deshalb kommt der Wert aus dem Quelltext
const keeper = Number(/bfWorkers \* (0\.\d+)/.exec(readFileSync(new URL('../src/shared/economySim.ts', import.meta.url), 'utf8'))![1]);

const PERCENT: Record<string, number> = {
  bonfire: Math.round(keeper * 100),
  workshop: Math.round((study(0) / study(1) - 1) * 100),
  scout: Math.round((trip(0) / trip(1) - 1) * 100),
  infirmary: Math.round((healSpeedMult(1, 1) - healSpeedMult(1, 0)) * 100),
};

test('Der Arbeiter-Text nennt den echten Wert', () => {
  for (const [lang, dict] of Object.entries(BUILDINGS_I18N)) {
    for (const [id, pct] of Object.entries(PERCENT)) {
      assert.deepEqual(dict[id].workerDesc.match(/\d+(?= ?%)|(?<=%)\d+/g)?.map(Number), [pct], `${lang} ${id}: ${dict[id].workerDesc}`);
    }
  }
  for (const [id, pct] of Object.entries(PERCENT)) assert.match(buildingFacts()[id].notes.join(' '), new RegExp(`um ${pct} (%|Prozentpunkte)`), `Wiki ${id}`);
});

test('Gebäude ohne Arbeitsplätze versprechen keinen Arbeiter-Bonus', () => {
  for (const [lang, dict] of Object.entries(BUILDINGS_I18N)) {
    for (const [id, entry] of Object.entries(dict)) assert.equal(entry.workerDesc !== '', BUILDING_RULES[id].hasWorkers, `${lang} ${id}`);
  }
});
