/** Ausrüstung und Heldenfenster: Jede angezeigte Zahl ist die, mit der gekämpft wird (28.12.2026). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gearItemPower, heroPower } from '../src/shared/combatPower.ts';
import { GEAR_MAX_MASTERY, GEAR_MAX_PLUS, GEAR_MILESTONES, GEAR_RARITY_TABLE, gearPower, gearStages, type GearItemDTO } from '../src/shared/gearRules.ts';
import { HERO_ROSTER, createInitialHeroState } from '../src/shared/heroRules.ts';
import { SUPPORTED_LANGUAGES, getLanguage, setLanguage, t } from '../src/shared/i18n.ts';
import { heroMarchCapacity, marchCapacity } from '../src/shared/marchSize.ts';
import { fn, source } from './fixtures/gameRuntime.ts';

const item = (rarity: string, plus?: number, mastery?: number) => ({ id: 'g', slot: 'waffe', role: 'tank', rarity, name: '', plus, mastery }) as GearItemDTO;
const none = () => false;

test('Meilensteine machen ein Teil wirklich stärker, die Werte zählen zusammen', () => {
  assert.deepEqual(GEAR_MILESTONES.map((m) => [m.level, m.pct]), [[20, 20], [40, 7.5], [60, 30], [80, 15]]);
  // Mythisch (1.300), +12 % je + Stufe: +19 = 1300 × 3,28; +20 = 1300 × 3,4 × 1,2
  assert.equal(gearItemPower(item('gold', 19)), 4264);
  assert.equal(gearItemPower(item('gold', 20)), Math.round(1300 * 3.4 * 1.2));
  assert.equal(gearItemPower(item('gold', 39)), Math.round(1300 * 5.68 * 1.2));
  assert.equal(gearItemPower(item('gold', 40)), Math.round(1300 * 5.8 * 1.275));
  assert.equal(gearItemPower(item('gold', 60)), Math.round(1300 * 8.2 * 1.575));
  assert.equal(gearItemPower(item('gold', 80)), Math.round(1300 * 10.6 * 1.725));
  assert.equal(gearItemPower(item('gold', 100)), Math.round(1300 * 13 * 1.725));
  // Level: +10 % je Stufe auf das ganze Teil (Level 11 = +110 %)
  assert.equal(gearItemPower(item('gold', 100, 11)), Math.round(1300 * 13 * 1.725 * 2.1));
  assert.equal(gearItemPower(item('gold', 0, 20)), 3900);
  assert.equal(gearItemPower(item('gold')), 1300, 'ohne Angabe zählt +0');
  assert.equal(gearItemPower(undefined), 0);
});

test('Ein Held im Trupp bekommt die Meilensteine mit', () => {
  const h = { ...createInitialHeroState(), unlocked: true, equipped: { waffe: 'g', ruestung: null, helm: null, amulett: null } };
  assert.equal(heroPower('rexar', h, { g: item('gold', 20) }) - heroPower('rexar', { ...h, equipped: undefined } as never, {}), gearItemPower(item('gold', 20)));
});

test('Kampfkraft eines Teils = Grundwert, Stufe und Meilensteine; so steht es im Fenster', () => {
  assert.deepEqual(gearPower('gold', 22), { plus: 22, mastery: 0, base: 1300, plusPct: 264, milestonePct: 20, masteryPct: 0, power: 5678 });
  assert.deepEqual(gearPower('grey'), { plus: 0, mastery: 0, base: 100, plusPct: 0, milestonePct: 0, masteryPct: 0, power: 100 });
  assert.equal(gearPower('gold', 999).plus, GEAR_MAX_PLUS);
  assert.equal(gearPower('gold', 0, 999).mastery, GEAR_MAX_MASTERY);
});

const runtime = new Function('deps', `
  const { gearPower, gearStages, GEAR_MILESTONES, t, heroMarchCapacity, researchBonus, hasTech } = deps;
  const getRarityDisplayLabel = (rarity) => rarity;
  ${['fmtInt', 'computeGearDetailedStats', 'syncGearItemComputedStats', 'gearStatRows', 'renderEmpowermentMilestonesHTML', 'computeHeroTroopCap'].map((name) => fn(name)).join('\n')}
  return { computeGearDetailedStats, syncGearItemComputedStats, gearStatRows, renderEmpowermentMilestonesHTML, computeHeroTroopCap };
`)({ gearPower, gearStages, GEAR_MILESTONES, t, heroMarchCapacity, researchBonus: () => ({ march: 0 }), hasTech: none });

test('Der Browser rechnet jedes Teil wie der Server', () => {
  for (const { key } of GEAR_RARITY_TABLE) {
    for (let plus = 0; plus <= GEAR_MAX_PLUS; plus++) {
      const it = item(key, plus, plus % (GEAR_MAX_MASTERY + 1));
      assert.equal(runtime.syncGearItemComputedStats({ ...it }).bonus, gearItemPower(it), `${key} +${plus}`);
    }
  }
});

test('Das Ausrüstungsfenster zeigt nur Werte aus dieser Rechnung, in 8 Sprachen', () => {
  const before = getLanguage();
  try {
    for (const { code } of SUPPORTED_LANGUAGES) {
      setLanguage(code);
      const gold = item('gold', 19);
      const rows = runtime.gearStatRows(gold, runtime.computeGearDetailedStats(gold), runtime.computeGearDetailedStats(gold, { plus: 20, mastery: 1 }));
      assert.deepEqual(rows.map((r: string[]) => r.slice(1)), [['4.264', '5.834'], ['1.300', '1.300'], ['+228%', '+240%'], ['+0%', '+20%'], ['+0%', '+10%']], code);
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
