/** Dino-Höhlen unter der Woche: Wer darf hinein, wie weit ist er, und was bringt sein Trupp heim? */
import test from 'node:test';
import assert from 'node:assert/strict';
import { caveAccess, collectDelve, openCaves, startDelve, type CaveAccess } from '../src/server/economyCaves.ts';
import { settleCaves } from '../src/server/caves.ts';
import { renameUid } from '../src/server/renameUid.ts';
import { sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import { sanitizeLedger } from '../src/server/economyAuthority.ts';
import { executeEconomyCommand, type CommandContext } from '../src/server/economyCommands.ts';
import { awayHeroes, awayTroops, marchCount, startGather, type Reservation } from '../src/server/economyGather.ts';
import { sanitizeWorld, startHunt } from '../src/server/economyHunt.ts';
import { startFireChunk } from '../src/server/fireRain.ts';
import { sanitizeNodeWorld } from '../src/server/nodeWorld.ts';
import { CAVE_SPOTS, cavePoint } from '../src/shared/caveSpots.ts';
import { chamberLoot, delveLoot } from '../src/shared/dinoCaves.ts';
import { villagePoint } from '../src/shared/marchRules.ts';
import { END, MIN, NOW, START, assertTranslated, caveFight, ledger } from './fixtures/caveFight.ts';

const WEEK = 7 * 24 * 60 * MIN;
const NOON = END + 60 * MIN;

/** Der Kampf ist vorbei: Allianz A (a1, a2, a3) gehören die Höhlen `won`, in den anderen blieben die Wächter. */
function afterFight(won = ['cave_west']) {
  const f = caveFight({ previous: ['A'] });
  won.forEach((id, i) => f.hold(id, { [`a${i + 1}`]: 300 }, NOW + 2 * i * MIN));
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
  renameUid(caves, 'a2', 'konto');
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

const SEC = 1000;
const men = (slinger: number) => ({ slinger, clubman: 0, dinorider: 0 });
const HOME = NOON + 100 * SEC; // plus eine Minute je Kammer

/**
 * Spieler a3 (1.000 Schleuderer, 100 Ausdauer) und seine Westhöhle im leichten Testmodus.
 * Kammer 1 bis 7 sind dort 900, 2.057, 3.431, 5.697, 11.748, 17.018 und 28.981 stark, ein Schleuderer (Rang 7) 63.
 */
function explorer(won?: string[]) {
  const f = afterFight(won);
  const book = f.ledgers.get('a3');
  book.troops.tiers.slinger = { 7: 1000 };
  const access = (caveId = 'cave_west') => caveAccess({ ...f.cc, easy: true }, 'a3', caveId);
  /** 300 Schleuderer, 50 Sekunden Weg; `luck` ist der Wurf je Kammer. */
  const send = (depth: unknown, over: Record<string, unknown> = {}, nowMs = NOON, luck = 0.99, door: CaveAccess = access(), reserved?: Reservation) =>
    startDelve(book, door, { marchId: 'd1', depth, heroIds: [], troops: men(300), travelSec: 50, ...over }, nowMs, () => luck, reserved);
  const sent = (...args: Parameters<typeof send>) => {
    const r = send(...args);
    assert.ok(r.ok, r.ok ? '' : r.code);
    return r.job;
  };
  const code = (r: ReturnType<typeof send> | ReturnType<typeof collectDelve>) => {
    if (r.ok) return 'ok';
    assertTranslated(r.error);
    return r.code;
  };
  const home = (nowMs: number, marchId = 'd1') => {
    const r = collectDelve(book, marchId, nowMs);
    assert.ok(r.ok, r.ok ? '' : r.code);
    return r;
  };
  const pending = () => (book.troops.pending ?? []).map((e: any) => [e.mode, e.troops.slinger]);
  return { ...f, book, access, send, sent, code, home, pending };
}

test('Losschicken: Ergebnis, Zeiten und Kosten stehen fest, gebucht wird noch nichts', () => {
  const { book, sent } = explorer();
  const job = sent(6);
  assert.deepEqual(job, {
    id: 'd1', caveId: 'cave_west', fight: START, from: 1, to: 6, reached: 6, victory: true, heroIds: [], troops: men(300), wounded: men(22),
    startedAt: NOON, arriveAt: NOON + 50 * SEC, leavesAt: NOON + 50 * SEC + 6 * MIN, returnAt: HOME + 6 * MIN,
  });
  assert.deepEqual(book.world.delves, [job]);
  assert.equal(book.world.stamina, 75);
  assert.deepEqual([book.inventory, book.world.chambers, book.troops.pending], [{}, undefined, undefined]);
});

test('Heimholen: Beute, Fortschritt und Verwundete genau einmal, der nächste Trupp beginnt dahinter', () => {
  const { book, sent, home, code, pending } = explorer();
  sent(6);
  assert.equal(code(collectDelve(book, 'd1', HOME + 6 * MIN - 1)), 'not_ready');
  assert.deepEqual(book.inventory, {});
  assert.deepEqual(home(HOME + 6 * MIN).items, delveLoot('cave_west', 1, 6));
  assert.deepEqual(book.inventory, { pvePaint: 25, pvpPaint: 17, goldenBones: 1 });
  assert.deepEqual(book.world.chambers, { cave_west: { fight: START, cleared: 6 } });
  assert.deepEqual(pending(), [['infirmary', 22]], 'alle ins Krankenzelt, niemand fällt');
  assert.deepEqual(book.world.delves, []);
  assert.equal(code(collectDelve(book, 'd1', HOME + 7 * MIN)), 'no_delve');
  assert.deepEqual([book.inventory.pvePaint, pending().length], [25, 1]);
  const next = sent(7, { marchId: 'd2' }, HOME + 7 * MIN, 0.2);
  assert.deepEqual([next.from, next.reached, next.victory, next.leavesAt - next.arriveAt], [7, 7, true, MIN]);
  home(next.returnAt, 'd2');
  assert.deepEqual([book.inventory.pvpPaint, book.world.chambers.cave_west.cleared], [25, 7]);
});

test('Heimholen ohne Rucksack im Buch: Der Trupp wartet, statt seine Beute zu verlieren', () => {
  const { book, sent, home, code } = explorer();
  const job = sent(1);
  delete book.inventory;
  assert.equal(code(collectDelve(book, 'd1', job.returnAt)), 'no_world');
  book.inventory = {};
  assert.deepEqual(home(job.returnAt).items, chamberLoot('cave_west', 1));
});

test('Scheitern: keine Beute und kein Fortschritt, früher Geräumtes bleibt, jeder vierte kommt verwundet heim', () => {
  const { book, sent, home, pending } = explorer();
  home(sent(2).returnAt);
  const job = sent(8, { marchId: 'd2' }, HOME + 2 * MIN, 0.7); // Kammer 7 steht 20 zu 80
  assert.deepEqual([job.from, job.to, job.reached, job.victory, job.wounded.slinger], [3, 8, 7, false, 75]);
  assert.equal(job.leavesAt - job.arriveAt, 5 * MIN, 'in der verlorenen Kammer kehrt er um');
  assert.deepEqual(home(job.returnAt, 'd2').items, {});
  assert.deepEqual(book.inventory, { pvePaint: 5, pvpPaint: 5 });
  assert.deepEqual(book.world.chambers, { cave_west: { fight: START, cleared: 2 } });
  assert.deepEqual(pending(), [['infirmary', 75]]);
  assert.equal(sent(3, { marchId: 'd3' }, job.returnAt).from, 3, 'gleich noch einmal ab derselben Kammer');
});

test('Scheitern: schon in der ersten Kammer, oder wenn es unterwegs mehr als jeden vierten getroffen hat', () => {
  const weak = explorer().sent(3, { troops: men(7) }, NOON, 0);
  assert.deepEqual([weak.reached, weak.victory, weak.wounded.slinger, weak.returnAt], [1, false, 1, HOME + MIN], 'nicht halb so stark: auch mit Glück keine Chance');
  const x = explorer();
  x.book.world.chambers = { cave_west: { fight: START, cleared: 4 } };
  const lucky = x.sent(7, { troops: men(187) }, NOON, 0);
  assert.deepEqual([lucky.reached, lucky.victory, lucky.wounded.slinger], [7, false, 56], '20 in Kammer 5, 36 in Kammer 6, mehr als ein Viertel von 187');
});

test('Wie bei der Jagd: Die Forschung senkt die Verwundeten, die passende Heldenrolle bringt 4 %', () => {
  const x = explorer();
  x.book.inputs.completedTechs = ['war_losses_1', 'war_losses_2', 'war_losses_3', 'war_losses_4', 'war_losses_5'];
  assert.equal(x.sent(7, {}, NOON, 0.7).wounded.slinger, 60, '20 % weniger als 75');
  // Ein Held (460) und 23 einfache Schleuderer (je 14) gegen 900: Tank 90 %, Fernkampf 87 % der Stärke
  const beginner = () => {
    const b = explorer();
    b.book.troops.tiers.slinger = { 1: 1000 };
    return b;
  };
  assert.equal(beginner().sent(1, { heroIds: ['rexar'], troops: men(23) }, NOON, 0.8).victory, true);
  assert.equal(beginner().sent(1, { heroIds: ['aurelia'], troops: men(23) }, NOON, 0.8).victory, false);
  // Kayas Jagdinstinkt zählt gegen Raptoren mehr als die Rolle
  assert.equal(beginner().sent(1, { heroIds: ['kaya'], troops: men(23) }, NOON, 0.8).victory, true);
});

test('Alle 10 Kammern geräumt: erst nach dem nächsten Kampf wieder', () => {
  const { book, sent, send, code } = explorer();
  book.world.chambers = { cave_west: { fight: START, cleared: 9 } };
  const last = sent(10, {}, NOON, 0);
  assert.deepEqual([last.from, last.to], [10, 10]);
  book.world.delves = [];
  book.world.chambers.cave_west.cleared = 10;
  assert.equal(code(send(10)), 'all_cleared');
});

test('Ablehnungen: jede mit eigenem Grund, und keine kostet etwas', () => {
  const refuse = (code: string, over: Record<string, unknown>, change: (x: ReturnType<typeof explorer>) => { depth?: unknown; door?: CaveAccess; reserved?: Reservation } | void = () => {}) => {
    const x = explorer();
    const more = change(x) ?? {};
    const before = structuredClone(x.book);
    assert.equal(x.code(x.send(more.depth ?? 1, over, NOON, 0, more.door ?? x.access(), more.reserved)), code, JSON.stringify(over));
    assert.deepEqual(x.book, before, `${code}: Buch unverändert`);
  };
  const reserved = (over: Partial<Reservation>) => ({ reserved: { heroIds: [], troops: men(0), ...over } });
  refuse('no_world', {}, (x) => void delete x.book.world);
  refuse('no_ledger_data', {}, (x) => void delete x.book.heroes);
  refuse('not_owner', {}, (x) => ({ door: caveAccess(x.cc, 'b1', 'cave_west') }));
  refuse('cave_closed', {}, (x) => ({ door: x.access('cave_east') }));
  refuse('no_cave', { marchId: '' });
  refuse('no_cave', { marchId: 7 });
  for (const depth of [0, -1, 1.5, 11, NaN, '3', null]) refuse('invalid_depth', {}, () => ({ depth: depth ?? {} }));
  refuse('invalid_depth', {}, (x) => (x.book.world.chambers = { cave_west: { fight: START, cleared: 3 } }, { depth: 3 }));
  refuse('stamina', {}, (x) => void (x.book.world.stamina = 24.9));
  refuse('busy', {}, () => reserved({ marches: 6 }));
  refuse('no_troops', { heroIds: ['rexar'], troops: men(0) });
  refuse('no_troops', { troops: 'viele' });
  refuse('invalid_troops', { troops: men(1001) });
  refuse('invalid_troops', {}, () => reserved({ troops: men(701) }));
  refuse('invalid_troops', {}, (x) => void (x.book.troops.pending = [{ id: 'p', mode: 'infirmary', troops: men(701) }]));
  refuse('march_size', { troops: men(1001) }, (x) => void (x.book.troops.tiers.slinger = { 1: 1500 }));
  refuse('invalid_heroes', { heroIds: ['rexar'] }, () => reserved({ heroIds: ['rexar'] }));
  refuse('invalid_heroes', { heroIds: ['rexar', 'rexar'] });
  refuse('invalid_heroes', { heroIds: ['rexar', 'valkor'] });
  refuse('invalid_heroes', { heroIds: ['zara'] });
  refuse('invalid_heroes', { heroIds: ['constructor'] });
});

test('Doppelt getippt: dieselbe Marsch-Kennung und ein zweiter Trupp in dieselbe Höhle gehen nicht', () => {
  const { book, sent, send, code } = explorer();
  const job = sent(1);
  assert.equal(code(send(1)), 'duplicate');
  assert.equal(code(send(1, { marchId: 'd2' })), 'cave_busy');
  assert.equal(code(send(1, { marchId: 'd2' }, job.returnAt + MIN)), 'cave_busy', 'erst heimholen');
  assert.equal(book.world.stamina, 75);
  const hunting = explorer();
  hunting.book.world.hunts = [{ id: 'd1', heroIds: [], troops: men(0) }];
  assert.equal(hunting.code(hunting.send(1)), 'duplicate');
  hunting.book.world = { ...hunting.book.world, hunts: [], gathers: [{ id: 'd1', heroIds: [], troops: men(0) }] };
  assert.equal(hunting.code(hunting.send(1)), 'duplicate');
});

test('Die Kennung eines Höhlenzugs ist auch für Jagd, Sammeln und Glutbrocken vergeben', () => {
  const { book, sent } = explorer();
  sent(1);
  const squad = { heroIds: [], troops: men(10), travelSec: 60 };
  const rain = { startsAt: NOON, endsAt: NOON + 60 * MIN, chunks: [{ id: 'fire_1', xPct: 10, yPct: 80 }] };
  const start = (marchId: string) => [
    startHunt(book, { marchId, dinoId: 'dino_1', speciesId: 'compsognathus', dinoLevel: 1, ...squad }, NOON, () => 0.5),
    startGather(book, sanitizeNodeWorld(undefined), 'a3', { marchId, nodeId: 'wood_south', ...squad }, NOON, () => 0.5),
    startFireChunk(book, rain, { marchId, nodeId: 'fire_1', ...squad }, NOON, () => 0.5),
  ].map((r) => (r.ok ? 'ok' : r.code));
  assert.deepEqual(start('d1'), ['duplicate', 'duplicate', 'duplicate']);
  assert.equal(marchCount(book), 1);
  assert.equal(start('neu')[0], 'ok');
});

test('Weg zur Höhle: dasselbe Ziel wie bei einem Angriff, also auch dieselbe Marschzeit', () => {
  const f = caveFight();
  for (const { id } of CAVE_SPOTS) assert.deepEqual(cavePoint(id), villagePoint(f.sent('a1', id, 100).targetTile), id);
  for (const id of ['volcano', 'toString', undefined, 7]) assert.equal(cavePoint(id), undefined);
});

test('Dieselbe Marsch-Kennung nach der Heimkehr: Auch die Verwundeten des zweiten Zugs zählen', () => {
  const { sent, home, pending } = explorer();
  home(sent(7, {}, NOON, 0.7).returnAt);
  const again = sent(7, {}, NOON + 20 * MIN, 0.7);
  home(again.returnAt);
  assert.deepEqual(pending(), [['infirmary', 75], ['infirmary', 75]]);
});

test('Unterwegs ist unterwegs: Helden, Soldaten und Marschplätze zählen in beide Richtungen', () => {
  const { book, sent, send, code } = explorer();
  const hunt = (over: Record<string, unknown> = {}) =>
    startHunt(book, { marchId: 'h1', dinoId: 'dino_1', speciesId: 'compsognathus', dinoLevel: 1, heroIds: [], troops: men(100), travelSec: 60, ...over }, NOON, () => 0.5);
  const refused = (r: ReturnType<typeof hunt>) => (r.ok ? 'ok' : r.code);
  sent(1, { heroIds: ['rexar'], troops: men(900) });
  assert.deepEqual([[...awayHeroes(book)], awayTroops(book), marchCount(book)], [['rexar'], men(900), 1]);
  assert.equal(refused(hunt({ heroIds: ['rexar'] })), 'invalid_heroes');
  assert.equal(refused(hunt({ troops: men(101) })), 'invalid_troops');
  assert.equal(refused(hunt({ heroIds: ['kaya'] })), 'ok');
  book.world.delves = [];
  assert.equal(code(send(1, { heroIds: ['kaya'], troops: men(1) })), 'invalid_heroes');
  assert.equal(code(send(1, { heroIds: ['rexar', 'aurelia'], troops: men(901) })), 'invalid_troops');
  assert.equal(code(send(1, { heroIds: ['rexar', 'aurelia'], troops: men(900) })), 'ok');
});

test('Zwei eigene Höhlen: in jeder ein Trupp, jede mit ihrem Stand', () => {
  const { book, access, sent, home } = explorer(['cave_west', 'cave_east']);
  const west = sent(2);
  const east = sent(1, { marchId: 'd2' }, NOON, 0.99, access('cave_east'));
  home(west.returnAt);
  home(east.returnAt, 'd2');
  assert.deepEqual(book.world.chambers, { cave_west: { fight: START, cleared: 2 }, cave_east: { fight: START, cleared: 1 } });
  assert.deepEqual(book.inventory, { ...delveLoot('cave_west', 1, 2), ...chamberLoot('cave_east', 1) });
});

test('Neuer Kampf, Austritt oder abgeschaltet: Wer noch drin ist, bringt seine Beute heim, die neue Woche beginnt bei 0', () => {
  const { book, caves, team, state, access, sent, send, home, code } = explorer();
  const before = START + WEEK - MIN;
  const job = sent(5, {}, before);
  team.delete('a3');
  state.on = false;
  const next = { startsAt: START + WEEK, endsAt: END + WEEK };
  const settle = (nowMs: number) => settleCaves(caves, next, nowMs, 500, () => undefined);
  settle(next.startsAt);
  assert.equal(code(send(1, { marchId: 'd2' }, job.returnAt)), 'cave_closed');
  assert.deepEqual(home(job.returnAt).items, delveLoot('cave_west', 1, 5));
  assert.equal(book.inventory.goldenBones, 1);
  // Seine Allianz gewinnt wieder
  Object.assign(state, { on: true });
  team.set('a3', 'A');
  settle(next.endsAt);
  caves.caves.cave_west.owner = { allianceId: 'A', ms: 1, members: ['a3'] };
  assert.deepEqual(access(), { ok: true, caveId: 'cave_west', fight: next.startsAt, easy: true });
  const fresh = sent(1, { marchId: 'd2' }, next.endsAt);
  assert.deepEqual([fresh.from, fresh.fight], [1, next.startsAt]);
  home(fresh.returnAt, 'd2');
  assert.deepEqual(book.world.chambers.cave_west, { fight: next.startsAt, cleared: 1 });
});

test('Befehl: Der Server entscheidet mit seinen eigenen Angaben und meldet, was der Trupp mitbringt', () => {
  const x = explorer();
  let book = x.book;
  const run = (command: any, nowMs: number, ctx: CommandContext = { cave: x.access() }) => {
    const r = executeEconomyCommand(book, 'a3', command, ctx, nowMs, sanitizeDinoWorld(undefined, NOON), sanitizeNodeWorld(undefined));
    book = r.ledger;
    return r.response as any;
  };
  const start = { type: 'delve_start', expeditionId: 'd1', targetId: 'cave_west', depth: 5, itemIds: ['rexar'], huntTroops: { slinger: 300 }, travelSec: 50 };
  assert.equal(run(start, NOON, {}).code, 'no_cave', 'ohne Angaben des Servers geht nichts');
  assert.equal(run(start, NOON, { cave: x.access(), reserved: { heroIds: ['rexar'], troops: men(0) } }).code, 'invalid_heroes', 'der Held steckt in einer Rallye');
  const sent = run(start, NOON);
  assert.equal(sent.ok, true, sent.error);
  assert.deepEqual([sent.world.delves[0].reached, sent.world.delves[0].victory], [5, true]);
  assert.equal(run({ type: 'delve_collect', expeditionId: 'd1' }, NOON + MIN).code, 'not_ready');
  const back = run({ type: 'delve_collect', expeditionId: 'd1' }, HOME + 5 * MIN, {});
  assert.equal(back.ok, true, 'Heimholen geht auch, wenn die Höhle inzwischen zu ist');
  assert.deepEqual(back.delveCollected, { ...sent.world.delves[0], items: delveLoot('cave_west', 1, 5) });
  assert.deepEqual([back.world.delves, back.world.chambers.cave_west.cleared, back.inventory.goldenBones], [[], 5, 1]);
  assert.equal(book.weekly, x.book.weekly, 'zählt nicht für die Wochenziele');
});
