/** Kammern der Dino-Höhlen im Spiel: Fenster, Truppwahl und Marschkarte als HTML (src/game/chamberMarkup.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { chamberActionsHtml, chamberBoardHtml, delveDepthHtml, delveMarchHtml, delvePlanHtml, delveSendHtml } from '../src/game/chamberMarkup.ts';
import type { ChamberBoard, DelvePreview } from '../src/game/chamberView.ts';
import { syncDelveMarches } from '../src/game/delveMarches.ts';
import { tm } from '../src/shared/mailI18n.ts';

const MIN = 60_000;
const T0 = Date.UTC(2027, 0, 2, 19);
const cells = (cleared: number, goal = cleared + 1): ChamberBoard['cells'] =>
  Array.from({ length: 10 }, (_, i) => ({ state: i < cleared ? 'cleared' : i < goal ? 'next' : 'waiting', treasure: i === 4 || i === 9 }));
const board = (over: Partial<ChamberBoard> = {}): ChamberBoard => ({
  caveId: 'cave_west', cells: cells(5), progress: '5 von 10 geräumt', note: '', squad: null,
  next: { title: 'Als Nächstes: Kammer 6', who: 'Basalt-Stegosaurus, Stufe 9, Kampfkraft 344.944', loot: ['8× PvE-Malerei'] }, ...over,
});
const busy = board({
  cells: cells(5, 8), next: null, note: 'In dieser Dino-Höhle ist schon ein Trupp von dir unterwegs.',
  squad: { phase: 'Erkundet Kammer 7 (Ziel: Kammer 8)', endsAt: T0 },
});
const preview = (over: Partial<DelvePreview> = {}): DelvePreview => ({
  caveId: 'cave_west', from: 6, depth: 7, loot: ['8× PvE-Malerei', '8× PvP-Malerei'], wounded: 1187, squadPower: '379.097',
  rows: [
    { chamber: 'Kammer 6', who: 'Basalt-Stegosaurus', power: '344.944', chance: 'sicher', tone: 'sure' },
    { chamber: 'Kammer 7', who: 'Basalt-Stegosaurus', power: '500.852', chance: '41 %', tone: 'risky' },
  ],
  outlook: { chance: '41 %', tone: 'risky' }, risk: 'Scheitert der Trupp, kommt er ohne Beute und mit mindestens 1.100 Verwundeten zurück.', ...over,
});
const march = (nowMs: number) => syncDelveMarches([], [{
  id: 'delve_1', caveId: 'cave_west', fight: 1, from: 6, to: 8, reached: 8, victory: true, heroIds: ['kaya'],
  troops: { slinger: 1200, clubman: 60, dinorider: 40 }, wounded: { slinger: 1, clubman: 0, dinorider: 0 },
  startedAt: T0, arriveAt: T0 + MIN, leavesAt: T0 + 4 * MIN, returnAt: T0 + 5 * MIN,
}], nowMs)[0];

/** Sichtbare Texte; mit `fixed` nur die, die beim Anzeigen übersetzt werden, samt Beschriftungen für Vorleseprogramme. */
const texts = (html: string, fixed = false): string[] => {
  const shown = fixed ? html.replace(/<(\w+)[^>]*data-no-i18n[^>]*>[^<]*<\/\1>/g, '') : html;
  const labels = fixed ? [...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]) : [];
  return [...shown.matchAll(/>([^<>]*[\p{L}\d][^<>]*)</gu)].map((m) => m[1].replace(/\s+/g, ' ').trim()).concat(labels);
};
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

