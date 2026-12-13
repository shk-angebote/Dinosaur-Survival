import test from 'node:test';
import assert from 'node:assert/strict';
import { rallyReturnMessage } from '../src/shared/rallyEngine.ts';
import { setLanguage, t } from '../src/shared/i18n.ts';

test('Rückkehr ohne Beute behauptet keine Beute', () => {
  assert.equal(rallyReturnMessage({ meat: 0, wood: 0, stone: 0, fur: 0 }, 'Alpha'), 'Deine Truppen aus „Alpha“ sind zurück.');
  assert.equal(rallyReturnMessage(undefined, 'Alpha'), 'Deine Truppen aus „Alpha“ sind zurück.');
});

test('Rückkehr mit Beute nennt Truppen und Beute', () => {
  assert.equal(rallyReturnMessage({ meat: 0, wood: 5, stone: 0, fur: 0 }, 'Alpha'), 'Truppen & Beute aus „Alpha“ sind eingebucht.');
});

test('Storno-Text passt auch, wenn jemand zu spät kam', () => {
  setLanguage('de');
  assert.equal(t('boss.cancelled'), 'Storniert: Außer dem Starter war niemand rechtzeitig da.');
});
