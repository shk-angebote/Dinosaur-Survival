/** Rallye-Fenster: echte Zahlen, ganze Wörter und in jeder Sprache ein Text. */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RallyBattleReportCard } from '../src/components/RallyBattleReportModal.tsx';
import { RallyTargetCard, ResolvedRallyCard } from '../src/components/RallyCards.tsx';
import { resourceListText } from '../src/shared/allianceConfig.ts';
import { dodoTarget } from '../src/shared/dodoEvent.ts';
import { setLanguage } from '../src/shared/i18n.ts';
import type { RallyDTO, RallyTargetDTO } from '../src/shared/rallyEngine.ts';
import { nestTarget, volcanoTarget } from '../src/shared/volcanoRallyTarget.ts';
import { staysGerman } from './fixtures/domTexts.ts';

beforeEach(() => void setLanguage('de'));

const BOSS: RallyTargetDTO = {
  targetId: 'boss_magma_ankylo_2', targetName: 'Magma-Ankylosaurus', type: 'dino_boss', icon: 'ankylosaurus', x: 800, y: 700, level: 21,
  power: 1_842_232, hpMax: 1, hpCurrent: 1, rewardResources: { meat: 7400, wood: 5200, stone: 3100, fur: 900 },
};
const NEST = nestTarget({ id: 'nest_nw', name: 'Dinonest Nordwest', x: 1, y: 1, garrisonPower: 500 });
const troops = (slinger: number) => ({ slinger, rider: 0, clubber: 0 });
const NOW = 1_800_000_000_000;

/** Abgeschlossene Rallye, bei der nur „Lea“ dabei war. */
function rally(target: RallyTargetDTO, result: Record<string, unknown> = {}, outcome: Record<string, unknown> = {}, claimed = true): RallyDTO {
  return {
    rallyId: 'r1', serverId: 'main', allianceId: 'a1', leaderId: 'lea', leaderName: 'Lea', target, status: 'resolved', createdAt: NOW - 200_000, gatherEndsAt: NOW - 100_000,
    marchDurationMs: 40_000, returnDurationMs: 40_000, maxTroopCapacity: 900, currentTroopCount: 100, volcanoBooked: target.type === 'volcano' || undefined,
    participants: [{ playerId: 'lea', name: 'Lea', troops: troops(100), totalTroops: 100, power: 900, joinedAt: NOW - 200_000, claimed }],
    battleResult: {
      victory: true, totalRallyPower: 900, targetPower: 500, lossRate: 0.123, battleTimestamp: NOW - 60_000, returnEndsAt: NOW - 20_000,
      participantOutcomes: { lea: { surviving: troops(88), wounded: troops(8), dead: troops(4), loot: { meat: 1200, wood: 0, stone: 30, fur: 0 }, ...outcome } }, ...result,
    },
  } as RallyDTO;
}
const report = (r: RallyDTO, nowMs = NOW) => createElement(RallyBattleReportCard, { rally: r, playerId: 'lea', nowMs, onClose: () => {}, onClaim: () => {} });
const resolved = (r: RallyDTO) => createElement(ResolvedRallyCard, { rally: r, playerId: 'lea', nowMs: NOW, busyId: null, onClaim: () => {}, onReport: () => {}, onBonus: () => {} });
const target = (t: RallyTargetDTO) => createElement(RallyTargetCard, { target: t, marchMs: 75_000, onPick: () => {} });
const html = renderToStaticMarkup;

test('Kampfbericht: deutsche Wörter, und feste 70 und 30 Prozent nur bei Bossen', () => {
  const boss = html(report(rally(BOSS)));
  assert.match(boss, /Verluste: <strong>12,3%/);
  assert.match(boss, />Einheit</);
  assert.doesNotMatch(boss, /Loss|>Unit</);
  assert.match(boss, /St\. 21/);
  assert.match(boss, /\(70%\)[\s\S]*\(30%\)/);
  // Beim Dodo wird jeder nur verletzt, an Vulkan und Nest entscheiden die freien Betten
  for (const t of [dodoTarget('a1', 3, { tileX: 5, tileY: 6 }), volcanoTarget(500), NEST]) assert.doesNotMatch(html(report(rally(t))), /\((70|30)%\)/, t.targetName);
});

