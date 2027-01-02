import test from 'node:test';
import assert from 'node:assert/strict';
import { dodoNestActionHtml, nestClock, nestCountdown } from '../src/game/dodoNestView.ts';
import { DODO_CONFIG, startDodo } from '../src/shared/dodoEvent.ts';

const T0 = 1_800_000_000_000;
const clock = (ms: number) => `${Math.ceil(ms / 1000)}s`;
const nest = { level: 1 };
const hunt = { level: 1, lastStartAt: T0, endsAt: T0 + DODO_CONFIG.durationMs, damage: {}, rallies: {} };

test('Bereites Nest: Anführer und Vize sehen den Startknopf, andere den Grund', () => {
  for (const rank of [4, 5] as const) assert.match(dodoNestActionHtml({ nest, dodo: null }, rank, T0, clock), /data-dodo-start="1"/);
  const member = dodoNestActionHtml({ nest, dodo: null }, 3, T0, clock);
  assert.doesNotMatch(member, /data-dodo-start/);
  assert.match(member, /Nur Anführer \(R5\) und Vize-Anführer \(R4\) können die Dodo-Jagd starten\./);
});

test('Laufende Jagd und Wartezeit zeigen die Restzeit statt des Knopfs', () => {
  const live = dodoNestActionHtml({ nest, dodo: hunt }, 5, T0 + 60_000, clock);
  assert.match(live, /Dodo-Jagd läuft/);
  assert.match(live, /1740s/);
  const wait = dodoNestActionHtml({ nest, dodo: hunt }, 5, hunt.endsAt + 1_000, clock);
  assert.match(wait, /Wartezeit noch/);
  assert.match(wait, new RegExp(`${DODO_CONFIG.cooldownMs / 1000 - 1}s`));
  assert.doesNotMatch(live + wait, /data-dodo-start/);
});

test('Nach der Wartezeit ist der Knopf wieder da', () => {
  assert.match(dodoNestActionHtml({ nest, dodo: hunt }, 5, hunt.endsAt + DODO_CONFIG.cooldownMs, clock), /data-dodo-start="1"/);
});

test('Uhr am Nest: Jagd vor Termin vor Wartezeit, sonst nichts', () => {
  const T = 1_800_000_000_000;
  const nest = { level: 1 };
  const dodo = startDodo({ nest }, T);
  const dodoPlan = { startAt: dodo.endsAt + 50 * 3_600_000, repeat: false };
  assert.equal(nestCountdown({ nest }, T), null);
  assert.equal(nestCountdown({ nest: null, dodoPlan }, T), null);
  assert.equal(nestCountdown({ nest, dodo, dodoPlan }, T)?.label, 'Läuft noch');
  assert.deepEqual(nestCountdown({ nest, dodo, dodoPlan }, dodo.endsAt), { label: 'Startet in', ms: 50 * 3_600_000 });
  assert.equal(nestCountdown({ nest, dodo }, dodo.endsAt)?.label, 'Wartezeit noch');
  assert.equal(nestClock(116_800_000), '1d 08:26:40');
  assert.equal(nestClock(86_400_000), '1d 00:00:00');
  assert.equal(nestClock(65_000), '01:05');
});
