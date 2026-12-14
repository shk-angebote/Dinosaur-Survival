import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const css = () => read('src/styles/overlap.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

test('Die Regeln gegen Überlappung werden zuletzt geladen', () => {
  const index = read('src/index.css');
  assert.ok(index.indexOf('overlap.css') > index.indexOf('hud.css'));
});

test('Mit Bauwarteschlange rücken Postfach und Feuer-Knopf nach oben', () => {
  assert.match(css(), /:has\(#tab-village\.active \.village-queue-bar\.visible\) :is\(\.mail-fab, \.village-center-btn\) \{ translate: 0 -\d+px/);
});

test('Der Online-Knopf verdeckt keine Leisten und keine letzte Heldenkarte', () => {
  assert.match(css(), /\.wm-teleport-bar\.visible[^{]*\.mp-hub-fab \{ display: none/);
  assert.match(css(), /:has\(\.mp-hub-fab\) :is\(\.tab-scroll, \.hl-scroll-body\) \{ padding-bottom: \d+px/);
});
