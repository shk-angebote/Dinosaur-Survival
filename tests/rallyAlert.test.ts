/** Rallye-Knopf in Dorf und Weltkarte: welche Rallyes die Liste zeigt und was sie zum Beitritt sagt. */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RallyList, gatheringRallies } from '../src/components/RallyList.tsx';
import { RallyAutoForm } from '../src/components/RallyAutoModal.tsx';
import { RALLY_AUTO_DEFAULT } from '../src/shared/rallyAuto.ts';
import { RallyMembers } from '../src/components/RallyMembers.tsx';
import { parseRallyDoc } from '../src/services/rallyService.ts';
import { source } from './fixtures/gameRuntime.ts';
import { setLanguage } from '../src/shared/i18n.ts';
import type { RallyDTO } from '../src/shared/rallyEngine.ts';

beforeEach(() => void setLanguage('de'));

const NOW = 1_800_000_000_000;
const member = (playerId: string, name: string, extra = {}) => ({
  playerId, name, troops: { slinger: 0, rider: 1200, clubber: 0 }, totalTroops: 1200, power: 900, joinedAt: NOW - 60_000, claimed: false, ...extra,
});
const rally = (extra = {}): RallyDTO => ({
  rallyId: 'r1', serverId: 'main', allianceId: 'a1', leaderId: 'lea', leaderName: 'Lea', status: 'gathering', createdAt: NOW - 60_000, gatherEndsAt: NOW + 120_000,
  marchDurationMs: 40_000, returnDurationMs: 40_000, maxTroopCapacity: 5000, currentTroopCount: 1200,
  target: { targetId: 'b1', targetName: 'Magma-Ankylosaurus', type: 'dino_boss', icon: 'ankylosaurus', x: 1, y: 1, level: 21, power: 1000, hpMax: 1, hpCurrent: 1, rewardResources: { meat: 1, wood: 1, stone: 1, fur: 1 } },
  participants: [member('lea', 'Lea')], ...extra,
}) as RallyDTO;
const html = (rallies: RallyDTO[], way?: number) =>
  renderToStaticMarkup(createElement(RallyList, { rallies, playerId: 'ich', nowMs: NOW, travelMs: () => way, onJoin: () => {}, kick: { rank: 1, busyId: null, onKick: async () => undefined } }));

test('Nur sammelnde Rallyes zählen, die nächste steht zuerst', () => {
  const list = [rally({ rallyId: 'spät' }), rally({ rallyId: 'früh', gatherEndsAt: NOW + 5000 }), rally({ rallyId: 'vorbei', gatherEndsAt: NOW }), rally({ rallyId: 'marsch', status: 'marching' })];
  assert.deepEqual(gatheringRallies(list, NOW).map((r) => r.rallyId), ['früh', 'spät']);
});

test('Wer rechtzeitig ankommt, kann beitreten', () => {
  const view = html([rally()], 60_000);
  assert.match(view, /Magma-Ankylosaurus St\. 21/);
  assert.match(view, /1\.200 \/ 5\.000/);
  assert.match(view, /<button type="button" class="ra-btn is-main">Beitreten</);
  assert.doesNotMatch(view, /erst nach der Sammelzeit/);
});

test('Zu weit weg oder voll: der Knopf ist gesperrt und der Grund steht da', () => {
  const late = html([rally()], 121_000);
  assert.match(late, /Du würdest erst nach der Sammelzeit ankommen/);
  assert.match(late, /disabled="">Beitreten</);
  assert.match(html([rally({ currentTroopCount: 5000 })], 1000), /disabled="">Rallye ist voll</);
});

test('Teilnehmer sehen „Du bist dabei“ statt des Knopfs, ohne Rallye steht ein Hinweis', () => {
  const view = html([rally({ participants: [member('lea', 'Lea'), member('ich', 'Ich')] })], 999_000);
  assert.match(view, /Du bist dabei/);
  assert.doesNotMatch(view, /Beitreten|erst nach der Sammelzeit/);
  assert.match(html([]), /Gerade sammelt keine Rallye/);
});

