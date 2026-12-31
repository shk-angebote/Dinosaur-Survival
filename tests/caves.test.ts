import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assaultCave, caveGarrisonsOf, caveSwitches, cavesView, createCaves, evictFromCaves, settleCaves, stopCaves, type CaveWorld,
} from '../src/server/caves.ts';
import { nestReservation, refillNest } from '../src/server/nests.ts';
import { renameUid } from '../src/server/renameUid.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { SqliteWorldPersistence } from '../src/server/sqlitePersistence.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';
import { garrisonPowerOf, type VolcanoContribution } from '../src/shared/volcanoGarrison.ts';
import { volcanoSide } from '../src/shared/volcanoControl.ts';

const MIN = 60_000;
const WEEK = 7 * 24 * 60 * MIN;
const START = Date.UTC(2027, 0, 1, 19);
const END = START + 30 * MIN;
const POWER = 54_379;
const window = (startsAt = START, minutes = 30) => ({ startsAt, endsAt: startsAt + minutes * MIN });

const ALLIANCES: Record<string, { allianceId: string; tag: string; name: string; members: { uid: string }[] }> = {
  A: { allianceId: 'A', tag: 'GLU', name: 'Glutwächter', members: [{ uid: 'a1' }, { uid: 'a2' }, { uid: 'a3' }] },
  B: { allianceId: 'B', tag: 'BÄR', name: 'Bären', members: [{ uid: 'b1' }, { uid: 'b2' }] },
};
const allianceOf = (id: string) => ALLIANCES[id];
const allianceIdOf = (uid: string) => Object.values(ALLIANCES).find((a) => a.members.some((m) => m.uid === uid))?.allianceId;

const part = (uid: string, slinger: number, more: Partial<VolcanoContribution> = {}): VolcanoContribution => ({
  uid, name: `Stamm ${uid}`, heroIds: [], heroNames: [], troops: { slinger, clubman: 0, dinorider: 0 },
  heroBase: 0, troopBase: slinger * 10, pvpPct: 0, leadSkillPct: 0, leadHeroPower: 0, vipPct: 0, ...more,
});
const hero = (id: string, power = 1000) => ({ heroIds: [id], heroNames: [id], heroBase: power, leadHeroPower: power });

/** Weltstand mit laufendem Kampf. */
function fighting(previous: string[] = []): CaveWorld {
  const w = createCaves();
  previous.forEach((allianceId, i) => (Object.values(w.caves)[i].owner = { allianceId, ms: 1, members: [] }));
  settleCaves(w, window(), START, POWER, allianceOf);
  return w;
}
/** Eine Allianz stürmt die Höhle und gewinnt sicher. */
function storm(w: CaveWorld, caveId: string, uids: string[], atMs: number) {
  const alliance = ALLIANCES[allianceIdOf(uids[0])!];
  w.caves[caveId].garrisonPower = 100;
  const r = assaultCave(w, w.caves[caveId], uids.map((u) => part(u, 100)), {
    leaderUid: uids[0], side: volcanoSide(uids[0], uids[0], alliance), capacity: 20_000, lossFactorOf: () => 0, rand: () => 0.5, nowMs: atMs,
  });
  assert.equal(r.won, true);
}
const settle = (w: CaveWorld, nowMs: number, win: ReturnType<typeof window> | null = window()) => settleCaves(w, win, nowMs, POWER, allianceOf);
const reload = (w: CaveWorld) => createCaves(JSON.parse(JSON.stringify(w)));
const minutesOf = (w: CaveWorld, caveId: string) => Object.fromEntries(Object.entries(w.caves[caveId].holds ?? {}).map(([k, h]) => [k, h.ms / MIN]));

test('Ankündigung: 10 Minuten vorher, genau einmal, auch über einen Neustart hinweg', () => {
  const w = createCaves();
  assert.deepEqual(settle(w, START - 10 * MIN - 1), []);
  assert.deepEqual(settle(w, START - 10 * MIN), [{ type: 'soon', startsAt: START }]);
  assert.deepEqual(settle(w, START - 9 * MIN), []);
  assert.deepEqual(settle(reload(w), START - 8 * MIN), []);
  assert.equal(w.fighting, false);
  // Eine Woche später gibt es die nächste
  assert.deepEqual(settle(w, START + WEEK - 5 * MIN, window(START + WEEK)), [{ type: 'soon', startsAt: START + WEEK }]);
});

