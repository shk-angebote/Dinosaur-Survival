import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assetCacheControl, versionedAssetUrl } from '../src/shared/assetVersions.ts';
import { hashAssets } from '../src/server/assetHashes.ts';

const V = { 'assets/models/trex.glb': 'aabbccdd' };

test('Modelladresse bekommt den Fingerabdruck der Datei, egal wie sie geschrieben ist', () => {
  assert.equal(versionedAssetUrl('/assets/models/trex.glb', V), '/assets/models/trex.glb?v=aabbccdd');
  assert.equal(versionedAssetUrl('./assets/models/trex.glb?v=2', V), './assets/models/trex.glb?v=aabbccdd');
  assert.equal(versionedAssetUrl('assets/models/trex.glb', V), 'assets/models/trex.glb?v=aabbccdd');
  assert.equal(versionedAssetUrl('/w/2/assets/models/trex.glb', V), '/w/2/assets/models/trex.glb?v=aabbccdd');
});

test('Unbekannte Dateien und eingebettete Bilder bleiben unverändert', () => {
  for (const u of ['/assets/models/neu.glb', '/assets/models/icy.glb?v=2', 'blob:http://x/assets/models/trex.glb', 'data:image/png;base64,assets/models/trex.glb', '/api/v1/time'])
    assert.equal(versionedAssetUrl(u, V), u);
});

test('Dauerhaft behalten nur mit passendem Fingerabdruck', () => {
  const forever = 'public, max-age=31536000, immutable';
  assert.equal(assetCacheControl('assets/models/trex.glb', 'aabbccdd', V), forever);
  assert.equal(assetCacheControl('assets/models/trex.glb', '11111111', V), null);
  assert.equal(assetCacheControl('assets/models/trex.glb', undefined, V), null);
  assert.equal(assetCacheControl('assets/models/neu.glb', undefined, V), null);
  assert.equal(assetCacheControl('assets/index-CDZwnQlS.js', undefined, V), forever);
  assert.equal(assetCacheControl('index.html', undefined, V), null);
  assert.equal(assetCacheControl('favicon.svg', undefined, V), null);
});

test('Fingerabdruck hängt nur am Inhalt, nicht am Datum der Datei', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assets-'));
  const file = path.join(dir, 'assets', 'models', 'a.glb');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, 'eins');
  const first = hashAssets(dir);
  fs.utimesSync(file, 1, 1);
  assert.deepEqual(hashAssets(dir), first);
  assert.deepEqual(Object.keys(first), ['assets/models/a.glb']);
  fs.writeFileSync(file, 'zwei');
  assert.notEqual(hashAssets(dir)['assets/models/a.glb'], first['assets/models/a.glb']);
  fs.rmSync(dir, { recursive: true });
});
