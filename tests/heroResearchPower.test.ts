/** Kampfkraft von Helden, Ausrüstung und Forschung in der Gesamt-KK. Die Kämpfe rechnen weiter mit heroPower und den Forschungsboni. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../src/shared/powerRules.ts';
import { companionsPower, sanitizeCompanions } from '../src/shared/companionRules.ts';
import { heroPower } from '../src/shared/combatPower.ts';
import { GEAR_MAX_MASTERY, GEAR_MAX_PLUS, GEAR_SLOT_KEYS, gearPower } from '../src/shared/gearRules.ts';
import { HERO_ROSTER, MAX_HERO_LEVEL } from '../src/shared/heroRules.ts';
import { RESEARCH_RULES } from '../src/shared/researchRules.ts';
import { RESEARCH_GREAT, RESEARCH_LINES } from '../src/shared/researchTree.ts';
import { fn } from './fixtures/gameRuntime.ts';

const { heroShare, gearShare, techPower, researchPower, playerPower } = rules;
const maxHero = (extra = {}) => ({ unlocked: true, level: MAX_HERO_LEVEL, stars: 5, starTier: 0, shards: 0, skills: { pvp: [6, 6, 6], pve: [6, 6, 6] }, ...extra });
const near = (value: number, target: number) => assert.ok(Math.abs(value - target) < target * 0.03, `${value} statt rund ${target}`);

test('Voll ausgebaut: Helden rund 5 Mio., Ausrüstung rund 9 Mio., Forschung rund 3,2 Mio.', () => {
  const equipped = Object.fromEntries(GEAR_SLOT_KEYS.map((s) => [s, 'g']));
  const heroes = Object.fromEntries(Object.keys(HERO_ROSTER).map((id) => [id, maxHero({ equipped })]));
  const p = playerPower({ buildings: {}, heroes, gear: { g: { rarity: 'gold', plus: GEAR_MAX_PLUS, mastery: GEAR_MAX_MASTERY } }, research: { completed: Object.keys(RESEARCH_RULES) } } as never);
  near(p.heroes, 5_000_000);
  // +100 bringt rund 3 Mio., Level 20 (Dodo-Runen, seit 0.40.0) verdreifacht das
  near(p.heroGear, 9_000_000);
  near(p.research, 3_200_000);
  assert.equal(p.total, p.heroes + p.heroGear + p.research);
});

test('Nichts zählt weniger als vorher, und mehr Kraft zählt immer mehr', () => {
  let last = -1;
  for (const h of [0, 140, 260, 460, 893, 5000, 12277]) {
    assert.ok(heroShare(h) >= h && heroShare(h) > last, String(h));
    last = heroShare(h);
  }
  assert.ok(heroShare(140) < 300, 'ein frischer Held bleibt klein');
  assert.equal(gearShare(0), 0);
  assert.ok(gearShare(100) >= 100);
  for (const id of Object.keys(RESEARCH_RULES)) assert.ok(techPower(id) >= 140, id);
});

test('Forschung: Jede Stufe zählt mehr als die davor, große Forschungen am meisten', () => {
  for (const l of RESEARCH_LINES) for (let n = 2; n <= 5; n++) assert.ok(techPower(`${l.key}_${n}`) > techPower(`${l.key}_${n - 1}`), `${l.key}_${n}`);
  for (const g of RESEARCH_GREAT) assert.ok(techPower(g.key) > techPower('war_rider_5'), g.key);
});

test('Unbekannte und doppelte Forschungen zählen nicht', () => {
  assert.equal(researchPower(['gibtsnicht', 'war_rider_9', 'toString']), 0);
  assert.equal(researchPower(['flint', 'flint']), techPower('flint'));
  assert.equal(researchPower(undefined), 0);
});

test('Kämpfe bleiben unverändert: Die Kraft eines Helden selbst ändert sich nicht', () => {
  assert.equal(heroPower('kaya', maxHero() as never, {}), 12277);
  assert.equal(gearPower('gold').power, 1300);
});

test('Die Anzeige im Spiel rechnet wie der Server', () => {
  const heroes = { kaya: { unlocked: true, own: 10_577, gear: 8_204 }, mira: { unlocked: true, own: 140, gear: 0 }, krag: { unlocked: false, own: 999, gear: 0 } };
  const companions = sanitizeCompanions({ pets: { wolf: { unlocked: true, level: 12, stars: 2 }, bear: { unlocked: true, level: 3 } } });
  const state = { companions, buildings: { hut: { level: 5 } }, heroes, completedTechs: ['flint', 'war_rider_1'] };
  const env = {
    ...rules, companionsPower, state, HEROES_LIST: Object.keys(heroes).map((id) => ({ id })),
    getHeroPower: (_d: unknown, h: { own: number; gear: number }) => h.own + h.gear, getHeroGearPower: (h: { gear: number }) => h.gear, getTroopTotalPower: () => 1000,
  };
  const b = new Function(...Object.keys(env), `${fn('getPlayerCombatPowerBreakdown')} return getPlayerCombatPowerBreakdown();`)(...Object.values(env));
  assert.equal(b.heroes, heroShare(10_577) + heroShare(140));
  assert.equal(b.heroGear, gearShare(8_204));
  assert.equal(b.research, researchPower(state.completedTechs));
  assert.equal(b.companions, playerPower({ buildings: {}, companions } as never).companions);
  assert.ok(b.companions > 0);
  assert.equal(b.total, b.buildings + b.heroes + b.heroGear + b.companions + b.troops + b.research);
});
