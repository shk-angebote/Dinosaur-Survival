import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NEST_SPOTS } from '../src/shared/nestSpots';
import { getStaticWorldTileState as forVillages, TILE_BLOCKED } from '../src/shared/gameEngine';
import { getStaticWorldTileState as forSpawns } from '../src/shared/worldDinos';

test('Um jedes Nest sind 52 Kacheln Breite gesperrt: für Dörfer, Teleport, Dinos und Sammelstellen', () => {
  for (const spot of NEST_SPOTS) {
    for (const [dx, dy] of [[0, 0], [26, 0], [-26, 26], [0, -26]]) {
      assert.equal(forVillages(spot.x + dx, spot.y + dy), TILE_BLOCKED, `Dorf ${spot.id} ${dx}/${dy}`);
      assert.equal(forSpawns(spot.x + dx, spot.y + dy), TILE_BLOCKED, `Dino ${spot.id} ${dx}/${dy}`);
    }
  }
});
