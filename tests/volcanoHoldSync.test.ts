import test from 'node:test';
import assert from 'node:assert/strict';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { takeHold, volcanoSide } from '../src/shared/volcanoControl.ts';
import { testVolcanoWindow } from '../src/shared/volcanoSchedule.ts';

test('Testschlacht: kurze Dauer, danach Frieden', () => {
  assert.equal(testVolcanoWindow(1000, 10, 2000).phase, 'battle');
  assert.equal(testVolcanoWindow(1000, 10, 2000).battleEndsAt, 601_000);
  assert.equal(testVolcanoWindow(1000, 10, 700_000).phase, 'peace');
});

test('Am Schlachtende gewinnt die längste Besetzungszeit', () => {
  process.env.VOLCANO_BATTLE_MINUTES = '10';
  try {
    const store = new PersistentWorldStore({ load: () => null, save: () => {}, snapshotNow: () => {} });
    const start = Date.now();
    const opened = store.syncVolcanoCycle(start).state;
    assert.equal(opened.phase, 'battle');
    takeHold(opened, volcanoSide('u1', 'Lange', null), start);
    takeHold(opened, volcanoSide('u2', 'Kurz', null), opened.battleEndsAt - 60_000);
    const done = store.syncVolcanoCycle(opened.battleEndsAt + 1000);
    assert.equal(done.state.phase, 'peace');
    assert.equal(done.state.winnerSide, 'u:u1');
    assert.equal(done.state.winnerName, 'Lange');
    assert.match(done.announcement ?? '', /Lange/);
  } finally {
    delete process.env.VOLCANO_BATTLE_MINUTES;
  }
});
