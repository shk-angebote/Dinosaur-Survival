import test from 'node:test';
import assert from 'node:assert/strict';
import { fireChunkSheetHtml, fireChunkWindowHtml, type FireChunkCard } from '../src/game/fireRainMarkup.ts';
import { tm } from '../src/shared/mailI18n.ts';

const card = (over: Partial<FireChunkCard> = {}): FireChunkCard => ({
  id: 'fire_x_1',
  coords: '[X: 312, Y: 908]',
  loot: { sure: ['1.206 Stein', '3× Splitter-Amethyst'], luck: ['Vulkanasche 50 %'] },
  march: '1 Min. 8 Sek.',
  salvage: '2 Min.',
  left: 2,
  own: false,
  problem: '',
  ...over,
});
const buttons = (html: string) => html.match(/data-wm-fire-[a-z]+="[^"]*"/g) ?? [];

test('Fenster: zeigt Ort, Beute, Zeiten und beide Knöpfe', () => {
  const html = fireChunkWindowHtml(card());
  for (const text of ['[X: 312, Y: 908]', '1.206 Stein', '3× Splitter-Amethyst', 'Vulkanasche 50 %', 'Marsch: 1 Min. 8 Sek.', 'Bergung: 2 Min.', 'Du darfst noch 2 holen']) {
    assert.ok(html.includes(`>${text}<`), text);
  }
  assert.deepEqual(buttons(html), ['data-wm-fire-squad="fire_x_1"', 'data-wm-fire-quick="fire_x_1"']);
  assert.ok(!html.includes('Eigener Trupp'));
});

test('Fenster: Geht es gerade nicht, steht dort der Grund und kein Knopf', () => {
  const html = fireChunkWindowHtml(card({ left: 0, problem: 'Alle Marschwarteschlangen belegt' }));
  assert.ok(html.includes('>Alle Marschwarteschlangen belegt<'));
  assert.deepEqual(buttons(html), []);
  assert.ok(!html.includes('Du darfst noch'), 'nie „noch 0“');
});

test('Fenster: Der eigene Trupp ist unterwegs, kein Hinweis auf „schon ein Trupp“', () => {
  const html = fireChunkWindowHtml(card({ own: true, problem: 'Zu diesem Glutbrocken ist schon ein Trupp unterwegs.' }));
  assert.ok(html.includes('>⏳ Eigener Trupp im Einsatz<'));
  assert.ok(!html.includes('schon ein Trupp'));
  assert.deepEqual(buttons(html), []);
});

test('Trupp wählen: Auswahl und Knopf, ohne Auswahl ist er gesperrt', () => {
  const html = fireChunkSheetHtml(card(), '<i>AUSWAHL</i>', 1);
  assert.ok(html.includes('<i>AUSWAHL</i>'));
  assert.match(html, /data-wm-fire-send="fire_x_1"\s*>\s*Trupp losschicken\s*</);
  assert.match(fireChunkSheetHtml(card(), '', 0), /data-wm-fire-send="fire_x_1" disabled>\s*Helden oder Soldaten wählen\s*</);
});

test('Trupp wählen: Hat ihn inzwischen jemand geschnappt, steht dort nur noch der Grund', () => {
  const html = fireChunkSheetHtml(card({ problem: 'Zu diesem Glutbrocken ist schon ein Trupp unterwegs.' }), '<i>AUSWAHL</i>', 1);
  assert.ok(html.includes('schon ein Trupp unterwegs'));
  assert.ok(!html.includes('AUSWAHL'));
  assert.deepEqual(buttons(html), []);
});

test('Jeder feste Text aus Leiste, Fenster und Blatt ist in alle Sprachen übersetzt', () => {
  const loot = { sure: [], luck: [] };
  const html = [
    fireChunkWindowHtml(card({ loot, own: false })),
    fireChunkWindowHtml(card({ loot, own: true })),
    fireChunkWindowHtml(card({ loot, problem: 'Kein Held und kein Soldat ist gerade frei.' })),
    fireChunkSheetHtml(card({ loot }), '', 0),
    fireChunkSheetHtml(card({ loot }), '', 1),
  ].join('');
  const shown = [...html.matchAll(/>([^<>]*\p{L}[^<>]*)</gu)].map((m) => m[1].replace(/\s+/g, ' ').trim());
  const others = [
    'Glutregen', 'noch 42:10', 'Brocken 1 von 3', 'Zum nächsten Brocken', 'Mehr gibt es im nächsten Glutregen',
    'Alle Brocken sind vergeben', 'Vergeben', 'Bergung', 'Hinmarsch', 'Rückmarsch (+1.206 Stein)', 'Helden wählen (Max. 3)',
    'Trupp vom Glutbrocken zurück', 'Infofenster schließen',
    // Truppwahl (auch bei Jagd, Sammeln und Rallye)
    'Fernkampf · St. 1', 'Tank · St. 12', '(Nahkampf)', '(Fernkampf)',
  ];
  // Dauern liefert das Spiel schon übersetzt an, die Koordinaten sind in jeder Sprache gleich
  const texts = [...new Set([...shown, ...others])].filter((text) => !['1 Min. 8 Sek.', '2 Min.', '[X: 312, Y: 908]'].includes(text));
  assert.ok(texts.includes('Glutbrocken') && texts.includes('Trupp losschicken'));
  for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) {
    assert.deepEqual(texts.filter((text) => tm(text, lang) === text), [], lang);
  }
});