test('Beginn: Die Wächter stehen in allen vier Höhlen, der alte Anspruch endet, die Besitzer der Vorwoche sind gemerkt', () => {
  const w = createCaves();
  w.caves.cave_west.owner = { allianceId: 'A', ms: 5 * MIN, members: ['a1'] };
  w.caves.cave_east.owner = { allianceId: 'A', ms: 4 * MIN, members: ['a1'] };
  assert.deepEqual(settle(w, START - 1), [{ type: 'soon', startsAt: START }]);
  assert.ok(w.caves.cave_west.owner, 'bis zum Beginn gilt der Anspruch');
  assert.deepEqual(settle(w, START), [{ type: 'start', endsAt: END }]);
  assert.equal(w.fighting, true);
  assert.deepEqual(w.previousOwners, ['A']);
  for (const c of Object.values(w.caves)) {
    assert.equal(c.owner, null);
    assert.equal(c.holderUid, null);
    assert.equal(c.garrisonPower, POWER);
  }
  assert.deepEqual(settle(w, START + MIN), [], 'er beginnt nur einmal');
});

test('Startet der Server erst während des Kampfs, beginnt er sofort und endet pünktlich', () => {
  const w = createCaves();
  assert.deepEqual(settle(w, START + 12 * MIN), [{ type: 'start', endsAt: END }]);
  storm(w, 'cave_west', ['a1'], START + 20 * MIN);
  assert.equal(settle(w, END)[0].type, 'result');
  assert.equal(w.caves.cave_west.owner?.ms, 10 * MIN);
});

test('Ende: Die Zeiten zählen bis zum Schluss, alle gehen heim, die Sieger stehen mit ihren Mitgliedern fest', () => {
  const w = fighting();
  storm(w, 'cave_west', ['a1', 'a2'], START + 5 * MIN);
  storm(w, 'cave_west', ['b1'], START + 20 * MIN);
  assert.deepEqual(settle(w, END - 1), []);
  assert.deepEqual(settle(w, END), [{ type: 'result', won: [{ caveId: 'cave_west', allianceId: 'A', ms: 15 * MIN }] }]);
  assert.equal(w.fighting, false);
  assert.deepEqual(w.caves.cave_west.owner, { allianceId: 'A', ms: 15 * MIN, members: ['a1', 'a2', 'a3'] });
  assert.equal(w.caves.cave_north.owner, null);
  assert.deepEqual(nestReservation(w.caves, 'b1').troops, { slinger: 0, clubman: 0, dinorider: 0 });
  assert.equal(w.caves.cave_west.holderUid, null);
  assert.deepEqual(minutesOf(w, 'cave_west'), { 'a:A': 15, 'a:B': 10 }, 'die Zeiten bleiben zum Nachlesen');
  assert.deepEqual(settle(w, END + MIN, window(START + WEEK)), [], 'ausgewertet wird nur einmal');
});

test('Neustart mitten im Kampf: gleiche Besatzung, gleiche Zeiten. War der Server am Ende aus, wertet er danach aus', () => {
  let w = fighting();
  storm(w, 'cave_south', ['b1', 'b2'], START + 10 * MIN);
  w = reload(w);
  assert.deepEqual(settle(w, START + 15 * MIN), []);
  assert.deepEqual(caveGarrisonsOf(w, 'b2'), [{ caveId: 'cave_south', heroIds: [], troops: { slinger: 100, clubman: 0, dinorider: 0 } }]);
  w = reload(w);
  assert.deepEqual(settle(w, END + 5 * 60 * MIN, window(START + WEEK)), [{ type: 'result', won: [{ caveId: 'cave_south', allianceId: 'B', ms: 20 * MIN }] }]);
});

test('Grenze: Neulinge gewinnen eine Höhle, mit einer aus der Vorwoche zwei', () => {
  const play = (previous: string[]) => {
    const w = fighting(previous);
    storm(w, 'cave_west', ['a1'], START + MIN);
    storm(w, 'cave_east', ['a1'], START + 2 * MIN);
    storm(w, 'cave_north', ['a1'], START + 3 * MIN);
    settle(w, END);
    return Object.values(w.caves).filter((c) => c.owner).map((c) => c.id).sort();
  };
  assert.deepEqual(play([]), ['cave_west']);
  assert.deepEqual(play(['A']), ['cave_east', 'cave_west']);
  assert.deepEqual(play(['A', 'A']), ['cave_east', 'cave_west'], 'nie drei');
  assert.deepEqual(play(['B']), ['cave_west']);
});

