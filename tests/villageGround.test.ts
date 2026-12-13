import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groundPaths, scatterGrassTufts, distanceToPath, type GroundSpot } from '../src/villageGround.ts';

const spots: GroundSpot[] = [
  { id: 'bonfire', x: 0, z: 0, radius: 2.4 },
  { id: 'a', x: 10, z: -6, radius: 2 },
  { id: 'b', x: -8, z: 9, radius: 1.8 },
];

test('Wegenetz: jedes Gebäude ist mit dem Signalfeuer verbunden, nur wenige Wege beginnen am Feuer', () => {
  const paths = groundPaths(spots);
  const key = (p: { x: number; z: number }) => `${p.x.toFixed(3)},${p.z.toFixed(3)}`;
  const reached = new Set([key({ x: 0, z: 0 })]);
  for (let grown = true; grown; ) {
    grown = false;
    for (const p of paths) {
      if (reached.has(key(p.from)) !== reached.has(key(p.to))) {
        reached.add(key(p.from)).add(key(p.to));
        grown = true;
      }
    }
  }
  for (const s of spots) assert.ok(reached.has(key(s)), `kein Weg zu ${s.id}`);
  assert.equal(paths.filter((p) => key(p.from) === key({ x: 0, z: 0 })).length, 4);
  assert.deepEqual(groundPaths(spots), paths, 'bei jedem Start gleich');
});

test('Grasbüschel wachsen weder auf Wegen noch unter Gebäuden noch am Feuer', () => {
  const paths = groundPaths(spots);
  const tufts = scatterGrassTufts(500, spots, paths);
  assert.equal(tufts.length, 500);
  for (const t of tufts) {
    for (const s of spots) assert.ok(Math.hypot(t.x - s.x, t.z - s.z) > s.radius * 1.3, `auf ${s.id}`);
    for (const p of paths) assert.ok(distanceToPath(t.x, t.z, p) > 1, 'auf dem Weg');
    assert.ok(Math.hypot(t.x, t.z) > 5, 'im Aschekreis');
    assert.ok(Math.abs(t.x) < 33 && Math.abs(t.z) < 33, 'außerhalb des Bodens');
  }
});
