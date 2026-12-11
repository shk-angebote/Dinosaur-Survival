import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CLAIMS_PER_REQUEST,
  MAX_PENDING_CLAIMS,
  MIN_CORRECTION,
  addClaim,
  applyCorrections,
  cleanAmounts,
  makeClaimId,
  normalizePendingClaims,
  removeAcknowledged,
  selectClaimsToSend,
} from '../src/shared/economyClaims.ts';

test('cleanAmounts: nur bekannte Ressourcen, ganze positive Zahlen', () => {
  assert.deepEqual(cleanAmounts({ meat: 10.9, wood: -5, stone: 'x', gold: 99, fur: 3 }), { meat: 10, fur: 3 });
  assert.deepEqual(cleanAmounts(null), {});
  assert.deepEqual(cleanAmounts([1, 2]), {});
});

test('makeClaimId: eindeutig pro Zähler, sicher formatiert, begrenzt', () => {
  const a = makeClaimId('guest_ab', 1_800_000_000_000, 1);
  const b = makeClaimId('guest_ab', 1_800_000_000_000, 2);
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9_-]+$/);
  assert.ok(makeClaimId('x'.repeat(200) + '!!', 1, 1).length <= 64);
  assert.match(makeClaimId('', 5, 0), /^p-/);
});

test('addClaim: hängt an, ändert die Eingabe nicht, ignoriert leere Mengen und doppelte Kennungen', () => {
  const start: ReturnType<typeof addClaim> = [];
  const one = addClaim(start, { id: 'a', reason: 'crate', amounts: { wood: 50 } });
  assert.equal(start.length, 0);
  assert.deepEqual(one, [{ id: 'a', reason: 'crate', amounts: { wood: 50 } }]);
  assert.equal(addClaim(one, { id: 'b', reason: 'crate', amounts: {} }).length, 1);
  assert.equal(addClaim(one, { id: 'a', reason: 'crate', amounts: { wood: 99 } }).length, 1);
  assert.equal(addClaim(one, { id: 'a', reason: 'crate', amounts: { wood: 99 } })[0].amounts.wood, 50);
});

test('addClaim: Warteschlange ist begrenzt, der älteste Claim fällt weg', () => {
  let q: ReturnType<typeof addClaim> = [];
  for (let i = 0; i < MAX_PENDING_CLAIMS + 5; i++) {
    q = addClaim(q, { id: `c${i}`, reason: 'other', amounts: { meat: 1 } });
  }
  assert.equal(q.length, MAX_PENDING_CLAIMS);
  assert.equal(q[0].id, 'c5');
});

test('normalizePendingClaims: kaputte Einträge fliegen raus, gültige bleiben', () => {
  const out = normalizePendingClaims([
    { id: 'ok', reason: 'crate', amounts: { stone: 5 } },
    { id: 'ok', reason: 'crate', amounts: { stone: 7 } },
    { id: '', reason: 'crate', amounts: { stone: 5 } },
    { id: 'x'.repeat(100), reason: 'crate', amounts: { stone: 5 } },
    { id: 'leer', reason: 'crate', amounts: {} },
    { id: 'ohneGrund', amounts: { fur: 1 } },
    'müll',
    null,
  ]);
  assert.deepEqual(out, [{ id: 'ok', reason: 'crate', amounts: { stone: 5 } }]);
  assert.deepEqual(normalizePendingClaims(undefined), []);
  assert.deepEqual(normalizePendingClaims({}), []);
});

test('selectClaimsToSend: höchstens 50, älteste zuerst, Warteschlange unverändert', () => {
  let q: ReturnType<typeof addClaim> = [];
  for (let i = 0; i < 70; i++) q = addClaim(q, { id: `c${i}`, reason: 'other', amounts: { meat: 1 } });
  const batch = selectClaimsToSend(q);
  assert.equal(batch.length, MAX_CLAIMS_PER_REQUEST);
  assert.equal(batch[0].id, 'c0');
  assert.equal(q.length, 70);
});

test('removeAcknowledged: nur bestätigte Kennungen werden entfernt', () => {
  let q: ReturnType<typeof addClaim> = [];
  q = addClaim(q, { id: 'a', reason: 'crate', amounts: { wood: 1 } });
  q = addClaim(q, { id: 'b', reason: 'crate', amounts: { wood: 1 } });
  assert.deepEqual(
    removeAcknowledged(q, ['a', 42, 'unbekannt']).map((c) => c.id),
    ['b']
  );
  assert.equal(removeAcknowledged(q, []).length, 2);
  assert.equal(removeAcknowledged(q, 'a').length, 2);
});

test('applyCorrections: addiert nur die Differenz zum aktuellen Bestand', () => {
  // Der Bestand ist seit dem Senden von 100 auf 130 gewachsen; Korrektur -9999 würde ins Minus laufen.
  const res = { meat: 130, wood: 200, stone: 100, fur: 10 };
  const changed = applyCorrections(res, { meat: -20, wood: 0, stone: -9999, fur: 12 });
  assert.deepEqual(changed, { meat: 110, stone: 0, fur: 22 });
});

test('applyCorrections: Rauschen unter der Schwelle und ungültige Werte werden ignoriert', () => {
  const res = { meat: 100, wood: 100, stone: 100, fur: 100 };
  assert.deepEqual(applyCorrections(res, { meat: -0.007, wood: MIN_CORRECTION - 0.01, stone: NaN, fur: 'x' }), {});
  assert.deepEqual(applyCorrections(res, null), {});
  assert.deepEqual(applyCorrections(res, { meat: -MIN_CORRECTION }), { meat: 99.5 });
});

test('applyCorrections: fehlender Bestand zählt als 0 und wird nie negativ', () => {
  assert.deepEqual(applyCorrections({}, { wood: 5, stone: -5 }), { wood: 5, stone: 0 });
});