test('Fällt ein Freitag aus, behalten die Besitzer ihre Höhle bis zum nächsten Kampf und zählen dann als Vorwoche', () => {
  const w = fighting();
  storm(w, 'cave_west', ['a1'], START + MIN);
  settle(w, END);
  assert.deepEqual(settle(w, START + 2 * WEEK - 60 * MIN, window(START + 2 * WEEK)), []);
  assert.equal(w.caves.cave_west.owner?.allianceId, 'A');
  settle(w, START + 2 * WEEK, window(START + 2 * WEEK));
  assert.deepEqual(w.previousOwners, ['A']);
});

test('Ein neuer Testkampf beendet den laufenden mit den Zeiten bis dahin und zählt als neue Woche', () => {
  const w = fighting();
  storm(w, 'cave_west', ['a1'], START + MIN);
  const again = window(START + 4 * MIN, 10);
  assert.deepEqual(settle(w, START + 4 * MIN, again), [
    { type: 'result', won: [{ caveId: 'cave_west', allianceId: 'A', ms: 3 * MIN }] },
    { type: 'start', endsAt: START + 14 * MIN },
  ]);
  assert.deepEqual(w.previousOwners, ['A']);
  assert.equal(w.caves.cave_west.owner, null);
  assert.equal(w.caves.cave_west.holderUid, null);
});

test('Kein 2,5-Millionen-Deckel: Auch gegen eine sehr starke Besatzung zählt die ganze Stärke', () => {
  const w = fighting();
  const west = w.caves.cave_west;
  const o = { leaderUid: 'a1', side: volcanoSide('a1', 'a1', ALLIANCES.A), capacity: 1_000_000, lossFactorOf: () => 1, rand: () => 0.5, nowMs: START + MIN };
  const guards = assaultCave(w, west, [part('a1', 400_000)], o);
  assert.equal(guards.attackerPower, 4_000_000);
  assert.equal(guards.defenderName, 'Raptor-Rudel');
  assert.equal(guards.defenderPower, POWER);
  const strong = assaultCave(w, west, [part('b1', 500_000)], { ...o, leaderUid: 'b1', side: volcanoSide('b1', 'b1', ALLIANCES.B), nowMs: START + 2 * MIN });
  assert.equal(strong.attackerPower, 5_000_000);
  assert.equal(strong.won, true);
  assert.equal(west.holderUid, 'b1');
});

test('Verlässt der Eroberer die Allianz, übernimmt ein Mitstreiter; Platz und Zeit laufen weiter', () => {
  const w = fighting();
  const west = w.caves.cave_west;
  storm(w, 'cave_west', ['a1', 'a2', 'a3'], START + MIN);
  assert.equal(evictFromCaves(w, (uid, allianceId) => allianceIdOf(uid) !== allianceId, START + 5 * MIN), false, 'alle noch dabei');
  assert.equal(evictFromCaves(w, (uid) => uid === 'a1', START + 6 * MIN), true);
  assert.equal(west.holderUid, 'a2');
  assert.equal(west.holderTribeName, 'Stamm a2');
  assert.deepEqual(west.contributions.map((c) => c.uid), ['a2', 'a3']);
  assert.equal(west.garrisonCapacity, 20_000);
  assert.equal(west.garrisonTroops.slinger, 200);
  assert.equal(west.garrisonPower, garrisonPowerOf(west.contributions, 'a2', null));
  settle(w, END);
  assert.equal(west.owner?.ms, 29 * MIN);
});

test('Gehen alle, stehen wieder die Wächter da; die Zeit bis dahin bleibt gutgeschrieben', () => {
  const w = fighting();
  storm(w, 'cave_west', ['a1', 'a2'], START + MIN);
  // So entfernt der Server auch eine aufgelöste Allianz: Niemand gehört mehr dazu
  assert.equal(evictFromCaves(w, () => true, START + 6 * MIN), true);
  const west = w.caves.cave_west;
  assert.equal(west.holderUid, null);
  assert.equal(west.garrisonPower, POWER);
  assert.deepEqual(minutesOf(w, 'cave_west'), { 'a:A': 5 });
  assert.equal(evictFromCaves(w, () => true, START + 7 * MIN), false);
  settle(w, END);
  assert.equal(west.owner?.ms, 5 * MIN);
});

