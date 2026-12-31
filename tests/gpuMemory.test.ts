import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  PHONE_COLOR_SIZE,
  closeRenderer,
  disposeModel,
  isPhoneLike,
  releaseSceneTextures,
  shrinkModelTextures,
  texturesToUpload,
  uploadNext
} from '../src/services/gpuMemory.ts';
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

interface FakeImage { width: number; height: number; closed: boolean; close(): void }
const fakeImage = (width: number, height = width): FakeImage => ({ width, height, closed: false, close() { this.closed = true; } });
const textureOf = (image: FakeImage) => new THREE.Texture(image as unknown as HTMLImageElement);
const imageOf = (texture: THREE.Texture) => texture.image as unknown as FakeImage;
const modelOf = (params: THREE.MeshStandardMaterialParameters) =>
  new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(params)));

async function withBitmap(impl: (image: FakeImage, options: ImageBitmapOptions) => Promise<FakeImage>, run: () => Promise<void>) {
  const g = globalThis as { createImageBitmap?: unknown };
  const before = g.createImageBitmap;
  g.createImageBitmap = impl;
  try {
    await run();
  } finally {
    g.createImageBitmap = before;
  }
}
const resizing = async (_: FakeImage, o: ImageBitmapOptions) => fakeImage(o.resizeWidth!, o.resizeHeight!);

test('Handy erkannt: iPhone, Android und iPad (als Mac getarnt), aber kein PC und kein Mac', () => {
  assert.equal(isPhoneLike({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }), true);
  assert.equal(isPhoneLike({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }), true);
  assert.equal(isPhoneLike({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 }), true);
  assert.equal(isPhoneLike({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 }), false);
  assert.equal(isPhoneLike({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 10 }), false);
});

test('Handy: Modellbilder werden verkleinert, das große Bild wird geschlossen, Seitenverhältnis bleibt', async () => {
  const shared = fakeImage(1024);
  const wide = fakeImage(2048, 1024);
  const tiny = fakeImage(256);
  const map = textureOf(shared);
  const emissiveMap = textureOf(shared);
  const normalMap = textureOf(wide);
  const roughnessMap = textureOf(tiny);
  await withBitmap(resizing, () => shrinkModelTextures(modelOf({ map, emissiveMap, normalMap, roughnessMap }), true));
  assert.equal(imageOf(map).width, PHONE_COLOR_SIZE);
  assert.equal(map.image, emissiveMap.image, 'gemeinsames Bild bleibt gemeinsam');
  assert.deepEqual([imageOf(normalMap).width, imageOf(normalMap).height], [512, 256]);
  assert.equal(roughnessMap.image, tiny);
  assert.deepEqual([shared.closed, wide.closed, tiny.closed], [true, true, false]);
});

test('PC behält die großen Bilder, ein Fehler beim Verkleinern auch', async () => {
  const image = fakeImage(1024);
  const map = textureOf(image);
  await withBitmap(resizing, () => shrinkModelTextures(modelOf({ map }), false));
  assert.equal(map.image, image);
  await withBitmap(async () => { throw new Error('kein Speicher'); }, () => shrinkModelTextures(modelOf({ map }), true));
  assert.equal(map.image, image);
  await withBitmap(async () => fakeImage(1024), () => shrinkModelTextures(modelOf({ map }), true));
  assert.equal(map.image, image, 'alter Browser überliest die Größe');
  assert.equal(image.closed, false);
});

test('altes Gebäudemodell: Formen und Bilder werden ganz freigegeben', () => {
  const log: string[] = [];
  const image = fakeImage(512);
  const map = textureOf(image);
  map.addEventListener('dispose', () => log.push('bild'));
  const model = modelOf({ map });
  (model.children[0] as THREE.Mesh).geometry.addEventListener('dispose', () => log.push('form'));
  disposeModel(model);
  assert.deepEqual(log.sort(), ['bild', 'form']);
  assert.equal(image.closed, true);
});

test('Zurück ins Dorf: sichtbare, fertige Bilder kommen nacheinander hoch', () => {
  const scene = new THREE.Scene();
  const ready = Array.from({ length: 5 }, () => textureOf(fakeImage(512)));
  for (const map of ready) scene.add(modelOf({ map }));
  const hidden = modelOf({ map: textureOf(fakeImage(512)) });
  hidden.visible = false;
  scene.add(hidden, modelOf({ map: new THREE.Texture() }));
  const queue = texturesToUpload(scene);
  assert.equal(queue.length, 5);
  const sent: THREE.Texture[] = [];
  const renderer = { initTexture: (t: THREE.Texture) => void sent.push(t) };
  assert.equal(uploadNext(renderer, queue, 4), false);
  assert.equal(sent.length, 4);
  assert.equal(uploadNext(renderer, queue, 4), true);
  assert.deepEqual(new Set(sent), new Set(ready));
});
