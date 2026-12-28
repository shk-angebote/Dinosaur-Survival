/** Rucksack: Die Leiste unten zeigt den ganzen Text des gewählten Gegenstands, und der Text stimmt. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getInventoryItemDisplay, SUPPORTED_LANGUAGES, setLanguage, t } from '../src/shared/i18n.ts';
import { tm } from '../src/shared/mailI18n.ts';

const css = (file: string) => readFileSync(`src/styles/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (selector: string) => css('game.css').match(new RegExp(`(?:^|\\})\\s*${selector.replace(/\./g, '\\.')}\\s*\\{([^{}]*)\\}`))?.[1] ?? '';

test('Name und Beschreibung haben die volle Breite und werden nicht abgeschnitten, die Knöpfe stehen darunter', () => {
  assert.match(rule('.rk-dock'), /flex-direction:\s*column/);
  assert.match(rule('.rk-dock-title'), /flex-wrap:\s*wrap/);
  for (const selector of ['.rk-dock-title', '.rk-dock-sub']) assert.doesNotMatch(rule(selector), /nowrap|ellipsis|line-clamp|overflow:\s*hidden/, selector);
  assert.match(rule('.rk-dock-btn'), /flex:\s*1/);
});

test('Im Rucksack und beim einzelnen Helden verdeckt der Online-Knopf nichts („Level +1“, Beschreibung)', () => {
  assert.match(css('overlap.css').replace(/\s+/g, ' '), /body:has\(#tab-inventory\.active, #tab-heroes\.active \.hd-scroll-body\) \.mp-hub-fab \{ display: none/);
});

test('Teleport nennt keine falsche Dorfgröße, und der Runenstein nennt das Event so, wie es im Spiel heißt', (ctx) => {
  ctx.after(() => setLanguage('de'));
  for (const { code } of SUPPORTED_LANGUAGES) {
    setLanguage(code);
    assert.doesNotMatch(getInventoryItemDisplay({ id: 'teleportItem' }).desc, /2×2/, code);
    const event = tm('Dodo-Jagd', code);
    const text = getInventoryItemDisplay({ id: 'dodoEssence' }).desc;
    assert.ok(text.includes(event), `${code}: „${event}“ fehlt in „${text}“`);
    // Schmiede und Rucksack-Übersicht nennen denselben Gegenstand und dasselbe Event
    assert.ok(t('gm.mastery.dodoCaption').includes(event), `${code}: Schmiede „${t('gm.mastery.dodoCaption')}“`);
  }
  setLanguage('de');
  assert.equal(t('gm.mastery.dodoCaption'), 'Dodo-Runen (Dodo-Jagd)');
  assert.equal(t('inv.summaryDodo'), 'Dodo-Runen:');
  assert.equal(tm('Benötigt 5 Dodo-Runen.', 'en'), 'Needs 5 dodo runes.');
});
