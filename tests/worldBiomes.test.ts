import { test } from 'node:test';
import assert from 'node:assert/strict';
import { biomeAt, groundColorAt, hiddenPlants, scatterWorldPlants, type Biome } from '../src/worldBiomes.ts';

test('Vier Ringe von außen nach innen: grün, Savanne, Asche, Lava', () => {
  // Stellen rundum in der Mitte jedes Rings (eckige Ringe wie die Gebiete)
  const around = (d: number) => [-0.8, -0.3, 0.3, 0.8].flatMap((k) => [
    biomeAt(600 + k * d, 600 - d), biomeAt(600 + k * d, 600 + d), biomeAt(600 - d, 600 + k * d), biomeAt(600 + d, 600 + k * d),
  ]);
  assert.equal(biomeAt(600, 600), 'lava');
  assert.ok(around(150).every((b) => b === 'lava'));
  assert.ok(around(225).every((b) => b === 'ash'));
  assert.ok(around(335).every((b) => b === 'steppe'));
  assert.ok(around(520).every((b) => b === 'forest' || b === 'meadow'));
});

test('Fließende Übergänge: keine Farbsprünge und keine bunten Sprenkel', () => {
  for (const y of [600, 310, 130]) {
    for (let x = 0; x < 1194; x += 6) {
      const a = groundColorAt(x, y);
      const b = groundColorAt(x + 6, y);
      if (biomeAt(x, y) === 'forest' || biomeAt(x, y) === 'meadow') continue; // Waldränder dürfen sich abheben
      assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 30), `Sprung bei ${x}/${y}: ${a} -> ${b}`);
    }
  }
  let same = 0;
  let total = 0;
  for (let x = 5; x < 1200; x += 15) {
    for (let y = 5; y < 1200; y += 15) {
      total++;
      if (biomeAt(x, y) === biomeAt(x + 5, y)) same++;
    }
  }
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
  assert.equal(share('lava'), 0, 'in der Lava wächst nichts');
  assert.ok([...trees, ...bushes].every((p) => !blocked(p.x, p.y)));
  assert.deepEqual(scatterWorldPlants(1500, 1500, blocked).trees, trees, 'bei jedem Start gleich');
});

test('Rund um Siedlungen und andere Ziele bleibt eine Lichtung', () => {
  const plants = [{ x: 100, y: 100 }, { x: 118, y: 100 }, { x: 140, y: 100 }];
  assert.deepEqual(hiddenPlants(plants, [{ x: 100, y: 100, r: 22 }]), [true, true, false]);
  assert.deepEqual(hiddenPlants(plants, []), [false, false, false]);
});
