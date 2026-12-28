/** Vulkan-Fenster: Hinweis ohne verfügbare Soldaten und Stärke-Diagramm. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VolcanoStrengthChart } from '../src/components/VolcanoStrengthChart.tsx';
import { emptySquadNoteKey } from '../src/components/volcanoSquadNote.ts';
import { SUPPORTED_LANGUAGES, setLanguage, t as text } from '../src/shared/i18n.ts';
import { visibleTexts } from './fixtures/domTexts.ts';

const none = { slinger: 0, clubman: 0, dinorider: 0 };

test('Sind alle Soldaten unterwegs, rät das Fenster zum Warten und nicht zum Ausbilden', (t) => {
  t.after(() => setLanguage('de'));
  assert.equal(emptySquadNoteKey({ totalTroops: none, availableTotal: 0, assignedTotal: 0 }), 'ev.mob.noSoldiersNote');
  assert.equal(emptySquadNoteKey({ totalTroops: { ...none, clubman: 40 }, availableTotal: 0, assignedTotal: 0 }), 'ev.mob.allAwayNote');
  assert.equal(emptySquadNoteKey({ totalTroops: { ...none, clubman: 40 }, availableTotal: 40, assignedTotal: 0 }), null);
  assert.equal(emptySquadNoteKey({ totalTroops: { ...none, clubman: 40 }, availableTotal: 0, assignedTotal: 40 }), null);
  const seen = new Set<string>();
  for (const { code } of SUPPORTED_LANGUAGES) {
    setLanguage(code);
    const note = text('ev.mob.allAwayNote');
    assert.ok(note.length > 15 && note !== 'ev.mob.allAwayNote', code);
    seen.add(note);
  }
  assert.equal(seen.size, 8);
  setLanguage('de');
  assert.doesNotMatch(text('ev.mob.allAwayNote'), /Kaserne|ausbild|rekrut/i);
});

test('Diagramm: Der Herrscher sieht seine Besatzung, keinen erfundenen Richtwert', () => {
  const chart = (props: object) => visibleTexts(renderToStaticMarkup(createElement(VolcanoStrengthChart, { mobilizedPower: 0, stationedPower: 0, targetPower: 0, isOwnRuler: false, ...props }))).join(' | ');
  const own = chart({ isOwnRuler: true, stationedPower: 200_000 });
  assert.match(own, /200\.000/);
  assert.doesNotMatch(own, /Richtwert|Ziel|230\.000|30\.000|−/, own);
  const reinforced = chart({ isOwnRuler: true, stationedPower: 200_000, mobilizedPower: 50_000 });
  assert.match(reinforced, /250\.000/);
  assert.match(reinforced, /50\.000/);
  // Angreifer vergleichen weiter mit der Besatzung, die sie schlagen müssen
  assert.match(chart({ mobilizedPower: 150_000, targetPower: 200_000 }), /−50\.000/);
  assert.match(chart({ mobilizedPower: 250_000, targetPower: 200_000 }), /\+50\.000/);
});
