/**
 * Texte, die beim Rundgang durch das koreanische Spiel am 28.12.2026 deutsch oder englisch geblieben waren.
 * Koreanisch und Chinesisch haben eigene Schriften: Ein lateinisches Wort im Ergebnis ist ein vergessener Text.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getHeroDisplayShortName, setLanguage, t } from '../src/shared/i18n.ts';
import { getBuildingEpicTierDisplayMeta } from '../src/shared/i18nBuildingsAndUnits.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { fn } from './fixtures/gameRuntime.ts';

/** Feste Kürzel, die in jeder Sprache so heißen. */
export const SAME_EVERYWHERE = /^(VIP|PvE|PvP|XP|KO|ID|HP|SP|Lv|III|max|min|vs)$/i;
export const latinWords = (text: string) => (text.match(/[A-Za-zÄÖÜäöüß]{2,}/g) || []).filter((w) => !SAME_EVERYWHERE.test(w));

const TEXTS = fs.readFileSync('tests/fixtures/rundgang.txt', 'utf8').split(/\r?\n/).filter(Boolean);

for (const lang of ['ko', 'zh'] as const) {
  test(`Rundgang: kein deutsches oder englisches Wort bleibt übrig (${lang})`, () => {
    assert.ok(TEXTS.length > 150);
    const open = TEXTS.filter((s) => latinWords(tm(s, lang)).length).map((s) => `${s} => ${tm(s, lang)}`);
    assert.deepEqual(open, []);
  });
}

test('Rundgang: jede Übersetzung behält alle Zahlen', () => {
  // Feste Gebietsgrößen wie 25×25 dürfen wegfallen, Mengen, Stufen und Prozente nicht.
  const numbers = (s: string): string[] => s.replace(/25×25|35×35/g, '').match(/\d[\d.,]*\d|\d/g) || [];
  const wrong: string[] = [];
  for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) {
    for (const s of TEXTS) {
      const kept = numbers(tm(s, lang));
      for (const n of numbers(s)) {
        const i = kept.indexOf(n);
        if (i < 0) wrong.push(`${lang}: ${s} => ${tm(s, lang)}`);
        else kept.splice(i, 1);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('Helden heißen in jeder Sprache so wie im Helden-Fenster, nicht nach dem ersten Wort ihres Titels', () => {
  const HEROES_LIST = [{ id: 'rexar', get name() { return 'Glut Rexar'; } }, { id: 'aurelia', get name() { return 'Glut Aurelia'; } }];
  const names = new Function('HEROES_LIST', 'getHeroDisplayShortName', `${fn('getHeroShortName')}\n${fn('heroNamesOf')}\nreturn heroNamesOf;`)(HEROES_LIST, getHeroDisplayShortName);
  try {
    setLanguage('tr');
    assert.equal(names(['rexar', 'aurelia']), 'Rexar, Aurelia');
    setLanguage('ko');
    assert.equal(names(['rexar', 'unbekannt']), '렉사르, unbekannt');
  } finally {
    setLanguage('de');
  }
  for (const file of ['src/game/gameRuntime.js', 'src/game/worldHuntAndCombat.js'])
    assert.equal(/name\.split\(' '\)\[0\]/.test(fs.readFileSync(file, 'utf8')), false, file);
});

test('Keine englischen Bedien-Beschriftungen im deutschen Spiel', () => {
  const source = fs.readFileSync('src/game/gameRuntime.js', 'utf8');
  for (const word of ['aria-label="Prev"', 'aria-label="Next"', 'aria-label="Upgrade"', '✕ Reset', '★ Bestiary!']) assert.equal(source.includes(word), false, word);
  assert.equal(/>Coords</.test(fs.readFileSync('src/components/WorldPlayerTargetModal.tsx', 'utf8')), false);
});

test('VIP-Fenster: der Satz bis zur nächsten Stufe nennt die VIP-Punkte nur einmal', () => {
  setLanguage('de');
  assert.equal(t('vip.pointsNeededNext', { pts: '1.234', next: 7 }), 'Noch <strong class="mono">1.234 VIP-Punkte</strong> bis VIP 7');
  const calls = fs.readFileSync('src/game/gameRuntime.js', 'utf8').split("t('vip.pointsNeededNext', {").slice(1);
  assert.equal(calls.length, 2);
  for (const c of calls) assert.match(c.trimStart(), /^pts: vip\.pointsNeededForNext\.toLocaleString\('de-DE'\),/);
});

test('Gebäude im Dorf tragen den Ausbau-Titel aus den Schlüsseltexten', () => {
  const source = fs.readFileSync('src/village3d.ts', 'utf8');
  assert.equal(source.includes('EPIC_TITLES'), false);
  assert.equal(source.split('getBuildingEpicTierDisplayMeta(epicTier).title').length - 1, 2);
  for (const lang of ['de', 'ko'] as const) {
    setLanguage(lang);
    const titles = [0, 1, 2, 3, 4, 5].map((n) => getBuildingEpicTierDisplayMeta(n).title);
    assert.equal(new Set(titles).size, 6, lang);
    if (lang === 'ko') for (const title of titles) assert.equal(/[A-Za-zÄÖÜäöüß]{2,}/.test(title), false, title);
  }
  setLanguage('de');
});
