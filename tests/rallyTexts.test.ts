import test from 'node:test';
import assert from 'node:assert/strict';
import { rallyReturnMessage } from '../src/shared/rallyEngine.ts';
import { setLanguage, t } from '../src/shared/i18n.ts';
import { assertTranslated } from './fixtures/caveFight.ts';

test('Rückkehr ohne Beute behauptet keine Beute', () => {
  assert.equal(rallyReturnMessage({ meat: 0, wood: 0, stone: 0, fur: 0 }, 'Alpha'), 'Deine Truppen aus „Alpha“ sind zurück.');
  assert.equal(rallyReturnMessage(undefined, 'Alpha'), 'Deine Truppen aus „Alpha“ sind zurück.');
});

test('Rückkehr mit Beute nennt Truppen und Beute', () => {
  assert.equal(rallyReturnMessage({ meat: 0, wood: 5, stone: 0, fur: 0 }, 'Alpha'), 'Truppen & Beute aus „Alpha“ sind eingebucht.');
});

test('Wer nach dem Sieg als Besatzung bleibt, ist nicht zurück', () => {
  const none = { meat: 0, wood: 0, stone: 0, fur: 0 };
  assert.equal(rallyReturnMessage(none, 'Dino-Höhle West', true), 'Deine Truppen haben „Dino-Höhle West“ besetzt.');
  assert.equal(rallyReturnMessage({ ...none, wood: 350 }, 'Vulkan-Zitadelle', true), 'Deine Truppen haben „Vulkan-Zitadelle“ besetzt.', 'die Beute steht im Bericht, zurück ist niemand');
  assertTranslated(rallyReturnMessage(none, 'Dino-Höhle West', true));
});

test('Storno-Text passt auch, wenn jemand zu spät kam', () => {
  setLanguage('de');
  assert.equal(t('boss.cancelled'), 'Storniert: Außer dem Starter war niemand rechtzeitig da.');
});
