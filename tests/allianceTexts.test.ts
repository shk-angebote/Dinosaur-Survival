/** Kein Text darf in einer Sprache still auf Englisch zurückfallen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLIANCE_DASHBOARD_EXTRA_I18N as ALLIANCE } from '../src/shared/i18nAlliance.ts';
import { TRANSLATIONS, type LanguageCode } from '../src/shared/i18n.ts';

const OTHERS: LanguageCode[] = ['tr', 'fr', 'pl', 'nl', 'ko', 'zh'];
const holes = (text = '') => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();

// Wörter, die in der Sprache wirklich genauso heißen wie auf Englisch
const SAME_WORD = new Set([
  'pl:hud.morale', 'fr:nav.village', 'fr:nav.alliance', 'fr:profile.avatar', 'nl:drawer.training', 'nl:inventory.filter.type', 'fr:inventory.filter.rare', 'pl:inventory.type.amulet',
  'nl:inventory.type.amulet', 'fr:mailbox.title', 'fr:mailbox.tab.alliance', 'fr:chat.alliance', 'fr:alliance.title', 'fr:hd.tab.stats', 'fr:vip.chipProd', 'fr:ap.title', 'nl:ap.tab.rallies',
  'fr:ap.rallies.Participants', 'fr:char.world.cardAlliance', 'pl:ranking.hud', 'fr:ranking.tab.exploration', 'fr:mail.tab.alliance', 'nl:power.stat.slingerAbbr', 'fr:ali.ov.distance', 'fr:ranking.value.points', 'nl:ali.tree.statusFocus',
]);

test('Allianz-Fenster: Jeder Text steht in jeder Sprache', () => {
  const keys = Object.keys(ALLIANCE.de);
  assert.ok(keys.length > 250);
  for (const lang of ['en', ...OTHERS] as LanguageCode[]) {
    assert.deepEqual(keys.filter((key) => !ALLIANCE[lang][key]), [], lang);
    assert.deepEqual(Object.keys(ALLIANCE[lang]).filter((key) => !(key in ALLIANCE.de)), [], `${lang}: Schlüssel ohne deutschen Text`);
  }
});

test('Alle Texte: kein englischer Text in einer anderen Sprache, und überall dieselben Platzhalter', () => {
  const { de, en } = TRANSLATIONS;
  for (const lang of OTHERS) {
    const own = TRANSLATIONS[lang];
    const english = Object.keys(own).filter((key) => own[key] === en[key] && en[key] !== de[key] && /[a-zA-Z]{4}/.test(own[key].replace(/\{\w+\}/g, '')) && !SAME_WORD.has(`${lang}:${key}`));
    assert.deepEqual(english, [], lang);
    assert.deepEqual(Object.keys(own).filter((key) => key in de && holes(own[key]) !== holes(de[key])), [], `${lang}: Platzhalter`);
  }
});
