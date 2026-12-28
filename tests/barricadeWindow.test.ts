/** Barrikade: Ihr Fenster zeigt genau das, was bei einem Angriff auf das Dorf zählt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SUPPORTED_LANGUAGES } from '../src/shared/i18n.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { pvpBarricade } from '../src/shared/pvpRules.ts';
import { visibleTexts } from './fixtures/domTexts.ts';
import { fn, source } from './fixtures/gameRuntime.ts';

function barricade(level: number): string {
  const env: Record<string, unknown> = {
    state: { buildings: { barricade: { level } } },
    MAX_LEVEL: 25,
    pvpBarricade,
    fmtNum: (n: number) => n.toLocaleString('de-DE'),
    getInfirmaryCapacity: () => 90,
    getTotalInjuredTroops: () => 12,
  };
  return new Function(...Object.keys(env), `${fn('buildBarricadeHTML')}\nreturn buildBarricadeHTML();`)(...Object.values(env));
}
const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

test('Werte der jetzigen und der nächsten Stufe, wie im Kampf gerechnet', () => {
  const now = pvpBarricade(12);
  const next = pvpBarricade(13);
  const text = plain(barricade(12));
  for (const value of [`+${now.flat} KK → +${next.flat}`, `+${now.pct} % → +${next.pct} %`, `−${now.lootCutPct} % Beute → −${next.lootCutPct} %`, `−${now.lossCutPct} % → −${next.lossCutPct} %`, '12 / 90 Betten']) {
    assert.ok(text.includes(value), `${value} fehlt: ${text}`);
  }
  assert.doesNotMatch(plain(barricade(25)), /→|NaN|undefined/, 'höchste Stufe');
});

test('Nichts versprochen, was es nicht gibt: keine Haltbarkeit, keine Toten bei vollem Krankenzelt', () => {
  const text = plain(barricade(12));
  assert.doesNotMatch(text, /Haltbarkeit| SP\b|Erst wenn/);
  assert.match(text, /nur verwundet/);
  // Auch die Kurzfassung in der Gebäudeliste
  const end = source.indexOf('stat1Label = `Bestand (${tDef.role})`');
  const card = source.slice(source.lastIndexOf("} else if (buildingId === 'barricade') {", end), end);
  assert.ok(card.length > 100 && card.length < 1500);
  assert.doesNotMatch(card, / SP|durability/);
  assert.match(card, /pvpBarricade\(/);
});

test('Das Fenster steht in allen Sprachen', () => {
  for (const part of visibleTexts(barricade(12))) {
    for (const { code } of SUPPORTED_LANGUAGES) {
      if (code === 'de' || /^\+?[\d.]+ KK$/.test(part)) continue;
      assert.notEqual(tm(part, code), part, `${code}: ${part}`);
    }
  }
});