test('Autobeitritt: Formular zeigt nur so viele Trupps, wie Marschplätze da sind, und nennt das Risiko', () => {
  const view = renderToStaticMarkup(createElement(RallyAutoForm, { value: { ...RALLY_AUTO_DEFAULT, maxSquads: 2 }, slots: 3, onChange: () => {} }));
  assert.match(view, /aria-pressed="false">1<.*aria-pressed="true">2<.*aria-pressed="false">3</);
  assert.doesNotMatch(view, />4</);
  assert.match(view, /aria-pressed="true">25 %/);
  assert.match(view, /Verwundete und Gefallene/);
  assert.match(view, /Nie automatisch: Vulkan, Dinonester und Dino-Höhlen/);
});

test('Automatisch Beigetretene sehen, warum sie dabei sind', () => {
  assert.match(html([rally({ participants: [member('lea', 'Lea'), member('ich', 'Ich', { auto: true })] })]), /Automatisch dabei/);
});

test('Spiel: Ein automatisch geschickter Trupp gilt als unterwegs, und zwar nur einmal', () => {
  const game: any = { troops: { slinger: 10 }, inRallyTroops: { alt: { slinger: 1 } } };
  let saves = 0;
  const bind = new Function('state', 'gameNow', 'saveState', 'renderAll', 'emitSnapshot', `return ({ ${source.slice(source.indexOf('    bindAutoRally('), source.indexOf('    rollbackRallyReservation('))} }).bindAutoRally`)(game, () => 5, () => saves++, () => {}, () => {});
  bind('r1', { slinger: 1, rider: 2, clubber: 3 }, ['mira']);
  bind('r1', { slinger: 9, rider: 9, clubber: 9 });
  assert.deepEqual(game.inRallyTroops, { alt: { slinger: 1 }, r1: { slinger: 1, dinorider: 2, clubman: 3, heroes: ['mira'], kept: true, at: 5 } });
  assert.equal(saves, 1);
});

test('Browser: Der Vermerk „automatisch“ übersteht das Einlesen vom Server', () => {
  const read = parseRallyDoc('r1', JSON.parse(JSON.stringify(rally({ participants: [member('ich', 'Ich', { auto: true, reserved: true }), member('lea', 'Lea')] }))));
  assert.deepEqual(read.participants.map((p) => p.auto), [true, undefined]);
});

test('Entfernen: Den Knopf sehen nur Starter, R4 und R5, und nicht beim Starter', () => {
  const r = rally({ participants: [member('lea', 'Lea'), member('tom', 'Tom'), member('weg', 'Weg', { kickedAt: NOW - 1 })] });
  const buttons = (playerId: string, rank: number) =>
    renderToStaticMarkup(createElement(RallyMembers, { rally: r, playerId, nowMs: NOW, kick: { rank, busyId: null, onKick: async () => undefined } })).split('Aus der Rallye entfernen').length - 1;
  assert.deepEqual([buttons('lea', 1), buttons('ich', 4), buttons('ich', 5), buttons('ich', 3), buttons('tom', 5)], [1, 1, 1, 0, 0]);
});

test('Wer entfernt wurde, sieht das statt des Beitreten-Knopfs, auch nach dem Einlesen vom Server', () => {
  const r = rally({ participants: [member('lea', 'Lea'), member('ich', 'Ich', { kickedAt: NOW - 1 })] });
  const view = html([parseRallyDoc('r1', JSON.parse(JSON.stringify(r)))]);
  assert.match(view, /Du wurdest aus dieser Rallye entfernt/);
  assert.doesNotMatch(view, />Beitreten<|Du bist dabei/);
  assert.match(view, /<dt>Teilnehmer<\/dt><dd>1</);
});
