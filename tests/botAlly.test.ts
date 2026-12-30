import test from 'node:test';
import assert from 'node:assert/strict';
import type { AllianceDTO, AllianceSummaryDTO } from '../src/shared/apiTypes.ts';
import type { RallyDTO } from '../src/shared/rallyEngine.ts';
import { ALLIANCE_SKILLS, getSkillXpRequiredForNextLevel } from '../src/shared/allianceConfig.ts';
import { MARCH_BASE } from '../src/shared/marchSize.ts';
import { totalSoldiers } from '../tools/bots/brain.ts';
import { SITE_DELAY_MS, boundTroops, chooseContribution, chooseDuty, chooseRally, chooseSkill, findAlliance, squadOf, toRallyTroops } from '../tools/bots/ally.ts';

const NOW = 1_000_000_000;
const ME = 'guest_bot';
const T = (n: number) => ({ slinger: n, clubman: n, dinorider: n });
const squad = (uid: string, n = 5) => ({ uid, name: uid, troops: T(n), arriveAt: NOW });
const ali = (over: Record<string, unknown> = {}) => ({ skills: {}, prioritySkillId: '', activeResearch: null, totems: [], hq: null, hq2: null, nest: null, construction: null, ...over }) as unknown as AllianceDTO;
const rally = (over: Record<string, unknown> = {}) => ({
  rallyId: 'r1', status: 'gathering', bossSpawn: 1, target: { type: 'boss' }, gatherTile: { tileX: 100, tileY: 100 },
  gatherEndsAt: NOW + 300_000, maxTroopCapacity: 1000, currentTroopCount: 300, participants: [{ playerId: 'chef' }], ...over,
}) as unknown as RallyDTO;
const near = { tileX: 110, tileY: 100 };

test('Bots suchen genau das Kürzel, nicht eine ähnliche Allianz', () => {
  const list = [{ tag: 'ZOO2', name: 'ZOO' }, { tag: 'zoo', name: 'Zoo' }] as AllianceSummaryDTO[];
  assert.equal(findAlliance(list, 'ZOO')?.tag, 'zoo');
  assert.equal(findAlliance([list[0]], 'ZOO'), undefined);
});

test('Trupp: nie mehr als vorhanden, erlaubt oder ein Marsch', () => {
  assert.equal(totalSoldiers(squadOf(T(0), 0.6)), 0);
  assert.equal(totalSoldiers(squadOf(T(10), 0.5)), 15);
  assert.equal(totalSoldiers(squadOf(T(10), 0.5, 4)), 4);
  assert.equal(totalSoldiers(squadOf(T(1e6), 1)), MARCH_BASE);
  const uneven = squadOf({ slinger: 1, clubman: 0, dinorider: 6 }, 1);
  assert.deepEqual(uneven, { slinger: 1, clubman: 0, dinorider: 6 });
});

test('Rallye: Boss und Dodo ja, Vulkan und Höhlen nie', () => {
  assert.deepEqual(chooseRally([rally()], ME, near, NOW), { rallyId: 'r1', max: 700 });
  assert.ok(chooseRally([rally({ bossSpawn: undefined, target: { type: 'dodo' } })], ME, near, NOW));
  assert.equal(chooseRally([rally({ bossSpawn: undefined, target: { type: 'volcano' } })], ME, near, NOW), null);
});

test('Rallye: nicht doppelt, nicht zu spät, nicht wenn sie voll ist', () => {
  assert.equal(chooseRally([rally({ participants: [{ playerId: ME }] })], ME, near, NOW), null);
  assert.equal(chooseRally([rally({ status: 'marching' })], ME, near, NOW), null);
  assert.equal(chooseRally([rally({ gatherEndsAt: NOW + 30_000 })], ME, near, NOW), null);
  assert.equal(chooseRally([rally()], ME, { tileX: 1100, tileY: 1100 }, NOW), null);
  assert.equal(chooseRally([rally({ currentTroopCount: 1000 })], ME, near, NOW), null);
});

test('Baustelle: erst nach einer Minute, damit der Spieler die Größe festlegt, und nur einmal', () => {
  const c = (over = {}) => ali({ construction: { startedAt: NOW - SITE_DELAY_MS, builders: [], capacity: null, ...over } });
  assert.deepEqual(chooseDuty(c(), ME, 0, NOW), { do: 'send', target: 'site', max: MARCH_BASE });
  assert.equal(chooseDuty(c({ startedAt: NOW - 1000 }), ME, 0, NOW), null);
  assert.equal(chooseDuty(c({ builders: [squad(ME)] }), ME, 0, NOW), null);
  assert.equal(chooseDuty(c({ builders: [squad('a')], capacity: 15 }), ME, 0, NOW), null);
});

test('Besatzung: verteilt sich, bleibt bei einem Bauwerk und holt den überzähligen Trupp zurück', () => {
  const a = ali({ hq: { garrison: [] }, totems: [{ totemId: 't1', garrison: [] }] });
  assert.deepEqual([0, 1].map((i) => (chooseDuty(a, ME, i, NOW) as { target: string }).target), ['hq', 't1']);
  assert.equal(chooseDuty(ali({ hq: { garrison: [squad(ME)] } }), ME, 0, NOW), null);
  assert.deepEqual(chooseDuty(ali({ hq: { garrison: [squad(ME)] }, totems: [{ totemId: 't1', garrison: [squad(ME)] }] }), ME, 0, NOW), { do: 'recall', target: 't1' });
  assert.equal(chooseDuty(ali(), ME, 0, NOW), null);
});

test('Forschung: Wunsch des Anführers zuerst, nie in laufende, volle oder gesperrte', () => {
  const free = ALLIANCE_SKILLS.filter((s) => !s.prerequisite);
  const locked = ALLIANCE_SKILLS.find((s) => s.prerequisite)!;
  assert.equal(chooseSkill(ali({ prioritySkillId: free[0].id })), free[0].id);
  assert.notEqual(chooseSkill(ali({ prioritySkillId: free[0].id, activeResearch: { skillId: free[0].id } })), free[0].id);
  assert.notEqual(chooseSkill(ali({ prioritySkillId: free[0].id, skills: { [free[0].id]: { level: 0, xp: getSkillXpRequiredForNextLevel(free[0].id, 0) } } })), free[0].id);
  assert.notEqual(chooseSkill(ali({ prioritySkillId: locked.id })), locked.id);
});

test('Spende nur aus dem Überschuss', () => {
  assert.equal(chooseContribution({ meat: 400, wood: 450, stone: 250, fur: 150 }), null);
  const g = chooseContribution({ meat: 400, wood: 4450, stone: 250, fur: 150 })!;
  assert.deepEqual(g, { resource: 'wood', packs: 25 });
});

test('Gebundene Soldaten: Baustelle, Besatzung und Rallye zählen, fremde nicht', () => {
  const a = ali({ construction: { builders: [squad(ME, 2), squad('x', 50)] }, hq: { garrison: [squad(ME, 3)] } });
  const r = rally({ participants: [{ playerId: ME, reserved: true, troops: toRallyTroops({ slinger: 1, clubman: 2, dinorider: 3 }) }] });
  assert.deepEqual(boundTroops(a, [r], ME, NOW), { troops: { slinger: 6, clubman: 7, dinorider: 8 }, marches: 2 });
});
