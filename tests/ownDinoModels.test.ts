import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OWN_DINO_MODELS, ownDinoModelKey } from '../src/services/ownDinoModelLoader';
import { DINO_SPECIES } from '../src/shared/dinoRules';

for (const [speciesId, def] of Object.entries(OWN_DINO_MODELS)) {
  test(`Eigenes Modell ${speciesId} liegt am erwarteten Ort und bringt die Bewegungen mit`, () => {
    assert.ok(DINO_SPECIES.some((s) => s.id === speciesId.replace(/_boss$/, '')), 'Art muss es im Spiel geben');
    const file = readFileSync(new URL(`../public${def.url}`, import.meta.url));
    assert.equal(file.subarray(0, 4).toString(), 'glTF');
    const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
    assert.deepEqual(json.animations.map((a: { name: string }) => a.name).sort(), ['Idle', 'Run']);
    assert.ok(json.skins.length >= 1); // Rudel haben ein Skelett je Tier
    assert.ok(file.byteLength < 1024 * 1024, 'fürs Handy unter 1 MB halten');
  });
}

test('Nur Bosse mit eigenem Modell bekommen es, alle anderen zeigen ihre Art', () => {
  assert.equal(ownDinoModelKey('stegosaurus', true), 'stegosaurus_boss');
  assert.equal(ownDinoModelKey('stegosaurus', false), 'stegosaurus');
  assert.equal(ownDinoModelKey('velociraptor', true), 'velociraptor_boss');
  assert.equal(ownDinoModelKey('compsognathus', true), 'compsognathus'); // ohne eigenes Boss-Modell
});
