/** Konter gegen Dinoarten: Die Rechnung, die Tipps und der Kampfbericht nennen dasselbe. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as Exploration from '../src/game/exploration.js';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { buildExplorationSquad } from '../src/server/economyCombat.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { heroPower, huntCounterPct, huntSquadPower, type HeroRoleLabel } from '../src/shared/combatPower.ts';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { getExplorationStage } from '../src/shared/explorationConfig.ts';
import { DINO_SPECIES_CONFIG } from '../src/shared/gameConfig.ts';
import { HERO_SKILLS, skillValue } from '../src/shared/heroSkills.ts';
import { setLanguage, type LanguageCode } from '../src/shared/i18n.ts';
import { DINO_SPECIES_I18N, getDinoSpeciesDisplayMeta } from '../src/shared/i18nWorldAndCombat.ts';
import { fn } from './fixtures/gameRuntime.ts';

const ROLES: HeroRoleLabel[] = ['Nahkampf', 'Tank', 'Fernkampf'];
const speciesOf = (id: string) => DINO_SPECIES.find((s) => s.id === id)!;
const hero = (level = 1) => ({ unlocked: true, level: 1, stars: 5, skills: { pvp: [level, level, level], pve: [level, level, level] } });

test('Konter: 4 Prozent für die richtige Heldenrolle, 6 Prozent gegen den T-Rex mit allen drei Rollen', () => {
  for (const s of DINO_SPECIES) {
    for (const role of ROLES) assert.equal(huntCounterPct([role], s), role === s.counterRole ? 4 : 0, `${s.id}: ${role}`);
    assert.equal(huntCounterPct([], s), 0);
    assert.equal(huntCounterPct(ROLES, s), s.id === 'tyrannosaurus' ? 6 : 4, s.id);
  }
  assert.equal(huntCounterPct(ROLES, null), 0);
  // Gerechnet wird mit derselben Zahl
  const heroes: any = { rexar: hero(), krag: hero(), zara: hero() };
  assert.equal(huntSquadPower(['rexar', 'krag', 'zara'], {}, speciesOf('tyrannosaurus'), heroes, {}, 0).counterBonusPct, 6);
  assert.equal(huntSquadPower(['rexar'], {}, speciesOf('velociraptor'), heroes, {}, 0).counterBonusPct, huntCounterPct(['Tank'], speciesOf('velociraptor')));
});

test('Erkundung: dieselben Dinoarten mit derselben Gegen-Rolle wie auf der Weltkarte', () => {
  assert.deepEqual(DINO_SPECIES_CONFIG.map((s) => s.id), DINO_SPECIES.map((s) => s.id));
  for (const s of DINO_SPECIES_CONFIG) assert.equal(s.counterRole, speciesOf(s.id).counterRole, s.id);
  for (let stage = 1; stage <= 200; stage += 5) {
    const info = getExplorationStage(stage);
    assert.equal(info.counterRole, speciesOf(info.speciesId)?.counterRole, `Stufe ${stage}`);
  }
});

test('Erkundung: Der Drei-Klassen-Bonus und die Schadens-Fähigkeiten der Helden zählen', () => {
  const ledger = (heroes: Record<string, unknown>): any => {
    const r: any = reconcileEconomy(undefined, {
      resources: { meat: 1, wood: 1, stone: 1, fur: 1 }, ember: 80, morale: 100, pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
      buildings: { bonfire: { level: 6, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 0, inventory: {}, vipPoints: 0, heroes,
      troopTiers: { slinger: {}, clubman: {}, dinorider: {} }, stamina: 100, staminaRegenAt: 0, marketClaimAt: 0,
    }, [], 'x', 1000, { authoritative: true });
    assert.ok(r.ok);
    return r.ledger;
  };
  const enemy = (stage: number) => {
    const info = getExplorationStage(stage);
    return { id: info.speciesId, counterRole: info.counterRole };
  };
  const trio = buildExplorationSquad(ledger({ rexar: hero(), krag: hero(), zara: hero() }), enemy(200))!;
  assert.equal(getExplorationStage(200).speciesId, 'tyrannosaurus');
  assert.equal(trio.heroIds.length, 3);
  assert.equal(trio.power.counterBonusPct, 6);
  // Zara trifft flinke Dinos härter (Stufe 11 bis 30: Raptoren), gepanzerte nicht
  const l = ledger({ zara: hero(6) });
  const own = heroPower('zara', l.heroes.zara, l.gear);
  assert.equal(buildExplorationSquad(l, enemy(15))!.power.heroBase, Math.round((own * skillValue(HERO_SKILLS.zara.pve[0], 6)) / 100));
  assert.equal(buildExplorationSquad(l, enemy(45))!.power.heroBase, own, 'Stegosaurus');
});

/** So heißen die Rollen im Tipp, jeweils der unveränderliche Wortteil. */
const ROLE_WORD: Record<LanguageCode, Record<HeroRoleLabel, string>> = {
  de: { Nahkampf: 'Nahkampf', Tank: 'Tank', Fernkampf: 'Fernkampf' },
  en: { Nahkampf: 'melee', Tank: 'tank', Fernkampf: 'ranged' },
  tr: { Nahkampf: 'yakın dövüş', Tank: 'tank', Fernkampf: 'menzilli' },
  fr: { Nahkampf: 'mêlée', Tank: 'tank', Fernkampf: 'distance' },
  pl: { Nahkampf: 'zwarci', Tank: 'tank', Fernkampf: 'dystans' },
  nl: { Nahkampf: 'nabijgevecht', Tank: 'tank', Fernkampf: 'afstand' },
  ko: { Nahkampf: '근접', Tank: '탱커', Fernkampf: '원거리' },
  zh: { Nahkampf: '近战', Tank: '坦克', Fernkampf: '远程' },
};
const LANGS = Object.keys(ROLE_WORD) as LanguageCode[];

