import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { closeRenderer, releaseSceneTextures } from '../src/services/gpuMemory.ts';
import { ICY_DRAGON_CANDIDATE_SOURCES } from '../src/services/icyDragonModelLoader.ts';

const counted = (log: string[], name: string) => {
  const texture = new THREE.Texture();
  texture.addEventListener('dispose', () => log.push(name));
  return texture;
};

test('unsichtbare Ansicht: jedes Bild wird einmal freigegeben, berechnete Bilder bleiben', () => {
  const log: string[] = [];
  const shared = counted(log, 'boden');
  const computed = counted(log, 'umgebungslicht');
  computed.isRenderTargetTexture = true;
  const scene = new THREE.Scene();
  const box = new THREE.BoxGeometry();
  scene.add(
    new THREE.Mesh(box, new THREE.MeshStandardMaterial({ map: shared, normalMap: counted(log, 'relief') })),
    new THREE.Mesh(box, [new THREE.MeshBasicMaterial({ map: shared }), new THREE.MeshStandardMaterial({ envMap: computed })]),
    new THREE.Group()
  );
  assert.equal(releaseSceneTextures(scene), 2);
  assert.deepEqual(log.sort(), ['boden', 'relief']);
});

test('eine beendete 3D-Fläche gibt auch ihren Kontext zurück', () => {
  const calls: string[] = [];
  closeRenderer({
    dispose: () => calls.push('dispose'),
    forceContextLoss: () => calls.push('kontext'),
    domElement: { remove: () => calls.push('weg') }
  } as unknown as THREE.WebGLRenderer);
  assert.deepEqual(calls, ['dispose', 'kontext', 'weg']);
});

test('keine 3D-Vorschau auf der Weltkarte wird nur halb beendet', () => {
  const code = readFileSync('src/worldmap3d.ts', 'utf8');
  assert.equal(/enderer\.dispose\(\)/.test(code), false, 'closeRenderer() benutzen');
});

test('Eisdrache: Handys holen die kleine Datei, nicht die alte aus ihrem Zwischenspeicher', () => {
  for (const { url } of ICY_DRAGON_CANDIDATE_SOURCES) assert.match(url, /icy_dragon\.glb\?v=\d+$/);
  assert.equal(readFileSync('src/services/icyDragonModelLoader.ts', 'utf8').includes('force-cache'), false);
});
