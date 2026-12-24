import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canProposeTrade, MARCH_MAX_SPAN_MS, MAX_MARCHES_PER_PLAYER, canAddMarch, clampMarchTimes, createHitLimiter, createTtlMemo, limitSharedReport } from '../src/server/abuseLimits.ts';

const NOW = 1_800_000_000_000;

test('Marsch-Zeiten: Ende im Jahr 3000 wird auf höchstens 24 Stunden begrenzt', () => {
  const r = clampMarchTimes(NOW, Date.UTC(3000, 0, 1), NOW);
  assert.equal(r.endsAt, NOW + MARCH_MAX_SPAN_MS);
});

test('Marsch-Zeiten: normale Märsche bleiben unverändert', () => {
  const r = clampMarchTimes(NOW, NOW + 90_000, NOW);
  assert.deepEqual(r, { startedAt: NOW, endsAt: NOW + 90_000 });
});

test('Marsch-Zeiten: Start nie nach dem Ende, ungültige Zahlen fallen auf Standardwerte', () => {
  const r = clampMarchTimes(NOW + 1e12, NOW, NOW);
  assert.ok(r.endsAt >= r.startedAt);
  const bad = clampMarchTimes(NaN, NaN, NOW);
  assert.equal(bad.startedAt, NOW);
  assert.equal(bad.endsAt, NOW + 15000);
  assert.ok(clampMarchTimes(0, 1, NOW).startedAt >= NOW - MARCH_MAX_SPAN_MS);
});

test('Märsche je Spieler: höchstens 20 gleichzeitig, abgeschlossene zählen nicht, andere Spieler stören nicht', () => {
  const mine = Array.from({ length: MAX_MARCHES_PER_PLAYER - 1 }, () => ({ uid: 'u1', status: 'active' }));
  const others = Array.from({ length: 100 }, () => ({ uid: 'u2', status: 'active' }));
  assert.equal(canAddMarch([...mine, ...others], 'u1'), true);
  assert.equal(canAddMarch([...mine, { uid: 'u1', status: 'active' }, ...others], 'u1'), false);
  assert.equal(canAddMarch([...mine, { uid: 'u1', status: 'completed' }], 'u1'), true);
});

test('Geteilter Bericht: normale Berichte bleiben, riesige oder falsche Typen fallen weg', () => {
  const ok = { reportId: 'r1', title: 'Kampf', body: 'x'.repeat(2000) };
  assert.equal(limitSharedReport(ok), ok);
  assert.equal(limitSharedReport({ body: 'x'.repeat(600_000) }), undefined);
  assert.equal(limitSharedReport([1, 2]), undefined);
  assert.equal(limitSharedReport('text'), undefined);
  assert.equal(limitSharedReport(null), undefined);
});

test('Zähler im Zeitfenster: ab dem Limit gesperrt, nach Ablauf wieder frei, Schlüssel getrennt', () => {
  let t = NOW;
  const hit = createHitLimiter(60_000, 3, () => t);
  assert.deepEqual([hit('a'), hit('a'), hit('a'), hit('a')], [true, true, true, false]);
  assert.equal(hit('b'), true, 'andere Adresse unabhängig');
  t += 61_000;
  assert.equal(hit('a'), true, 'nach dem Fenster wieder erlaubt');
});

test('Zwischenspeicher: rechnet höchstens einmal je Zeitfenster', () => {
  let t = NOW;
  let calls = 0;
  const memo = createTtlMemo(2000, () => t);
  assert.equal(memo(() => ++calls), 1);
  t += 1500;
  assert.equal(memo(() => ++calls), 1, 'noch gültig');
  t += 600;
  assert.equal(memo(() => ++calls), 2, 'abgelaufen, neu gerechnet');
  assert.equal(calls, 2);
});

test('Handelsangebote: je Absender und je Empfänger begrenzt, nur offene zählen', () => {
  const open = (f: string, t: string) => ({ fromUid: f, toUid: t, status: 'pending' });
  const mine = Array.from({ length: 10 }, (_, i) => open('a', 'x' + i));
  assert.equal(canProposeTrade(mine, 'a', 'neu'), false);
  assert.equal(canProposeTrade(mine, 'b', 'neu'), true);
  const closed = mine.map((m) => ({ ...m, status: 'completed' }));
  assert.equal(canProposeTrade(closed, 'a', 'neu'), true);
  const toVictim = Array.from({ length: 20 }, (_, i) => open('s' + i, 'opfer'));
  assert.equal(canProposeTrade(toVictim, 'neuer', 'opfer'), false);
  assert.equal(canProposeTrade(toVictim, 'neuer', 'anderer'), true);
});

test('Handelsangebote: über einen Tag alte, unbeantwortete zählen nicht mehr', () => {
  const old = Array.from({ length: 10 }, (_, i) => ({ fromUid: 'a', toUid: 'x' + i, status: 'pending', createdAt: NOW - 25 * 3_600_000 }));
  assert.equal(canProposeTrade(old, 'a', 'neu', NOW), true);
});