test('Fällt der letzte Verteidiger, obwohl er gewinnt, stehen wieder die Wächter da', () => {
  const w = fighting();
  storm(w, 'cave_west', ['a1'], START + MIN);
  const west = w.caves.cave_west;
  Object.assign(west, { contributions: [part('a1', 1)], garrisonPower: 1_000_000 });
  const r = assaultCave(w, west, [part('b1', 10)], {
    leaderUid: 'b1', side: volcanoSide('b1', 'b1', ALLIANCES.B), capacity: 20_000, lossFactorOf: () => 1, rand: () => 0.5, nowMs: START + 3 * MIN,
  });
  assert.equal(r.won, false);
  assert.equal(west.holderUid, null);
  assert.equal(west.garrisonPower, POWER);
  assert.deepEqual(minutesOf(w, 'cave_west'), { 'a:A': 2 });
});

test('Eine aufgelöste Allianz gewinnt nicht: Die Höhle geht an die nächste', () => {
  const w = fighting();
  storm(w, 'cave_west', ['a1'], START);
  storm(w, 'cave_west', ['b1'], START + 20 * MIN);
  const events = settleCaves(w, window(), END, POWER, (id) => (id === 'A' ? undefined : allianceOf(id)));
  assert.deepEqual(events, [{ type: 'result', won: [{ caveId: 'cave_west', allianceId: 'B', ms: 10 * MIN }] }]);
});

test('Abgeschaltet mitten im Kampf: alle heim, keine Sieger, danach beginnt derselbe Kampf nicht noch einmal', () => {
  const w = fighting();
  storm(w, 'cave_west', ['a1'], START + MIN);
  assert.equal(stopCaves(w, START + 5 * MIN), true);
  assert.equal(w.caves.cave_west.holderUid, null);
  assert.equal(stopCaves(w, START + 6 * MIN), false);
  assert.deepEqual(settle(w, START + 7 * MIN), []);
  assert.deepEqual(settle(w, END), []);
  assert.equal(Object.values(w.caves).some((c) => c.owner), false);
});

test('Abgeschaltet außerhalb des Kampfs: Der Anspruch bleibt gespeichert', () => {
  const w = fighting();
  storm(w, 'cave_west', ['a1'], START + MIN);
  settle(w, END);
  assert.equal(stopCaves(w, END + MIN), false);
  assert.equal(w.caves.cave_west.owner?.allianceId, 'A');
});

test('Schalter: abschalten geht immer, die Testschalter wirken nicht im Live-Betrieb', () => {
  const live = { NODE_ENV: 'production' };
  assert.deepEqual(caveSwitches({}), { enabled: true, testFight: false, easy: false });
  assert.deepEqual(caveSwitches({ CAVE_BATTLE: 'now', CAVE_EASY: 'true' }), { enabled: true, testFight: true, easy: true });
  assert.equal(caveSwitches({ DINO_CAVES: 'off' }).enabled, false);
  assert.equal(caveSwitches({ ECONOMY_AUTHORITY: 'false' }).enabled, false, 'ohne Server-Wirtschaft gibt es keine geprüften Trupps');
  assert.equal(caveSwitches(live).enabled, true, 'seit Etappe 4 auch im Live-Betrieb an');
  assert.deepEqual(caveSwitches({ ...live, CAVE_BATTLE: 'now', CAVE_EASY: 'true' }), { enabled: true, testFight: false, easy: false });
  assert.equal(caveSwitches({ ...live, DINO_CAVES: 'off' }).enabled, false, 'abschalten geht auch im Live-Betrieb');
});

