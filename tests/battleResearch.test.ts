import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESEARCH_RULES } from '../src/shared/researchRules.ts';
import { researchBonus, researchTreeOf, lossFactor } from '../src/shared/researchTree.ts';
import { researchText } from '../src/shared/i18nResearch.ts';
import { huntSquadPower, volcanoSquadPower, heroPower } from '../src/shared/combatPower.ts';
import { resolveHunt } from '../src/shared/huntRules.ts';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { calcMarchSec } from '../src/shared/marchRules.ts';
import { evaluateRallyCombat, WORLD_RALLY_TARGETS } from '../src/shared/rallyEngine.ts';
import { evaluateRallySquad } from '../src/server/rallyTroops.ts';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';

const upTo = (key: string, n: number) => Array.from({ length: n }, (_, i) => `${key}_${i + 1}`);
const has = (ids: string[]) => (id: string) => ids.includes(id);
const hero = { unlocked: true, level: 1, stars: 1, starTier: 0, shards: 0, skills: { pve: [1, 1, 1], pvp: [1, 1, 1] } } as any;
const troops = { slinger: 100, clubman: 100, dinorider: 100 };

test('der Schlachtbaum hat 7 Stufenforschungen und 2 große, zusammen gut vier Monate', () => {
  const ids = Object.keys(RESEARCH_RULES).filter((id) => researchTreeOf(id) === 'battle');
  assert.equal(ids.length, 7 * 5 + 2);
  const days = ids.reduce((sum, id) => sum + RESEARCH_RULES[id].duration, 0) / 86400;
  assert.ok(days > 125 && days < 135, `${days} Tage`);
  assert.match(researchText('war_slinger_1', 'de')!.effect, /\+4 %/);
  assert.match(researchText('war_losses_1', 'de')!.effect, /-4 %/);
});

test('Truppen- und Heldenforschung erhöhen die Kampfkraft', () => {
  const heroes = { rexar: hero };
  const base = huntSquadPower(['rexar'], troops, null, heroes, {}, 0);
  const done = [...upTo('war_slinger', 5), ...upTo('war_heroes', 2)];
  const better = huntSquadPower(['rexar'], troops, null, heroes, {}, 0, done);
  assert.equal(better.troopBase, base.troopBase + Math.round(100 * 14 * 0.2));
  assert.equal(better.heroBase, Math.round(heroPower('rexar', hero, {}) * 1.1));
  assert.equal(volcanoSquadPower(['rexar'], troops, heroes, {}, 0, false, done), better.total + 100 * 42 * 0.14, 'am Vulkan stärkt Rexar dazu die Dinoreiter');
});

test('Browser und Server rechnen dieselbe Jagdkraft', () => {
  const done = [...upTo('war_rider', 3), ...upTo('war_heroes', 5), 'war_alpha'];
  const heroes = { rexar: hero };
  const browser = (BrowserModule as any).calcHuntSquadPower({
    heroIds: ['rexar'], troops, species: null, state: { heroes, completedTechs: done },
    heroesList: [{ id: 'rexar', role: 'Tank' }],
    troopDefs: { slinger: { powerPerUnit: 14 }, clubman: { powerPerUnit: 16 }, dinorider: { powerPerUnit: 42 } },
    getHeroPower: () => heroPower('rexar', hero, {}),
  });
  assert.equal(browser.total, huntSquadPower(['rexar'], troops, null, heroes, {}, 0, done).total);
});

test('Schildwall und Veteranen senken die Verluste um bis zu 30 %', () => {
  assert.equal(lossFactor([]), 1);
  assert.equal(lossFactor([...upTo('war_losses', 5), 'war_veterans']), 0.7);
  const lose = (factor: number) => resolveHunt(DINO_SPECIES[0] as any, 10, 100, { slinger: 400, clubman: 0, dinorider: 0 }, () => 0.99, factor).troopsLost.slinger;
  assert.equal(lose(1), 100);
  assert.equal(lose(0.7), 70);
});

test('Eilmarsch macht Märsche schneller', () => {
  const a = { xPct: 10, yPct: 10 }, b = { xPct: 60, yPct: 60 };
  const fast = researchBonus(has(upTo('war_march', 5))).marchSpeed;
  assert.equal(fast, 0.3);
  assert.equal(calcMarchSec(a, b, { research: fast }), Math.round(calcMarchSec(a, b, {}) / 1.3));
});

test('Rallye: Einheitenstärke und Verluste nach der Forschung jedes Mitstreiters', () => {
  const target = WORLD_RALLY_TARGETS[0];
  const ledger = (completedTechs: string[]) => ({
    troops: { tiers: { slinger: { 1: 100 }, clubman: {}, dinorider: {} }, away: { slinger: {}, clubman: {}, dinorider: {} }, jobs: {} },
    vip: { points: 0 }, inputs: { completedTechs },
  }) as any;
  const ask = (done: string[]) => evaluateRallySquad(ledger(done), { slinger: 100 }, { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } }, target) as any;
  assert.ok(ask(upTo('war_slinger', 5)).power > ask([]).power);

  const part = (playerId: string, extra: object = {}) => ({ playerId, name: playerId, troops: { slinger: 1000, rider: 0, clubber: 0 }, totalTroops: 1000, power: 1, joinedAt: 0, claimed: false, ...extra });
  const out = evaluateRallyCombat({ rallyId: 'r', target, participants: [part('a'), part('b', { lossFactor: 0.5 })] } as any, 1).battleResult.participantOutcomes;
  const lost = (p: string) => out[p].wounded.slinger + out[p].dead.slinger;
  assert.equal(lost('b'), Math.floor(lost('a') / 2));
});