test('Verstärkung ist kein Sieg', () => {
  const r = rally(NEST, { reinforced: true });
  for (const view of [html(report(r)), html(resolved(r))]) {
    assert.match(view, /Besatzung verstärkt/);
    assert.doesNotMatch(view, /Sieg/i);
  }
  assert.match(html(report(rally(NEST))), /Siegreich/);
  assert.match(html(resolved(rally(NEST))), />Sieg</);
});

test('Kampfbericht: Beute vom Vulkan mit Goldenen Knochen und Helden-Erfahrung', () => {
  const volcano = html(report(rally(volcanoTarget(500), {}, { items: { goldenBones: 12, heroXp: 800 } })));
  assert.match(volcano, /Goldene Knochen<\/span><span[^>]*>\+12</);
  assert.match(volcano, /Helden-Erfahrung<\/span><span[^>]*>\+800</);
  assert.doesNotMatch(html(report(rally(BOSS))), /Goldene Knochen|Helden-Erfahrung/, 'Bosse geben keine');
});

test('Wer wieder da ist, ist zu Hause: der Server holt die Trupps selbst heim', () => {
  assert.match(html(report(rally(BOSS))), /Wieder zu Hause/);
  assert.match(html(resolved(rally(BOSS))), /Wieder zu Hause/);
  assert.match(html(report(rally(NEST))), /Als Besatzung eingezogen/);
  assert.match(html(report(rally(BOSS, {}, {}, false), NOW - 40_000)), /Rückmarsch: /);
});

test('Liste der fertigen Rallyes: passt auch, wenn nur einer dabei war', () => {
  const view = html(resolved(rally(BOSS)));
  assert.match(view, /Verlustrate 12,3% · Teilnehmer: 1/);
  assert.doesNotMatch(view, /Stämme/);
});

test('Zielliste: ganzer Name und ganze Beute, nichts ist abgeschnitten', () => {
  const view = html(target(BOSS));
  assert.match(view, /Magma-Ankylosaurus/);
  assert.ok(view.includes('7.400 Fleisch · 5.200 Holz · 3.100 Stein · 900 Fell'), view);
  assert.doesNotMatch(view, /truncate/);
  assert.doesNotMatch(html(resolved(rally(BOSS))), /truncate/);
  assert.equal(resourceListText({ meat: 0, wood: 40, stone: 0, fur: 5 }), '40 Holz · 5 Fell', 'was es nicht gibt, steht nicht da');
});

test('Alle Rallye-Fenster stehen in jeder Sprache', () => {
  const views = [
    report(rally(BOSS)), report(rally(BOSS, { victory: false })), report(rally(BOSS, { missed: true })), report(rally(BOSS, { cancelled: true })), report(rally(NEST, { reinforced: true })),
    report(rally(volcanoTarget(500), {}, { items: { goldenBones: 12, heroXp: 800 } })), report(rally(BOSS, {}, {}, false)), report(rally(BOSS, {}, {}, false), NOW - 40_000),
    resolved(rally(BOSS)), resolved(rally(BOSS, { victory: false })), resolved(rally(NEST, { reinforced: true })), resolved(rally(BOSS, {}, {}, false)), target(BOSS),
  ];
  const left = new Set(views.flatMap((v) => staysGerman(() => v)));
  left.delete('vs.');
  assert.deepEqual([...left], []);
});

test('Kampfbericht: jeder Teilnehmer mit seinem Begleiter, darunter die der Verteidiger', () => {
  const gear = { collar: { tier: 2, level: 3 } };
  const r = rally(NEST, { companions: [{ side: 'defender', uid: 'x', name: 'Gegner', id: 'bear', skill: false, level: 7, stars: 1, skin: 'natural', gear: {} }] });
  const plain = html(report(r));
  assert.match(plain, /Gegner[\s\S]*Bär/);
  assert.doesNotMatch(plain, /Wolf/);
  (r.participants[0] as any).companion = { id: 'wolf', skill: false, bonus: {}, look: { level: 5, stars: 2, skin: 'natural', gear } };
  assert.match(html(report(r)), /Wolf[\s\S]*Halsband: Blau \+3[\s\S]*Bär/);
});