test('Ansicht: Zeiten, Besatzung und Besitzer, aber keine Truppen und Namen einzelner Mitstreiter', () => {
  const w = fighting(['B']);
  storm(w, 'cave_west', ['a1', 'a2'], START + MIN);
  const during = cavesView(w, window(), START + 11 * MIN, allianceOf);
  assert.deepEqual(during.fight, { startsAt: START, endsAt: END });
  assert.equal(during.asOf, START + 11 * MIN);
  assert.equal(during.week, START);
  assert.equal(during.nextStartsAt, null);
  assert.deepEqual(during.previousOwners, ['B']);
  assert.deepEqual(during.caves.map((c) => c.id), ['cave_north', 'cave_south', 'cave_west', 'cave_east']);
  const west = during.caves[2];
  assert.deepEqual(west.holder, { allianceId: 'A', tag: 'GLU', name: 'Glutwächter', tribeName: 'Stamm a1', since: START + MIN });
  assert.deepEqual([west.soldiers, west.capacity, west.power], [200, 20_000, 2000]);
  assert.deepEqual(west.standings, [{ allianceId: 'A', name: '[GLU] Glutwächter', ms: 10 * MIN }]);
  assert.equal(during.caves[0].holder, null);
  assert.equal(during.caves[0].power, POWER);
  assert.ok(!JSON.stringify(during).includes('a2'), 'Mitstreiter stehen nicht in der Ansicht für alle');

  settle(w, END);
  const after = cavesView(w, window(START + WEEK), END + MIN, allianceOf);
  assert.equal(after.fight, null);
  assert.equal(after.week, START, 'dazu gehört der Kammerstand, bis der nächste Kampf beginnt');
  assert.equal(after.nextStartsAt, START + WEEK);
  assert.deepEqual(after.previousOwners, ['A'], 'Wer jetzt eine Höhle hat, darf beim nächsten Kampf zwei gewinnen');
  assert.deepEqual(after.caves[2].owner, { allianceId: 'A', tag: 'GLU', name: 'Glutwächter', ms: 29 * MIN });
  assert.ok(!JSON.stringify(after).includes('a3'), 'keine Mitgliederliste');
  assert.equal(cavesView(w, null, END, () => undefined).caves[2].owner, null, 'aufgelöste Allianz: Die Höhle bleibt zu');
});

test('Nachfüllen: gleiche Regeln wie im Nest, der Anteil bleibt gebunden', () => {
  const w = fighting();
  storm(w, 'cave_west', ['a1'], START + MIN);
  refillNest(w.caves.cave_west, [part('a2', 50, hero('rexar'))]);
  assert.deepEqual(nestReservation(w.caves, 'a2'), { heroIds: ['rexar'], troops: { slinger: 50, clubman: 0, dinorider: 0 } });
  assert.equal(w.caves.cave_west.garrisonPower, 2500);
});

test('Gast wird Konto: Besatzung, Eroberer und Anspruch ziehen mit', () => {
  const w = fighting();
  storm(w, 'cave_west', ['a1', 'a2'], START + MIN);
  renameUid(w, 'a1', 'konto');
  assert.equal(w.caves.cave_west.holderUid, 'konto');
  assert.deepEqual(w.caves.cave_west.contributions.map((c) => c.uid), ['konto', 'a2']);
  settle(w, END);
  renameUid(w, 'a2', 'konto2');
  assert.deepEqual(w.caves.cave_west.owner?.members, ['a1', 'konto2', 'a3']);
});

test('Gespeicherter Stand: alte Weltdateien ohne Höhlen und kaputte Angaben stören nicht', () => {
  const fresh = createCaves();
  assert.equal(fresh.fighting, false);
  assert.equal(Object.keys(fresh.caves).length, 4);
  for (const bad of [undefined, null, 'x', 5, [], {}, { caves: 'nein' }, { startsAt: 'gestern', previousOwners: [5], caves: { cave_west: { contributions: 'x' } } }]) {
    assert.deepEqual(createCaves(bad), fresh);
  }
  // Name und Ort kommen immer aus dem Programm, unbekannte Höhlen fallen weg
  const w = createCaves({ caves: { cave_west: { ...fresh.caves.cave_west, x: 1, name: 'alt' }, cave_x: fresh.caves.cave_west } });
  assert.deepEqual([w.caves.cave_west.x, w.caves.cave_west.name], [240, 'Dino-Höhle West']);
  assert.equal(w.caves.cave_x, undefined);
});

// ---- Weltstand -------------------------------------------------------------------------------------------------

