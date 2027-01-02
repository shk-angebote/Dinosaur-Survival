import test from 'node:test';
import assert from 'node:assert/strict';
import { dodoNestActionHtml } from '../src/game/dodoNestView.ts';
import { DODO_CONFIG } from '../src/shared/dodoEvent.ts';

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
