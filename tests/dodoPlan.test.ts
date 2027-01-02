import test from 'node:test';
import assert from 'node:assert/strict';
import { DODO_CONFIG, startDodo } from '../src/shared/dodoEvent.ts';
import { DODO_PLAN, checkDodoPlan, checkNestDismantle, cleanDodoPlan, dodoPlanAction, earliestDodoStart, nestDismantleRefund, planAfterStart } from '../src/shared/dodoPlan.ts';
import { DODO_NEST_BUILD_COST } from '../src/shared/dodoNest.ts';

const H = 3_600_000;
const MIN = 60_000;
const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const nest = { level: 1 };
const code = (r: { ok: boolean; code?: string }) => (r.ok ? 'ok' : r.code);
const plan = (startAt: number, repeat = false) => ({ startAt, repeat });

test('Planen: nur R4/R5, Nest nötig, volle Minute, Zukunft, höchstens eine Woche voraus', () => {
  const a = { nest, dodo: null };
  assert.equal(code(checkDodoPlan(a, 3, T0 + H, T0)), 'no_rank');
  assert.equal(code(checkDodoPlan({ nest: null, dodo: null }, 5, T0 + H, T0)), 'no_nest');
  assert.equal(code(checkDodoPlan(a, 4, T0 + H, T0)), 'ok');
  for (const bad of [NaN, 'x', null, T0 + H + 1, undefined]) assert.equal(code(checkDodoPlan(a, 5, bad, T0)), 'bad_time');
  assert.equal(code(checkDodoPlan(a, 5, T0, T0)), 'too_early');
  assert.equal(code(checkDodoPlan(a, 5, T0 + DODO_PLAN.maxAheadMs, T0)), 'ok');
  assert.equal(code(checkDodoPlan(a, 5, T0 + DODO_PLAN.maxAheadMs + MIN, T0)), 'too_late');
});

test('Voranmeldung: während Jagd und Wartezeit erlaubt, aber nicht vor deren Ende', () => {
  const dodo = startDodo({ nest }, T0);
  const free = dodo.endsAt + DODO_CONFIG.cooldownMs;
  const a = { nest, dodo };
  assert.equal(earliestDodoStart(a, T0 + MIN), free);
  assert.equal(code(checkDodoPlan(a, 5, free, T0 + MIN)), 'ok');
  assert.equal(code(checkDodoPlan(a, 5, free - MIN, T0 + 2 * H)), 'too_early');
});

test('Fälliger Termin startet, ein verpasster fällt aus', () => {
  const a = { nest, dodo: null, dodoPlan: plan(T0) };
  assert.equal(dodoPlanAction({ nest, dodo: null }, T0), 'wait');
  assert.equal(dodoPlanAction(a, T0 - 1), 'wait');
  assert.equal(dodoPlanAction(a, T0), 'start');
  assert.equal(dodoPlanAction(a, T0 + DODO_PLAN.lateMs), 'start');
  assert.equal(dodoPlanAction(a, T0 + DODO_PLAN.lateMs + 1), 'skip');
  assert.equal(dodoPlanAction({ ...a, nest: null }, T0), 'skip');
  assert.equal(dodoPlanAction({ ...a, dodo: startDodo({ nest }, T0 - H) }, T0), 'skip');
});

test('Wiederholen: gleiche Uhrzeit zwei Tage später, auch wenn der Server verspätet gestartet hat', () => {
  assert.equal(planAfterStart(plan(T0), { nest, dodo: startDodo({ nest }, T0) }, T0), null);
  const late = T0 + DODO_PLAN.lateMs;
  const a = { nest, dodo: startDodo({ nest }, late) };
  const next = planAfterStart(plan(T0, true), a, late)!;
  assert.deepEqual(next, plan(T0 + 48 * H, true));
  assert.ok(next.startAt >= earliestDodoStart(a, late));
});

test('Wiederholen: ein Sofortstart schiebt den Termin auf den nächsten freien Platz', () => {
  const now = T0 - 5 * H;
  const next = planAfterStart(plan(T0, true), { nest, dodo: startDodo({ nest }, now) }, now)!;
  assert.equal(next.startAt, T0 + 48 * H);
  const long = planAfterStart(plan(T0, true), { nest, dodo: null }, T0 + 100 * H)!;
  assert.equal(long.startAt, T0 + 144 * H);
});

test('Gespeicherter Termin wird gesäubert', () => {
  assert.equal(cleanDodoPlan(null), null);
  assert.equal(cleanDodoPlan({ startAt: 'morgen' }), null);
  assert.equal(cleanDodoPlan({ startAt: 0 }), null);
  assert.deepEqual(cleanDodoPlan({ startAt: T0, repeat: 'ja', x: 1 }), plan(T0));
});

test('Abbauen: nur R5, nicht während der Jagd oder vor der Abrechnung, halbe Baukosten zurück', () => {
  const dodo = startDodo({ nest }, T0);
  assert.equal(code(checkNestDismantle({ nest, dodo: null }, 4, T0)), 'no_rank');
  assert.equal(code(checkNestDismantle({ nest: null, dodo: null }, 5, T0)), 'no_nest');
  assert.equal(code(checkNestDismantle({ nest, dodo }, 5, T0 + MIN)), 'hunt_running');
  assert.equal(code(checkNestDismantle({ nest, dodo }, 5, dodo.endsAt + 1)), 'hunt_running');
  assert.equal(code(checkNestDismantle({ nest, dodo: { ...dodo, settled: true } }, 5, dodo.endsAt + 1)), 'ok');
  assert.equal(nestDismantleRefund().wood, DODO_NEST_BUILD_COST.wood / 2);
});
