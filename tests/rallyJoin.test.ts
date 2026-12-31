import test from 'node:test';
import assert from 'node:assert/strict';
import { canKickFromRally, isLateJoiner, kickFromRally, onTimeParticipants, participantReturnAt, rallyMarches, rallyMembers, settledAtBattle } from '../src/shared/rallyJoin.ts';
import { canPlayerClaimRally, evaluateRallyCombat, WORLD_RALLY_TARGETS } from '../src/shared/rallyEngine.ts';
import { cancelLoneRallies, ensureBosses, resolveBossRallies, sanitizeBossWorld } from '../src/server/bossWorld.ts';
import { bossTarget } from '../src/shared/bossRules.ts';
import type { RallyDTO } from '../src/shared/rallyEngine.ts';

const T0 = 1_800_000_000_000;
const troops = { slinger: 100, rider: 0, clubber: 0 };
const leader = { playerId: 'chef', name: 'Chef', troops, totalTroops: 100, power: 5000, joinedAt: T0, claimed: false, reserved: true };
const joiner = (id: string, travelMs: number) => ({ ...leader, playerId: id, name: id, joinedAt: T0 + 10_000, travelMs, from: { tileX: 100, tileY: 200 } });
/** Sammelzeit 60 s, Marsch zum Boss 60 s, Rückweg 60 s. */
const rally = (...participants: any[]): RallyDTO =>
  ({
    rallyId: 'r', status: 'gathering', createdAt: T0, gatherEndsAt: T0 + 60_000, marchDurationMs: 60_000, returnDurationMs: 60_000,
    target: { ...WORLD_RALLY_TARGETS[0] }, gatherTile: { tileX: 400, tileY: 500 }, participants: [leader, ...participants], battleResult: null,
  }) as any;

test('Pünktlich ist, wer vor Ablauf der Sammelzeit beim Starter ankommt', () => {
  const r = rally(joiner('nah', 50_000), joiner('fern', 50_001));
  assert.deepEqual(r.participants.map((p) => isLateJoiner(r, p)), [false, false, true]);
  assert.deepEqual(onTimeParticipants(r).map((p) => p.playerId), ['chef', 'nah']);
});

test('Zu spät: läuft weiter bis zum Starter und zurück, auch ohne Kampfergebnis abholbar', () => {
  const r = rally(joiner('fern', 100_000));
  const late = r.participants[1];
  assert.equal(participantReturnAt(r, late), T0 + 210_000);
  assert.equal(canPlayerClaimRally(r, 'fern', T0 + 209_999), false);
  assert.equal(canPlayerClaimRally(r, 'fern', T0 + 210_000), true);
  assert.equal(canPlayerClaimRally({ ...r, participants: [leader, { ...late, claimed: true }] }, 'fern', T0 + 210_000), false);
});

test('Pünktliche Mitstreiter laufen nach dem Kampf noch vom Starter nach Hause', () => {
  const r = rally(joiner('nah', 30_000));
  assert.equal(participantReturnAt(r, r.participants[1]), null); // noch kein Ergebnis
  const { battleResult } = evaluateRallyCombat(r, T0 + 120_000);
  const done = { ...r, status: 'resolved', battleResult } as RallyDTO;
  assert.equal(participantReturnAt(done, done.participants[0]), T0 + 180_000);
  assert.equal(participantReturnAt(done, done.participants[1]), T0 + 210_000);
  assert.equal(canPlayerClaimRally(done, 'chef', T0 + 180_000), true);
  assert.equal(canPlayerClaimRally(done, 'nah', T0 + 209_999), false);
  assert.equal(canPlayerClaimRally(done, 'nah', T0 + 210_000), true);
});

test('Vulkan, Nest und Höhle: Nach dem Kampf sind alle in der Besatzung oder zu Hause, nur Zuspätkommende laufen noch', () => {
  const r = rally(joiner('nah', 30_000), joiner('fern', 100_000));
  const { battleResult } = evaluateRallyCombat(r, T0 + 120_000);
  const done = { ...r, status: 'resolved', volcanoBooked: true, battleResult: { ...battleResult, returnEndsAt: T0 + 120_000 } } as RallyDTO;
  const [chef, nah, fern] = done.participants;
  assert.deepEqual([chef, nah, fern].map((p) => settledAtBattle(done, p)), [true, true, false]);
  assert.equal(participantReturnAt(done, nah), T0 + 120_000);
  assert.equal(canPlayerClaimRally(done, 'nah', T0 + 120_000), true);
  assert.equal(participantReturnAt(done, fern), T0 + 210_000);
  assert.deepEqual(rallyMarches([done], T0 + 121_000).map((m) => m.uid), ['fern']);
  assert.equal(settledAtBattle(r, r.participants[1]), false, 'vor dem Kampf ist er unterwegs');
});

