import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAVE_AREAS } from '../src/shared/caveSpots.ts';
import { zoneAt } from '../src/shared/worldZones.ts';
import { relocateFromFog } from '../src/server/settlementPlacement.ts';

test('Die vier Höhlen liegen vollständig im 2. Gebiet', () => {
  assert.equal(CAVE_AREAS.length, 4);
  for (const a of CAVE_AREAS) {
    for (let x = a.x1; x <= a.x2; x++) {
      for (let y = a.y1; y <= a.y2; y++) assert.equal(zoneAt(x, y), 'second', `${x}/${y}`);
    }
  }
});

test('Ein Dorf auf einer Höhle zieht ins Startgebiet um, auch wenn das Gebiet offen ist', () => {
  const village = (uid: string, tileX: number, tileY: number) => ({ uid, tileX, tileY }) as any;
  const moved = relocateFromFog({
    settlements: [village('hoehle', 240, 600), village('bleibt', 100, 500)],
    alliances: [], avoid: [], rand: () => Math.random(), phase: 3,
  });
  assert.deepEqual(moved.map((m) => m.uid), ['hoehle']);
});
