import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNests } from '../src/server/nests.ts';
import { foreignNests, SWARM_INTERVAL_MS, swarmStrike, tickSwarms } from '../src/server/swarms.ts';
import { queueSwarmCasualties, sanitizeTroopState } from '../src/server/economyTroops.ts';
import type { VolcanoContribution } from '../src/shared/volcanoGarrison.ts';

const part = (uid: string, slinger: number, clubman = 0, heroIds: string[] = []): VolcanoContribution => ({
  uid, name: uid, heroIds, heroNames: heroIds, troops: { slinger, clubman, dinorider: 0 },
  heroBase: 100, troopBase: 1000, pvpPct: 0, leadSkillPct: 0, leadHeroPower: 0, vipPct: 0,
});
const volcano = { phase: 'battle', holderUid: 'a', holderSide: 'u:a' };
const nestsHeldBy = (...holders: [string, string][]) => {
  const nests = createNests();
  holders.forEach(([uid, side], i) => Object.assign(nests[`nest_${i + 1}`], { holderUid: uid, holderSide: side }));
  return nests;
};

test('Nur Nester einer anderen Seite schicken Schwärme, Wächter-Nester nicht', () => {
  const nests = nestsHeldBy(['b', 'u:b'], ['a', 'u:a'], ['c', 'u:a']);
  assert.deepEqual(foreignNests(nests, volcano).map((n) => n.id), ['nest_1']);
});

test('Gegen neutrale Wächter und in der Friedenszeit fliegt nichts', () => {
  const nests = nestsHeldBy(['b', 'u:b']);
  assert.equal(foreignNests(nests, { phase: 'battle', holderUid: null, holderSide: null }).length, 0);
  assert.equal(foreignNests(nests, { ...volcano, phase: 'peace' }).length, 0);
});

test('Je fremdem Nest fallen 0,25 % der vollen Besatzung aus, anteilig auf alle Teilnehmer', () => {
  const { next, lost } = swarmStrike([part('a', 600), part('b', 0, 200)], 2000, 4);
  // 4 Nester × 5 = 20 Verwundete, im Verhältnis 600 : 200
  assert.equal(lost.a.slinger, 15);
  assert.equal(lost.b.clubman, 5);
  assert.equal(next[0].troops.slinger, 585);
  assert.equal(next[0].troopBase, 975);
});

test('Nach 100 Wellen mit 4 Nestern ist eine volle Besatzung weg', () => {
  let list = [part('a', 2000)];
  for (let i = 0; i < 100; i++) list = swarmStrike(list, 2000, 4).next;
  assert.equal(list.length, 0);
});

test('Helden bleiben stehen, wenn keine Soldaten mehr da sind', () => {
  const { next } = swarmStrike([part('a', 1, 0, ['rexar'])], 2000, 4);
  assert.equal(next.length, 1);
  assert.equal(next[0].troops.slinger, 0);
  assert.equal(next[0].heroBase, 100);
});

test('Der erste Takt startet den Flug, erst bei der Ankunft gibt es Verluste', () => {
  const nests = nestsHeldBy(['b', 'u:b']);
  const start = tickSwarms(volcano, nests, 0, 1000);
  assert.deepEqual([start.arrived, start.launched.length, start.nextAt], [0, 1, 1000 + SWARM_INTERVAL_MS]);
  const early = tickSwarms(volcano, nests, start.nextAt, 2000);
  assert.deepEqual([early.arrived, early.launched.length, early.nextAt], [0, 0, start.nextAt]);
  const hit = tickSwarms(volcano, nests, start.nextAt, start.nextAt);
  assert.deepEqual([hit.arrived, hit.launched.length], [1, 1]);
  assert.equal(tickSwarms(volcano, createNests(), start.nextAt, start.nextAt).nextAt, 0);
});

test('Schwarm-Verluste eines Spielers werden zu einer Buchung gesammelt', () => {
  const ledger = { troops: sanitizeTroopState({}) } as Parameters<typeof queueSwarmCasualties>[0];
  for (let i = 0; i < 150; i++) queueSwarmCasualties(ledger, { slinger: 2, clubman: 1, dinorider: 0 }, i);
  assert.equal(ledger.troops!.pending!.length, 1);
  assert.deepEqual(ledger.troops!.pending![0].troops, { slinger: 300, clubman: 150, dinorider: 0 });
  assert.equal(ledger.troops!.pending![0].mode, 'capacity');
});
