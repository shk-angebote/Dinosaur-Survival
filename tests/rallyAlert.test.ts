/** Rallye-Knopf in Dorf und Weltkarte: welche Rallyes die Liste zeigt und was sie zum Beitritt sagt. */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RallyList, gatheringRallies } from '../src/components/RallyList.tsx';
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
  renderToStaticMarkup(createElement(RallyList, { rallies, playerId: 'ich', nowMs: NOW, travelMs: () => way, onJoin: () => {} }));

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
