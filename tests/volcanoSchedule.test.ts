import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstVolcanoBattleAt, volcanoWindow } from '../src/shared/volcanoSchedule.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempStore = () => new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'volcano-'))));

const DAY = 86_400_000;
const at = (s: string) => Date.parse(s);
const START = at('2026-12-13T22:00:00Z'); // Sonntagabend

test('Erste Schlacht: erster Samstag 12:00 (Weltzeit), an dem der Server 8 Wochen alt ist', () => {
  assert.equal(firstVolcanoBattleAt(START), at('2027-02-13T12:00:00Z'));
  // genau 8 Wochen alt an einem Samstag um 12:00 zählt schon
  assert.equal(firstVolcanoBattleAt(at('2026-12-19T12:00:00Z')), at('2027-02-13T12:00:00Z'));
  // eine Sekunde später alt genug: erst der Samstag darauf
  assert.equal(firstVolcanoBattleAt(at('2026-12-19T12:00:01Z')), at('2027-02-20T12:00:00Z'));
});

test('Vorher ist der Vulkan geschützt, danach 6 Stunden Kampf alle 4 Wochen', () => {
  const first = firstVolcanoBattleAt(START);
  const before = volcanoWindow(START, START);
  assert.deepEqual([before.phase, before.cycleNumber, before.nextBattleStartAt], ['peace', 0, first]);
  const during = volcanoWindow(START, first);
  assert.deepEqual([during.phase, during.cycleNumber, during.battleEndsAt], ['battle', 1, first + 6 * 3_600_000]);
  const after = volcanoWindow(START, first + 6 * 3_600_000);
  assert.deepEqual([after.phase, after.cycleNumber, after.nextBattleStartAt], ['peace', 1, first + 28 * DAY]);
  const second = volcanoWindow(START, first + 28 * DAY);
  assert.deepEqual([second.phase, second.cycleNumber], ['battle', 2]);
  assert.equal(new Date(second.cycleStartedAt).getUTCDay(), 6);
});

test('Server-Welt folgt dem Zeitplan und meldet Beginn und Ende', () => {
  const store = tempStore();
  store.bossWorld.startedAt = START;
  const first = firstVolcanoBattleAt(START);
  const quiet = store.syncVolcanoCycle(START + 1000);
  assert.equal(quiet.state.phase, 'peace');
  assert.equal(quiet.announcement, undefined, 'keine "Schlacht beendet"-Meldung für eine Schlacht, die es nie gab');
  assert.equal(quiet.state.nextBattleStartAt, first);
  const open = store.syncVolcanoCycle(first + 1000);
  assert.equal(open.state.phase, 'battle');
  assert.match(open.announcement ?? '', /ALARM/);
  const closed = store.syncVolcanoCycle(first + 7 * 3_600_000);
  assert.equal(closed.state.phase, 'peace');
  assert.match(closed.announcement ?? '', /beendet/);
});

test('Testschalter: VOLCANO_BATTLE_NOW öffnet den Vulkan sofort', () => {
  process.env.VOLCANO_BATTLE_NOW = 'true';
  try {
    const store = tempStore();
    store.bossWorld.startedAt = START;
    assert.equal(store.syncVolcanoCycle(START + 1000).state.phase, 'battle');
  } finally {
    delete process.env.VOLCANO_BATTLE_NOW;
  }
});
