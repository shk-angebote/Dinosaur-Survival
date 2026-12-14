import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RAPTOR_MODEL_URL } from '../src/services/raptorModelLoader';

test('Raptor-Modell liegt am erwarteten Ort und bringt die Bewegungen mit', () => {
  const file = readFileSync(new URL(`../public${RAPTOR_MODEL_URL}`, import.meta.url));
  assert.equal(file.subarray(0, 4).toString(), 'glTF');
  const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
  assert.deepEqual(json.animations.map((a: { name: string }) => a.name).sort(), ['Idle', 'Run']);
  assert.equal(json.skins.length, 1);
  assert.ok(file.byteLength < 1024 * 1024, 'fürs Handy unter 1 MB halten');
});
