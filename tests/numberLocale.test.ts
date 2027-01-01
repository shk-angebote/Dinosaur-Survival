import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localizeNumbers } from '../src/shared/numberFormat.ts';

test('Zahlen und Tage erscheinen in der Schreibweise der Sprache', () => {
  assert.equal(localizeNumbers('Power 5.056', 'en'), 'Power 5,056');
  assert.equal(localizeNumbers('1.234.567 / 2.000', 'en'), '1,234,567 / 2,000');
  assert.equal(localizeNumbers('12,5k · +1,5 %', 'en'), '12.5k · +1.5 %');
  assert.equal(localizeNumbers('1.234,5', 'zh'), '1,234.5');
  assert.equal(localizeNumbers('5.056', 'fr'), '5\u202f056');
  assert.equal(localizeNumbers('12,5 %', 'pl'), '12,5 %');
  assert.equal(localizeNumbers('1T 02:03:04', 'en'), '1d 02:03:04');
  assert.equal(localizeNumbers('1T 02:03:04', 'tr'), '1g 02:03:04');
});

test('Deutsch bleibt, wie es ist', () => assert.equal(localizeNumbers('5.056 · 1,5 · 1T 02:03:04', 'de'), '5.056 · 1,5 · 1T 02:03:04'));

test('Datum, Version, Uhrzeit, Koordinaten und fertige Zahlen bleiben unberührt', () => {
  for (const s of ['31.12.2026', '0.38.3', '18:30', '[X:500 Y:612]', '1, 2, 3', '5,056', '1,234,567', 'T5 12:30']) assert.equal(localizeNumbers(s, 'en'), s);
});
