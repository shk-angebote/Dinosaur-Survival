import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONSTRUCTION_WORK, createConstruction, sendBuilders, advanceConstruction, buildersInside, remainingMs, progressPct,
  cancelConstruction, builderReservation, pruneReturns, soldierCount,
} from '../src/shared/allianceConstruction.ts';

const T = (n: number) => ({ slinger: n, clubman: 0, dinorider: 0 });
const NOW = 1_000_000;
const site = () => createConstruction({ id: 'c1', kind: 'totem', tileX: 100, tileY: 100, startedAt: NOW, startedByUid: 'a' });

test('Bauaufwand: Totem 10,8 Mio., HQ 36 Mio., zweites HQ 108 Mio. Truppen-Sekunden', () => {
  assert.equal(CONSTRUCTION_WORK.totem, 10_800_000);
  assert.equal(CONSTRUCTION_WORK.hq, 36_000_000);
  assert.equal(CONSTRUCTION_WORK.hq2, 108_000_000);
});

test('Ohne Truppen geht nichts voran; mit 10.000 Soldaten braucht ein Totem 18 Minuten', () => {
  const c = site();
  advanceConstruction(c, NOW + 1_000);
  assert.equal(c.workDone, 0);
  assert.equal(sendBuilders(c, { uid: 'a', name: 'A', troops: T(10_000), arriveAt: NOW + 1_000, capacity: 20_000 }).ok, true);
  assert.equal(remainingMs(c, NOW + 1_000), 18 * 60_000);
  assert.equal(advanceConstruction(c, NOW + 1_000 + 17 * 60_000), false);
  assert.equal(progressPct(c) > 90 && progressPct(c) < 100, true);
  assert.equal(advanceConstruction(c, NOW + 1_000 + 18 * 60_000), true);
  assert.equal(c.workDone, c.workTotal);
});

test('Truppen arbeiten erst ab Ankunft; doppelt so viele Truppen bauen doppelt so schnell', () => {
  const c = site();
  sendBuilders(c, { uid: 'a', name: 'A', troops: T(10_000), arriveAt: NOW, capacity: 20_000 });
  sendBuilders(c, { uid: 'b', name: 'B', troops: T(10_000), arriveAt: NOW + 4 * 60_000, capacity: 20_000 });
  // 4 Min allein: 10.000 × 240 s = 2,4 Mio.; Rest 8,4 Mio. mit 20.000 → 420 s
  advanceConstruction(c, NOW + 4 * 60_000);
  assert.equal(c.workDone, 2_400_000);
  assert.equal(remainingMs(c, NOW + 4 * 60_000), 420_000);
  assert.equal(advanceConstruction(c, NOW + 4 * 60_000 + 420_000), true);
});

test('Höchstzahl legt der erste Spieler fest (seine Rallye-Größe); wer später kommt, findet nur noch den Rest', () => {
  const c = site();
  assert.equal(sendBuilders(c, { uid: 'a', name: 'A', troops: T(15_000), arriveAt: NOW, capacity: 20_000 }).ok, true);
  assert.equal(c.capacity, 20_000);
  const tooMany = sendBuilders(c, { uid: 'b', name: 'B', troops: T(6_000), arriveAt: NOW, capacity: 150_000 });
  assert.equal(tooMany.ok, false);
  assert.equal(sendBuilders(c, { uid: 'b', name: 'B', troops: T(5_000), arriveAt: NOW, capacity: 150_000 }).ok, true);
  assert.equal(soldierCount(buildersInside(c, Infinity)), 20_000);
  assert.equal(sendBuilders(c, { uid: 'c', name: 'C', troops: T(0), arriveAt: NOW, capacity: 1 }).ok, false, 'ohne Soldaten geht nichts');
});

test('Reservierung: Truppen sind gebunden, solange sie bauen, und noch auf dem Heimweg', () => {
  const c = site();
  sendBuilders(c, { uid: 'a', name: 'A', troops: T(100), arriveAt: NOW + 1000, capacity: 20_000 });
  const alli = { construction: c, constructionReturns: [{ uid: 'a', troops: T(7), freeAt: NOW + 5000 }] };
  assert.equal(builderReservation([alli], 'a', NOW).troops.slinger, 107);
  assert.equal(builderReservation([alli], 'b', NOW).troops.slinger, 0);
  assert.equal(builderReservation([alli], 'a', NOW + 6000).troops.slinger, 100);
  assert.deepEqual(pruneReturns(alli.constructionReturns, NOW + 6000), []);
});

test('Abbruch: Truppen gehen heim und sind erst nach der Heimreise frei', () => {
  const c = site();
  sendBuilders(c, { uid: 'a', name: 'A', troops: T(100), arriveAt: NOW, capacity: 20_000 });
  const back = cancelConstruction(c, NOW + 1000, 60_000);
  assert.deepEqual(back, [{ uid: 'a', troops: T(100), freeAt: NOW + 61_000 }]);
});
