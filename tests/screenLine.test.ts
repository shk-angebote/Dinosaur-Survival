import test from 'node:test';
import assert from 'node:assert/strict';
import { clipToScreen } from '../src/game/screenLine.ts';

const line = (x1: number, y1: number, x2: number, y2: number) => ({ x1, y1, x2, y2, visible: true });
const length = (s: { x1: number; y1: number; x2: number; y2: number }) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);

test('Marschlinie zu einem Ziel hinter der Kamera endet kurz hinter dem Bildschirmrand', () => {
  const far = line(195, 319, 6104.7, 188499.2); // gemessener Fall vom 01.01.2027
  const cut = clipToScreen(far, 390, 638);
  assert.equal(cut.visible, true);
  assert.deepEqual([cut.x1, cut.y1], [195, 319]);
  assert.ok(cut.y2 > 638 && length(cut) < 400, `Länge ${length(cut)}`);
  const slope = (s: typeof far) => (s.x2 - s.x1) / (s.y2 - s.y1);
  assert.ok(Math.abs(slope(cut) - slope(far)) < 1e-9, 'Richtung bleibt gleich');
});

test('beide Enden außerhalb: nur das sichtbare Stück bleibt', () => {
  const cut = clipToScreen(line(-90000, 300, 90000, 300), 390, 638);
  assert.ok(cut.visible && cut.x1 < 0 && cut.x2 > 390 && length(cut) < 500);
});

test('Linie ganz auf dem Bildschirm bleibt unverändert, auch mit Länge null', () => {
  assert.deepEqual(clipToScreen(line(10, 20, 300, 600), 390, 638), line(10, 20, 300, 600));
  assert.deepEqual(clipToScreen(line(50, 50, 50, 50), 390, 638), line(50, 50, 50, 50));
});

test('Linie am Bildschirm vorbei oder schon unsichtbar wird nicht gezeichnet', () => {
  assert.equal(clipToScreen(line(-5000, -5000, 5000, -4000), 390, 638).visible, false);
  assert.equal(clipToScreen(line(900, 0, 900, 638), 390, 638).visible, false);
  assert.equal(clipToScreen({ ...line(0, 0, 10, 10), visible: false }, 390, 638).visible, false);
});
