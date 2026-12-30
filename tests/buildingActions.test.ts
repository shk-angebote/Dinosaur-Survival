import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildingActions, labelUnderBar, pickTapped, placeActionBar, placeLabel } from '../src/game/buildingActions.ts';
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

const view = { barW: 240, barH: 96, labelH: 60, stageW: 400, stageH: 700, reserveBottom: 90 };

test('Knopfleiste: mittig direkt unter dem Namensschild', () => {
  // Schild sitzt mit 35 % über und 65 % unter dem Ankerpunkt (39 px darunter)
  assert.deepEqual(placeActionBar({ ...view, sx: 200, sy: 300 }), { x: 80, y: 343 });
});

test('Knopfleiste bleibt seitlich im Bild', () => {
  assert.equal(placeActionBar({ ...view, sx: 20, sy: 300 })!.x, 6);
  assert.equal(placeActionBar({ ...view, sx: 390, sy: 300 })!.x, 154);
});

test('Knopfleiste: reicht der Platz unten nicht, steht sie über dem Schild', () => {
  // unten: 560 + 39 + 4 + 96 > 700 - 90; oben: 560 - 21 - 4 - 96
  assert.equal(placeActionBar({ ...view, sx: 200, sy: 560 })!.y, 439);
  // ganz unten am Rand: nie in Chat oder Bauleiste
  assert.equal(placeActionBar({ ...view, sx: 200, sy: 690 })!.y, 514);
});

test('Knopfleiste verschwindet, wenn das Gebäude aus dem Bild geschoben ist', () => {
  for (const [sx, sy] of [[-90, 300], [490, 300], [200, -20], [200, 760]]) {
    assert.equal(placeActionBar({ ...view, sx, sy }), null, `${sx}/${sy}`);
  }
});

test('Ein Namensschild hinter der Chatleiste rückt bis an deren Oberkante hoch', () => {
  // Schild 60 hoch: 35 % über dem Punkt, 65 % darunter. Ab 700 beginnt die Leiste.
  const label = { labelH: 60, floor: 700 };
  assert.equal(placeLabel({ ...label, sy: 400 }), 400, 'frei: bleibt am Gebäude');
  assert.equal(placeLabel({ ...label, sy: 661 }), 661, 'schließt genau ab');
  assert.equal(placeLabel({ ...label, sy: 690 }), 661, 'halb verdeckt: rückt hoch');
  assert.equal(placeLabel({ ...label, sy: 721 }), 661, 'eine Schildhöhe zu tief: gerade noch sichtbar');
});

test('Ein Schild, das ganz hinter der Chatleiste läge, wird ausgeblendet', () => {
  assert.equal(placeLabel({ labelH: 60, floor: 700, sy: 722 }), null);
});

test('Schilder unter der offenen Knopfleiste werden erkannt', () => {
  const bar = { x: 45, y: 490, w: 300, h: 100 };
  const label = { w: 120, h: 50 };
  assert.equal(labelUnderBar(bar, { ...label, sx: 195, sy: 560 }), true, 'mitten darunter');
  assert.equal(labelUnderBar(bar, { ...label, sx: 195, sy: 600 }), true, 'ragt von unten hinein');
  assert.equal(labelUnderBar(bar, { ...label, sx: 195, sy: 610 }), false, 'knapp darunter');
  assert.equal(labelUnderBar(bar, { ...label, sx: 195, sy: 455 }), false, 'darüber');
  assert.equal(labelUnderBar(bar, { ...label, sx: 420, sy: 540 }), false, 'rechts daneben');
});

test('Die breite Barrikade gewinnt einen Tipp nur, wenn kein anderes Gebäude getroffen ist', () => {
  assert.equal(pickTapped(['barricade', 'workshop']), 'workshop');
  assert.equal(pickTapped(['scout', 'workshop']), 'scout');
  assert.equal(pickTapped(['barricade']), 'barricade');
  assert.equal(pickTapped([]), null);
});
