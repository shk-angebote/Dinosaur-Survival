/** Dino-Höhlen im Spiel: Schild auf der Karte und Fenster als HTML (src/game/caveMarkup.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { caveActionsHtml, caveLiveHtml, caveMarchHtml, caveSignHtml } from '../src/game/caveMarkup.ts';
import type { CaveCard, CaveSign } from '../src/game/caveView.ts';
import { tm } from '../src/shared/mailI18n.ts';

const CAVE = { id: 'cave_west', name: 'Dino-Höhle West', x: 240, y: 600 };
const EVIL = '[<b>] "Stein" & <img src=x onerror=1>';
const sign = (over: Partial<CaveSign> = {}): string => caveSignHtml(CAVE, { meta: '⚔ 17:42 [GLU]', side: 'enemy', fight: true, ...over });
const card = (over: Partial<CaveCard> = {}): CaveCard => ({
  id: 'cave_west', title: 'Kampf um die Dino-Höhle West', sub: 'noch 17:42',
  fight: {
    who: '[GLU] Glutwächter', side: 'enemy', force: '5.800 von 20.000 Soldaten, Kampfkraft 265.000',
    standings: [{ who: '[GLU] Glutwächter', time: '8:10', side: 'enemy' }, { who: '[RAP] Raptorenzahn', time: '3:05', side: 'own' }],
  },
  squad: '', lines: ['Eure Allianz darf heute eine Höhle gewinnen.'], action: 'attack', problem: '', open: false, ...over,
});
/** Sichtbare Texte; mit `fixed` nur die, die übersetzt werden. */
const texts = (html: string, fixed = false): string[] => {
  const shown = fixed ? html.replace(/<(\w+)[^>]*data-no-i18n[^>]*>[^<]*<\/\1>/g, '') : html;
  return [...shown.matchAll(/>([^<>]*[\p{L}\d][^<>]*)</gu)].map((m) => m[1].replace(/\s+/g, ' ').trim());
};
const buttons = (html: string) => html.match(/data-cave-(attack|rally)="[^"]*"/g) ?? [];

test('Schild: Ort, Name, Restzeit und Kürzel, zum Antippen', () => {
  const html = sign();
  assert.match(html, /data-wm-cave="cave_west"/);
  assert.match(html, /data-wx="240"/);
  assert.match(html, /data-wy="600"/);
  assert.match(html, /aria-label="Dino-Höhle West"/);
  assert.deepEqual(texts(html), ['Dino-Höhle West', '⚔ 17:42 [GLU]']);
  assert.deepEqual(texts(html, true), ['Dino-Höhle West'], 'das Kürzel wird nicht übersetzt');
});

test('Schild: eigene, fremde und freie Höhlen und der Kampf sehen verschieden aus', () => {
  const classes = (over: Partial<CaveSign>) => /class="([^"]*)"/.exec(sign(over))![1].split(' ').filter((c) => c.startsWith('is-') && !['is-dino', 'is-boss', 'is-cave'].includes(c));
  assert.deepEqual(classes({ side: 'own', fight: false }), ['is-own']);
  assert.deepEqual(classes({ side: 'enemy', fight: false }), ['is-enemy']);
  assert.deepEqual(classes({ side: 'none', fight: false }), []);
  assert.deepEqual(classes({ side: 'own', fight: true }), ['is-own', 'is-fight']);
});

test('Schild: Gehört die Höhle niemandem, steht nur der Name da', () => {
  assert.deepEqual(texts(sign({ meta: '', side: 'none', fight: false })), ['Dino-Höhle West']);
  assert.doesNotMatch(sign({ meta: '', side: 'none', fight: false }), /wm-cap-meta/);
});

test('Fenster im Kampf: Wer drin sitzt, wie stark, und die Besetzungszeiten in Reihenfolge', () => {
  assert.deepEqual(texts(caveLiveHtml(card())), [
    'Drin sitzt', '[GLU] Glutwächter', '5.800 von 20.000 Soldaten, Kampfkraft 265.000',
    'Besetzungszeit', '1.', '[GLU] Glutwächter', '8:10', '2.', '[RAP] Raptorenzahn', '3:05',
    'Eure Allianz darf heute eine Höhle gewinnen.',
  ]);
});

test('Fenster im Kampf: Wächter heißen Wächter, und ohne Besetzer steht dort ein Satz', () => {
  const guards = card({ fight: { who: 'Raptor-Rudel', side: 'none', force: 'Kampfkraft 54.379', standings: [] }, lines: [] });
  assert.deepEqual(texts(caveLiveHtml(guards)), ['Bewacht von', 'Raptor-Rudel', 'Kampfkraft 54.379', 'Besetzungszeit', 'Noch hat keine Allianz die Höhle besetzt.']);
  assert.ok(texts(caveLiveHtml(guards), true).includes('Raptor-Rudel'), 'der Name der Wächter wird übersetzt');
});

