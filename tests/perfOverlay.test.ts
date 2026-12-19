import test from 'node:test';
import assert from 'node:assert/strict';
import { FpsMeter, formatRendererLine, perfEnabled } from '../src/perfOverlay.ts';

test('Messanzeige: perf=1 schaltet ein und merkt es sich, perf=0 schaltet aus', () => {
  assert.deepEqual(perfEnabled('?perf=1', null), { on: true, remember: '1' });
  assert.deepEqual(perfEnabled('?x=2&perf=0', '1'), { on: false, remember: '0' });
});

test('Messanzeige: ohne Angabe gilt der gemerkte Wert, standardmäßig aus', () => {
  assert.deepEqual(perfEnabled('', null), { on: false, remember: null });
  assert.deepEqual(perfEnabled('', '1'), { on: true, remember: null });
  assert.deepEqual(perfEnabled('?perf=abc', '0'), { on: false, remember: null });
});

test('Bildrate: gleichmäßige 60 FPS werden als 60 gemeldet', () => {
  const m = new FpsMeter();
  for (let i = 0; i <= 60; i++) m.push(i * (1000 / 60));
  const s = m.stats();
  assert.equal(s.fps, 60);
  assert.equal(s.worstMs, 17);
});

test('Bildrate: ein Ruckler zeigt sich im schlechtesten Bild', () => {
  const m = new FpsMeter();
  let t = 0;
  for (let i = 0; i < 20; i++) { m.push(t); t += 16; }
  t += 200; // ein langes Bild
  m.push(t);
  for (let i = 0; i < 10; i++) { t += 16; m.push(t); }
  const s = m.stats();
  assert.equal(s.worstMs, 216);
  assert.ok(s.fps < 60);
});

test('Bildrate: zu wenig Messpunkte ergeben 0 statt Unsinn, alte Werte fallen heraus', () => {
  const m = new FpsMeter();
  assert.deepEqual(m.stats(), { fps: 0, worstMs: 0 });
  m.push(0);
  assert.deepEqual(m.stats(), { fps: 0, worstMs: 0 });
  m.push(5000);
  m.push(5016);
  assert.equal(m.stats().worstMs, 16); // das Bild vor 5 Sekunden zählt nicht mehr
});

test('Messzeile: enthält Aufrufe, Dreiecke in Tausend, Texturen und Größe', () => {
  const line = formatRendererLine({ name: 'Dorf', frame: 1, calls: 120, triangles: 45_300, textures: 33, geometries: 80, width: 750, height: 1380 });
  assert.equal(line, 'Dorf: 120 Aufrufe · 45.3k Dreiecke · 33 Tex · 80 Geo · 750x1380');
});