test('Dino-Tipps nennen in 8 Sprachen die Heldenrolle, die wirklich hilft, und keine andere', () => {
  for (const lang of LANGS) {
    for (const s of DINO_SPECIES) {
      const tip = DINO_SPECIES_I18N[lang][s.id].weaknessTip.toLocaleLowerCase(lang);
      for (const role of ROLES) {
        const helps = role === s.counterRole || s.id === 'tyrannosaurus';
        assert.equal(tip.includes(ROLE_WORD[lang][role].toLocaleLowerCase(lang)), helps, `${lang} ${s.id} ${role}: ${tip}`);
      }
      assert.doesNotMatch(tip, /\d/, 'Die Zahl nennt das Jagdfenster');
    }
  }
});

test('Die Erkundung zeigt denselben Tipp wie das Jagdfenster', (t) => {
  t.after(() => setLanguage('de'));
  const state: any = { exploration: { season: 2, highestCleared: 34, idleSince: 0, battles: 0, wins: 0 } };
  const squad = { heroIds: ['zara'], heroes: [], heroPowers: [], rows: [], power: 10, counterMatched: true };
  for (const lang of LANGS) {
    setLanguage(lang);
    const html = (Exploration as any).buildExplorationTabHTML({ state, now: 0, squad, busy: false, lastResult: null, resourceLabels: {}, itemName: String, fmtNum: String, fmtInt: String });
    const tip = getDinoSpeciesDisplayMeta(getExplorationStage(35).speciesId).weaknessTip;
    assert.ok(html.includes(tip), `${lang}: ${tip}`);
  }
});

test('Der Kampfbericht nennt den Konter-Bonus, mit dem gerechnet wurde, auch bei älteren Berichten', () => {
  const env: Record<string, unknown> = {
    getDinoSpecies: (id: string) => DINO_SPECIES.find((s) => s.id === id) ?? null, huntCounterPct,
    formatBattleLootSummary: () => [], fmtInt: String, t: (_k: string, _p: unknown, fallback: string) => fallback,
  };
  const game: any = new Function(...Object.keys(env), `${fn('battleCounterPct')}${fn('battleFormationLabel')}${fn('buildBattleOutcomeHTML')}
    return { battleFormationLabel, buildBattleOutcomeHTML };`)(...Object.values(env));
  // So sieht ein gespeicherter Bericht aus: Rollen der Helden und Dinoart stehen drin, der Prozentsatz nicht
  const battle = (speciesId: string, roles: string[]) => ({ speciesId, heroes: roles.map((role) => ({ role })), counterMatched: true, victory: true, lostTotal: 0, totalSent: 5, rounds: [] });
  assert.equal(game.battleFormationLabel(battle('velociraptor', ['Tank'])), 'Konter +4%');
  assert.equal(game.battleFormationLabel(battle('tyrannosaurus', ROLES)), 'Konter +6%');
  assert.equal(game.battleFormationLabel(battle('velociraptor', ['Nahkampf'])), 'Standard-Formation');
  assert.equal(game.battleFormationLabel({}), 'Standard-Formation');
  assert.match(game.buildBattleOutcomeHTML(battle('velociraptor', ['Tank'])), / · Klassen-Konter \+4%/);
  assert.doesNotMatch(game.buildBattleOutcomeHTML(battle('velociraptor', ['Fernkampf'])), /Konter|%/);
});