test('Fenster im Kampf: Nur die ersten fünf Allianzen, die eigene steht immer dabei', () => {
  const standings = Array.from({ length: 8 }, (_, i) => ({ who: `[A${i}] Allianz ${i}`, time: `${9 - i}:00`, side: i === 6 ? 'own' as const : 'enemy' as const }));
  const shown = texts(caveLiveHtml(card({ lines: [], fight: { ...card().fight!, standings } }))).filter((t) => /^\d\.$/.test(t));
  assert.deepEqual(shown, ['1.', '2.', '3.', '4.', '5.', '7.']);
});

test('Fenster im Kampf: Der eigene Trupp steht dabei', () => {
  const squad = 'Dein Trupp sitzt drin (300 Soldaten) und kommt nach dem Kampf von selbst zurück.';
  assert.ok(texts(caveLiveHtml(card({ squad }))).includes(squad));
});

test('Knöpfe: allein oder als Rallye angreifen, die eigene Höhle verstärken, sonst keine', () => {
  assert.deepEqual(buttons(caveActionsHtml(card())), ['data-cave-attack="cave_west"', 'data-cave-rally="cave_west"']);
  assert.deepEqual(texts(caveActionsHtml(card())), ['⚔ Allein angreifen', '🚩 Allianz-Rally']);
  assert.deepEqual(buttons(caveActionsHtml(card({ action: 'reinforce' }))), ['data-cave-attack="cave_west"']);
  assert.deepEqual(texts(caveActionsHtml(card({ action: 'reinforce' }))), ['🛡 Besatzung verstärken']);
  assert.equal(caveActionsHtml(card({ action: null, fight: null })), '');
});

test('Knöpfe: Geht es nicht, steht dort der Grund', () => {
  const html = caveActionsHtml(card({ action: null, problem: 'Nur Allianzmitglieder kämpfen um die Dino-Höhlen.' }));
  assert.deepEqual(buttons(html), []);
  assert.deepEqual(texts(html), ['Nur Allianzmitglieder kämpfen um die Dino-Höhlen.']);
});

test('Marschkarte: Höhle, Ort und Weg, nach der Ankunft und auf dem Rückweg', () => {
  const march = { targetX: 20, targetY: 50, troops: { slinger: 1200, clubman: 60, dinorider: 40 }, cave: { caveId: 'cave_west', back: false } };
  const out = caveMarchHtml(march, '00:42', false);
  assert.match(out, /data-wm-focus-coords="20\|50"/);
  assert.deepEqual(texts(out), ['Dino-Höhle West', '[240, 600]', '00:42', 'Hinmarsch (1.300 Soldaten)']);
  assert.equal(texts(caveMarchHtml(march, '00:00', true)).at(-1), 'Trupp ist angekommen');
  assert.equal(texts(caveMarchHtml({ ...march, cave: { caveId: 'cave_west', back: true } }, '00:20', false)).at(-1), 'Rückmarsch zur Siedlung');
});

test('Namen von Allianzen sind nie HTML', () => {
  const live = caveLiveHtml(card({
    lines: [`Gehört ${EVIL} bis zum nächsten Kampf.`],
    fight: { who: EVIL, side: 'enemy', force: 'Kampfkraft 1', standings: [{ who: EVIL, time: '1:00', side: 'enemy' }] },
  }));
  for (const html of [live, sign({ meta: `👑 ${EVIL}` })]) {
    assert.doesNotMatch(html, /<img|<b>|"Stein"/);
    assert.match(html, /&lt;b&gt;/);
  }
});

test('Jeder feste Text aus Schild und Fenster ist in alle Sprachen übersetzt', () => {
  const guards = card({ fight: { who: 'Raptor-Rudel', side: 'none', force: 'Kampfkraft 54.379', standings: [] } });
  const march = (arrived: boolean, back: boolean) =>
    caveMarchHtml({ targetX: 20, targetY: 50, troops: { slinger: 300, clubman: 0, dinorider: 0 }, cave: { caveId: 'cave_west', back } }, '00:42', arrived);
  const html = [
    sign(), caveLiveHtml(card()), caveLiveHtml(guards), caveActionsHtml(card()), caveActionsHtml(card({ action: 'reinforce' })),
    march(false, false), march(true, false), march(false, true),
  ].join('');
  for (const text of texts(html, true).filter((t) => /\p{L}/u.test(t))) {
    for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) assert.notEqual(tm(text, lang), text, `${lang}: ${text}`);
  }
});