test('Fenster der Besitzer: zehn Felder, der Stand, die nächste Kammer und ihre Beute', () => {
  const html = chamberBoardHtml(board(), '');
  assert.equal(count(html, /class="cave-cell /g), 10);
  assert.deepEqual([/ is-cleared/g, / is-next/g, / is-waiting/g, / is-treasure/g].map((re) => count(html, re)), [5, 1, 4, 2]);
  assert.deepEqual([...html.matchAll(/class="cave-cell is-(\w+)( is-treasure)?"/g)].map((m) => (m[2] ? m[1].toUpperCase() : m[1])), [
    'cleared', 'cleared', 'cleared', 'cleared', 'CLEARED', 'next', 'waiting', 'waiting', 'waiting', 'WAITING',
  ]);
  assert.deepEqual(texts(html), ['5 von 10 geräumt', 'Als Nächstes: Kammer 6', 'Basalt-Stegosaurus, Stufe 9, Kampfkraft 344.944', 'Beute', '8× PvE-Malerei']);
  assert.deepEqual(chamberActionsHtml(board()).match(/data-delve-open="[^"]*"/g), ['data-delve-open="cave_west"']);
  assert.deepEqual(texts(chamberActionsHtml(board())), ['Trupp wählen']);
});

test('Trupp unterwegs: Phase und Uhr statt der nächsten Kammer, kein Knopf', () => {
  assert.deepEqual(texts(chamberBoardHtml(busy, '00:42')), [
    '5 von 10 geräumt', 'In dieser Dino-Höhle ist schon ein Trupp von dir unterwegs.', 'Erkundet Kammer 7 (Ziel: Kammer 8)', '00:42',
  ]);
  assert.equal(chamberActionsHtml(busy), '');
});

test('Alles geräumt: nur der Satz, kein Knopf', () => {
  const done = board({ cells: cells(10), progress: '10 von 10 geräumt', next: null, note: 'Du hast hier schon alle Kammern geräumt. Nach dem nächsten Kampf sind sie wieder bewohnt.' });
  assert.deepEqual(texts(chamberBoardHtml(done, '')), [done.progress, done.note]);
  assert.equal(chamberActionsHtml(done), '');
});

test('Tiefenwahl: − und + nennen die neue Tiefe und sind an den Grenzen gesperrt', () => {
  const steps = (over: Partial<DelvePreview>) =>
    [...delveDepthHtml(preview(over)).matchAll(/data-delve-depth="(\d+)"[^>]*?( disabled)?>/g)].map((m) => [Number(m[1]), Boolean(m[2])]);
  assert.deepEqual(steps({}), [[6, false], [8, false]]);
  assert.deepEqual(steps({ depth: 6 }), [[5, true], [7, false]]);
  assert.deepEqual(steps({ depth: 10 }), [[9, false], [11, true]]);
  assert.deepEqual(steps({ from: 10, depth: 10 }), [[9, true], [11, true]]);
  assert.deepEqual(texts(delveDepthHtml(preview())), ['Wie tief soll dein Trupp gehen?', 'bis Kammer 7']);
});

test('Vorschau: eine Zeile je Kammer mit Chance, dann Beute, Verwundete, Dauer und das Risiko', () => {
  const html = delvePlanHtml(preview(), 9668, '3 Min. 40 Sek.');
  assert.deepEqual(texts(html), [
    'Kammer 6', 'Basalt-Stegosaurus', '344.944', 'sicher', 'Kammer 7', 'Basalt-Stegosaurus', '500.852', '41 %',
    'Beute', '8× PvE-Malerei, 8× PvP-Malerei', 'Verwundete', '1.187 (freie Betten: 9.668)', 'Dauer', '3 Min. 40 Sek.',
    'Scheitert der Trupp, kommt er ohne Beute und mit mindestens 1.100 Verwundeten zurück.',
  ]);
  assert.deepEqual([/is-sure/g, /is-risky/g, /is-hopeless/g].map((re) => count(html, re)), [1, 1, 0]);
  assert.equal(texts(delvePlanHtml(preview({ risk: '' }), 0, '1 Min.')).at(-1), '1 Min.', 'ohne Risiko kein leerer Absatz');
  assert.doesNotMatch(delvePlanHtml(preview({ risk: '' }), 0, '1 Min.'), /<p/);
});

test('Losschicken: Kampfkraft und Aussicht stehen über dem Knopf, der Preis im Knopf', () => {
  const html = delveSendHtml(preview(), '');
  assert.deepEqual(texts(html), ['Trupp-Kampfkraft', '379.097', 'Aussicht bis Kammer 7', '41 %', 'Losschicken (25 Ausdauer)']);
  assert.deepEqual(html.match(/data-delve-send="[^"]*"/g), ['data-delve-send="cave_west|7"'], 'geschickt wird die Tiefe, die da steht');
  assert.match(html, /is-risky/);
  assert.match(delveSendHtml(preview({ outlook: { chance: 'keine Chance', tone: 'hopeless' } }), ''), /data-delve-send/, 'auch ohne Chance entscheidet der Spieler');
});

test('Losschicken: Geht es nicht, steht dort der Grund statt des Knopfs', () => {
  const html = delveSendHtml(preview(), 'Gerade ist kein Soldat frei.');
  assert.doesNotMatch(html, /<button|data-delve-send/);
  assert.equal(texts(html).at(-1), 'Gerade ist kein Soldat frei.');
});

test('Marschkarte: Höhle, Ort, was der Trupp tut, und Tempo-Knöpfe nur unterwegs', () => {
  const card = (ms: number) => delveMarchHtml(march(T0 + ms), T0 + ms, '00:42', '<b>Tempo</b>');
  const { targetX, targetY } = march(T0);
  assert.ok(card(0).includes(`data-wm-focus-coords="${targetX}|${targetY}"`));
  assert.deepEqual(texts(card(0)), ['Dino-Höhle West', '[240, 600]', '00:42', 'Hinmarsch (1.300 Soldaten)', 'Tempo']);
  assert.deepEqual(texts(card(2.5 * MIN)).slice(3), ['Erkundet Kammer 7 (Ziel: Kammer 8)']);
  assert.deepEqual(texts(card(4.5 * MIN)).slice(3), ['Rückmarsch zur Siedlung', 'Tempo']);
});

test('Jeder feste Text und jede Beschriftung ist in alle Sprachen übersetzt', () => {
  const html = [
    chamberBoardHtml(board(), ''), chamberBoardHtml(busy, '00:42'), chamberActionsHtml(board()), delveDepthHtml(preview()),
    delvePlanHtml(preview(), 9668, '3 Min. 40 Sek.'), delveSendHtml(preview(), ''), delveMarchHtml(march(T0), T0, '00:42', ''),
  ].join('');
  const fixed = texts(html, true).filter((t) => /\p{L}/u.test(t));
  assert.ok(fixed.includes('Eine Kammer weniger') && fixed.includes('Eine Kammer mehr'), 'die Zeichen − und + sind beschriftet');
  assert.ok(!fixed.some((t) => /Malerei|Sek\./.test(t)), 'Beute und Dauer kommen schon übersetzt herein');
  for (const text of fixed) {
    for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) assert.notEqual(tm(text, lang), text, `${lang}: ${text}`);
  }
});
