/** Dino-Höhlen unter der Woche: Wer darf hinein, wie weit ist er, und was bringt sein Trupp heim? */
import test from 'node:test';
import assert from 'node:assert/strict';
import { caveAccess, openCaves } from '../src/server/economyCaves.ts';
import { renameCavePlayer, settleCaves } from '../src/server/caves.ts';
import { sanitizeLedger } from '../src/server/economyAuthority.ts';
import { sanitizeWorld } from '../src/server/economyHunt.ts';
import { END, MIN, START, assertTranslated, caveFight, ledger } from './fixtures/caveFight.ts';

const WEEK = 7 * 24 * 60 * MIN;
const NOON = END + 60 * MIN;

/** Der Kampf ist vorbei: Allianz A (a1, a2, a3) gehört die Westhöhle, die anderen drei blieben bei den Wächtern. */
function afterFight() {
  const f = caveFight();
  f.hold('cave_west', { a1: 300 });
  f.tick(END);
  const code = (uid: string, caveId: unknown = 'cave_west') => {
    const r = caveAccess(f.cc, uid, caveId);
    if (r.ok) return 'ok';
    assertTranslated(r.error);
    return r.code;
  };
  return { ...f, code };
}

test('Zugang: Mitglieder der Besitzer-Allianz, nur in ihre Höhle, bis zum nächsten Kampf', () => {
  const { cc, code } = afterFight();
  assert.deepEqual(caveAccess(cc, 'a1', 'cave_west'), { ok: true, caveId: 'cave_west', fight: START, easy: false });
  assert.equal(code('a2'), 'ok', 'auch wer nicht mitgekämpft hat');
  assert.equal(code('b1'), 'not_owner');
  assert.equal(code('solo'), 'not_owner', 'ohne Allianz');
  assert.equal(code('a1', 'cave_east'), 'cave_closed', 'Höhle ohne Besitzer');
  for (const id of ['volcano', 'toString', '', null, 7]) assert.equal(code('a1', id), 'no_cave', String(id));
  assert.deepEqual(['a1', 'b1', 'solo'].map((uid) => openCaves(cc, uid)), [['cave_west'], [], []]);
});

test('Zugang: Wer erst nach dem Kampf beitritt, wartet; wer geht, verliert ihn sofort', () => {
  const { team, code } = afterFight();
  team.set('solo', 'A');
  assert.equal(code('solo'), 'joined_late');
  team.delete('a2');
  assert.equal(code('a2'), 'not_owner');
  team.set('a2', 'B');
  assert.equal(code('a2'), 'not_owner');
  team.set('a2', 'A');
  assert.equal(code('a2'), 'ok', 'zurück in der Allianz: Er war beim Kampfende dabei');
  for (const uid of ['a1', 'a2', 'a3']) team.delete(uid);
  assert.equal(code('a1'), 'not_owner', 'Allianz aufgelöst: Die Höhle bleibt zu');
});

test('Zugang: zu während des Kampfs, im Nebel und abgeschaltet; danach gilt der neue Besitzer', () => {
  const { cc, caves, state, code, hold } = afterFight();
  state.open = false;
  assert.equal(code('a1'), 'locked');
  Object.assign(state, { open: true, on: false });
  assert.equal(code('a1'), 'cave_closed');
  state.on = true;
  const next = { startsAt: START + WEEK, endsAt: END + WEEK };
  const settle = (nowMs: number) => settleCaves(caves, next, nowMs, 500, (id) => ({ tag: id, name: id, members: [{ uid: 'b1' }] }));
  settle(next.startsAt);
  assert.equal(code('a1'), 'cave_closed', 'Der nächste Kampf hat begonnen');
  hold('cave_west', { b1: 300 }, next.startsAt + MIN);
  settle(next.endsAt);
  assert.equal(code('a1'), 'not_owner');
  assert.deepEqual(caveAccess(cc, 'b1', 'cave_west'), { ok: true, caveId: 'cave_west', fight: START + WEEK, easy: false });
  assert.equal(code('b2'), 'joined_late', 'stand am Kampfende nicht in der Allianz');
});

test('Zugang: Ein Gast, der sein Konto sichert, behält ihn', () => {
  const { caves, team, code } = afterFight();
  renameCavePlayer(caves, 'a2', 'konto');
  team.set('konto', 'A');
  assert.equal(code('konto'), 'ok');
});

test('Zugang nennt den leichten Testmodus', () => {
  const { cc } = afterFight();
  assert.deepEqual(caveAccess({ ...cc, easy: true }, 'a1', 'cave_west'), { ok: true, caveId: 'cave_west', fight: START, easy: true });
});

const squad = { slinger: 200, clubman: 0, dinorider: 0 };
const delve = (over: Record<string, unknown> = {}) => ({
  id: 'd1', caveId: 'cave_west', fight: START, from: 3, to: 5, reached: 4, victory: false,
  heroIds: ['rexar'], troops: squad, wounded: { slinger: 50, clubman: 0, dinorider: 0 },
  startedAt: NOON, arriveAt: NOON + MIN, leavesAt: NOON + 3 * MIN, returnAt: NOON + 4 * MIN, ...over,
});

test('Speichern und Laden: laufender Zug und Kammerstand bleiben, alte Bücher haben beides nicht', () => {
  const book = ledger(1000);
  assert.ok(!('delves' in book.world) && !('chambers' in book.world));
  const progress = { cave_west: { fight: START, cleared: 2 }, cave_east: { fight: START - WEEK, cleared: 10 } };
  Object.assign(book.world, { delves: [delve()], chambers: progress });
  const loaded: any = sanitizeLedger(JSON.parse(JSON.stringify(book)));
  assert.deepEqual(loaded.world.delves, [delve()]);
  assert.deepEqual(loaded.world.chambers, progress);
});

test('Laden: Kaputte Angaben fallen weg oder werden begrenzt, der Rest bleibt', () => {
  const clean = (delves: unknown, chambers: unknown): any => sanitizeWorld({ delves, chambers }, NOON);
  assert.deepEqual(clean([null, 5, {}, delve({ id: 7 }), delve({ caveId: 'volcano' }), delve({ caveId: 'toString' })], []).delves, undefined);
  assert.equal(clean('nichts', 'nichts').chambers, undefined);
  const odd = clean([delve({ from: -3, to: 99, reached: 'x', victory: 'ja', heroIds: [1, 'rexar', 'a', 'b', 'c'], troops: { slinger: -5, clubman: 2.9 }, wounded: null, returnAt: 'x' })], {
    cave_west: { fight: START, cleared: 99 }, cave_east: { fight: 'x', cleared: 3 }, cave_north: { fight: START, cleared: -1 }, cave_south: null, volcano: { fight: START, cleared: 3 },
  });
  assert.deepEqual(odd.chambers, { cave_west: { fight: START, cleared: 10 } });
  const [job] = odd.delves;
  assert.deepEqual([job.from, job.to, job.reached, job.victory, job.heroIds.length, job.returnAt], [1, 10, 1, false, 3, 0]);
  assert.deepEqual([job.troops, job.wounded], [{ slinger: 0, clubman: 2, dinorider: 0 }, { slinger: 0, clubman: 0, dinorider: 0 }]);
  assert.equal(clean(Array.from({ length: 9 }, (_, i) => delve({ id: `d${i}` })), {}).delves.length, 4, 'höchstens ein Zug je Höhle');
});
