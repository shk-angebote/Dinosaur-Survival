/** Ausrüstung und Heldenfenster: Jede angezeigte Zahl ist die, mit der gekämpft wird (28.12.2026). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gearItemPower, heroPower } from '../src/shared/combatPower.ts';
import { GEAR_MAX_LEVEL, GEAR_MILESTONES, GEAR_RARITY_TABLE, gearPower, type GearItemDTO } from '../src/shared/gearRules.ts';
import { HERO_ROSTER, createInitialHeroState } from '../src/shared/heroRules.ts';
import { SUPPORTED_LANGUAGES, getLanguage, setLanguage, t } from '../src/shared/i18n.ts';
import { heroMarchCapacity, marchCapacity } from '../src/shared/marchSize.ts';
import { fn, source } from './fixtures/gameRuntime.ts';

const item = (rarity: string, level?: number) => ({ id: 'g', slot: 'waffe', role: 'tank', rarity, name: '', level }) as GearItemDTO;
const none = () => false;

test('Meilensteine machen ein Teil wirklich stärker, die Werte zählen zusammen', () => {
  assert.deepEqual(GEAR_MILESTONES.map((m) => [m.level, m.pct]), [[20, 20], [40, 7.5], [60, 30], [80, 15]]);
  // Mythisch (1.300), +12 % je Stufe: Stufe 19 = 1300 × 3,16; Stufe 20 = 1300 × 3,28 × 1,2
  assert.equal(gearItemPower(item('gold', 19)), 4108);
  assert.equal(gearItemPower(item('gold', 20)), Math.round(1300 * 3.28 * 1.2));
  assert.equal(gearItemPower(item('gold', 39)), Math.round(1300 * 5.56 * 1.2));
  assert.equal(gearItemPower(item('gold', 40)), Math.round(1300 * 5.68 * 1.275));
  assert.equal(gearItemPower(item('gold', 60)), Math.round(1300 * 8.08 * 1.575));
  assert.equal(gearItemPower(item('gold', 80)), Math.round(1300 * 10.48 * 1.725));
  assert.equal(gearItemPower(item('gold', 100)), Math.round(1300 * 12.88 * 1.725));
  assert.equal(gearItemPower(item('gold')), 1300, 'ohne Angabe zählt Stufe 1');
  assert.equal(gearItemPower(undefined), 0);
});

test('Ein Held im Trupp bekommt die Meilensteine mit', () => {
  const h = { ...createInitialHeroState(), unlocked: true, equipped: { waffe: 'g', ruestung: null, helm: null, amulett: null } };
  assert.equal(heroPower('rexar', h, { g: item('gold', 20) }) - heroPower('rexar', { ...h, equipped: undefined } as never, {}), gearItemPower(item('gold', 20)));
});

test('Kampfkraft eines Teils = Grundwert, Stufe und Meilensteine; so steht es im Fenster', () => {
  assert.deepEqual(gearPower('gold', 22), { level: 22, base: 1300, levelPct: 252, milestonePct: 20, power: 5491 });
  assert.deepEqual(gearPower('grey', 1), { level: 1, base: 100, levelPct: 0, milestonePct: 0, power: 100 });
  assert.equal(gearPower('gold', 999).level, GEAR_MAX_LEVEL);
});

const runtime = new Function('deps', `
  const { gearPower, GEAR_MILESTONES, t, heroMarchCapacity, researchBonus, hasTech } = deps;
  const GEAR_MAX_LEVEL = ${GEAR_MAX_LEVEL};
  const getRarityDisplayLabel = (rarity) => rarity;
  ${['fmtInt', 'getGearItemLevel', 'computeGearDetailedStats', 'syncGearItemComputedStats', 'gearStatRows', 'renderEmpowermentMilestonesHTML', 'computeHeroTroopCap'].map((name) => fn(name)).join('\n')}
  return { computeGearDetailedStats, syncGearItemComputedStats, gearStatRows, renderEmpowermentMilestonesHTML, computeHeroTroopCap };
`)({ gearPower, GEAR_MILESTONES, t, heroMarchCapacity, researchBonus: () => ({ march: 0 }), hasTech: none });

test('Der Browser rechnet jedes Teil wie der Server', () => {
  for (const { key } of GEAR_RARITY_TABLE) {
    for (let level = 1; level <= GEAR_MAX_LEVEL; level++) {
      assert.equal(runtime.syncGearItemComputedStats({ ...item(key, level) }).bonus, gearItemPower(item(key, level)), `${key} ${level}`);
    }
  }
});

test('Das Ausrüstungsfenster zeigt nur Werte aus dieser Rechnung, in 8 Sprachen', () => {
  const before = getLanguage();
  try {
    for (const { code } of SUPPORTED_LANGUAGES) {
      setLanguage(code);
      const gold = item('gold', 19);
      const rows = runtime.gearStatRows(gold, runtime.computeGearDetailedStats(gold), runtime.computeGearDetailedStats(gold, 20));
      assert.deepEqual(rows.map((r: string[]) => r.slice(1)), [['4.108', '5.117'], ['1.300', '1.300'], ['+216%', '+228%'], ['+0%', '+20%']], code);
      for (const [label] of rows) assert.doesNotMatch(label, /^gm\.|[{}]/, `${code}: ${label}`);
      const html = runtime.renderEmpowermentMilestonesHTML(40);
      assert.equal(html.match(/is-unlocked/g)?.length, 2, code);
      assert.match(html, /\+7,5%/, code);
      assert.doesNotMatch(html, /gm\.emp/, code);
    }
  } finally {
    setLanguage(before);
  }
  // Angriff, Lebenspunkte, Eskorte und Tödlichkeit gab es nur auf dem Bildschirm
  assert.doesNotMatch(source, /heroAtk|heroHp|escortAtk|escortHp|lethality(Pct|Label)|DEF\/LP/);
});

test('Das Heldenfenster nennt die Soldaten, die der Held wirklich führt', () => {
  for (const id of Object.keys(HERO_ROSTER)) {
    const state = { unlocked: true, level: 30, stars: 5 };
    const led = marchCapacity([id], { [id]: state }, none, 0) - marchCapacity([], {}, none, 0);
    assert.equal(runtime.computeHeroTroopCap({ id }, state), led, id);
    // Noch nicht rekrutiert: das, was er am Anfang führt
    assert.equal(runtime.computeHeroTroopCap({ id }, { unlocked: false, level: 1 }), heroMarchCapacity(id, { unlocked: true, level: 1, stars: 1 }), id);
  }
  assert.equal(runtime.computeHeroTroopCap({ id: 'aurelia' }, { unlocked: true, level: 30, stars: 5 }), 8736);
});

test('Die drei Felder darunter ergeben zusammen die Kampfkraft des Helden', () => {
  assert.doesNotMatch(source, /getHeroCombatStats|hd\.attack|hd\.defense|'hd\.hp'/);
  const strip = source.match(/<div class="hd-combat-strip">([\s\S]*?)\n\s*<\/div>\n/)![1];
  assert.match(strip, /heroTotalPower - heroGearBonus - heroSkillBonus/);
  assert.match(strip, /\+\$\{fmtInt\(heroGearBonus\)\}/);
  assert.match(strip, /\+\$\{fmtInt\(heroSkillBonus\)\}/);
});