const newStore = () => new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'caves-'))));
const allianceDto = (id: string) => ({ ...ALLIANCES[id], leaderUid: ALLIANCES[id].members[0].uid, leaderTribeName: 'X', createdAt: 1, skills: {}, members: ALLIANCES[id].members.map((m, i) => ({ ...m, tribeName: m.uid, rank: i ? 1 : 5, bonfireLevel: 8, power: 1, contributionXp: 0, joinedAt: i })) }) as any;
/** Welt, deren 2. Gebiet offen ist, mit zwei Allianzen und laufendem Kampf. */
function openWorld(store = newStore()) {
  store.bossWorld.startedAt = START - 20 * 24 * 60 * MIN;
  store.upsertAlliance(allianceDto('A'));
  store.upsertAlliance(allianceDto('B'));
  store.settleCaveWorld(START);
  assert.equal(store.caves.fighting, true);
  return store;
}
function withEnv(env: Record<string, string>, run: () => void) {
  const before = Object.keys(env).map((k) => [k, process.env[k]] as const);
  Object.assign(process.env, env);
  try {
    run();
  } finally {
    for (const [k, v] of before) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}

test('Zeitplan im Weltstand: erst mit offenem 2. Gebiet, abgeschaltet gar nicht, Testkampf ab Serverstart', () => {
  const store = newStore();
  store.bossWorld.startedAt = START - 10 * 24 * 60 * MIN; // Das 2. Gebiet öffnet 4 Tage nach START
  assert.deepEqual(store.caveWindow(START), window(START + WEEK));
  assert.deepEqual(store.settleCaveWorld(START), { changed: false, events: [] });
  withEnv({ DINO_CAVES: 'off' }, () => {
    assert.equal(store.caveWindow(START), null);
    assert.equal(store.cavesDTO(START), null);
  });
  assert.ok(!('easy' in store.cavesDTO(START)!));
  withEnv({ WORLD_PHASE: '2' }, () => assert.deepEqual(store.caveWindow(START), window()));
  withEnv({ WORLD_PHASE: '1' }, () => assert.equal(store.caveWindow(START), null));
  withEnv({ CAVE_BATTLE: 'now', CAVE_EASY: 'true' }, () => {
    const now = Date.now();
    const test = store.caveWindow(now)!;
    assert.equal(test.endsAt - test.startsAt, 10 * MIN);
    assert.ok(test.startsAt <= now && now < test.endsAt);
    assert.equal(store.settleCaveWorld(now).events[0].type, 'start');
    assert.equal(store.caves.caves.cave_west.garrisonPower, 3431);
    assert.equal(store.cavesDTO(now)?.easy, true, 'damit die Vorschau im Spiel mit denselben Kammern rechnet');
  });
});

test('Weltstand: Wer die Allianz verlässt, geht heim; abgeschaltet gehen alle', () => {
  const store = openWorld();
  storm(store.caves, 'cave_west', ['a1', 'a2'], START + MIN);
  const ali = store.alliances.get('A')!;
  store.upsertAlliance({ ...ali, members: ali.members.filter((m) => m.uid !== 'a1') });
  assert.equal(store.settleCaveWorld(START + 2 * MIN).changed, true);
  assert.deepEqual(store.caves.caves.cave_west.contributions.map((c) => c.uid), ['a2']);
  assert.equal(store.settleCaveWorld(START + 2 * MIN).changed, false);
  withEnv({ DINO_CAVES: 'off' }, () => assert.deepEqual(store.settleCaveWorld(START + 3 * MIN), { changed: true, events: [] }));
  assert.equal(store.caves.fighting, false);
});

test('Weltstand: Zurücksetzen und Entfernen holen den Trupp sofort heraus, ein neues Konto nimmt ihn mit', () => {
  const store = openWorld();
  storm(store.caves, 'cave_west', ['a1', 'a2', 'a3'], START + MIN);
  const inside = () => store.caves.caves.cave_west.contributions.map((c) => c.uid);
  store.resetPlayerWorldState('a1');
  assert.deepEqual(inside(), ['a2', 'a3']);
  assert.equal(store.caves.caves.cave_west.holderUid, 'a2');
  store.removePlayers(new Set(['a2']));
  assert.deepEqual(inside(), ['a3']);
  store.migrateGuestToVerifiedUid('a3', 'konto');
  assert.deepEqual(inside(), ['konto']);
});

test('Weltstand: Der Kampf übersteht das Speichern in Datei und Datenbank', () => {
  for (const Persistence of [SqliteWorldPersistence, FileWorldPersistence]) {
    const dir = mkdtempSync(join(tmpdir(), 'caves-'));
    const store = openWorld(new PersistentWorldStore(new Persistence(dir)));
    storm(store.caves, 'cave_west', ['a1', 'a2'], START + 5 * MIN);
    store.flushSync();
    const again = new PersistentWorldStore(new Persistence(dir));
    assert.deepEqual(again.caves, store.caves, Persistence.name);
    assert.deepEqual(again.settleCaveWorld(END).events, [{ type: 'result', won: [{ caveId: 'cave_west', allianceId: 'A', ms: 25 * MIN }] }]);
    again.flushSync();
    assert.equal(new PersistentWorldStore(new Persistence(dir)).caves.caves.cave_west.owner?.allianceId, 'A', 'die Auswertung ist gespeichert');
  }
});