test('Zu späte zählen weder beim Kampf noch bei der Beute noch gegen die Stornierung', () => {
  const world = sanitizeBossWorld(undefined, T0 - 14 * 86_400_000);
  ensureBosses(world, T0, false, [], Math.random);
  const boss = Object.values(world.bosses)[0];
  const at = (r: RallyDTO) => ({ ...r, target: bossTarget(boss)!, bossSpawn: boss.spawnVersion }) as RallyDTO;

  const lone = at(rally(joiner('fern', 100_000)));
  assert.equal(cancelLoneRallies([lone], T0 + 60_000).length, 1);
  assert.deepEqual(Object.keys(cancelLoneRallies([lone], T0 + 60_000)[0].battleResult!.participantOutcomes), ['chef']);

  const mixed = at(rally(joiner('nah', 30_000), joiner('fern', 100_000)));
  assert.equal(cancelLoneRallies([mixed], T0 + 60_000).length, 0);
  const [done] = resolveBossRallies(world, [mixed], T0 + 120_000, evaluateRallyCombat);
  assert.deepEqual(Object.keys(done.battleResult!.participantOutcomes).sort(), ['chef', 'nah']);
  assert.equal(done.battleResult!.totalRallyPower, 10_000);
  assert.equal(done.participants.length, 3); // der Verspätete bleibt gelistet, seine Truppen sind noch unterwegs
});

test('Karte: Hinweg zum Starter, Zu-spät-Rückweg, Heimweg nach dem Kampf', () => {
  const names = new Map([['nah', 'Nahstamm']]);
  const r = rally(joiner('nah', 30_000), joiner('fern', 100_000));
  const at = (now: number, x: RallyDTO = r) => rallyMarches([x], now, names);
  const out = at(T0 + 20_000);
  assert.deepEqual(out.map((m) => [m.uid, m.kind, m.startedAt, m.endsAt]), [
    ['nah', 'rally', T0 + 10_000, T0 + 40_000],
    ['fern', 'rally', T0 + 10_000, T0 + 110_000],
  ]);
  // Mitte des Dorfs (6 × 6) in Prozent der Karte
  assert.equal(out[0].fromX.toFixed(3), (((100 + 3) / 1200) * 100).toFixed(3));
  assert.equal(out[0].toY.toFixed(3), (((500 + 3) / 1200) * 100).toFixed(3));
  assert.equal(out[0].tribeName, 'Nahstamm');
  const back = at(T0 + 150_000);
  assert.deepEqual(back.map((m) => [m.uid, m.startedAt, m.endsAt]), [['fern', T0 + 110_000, T0 + 210_000]]);
  assert.equal(back[0].fromY.toFixed(3), out[1].toY.toFixed(3));
  const done = { ...r, status: 'resolved', battleResult: { returnEndsAt: T0 + 250_000, participantOutcomes: {} } } as any;
  assert.deepEqual(at(T0 + 260_000, done).map((m) => [m.uid, m.startedAt, m.endsAt]), [['nah', T0 + 250_000, T0 + 280_000]]);
  assert.deepEqual(at(T0 + 400_000, done), []);
});

test('Entfernen dürfen Starter, R4 und R5, nur solange die Rallye sammelt, und nie den Starter', () => {
  const r = { ...rally(joiner('lea', 30_000), joiner('tom', 30_000)), leaderId: 'chef' } as RallyDTO;
  const may = (actor: string, rank: number, target: string, now = T0 + 20_000, on = r) => canKickFromRally(on, actor, rank, target, now);
  assert.deepEqual([may('chef', 1, 'lea'), may('vize', 4, 'lea'), may('boss', 5, 'lea'), may('tom', 4, 'lea')], [true, true, true, true]);
  assert.deepEqual([may('tom', 3, 'lea'), may('boss', 5, 'chef'), may('chef', 5, 'chef'), may('tom', 4, 'tom'), may('chef', 5, 'fremd')], [false, false, false, false, false]);
  assert.equal(may('chef', 5, 'lea', T0 + 60_000), false);
  assert.equal(may('chef', 5, 'lea', T0 + 20_000, { ...r, status: 'marching' }), false);
  assert.equal(may('chef', 5, 'lea', T0 + 20_000, kickFromRally(r, 'lea', T0 + 15_000)), false, 'schon entfernt');
});

test('Entfernt: Der Platz ist frei, der Trupp kämpft nicht mit und dreht dort um, wo er ist', () => {
  const r = { ...rally(joiner('lea', 40_000)), leaderId: 'chef', currentTroopCount: 200 } as RallyDTO;
  const out = kickFromRally(r, 'lea', T0 + 20_000); // 10 von 40 Sekunden gelaufen
  assert.equal(out.currentTroopCount, 100);
  assert.deepEqual([rallyMembers(out).length, onTimeParticipants(out).length], [1, 1]);
  assert.equal(participantReturnAt(out, out.participants[1]), T0 + 30_000);
  assert.equal(canPlayerClaimRally(out, 'lea', T0 + 29_999), false);
  assert.equal(canPlayerClaimRally(out, 'lea', T0 + 30_000), true);
  const [before] = rallyMarches([r], T0 + 20_000);
  const marches = rallyMarches([out], T0 + 25_000);
  assert.equal(marches.length, 1);
  assert.match(marches[0].marchId, /_back$/);
  assert.ok(Math.abs(marches[0].fromX - (before.fromX + (before.toX - before.fromX) / 4)) < 1e-9);
  assert.equal(marches[0].toX, before.fromX);
  // Wer schon da war, hat den ganzen Heimweg vor sich
  assert.equal(participantReturnAt(r, kickFromRally(r, 'lea', T0 + 55_000).participants[1]), T0 + 95_000);
  assert.equal(kickFromRally(out, 'lea', T0 + 22_000), out);
});
