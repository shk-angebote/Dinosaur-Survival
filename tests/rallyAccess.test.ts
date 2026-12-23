import test from 'node:test';
import assert from 'node:assert/strict';
import { canJoinRally, rallyStartAllianceId, ralliesForAlliance } from '../src/server/rallyAccess.ts';

const mk = (id: string, allianceId: string, createdAt: number, serverId = 's1'): any => ({ rallyId: id, allianceId, createdAt, serverId });

test('Rally-Liste: nur die Rallyes der eigenen Allianz', () => {
  const all = [mk('a', 'A1', 1), mk('b', 'A2', 2), mk('c', 'A1', 3), mk('d', 'A1', 4, 'andere')];
  assert.deepEqual(ralliesForAlliance(all, 'A1', 's1').map((r) => r.rallyId), ['c', 'a'], 'neueste zuerst, nur A1 auf Server s1');
  assert.deepEqual(ralliesForAlliance(all, 'A2', 's1').map((r) => r.rallyId), ['b']);
});

test('Rally-Liste: ohne eigene Allianz sieht man nichts (auch nicht mit fremder Kennung)', () => {
  const all = [mk('a', 'A1', 1)];
  assert.deepEqual(ralliesForAlliance(all, undefined, 's1'), []);
  assert.deepEqual(ralliesForAlliance(all, '', 's1'), []);
});

test('Rally-Liste: höchstens 30 Einträge', () => {
  const many = Array.from({ length: 50 }, (_, i) => mk('r' + i, 'A1', i));
  assert.equal(ralliesForAlliance(many, 'A1', 's1').length, 30);
});

test('Rally starten: nur mit eigener Allianz laut Server', () => {
  assert.equal(rallyStartAllianceId('A1'), 'A1');
  assert.equal(rallyStartAllianceId(undefined), null);
  assert.equal(rallyStartAllianceId(''), null);
});

test('Rally beitreten: nur Mitglieder der Allianz der Rally', () => {
  assert.equal(canJoinRally({ allianceId: 'A1' }, 'A1'), true);
  assert.equal(canJoinRally({ allianceId: 'A1' }, 'A2'), false);
  assert.equal(canJoinRally({ allianceId: 'A1' }, undefined), false);
  assert.equal(canJoinRally({ allianceId: '' }, undefined), false, 'keine Allianz passt nie');
});
