import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { NEST_ART_URL, NEST_EFFECTS, nestPoint } from '../src/worldNestArt';

test('Nest-Bild liegt am erwarteten Ort', () => {
  assert.ok(existsSync(new URL(`../public${NEST_ART_URL}`, import.meta.url)));
});

test('Bildpunkte werden richtig auf den Nestplatz umgerechnet', () => {
  assert.deepEqual(nestPoint(800, 1000), { x: 0, y: 0 }); // Bodenmitte der Raute
  assert.ok(nestPoint(1500, 1000).x > 0, 'rechts im Bild ist rechts');
  assert.ok(nestPoint(800, 300).y > 0, 'oben im Bild ist oben');
});

test('Alle Effekte liegen innerhalb des Bildes', () => {
  const points = [...NEST_EFFECTS.flames, ...NEST_EFFECTS.smoke, ...NEST_EFFECTS.glows, ...NEST_EFFECTS.flows.flat()];
  assert.ok(points.length > 20);
  for (const [px, py] of points) assert.ok(px >= 0 && px <= 1600 && py >= 0 && py <= 1600);
});
