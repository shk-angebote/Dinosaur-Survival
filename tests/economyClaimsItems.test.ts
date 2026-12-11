import test from 'node:test';
import assert from 'node:assert/strict';
import { addClaim, applyInventoryCorrections, cleanItems, normalizePendingClaims } from '../src/shared/economyClaims.ts';

test('Claims mit Gegenständen: nur Items ist erlaubt, leere Claims nicht', () => {
  const a = addClaim([], { id: 'a', reason: 'crate', amounts: {}, items: { speedup5m: 2 } });
  assert.deepEqual(a, [{ id: 'a', reason: 'crate', amounts: {}, items: { speedup5m: 2 } }]);
  assert.deepEqual(addClaim([], { id: 'b', reason: 'crate', amounts: {}, items: {} }), []);
  assert.deepEqual(addClaim(a, { id: 'a', reason: 'crate', amounts: {}, items: { x: 1 } }), a, 'gleiche Kennung nur einmal');
});

test('Claims: Gegenstände überstehen das Speichern/Laden und kaputte Werte fliegen raus', () => {
  const stored = JSON.parse(JSON.stringify([{ id: 'a', reason: 'mailbox', amounts: { wood: 5 }, items: { bones: 2, 'x y': 4, neg: -1 } }]));
  assert.deepEqual(normalizePendingClaims(stored), [{ id: 'a', reason: 'mailbox', amounts: { wood: 5 }, items: { bones: 2 } }]);
  assert.deepEqual(cleanItems({ a: 1.9, b: 'x', c: 0 }), { a: 1 });
});

test('Rucksack-Korrektur: nur Differenz, nie negativ, Rauschen und fremde Namen ignoriert', () => {
  assert.deepEqual(applyInventoryCorrections({ a: 5, b: 1 }, { a: -2, b: -5, c: 3, 'x y': 4, d: 0 }), { a: 3, b: 0, c: 3 });
  assert.deepEqual(applyInventoryCorrections({}, null), {});
});
