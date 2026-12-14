import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildingActions } from '../src/game/buildingActions.ts';
import { HUD_ICONS } from '../src/game/hudIcons.ts';

const keys = (b: Parameters<typeof buildingActions>[0]) => buildingActions(b).map((a) => a.view);

test('Jedes Gebäude bekommt Details und Aufwerten, dazu nur was es wirklich kann', () => {
  assert.deepEqual(keys({ id: 'lumber', level: 6, hasWorkers: true }), ['details', 'upgrade', 'workers']);
  assert.deepEqual(keys({ id: 'hut', level: 5 }), ['details', 'upgrade']);
  assert.deepEqual(keys({ id: 'workshop', level: 3, hasWorkers: true }), ['details', 'upgrade', 'workers', 'tree']);
  assert.deepEqual(keys({ id: 'infirmary', level: 5, hasWorkers: true }), ['details', 'upgrade', 'workers', 'heal']);
  assert.deepEqual(keys({ id: 'slinger', level: 5, troopType: 'slinger' }), ['details', 'upgrade', 'train']);
  for (const [id, view] of [['hero_cave', 'summon'], ['graveyard', 'revive'], ['marketplace', 'market'],
    ['warehouse', 'vault'], ['barricade', 'defense']]) {
    assert.deepEqual(keys({ id, level: 1 }), ['details', 'upgrade', view], id);
  }
});

test('Ein noch nicht gebautes Gebäude kann man nur ansehen und bauen', () => {
  const actions = buildingActions({ id: 'workshop', level: 0, hasWorkers: true });
  assert.deepEqual(actions.map((a) => a.view), ['details', 'upgrade']);
  assert.equal(actions[1].label, 'Bauen');
  assert.equal(buildingActions({ id: 'workshop', level: 2 })[1].label, 'Aufwerten');
});

test('Jeder Knopf hat ein vorhandenes Symbol', () => {
  for (const id of ['lumber', 'workshop', 'infirmary', 'slinger', 'hero_cave', 'graveyard', 'marketplace', 'warehouse', 'barricade']) {
    for (const a of buildingActions({ id, level: 3, hasWorkers: true, troopType: id === 'slinger' ? id : undefined })) {
      assert.ok(HUD_ICONS[a.icon], `${id}: ${a.icon}`);
    }
  }
});
