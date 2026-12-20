import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DODO_CONFIG,
  canStartDodo,
  dodoActive,
  dodoJoinCheck,
  dodoMaxLevel,
  dodoPower,
  dodoTarget,
  injuriesOnly,
  recordDodoDamage,
  registerDodoRally,
  startDodo,
} from '../src/shared/dodoEvent.ts';

const H = 3_600_000;
const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const nest = (level = 1) => ({ tileX: 50, tileY: 60, level });

test('Konfiguration: 30 Minuten Dauer, 47 Stunden Pause, Dodo-Stufe höchstens Nest-Stufe mal 2', () => {
  assert.equal(DODO_CONFIG.durationMs, 30 * 60_000);
  assert.equal(DODO_CONFIG.cooldownMs, 47 * H);
  assert.equal(dodoMaxLevel(1), 2);
  assert.equal(dodoMaxLevel(5), 10);
  assert.ok(dodoPower(2) > dodoPower(1));
});

test('Start: nur R4/R5, Nest muss stehen, nicht doppelt, Pause nach dem Ende', () => {
  const a = { nest: nest(), dodo: null };
  assert.equal(canStartDodo(a, 3, T0).ok, false);
  assert.equal((canStartDodo(a, 3, T0) as any).code, 'no_rank');
  assert.equal((canStartDodo({ nest: null, dodo: null }, 5, T0) as any).code, 'no_nest');
  assert.equal(canStartDodo(a, 4, T0).ok, true);
  assert.equal(canStartDodo(a, 5, T0).ok, true);
  const s = startDodo(a, T0);
  assert.equal((canStartDodo({ nest: nest(), dodo: s }, 5, T0 + 60_000) as any).code, 'already_active');
  const end = s.endsAt;
  assert.equal((canStartDodo({ nest: nest(), dodo: s }, 5, end + 47 * H - 1) as any).code, 'cooldown');
  assert.equal(canStartDodo({ nest: nest(), dodo: s }, 5, end + 47 * H).ok, true);
});

test('startDodo: Fenster 30 Minuten, leere Schadensliste, Stufe auf Nest-Grenze begrenzt, neue Allianz beginnt bei 1', () => {
  const s = startDodo({ nest: nest(1), dodo: null }, T0);
  assert.equal(s.level, 1);
  assert.equal(s.lastStartAt, T0);
  assert.equal(s.endsAt, T0 + 30 * 60_000);
  assert.deepEqual(s.damage, {});
  assert.deepEqual(s.rallies, {});
  assert.ok(dodoActive(s, T0 + 29 * 60_000));
  assert.ok(!dodoActive(s, T0 + 30 * 60_000));
  assert.ok(!dodoActive(null, T0));
  // Stufe 9 gespeichert, Nest nur Stufe 1: begrenzt auf 2
  const capped = startDodo({ nest: nest(1), dodo: { ...s, level: 9, endsAt: 0 } }, T0 + 100 * H);
  assert.equal(capped.level, 2);
});

test('Rallye: nur im Fenster, eine eigene Rallye je Spieler, Mitmachen braucht freie Marschschlange', () => {
  const s = startDodo({ nest: nest(), dodo: null }, T0);
  const ok = { usedQueues: 0, maxQueues: 2 };
  assert.equal(dodoJoinCheck(s, 'u1', T0 + 1000, ok, true).ok, true);
  assert.equal((dodoJoinCheck(null, 'u1', T0, ok, true) as any).code, 'not_active');
  assert.equal((dodoJoinCheck(s, 'u1', s.endsAt, ok, true) as any).code, 'not_active');
  assert.equal((dodoJoinCheck(s, 'u1', T0, { usedQueues: 2, maxQueues: 2 }, true) as any).code, 'no_queue');
  const s2 = registerDodoRally(s, 'u1', 'r1');
  assert.equal(s2.rallies.u1, 'r1');
  assert.equal((dodoJoinCheck(s2, 'u1', T0, ok, true) as any).code, 'already_started');
  // Beitreten ist unabhängig von der eigenen Rallye
  assert.equal(dodoJoinCheck(s2, 'u1', T0, ok, false).ok, true);
  assert.equal(dodoJoinCheck(s2, 'u2', T0, ok, true).ok, true);
});

test('Schaden wird je Spieler summiert, nie negativ, Original bleibt unverändert', () => {
  const s = startDodo({ nest: nest(), dodo: null }, T0);
  const a = recordDodoDamage(s, 'u1', 1500);
  const b = recordDodoDamage(a, 'u1', 700.9);
  const c = recordDodoDamage(b, 'u2', -50);
  assert.equal(c.damage.u1, 2200);
  assert.equal(c.damage.u2 ?? 0, 0);
  assert.deepEqual(s.damage, {});
});

test('Ziel für die Rallye: Typ dodo, Stärke nach Stufe, Ort am Nest, keine Beute', () => {
  const t = dodoTarget('A1', 3, nest(2));
  assert.equal(t.type, 'dodo');
  assert.equal(t.targetId, 'dodo:A1');
  assert.equal(t.level, 3);
  assert.equal(t.power, dodoPower(3));
  assert.equal(t.rewardResources.meat + t.rewardResources.wood + t.rewardResources.stone + t.rewardResources.fur, 0);
  assert.equal(t.x, 50);
  assert.equal(t.y, 60);
});

test('Truppen werden nur verletzt: Tote werden zu Verwundeten, keine Beute', () => {
  const out = injuriesOnly({
    surviving: { slinger: 90, rider: 10, clubber: 0 },
    wounded: { slinger: 7, rider: 1, clubber: 0 },
    dead: { slinger: 3, rider: 0, clubber: 0 },
    loot: { meat: 5, wood: 5, stone: 5, fur: 5 },
  });
  assert.deepEqual(out.dead, { slinger: 0, rider: 0, clubber: 0 });
  assert.deepEqual(out.wounded, { slinger: 10, rider: 1, clubber: 0 });
  assert.deepEqual(out.surviving, { slinger: 90, rider: 10, clubber: 0 });
  assert.deepEqual(out.loot, { meat: 0, wood: 0, stone: 0, fur: 0 });
});

test('Gespeicherter Zustand wird gesäubert: Müll wird verworfen, Zahlen begrenzt', async () => {
  const { cleanDodoState } = await import('../src/shared/dodoEvent.ts');
  assert.equal(cleanDodoState(null), null);
  assert.equal(cleanDodoState('x'), null);
  assert.equal(cleanDodoState({ level: 3 }), null);
  const c = cleanDodoState({ level: -4, lastStartAt: 10, endsAt: 20.7, damage: { a: 5.9, b: -1, c: 'x' }, rallies: { a: 'r1', b: 7, '': 'r' } })!;
  assert.deepEqual(c, { level: 1, lastStartAt: 10, endsAt: 20, damage: { a: 5 }, rallies: { a: 'r1' } });
});
