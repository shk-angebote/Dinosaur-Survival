import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remember } from '../src/shared/domI18n.ts';

const fr = (s: string) => (s === 'Speichern' ? 'Enregistrer' : s);
const en = (s: string) => (s === 'Speichern' ? 'Save' : s);
const de = (s: string) => s;

test('Sprachwechsel geht immer vom deutschen Ausgangstext aus', () => {
  const first = remember(undefined, 'Speichern', fr);
  assert.equal(first.applied, 'Enregistrer');
  const second = remember(first, first.applied, en);
  assert.equal(second.applied, 'Save');
  assert.equal(remember(second, second.applied, de).applied, 'Speichern');
});

test('hat das Spiel den Text neu geschrieben, gilt der neue Text als Ausgangstext', () => {
  const first = remember(undefined, 'Speichern', fr);
  assert.deepEqual(remember(first, 'Senden', fr), { original: 'Senden', applied: 'Senden' });
});
