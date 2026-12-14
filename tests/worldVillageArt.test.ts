import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { VILLAGE_ART_SPEC, VILLAGE_ART_URL, VILLAGE_EFFECTS } from '../src/worldVillageArt';
import { getSettlementSkinById } from '../src/shared/settlementSkins';

test('Die Standard-Siedlung zeigt das Dorfbild', () => {
  assert.ok(existsSync(new URL(`../public${VILLAGE_ART_URL}`, import.meta.url)));
  assert.equal(getSettlementSkinById('default').imageUrl, VILLAGE_ART_URL);
});

test('Alle Effekte liegen innerhalb des Bildes', () => {
  const size = VILLAGE_ART_SPEC.imageSize;
  const points = [...VILLAGE_EFFECTS.flames, ...VILLAGE_EFFECTS.smoke, ...VILLAGE_EFFECTS.glows];
  assert.ok(points.length > 10);
  for (const [px, py] of points) assert.ok(px >= 0 && px <= size && py >= 0 && py <= size);
});
