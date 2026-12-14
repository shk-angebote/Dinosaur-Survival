import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MARCH_CREATURES, buildMarchCreature, isMarchCreatureId } from '../src/services/marchCreatures';
import { MARCH_SKINS, normalizeMarchSkinId } from '../src/shared/settlementSkins';
import { fireLordMarchSkin } from '../src/shared/volcanoLord';

test('Marschfiguren liegen am erwarteten Ort und sind animiert', () => {
  for (const spec of Object.values(MARCH_CREATURES)) {
    const file = readFileSync(new URL(`../public${spec.url}`, import.meta.url));
    assert.equal(file.subarray(0, 4).toString(), 'glTF');
    const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
    assert.deepEqual(json.animations.map((a: { name: string }) => a.name), [spec.clip]);
    assert.ok(file.byteLength < 1024 * 1024, 'fürs Handy unter 1 MB halten');
  }
});

test('Ein Schwarm sind drei Drachen, die versetzt mit den Flügeln schlagen', () => {
  const scene = new THREE.Group();
  const wing = new THREE.Object3D();
  wing.name = 'Wing';
  scene.add(wing);
  const fly = new THREE.AnimationClip('Fly', 1, [new THREE.NumberKeyframeTrack('Wing.position[y]', [0, 1], [0, 1])]);
  const shadow = new THREE.MeshBasicMaterial();

  const swarm = buildMarchCreature(MARCH_CREATURES.red_dragon_swarm, { scene, animations: [fly] }, shadow);
  assert.equal(swarm.bodies.length, 3);
  swarm.update(0.1);
  const heights = swarm.bodies.map((d) => d.getObjectByName('Wing')!.position.y.toFixed(3));
  assert.equal(new Set(heights).size, 3);
  swarm.release();
});

test('Das Feuerfürsten-Reittier gehört nur dem Feuerfürsten, solange er regiert und es ausgewählt hat', () => {
  assert.equal(fireLordMarchSkin({ lordUid: 'anna', lordSkin: true }, 'anna'), 'fire_lord');
  assert.equal(fireLordMarchSkin({ lordUid: 'ben', lordSkin: true }, 'anna'), undefined); // nächster Fürst gekrönt
  assert.equal(fireLordMarchSkin({ lordUid: null, lordSkin: true }, 'anna'), undefined);
  assert.equal(fireLordMarchSkin(null, null), undefined);
});

test('Das Säbelzahn-Rudel ist wählbar und läuft als drei Tiere', () => {
  assert.equal(normalizeMarchSkinId('sabertooth_pack'), 'sabertooth_pack');
  assert.ok(MARCH_SKINS.some((skin) => skin.id === 'sabertooth_pack'));
  assert.ok(isMarchCreatureId('sabertooth_pack'));
  assert.equal(MARCH_CREATURES.sabertooth_pack.spots.length, 3);
});

test('Der Weihnachtsraptor ist wählbar und läuft einzeln', () => {
  assert.equal(normalizeMarchSkinId('xmas_raptor'), 'xmas_raptor');
  assert.ok(MARCH_SKINS.some((skin) => skin.id === 'xmas_raptor'));
  assert.ok(isMarchCreatureId('xmas_raptor'));
  assert.equal(MARCH_CREATURES.xmas_raptor.spots.length, 1);
});
