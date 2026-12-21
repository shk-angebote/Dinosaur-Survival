import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, currentMission, type MissionInput } from '../src/shared/missionRules.ts';

const start = (): MissionInput => ({ buildingLevels: {}, troopsTotal: 0, researchStartedOrDone: 0, huntsDone: 0, inAlliance: false });

test('Neuer Spieler: erstes Ziel ist das Signalfeuer', () => {
  const m = currentMission(start());
  assert.equal(m?.id, 'bonfire_1');
  assert.equal(m?.index, 0);
  assert.equal(m?.total, MISSIONS.length);
  assert.deepEqual(m?.target, { kind: 'building', buildingId: 'bonfire' });
});

test('Ziele werden der Reihe nach abgearbeitet', () => {
  const i = start();
  i.buildingLevels = { bonfire: 1 };
  assert.equal(currentMission(i)?.id, 'build_hut');
  i.buildingLevels = { bonfire: 1, hut: 1, hunter: 1, lumber: 1 };
  assert.equal(currentMission(i)?.id, 'build_quarry');
  i.buildingLevels.quarry = 1;
  assert.equal(currentMission(i)?.id, 'bonfire_2');
});

test('Alter Spielstand springt an die richtige Stelle, auch wenn Folgeziele schon erfüllt sind', () => {
  const i = start();
  i.buildingLevels = { bonfire: 4, hut: 3, hunter: 3, lumber: 3, quarry: 3, workshop: 1, hero_cave: 1, dinorider: 1 };
  i.researchStartedOrDone = 2;
  assert.equal(currentMission(i)?.id, 'train_10');
  i.troopsTotal = 12;
  assert.equal(currentMission(i)?.id, 'first_hunt');
  i.huntsDone = 1;
  assert.equal(currentMission(i)?.id, 'bonfire_5');
});

test('Kette zu Ende: keine Mission mehr', () => {
  const i: MissionInput = {
    buildingLevels: { bonfire: 6, hut: 6, hunter: 6, lumber: 6, quarry: 6, workshop: 1, hero_cave: 1, dinorider: 1, slinger: 1 },
    troopsTotal: 50, researchStartedOrDone: 3, huntsDone: 4, inAlliance: true,
  };
  assert.equal(currentMission(i), null);
});

test('Kette: eindeutige Kennungen, alle Ziele haben einen Sprung', () => {
  const ids = MISSIONS.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const m of MISSIONS) assert.ok(m.target.kind && m.text.length > 5);
});

test('Defekte Eingaben brechen nichts: fehlende Felder zählen als 0', () => {
  const m = currentMission({ buildingLevels: { bonfire: Number.NaN as number }, troopsTotal: 0, researchStartedOrDone: 0, huntsDone: 0, inAlliance: false });
  assert.equal(m?.id, 'bonfire_1');
});
