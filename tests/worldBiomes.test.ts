import { test } from 'node:test';
import assert from 'node:assert/strict';
import { biomeAt, hiddenPlants, scatterWorldPlants, type Biome } from '../src/worldBiomes.ts';

test('Landschaftsarten: um den Vulkan Asche, sonst Wald, Wiese, Steppe und Asche in großen Flächen', () => {
  assert.equal(biomeAt(600, 600), 'ash');
  assert.equal(biomeAt(640, 560), 'ash');
  const count: Record<Biome, number> = { forest: 0, meadow: 0, steppe: 0, ash: 0 };
  let same = 0;
  let total = 0;
  for (let x = 5; x < 1200; x += 15) {
    for (let y = 5; y < 1200; y += 15) {
      count[biomeAt(x, y)]++;
      total++;
      if (biomeAt(x, y) === biomeAt(x + 5, y)) same++;
    }
  }
  for (const [name, n] of Object.entries(count)) assert.ok(n / total > 0.1, `${name} zu selten: ${n / total}`);
  assert.ok(same / total > 0.85, 'keine bunten Sprenkel');
});

test('Bäume stehen vor allem im Wald und meiden gesperrte Felder', () => {
  const blocked = (x: number, y: number) => x < 100 && y < 100;
  const { trees, bushes } = scatterWorldPlants(1500, 1500, blocked);
  assert.equal(trees.length, 1500);
  assert.equal(bushes.length, 1500);
  const share = (b: Biome) => trees.filter((t) => biomeAt(t.x, t.y) === b).length / trees.length;
  assert.ok(share('forest') > 0.65, `Wald ${share('forest')}`);
  assert.ok(share('ash') < 0.05);
  assert.ok([...trees, ...bushes].every((p) => !blocked(p.x, p.y)));
  assert.deepEqual(scatterWorldPlants(1500, 1500, blocked).trees, trees, 'bei jedem Start gleich');
});

test('Rund um Siedlungen und andere Ziele bleibt eine Lichtung', () => {
  const plants = [{ x: 100, y: 100 }, { x: 118, y: 100 }, { x: 140, y: 100 }];
  assert.deepEqual(hiddenPlants(plants, [{ x: 100, y: 100, r: 22 }]), [true, true, false]);
  assert.deepEqual(hiddenPlants(plants, []), [false, false, false]);
});
