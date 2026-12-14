import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { LAVA_CITADEL_CROP, skinEffects } from '../src/paintedEffects';
import { getSettlementSkinById, normalizeSettlementSkinId } from '../src/shared/settlementSkins';

test('Die Lava-Zitadelle ist ein wählbarer Siedlungsskin mit passendem Bild', () => {
  assert.equal(normalizeSettlementSkinId('lava_citadel'), 'lava_citadel');
  const skin = getSettlementSkinById('lava_citadel');
  assert.ok(existsSync(new URL(`../public${skin.imageUrl}`, import.meta.url)));
  assert.equal(skin.aspectRatio, LAVA_CITADEL_CROP.width / LAVA_CITADEL_CROP.height);
});

test('Nur die Lava-Zitadelle hat bewegte Effekte, alle innerhalb ihres Bildes', () => {
  assert.equal(skinEffects('waterfall_trex_fortress'), null);
  const { effects, crop } = skinEffects('lava_citadel')!;
  const points = [...effects.flames, ...effects.smoke, ...effects.glows, ...effects.flows.flat()];
  assert.ok(points.length > 20);
  for (const [px, py] of points) {
    assert.ok(px >= crop.x && px <= crop.x + crop.width && py >= crop.y && py <= crop.y + crop.height);
  }
});
