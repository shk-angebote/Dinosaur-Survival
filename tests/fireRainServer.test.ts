import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fireRainStartMessage, fireRainView, sanitizeFireRain } from '../src/server/fireRain.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { SqliteWorldPersistence } from '../src/server/sqlitePersistence.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { isNoSpawnSpot } from '../src/shared/worldDinos.ts';
import { isPointOpen, zoneAt } from '../src/shared/worldZones.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOON = Date.UTC(2027, 0, 10, 11); // der Mittags-Regen beginnt
const EVENING = Date.UTC(2027, 0, 10, 18);

interface Tile { gx: number; gy: number }
const tileOf = (p: { xPct: number; yPct: number }): Tile => ({ gx: p.xPct * 12, gy: p.yPct * 12 });
const far = (a: Tile, b: Tile) => Math.hypot(a.gx - b.gx, a.gy - b.gy);

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
/** Zufall, der die Platzsuche zuerst genau auf diese Kartenfelder schickt. */
function aimAt(tiles: Tile[], seed = 1) {
  const queue = tiles.flatMap((t) => [t.gx, t.gy].map((v) => (Math.floor(v) - 65 + 0.5) / 1070));
  const rest = seededRand(seed);
  return () => queue.shift() ?? rest();
}

const newStore = () => new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'fire-'))));
/** Welt ohne Dinos, Sammelstellen, Bosse und Allianz-Stellen. */
function emptyMap() {
  const store = newStore();
  store.dinoWorld = {};
  store.nodeWorld = {};
  store.bossWorld.bosses = {};
  store.allianceNodes.clear();
  return store;
}
const seen = (store: PersistentWorldStore, uid: string, updatedAt: number) =>
  store.playerSaves.set(uid, { uid, schemaVersion: 1, tribeName: uid, state: {}, updatedAt } as any);

function withEnv(env: Record<string, string>, run: () => void) {
  const before = Object.keys(env).map((k) => [k, process.env[k]] as const);
  Object.assign(process.env, env);
  try {
    run();
  } finally {
    for (const [k, v] of before) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}

test('Beginn: pünktlich, einmal je Regen, 2 Brocken mehr je aktivem Spieler, Testbots zählen nicht', () => {
  const store = newStore();
  seen(store, 'heute', NOON - MIN);
  seen(store, 'vor6Tagen', NOON - 6 * DAY);
  seen(store, 'vor8Tagen', NOON - 8 * DAY);
  // Testbots haben ein Dorf, speichern aber keinen Spielstand
  store.settlements.set('bot', { uid: 'bot', tribeName: '[Bot] Rex', tileX: 300, tileY: 900 } as any);
  assert.equal(store.settleFireRainWorld(NOON - 1), false);
  assert.equal(store.fireRain.chunks.length, 0);
  assert.equal(store.settleFireRainWorld(NOON), true);
  assert.equal(store.fireRain.chunks.length, 14);
  assert.equal(new Set(store.fireRain.chunks.map((c) => c.id)).size, 14);
  // Geborgene Brocken wachsen im selben Regen nicht nach
  store.fireRain.chunks.splice(0, 4);
  assert.equal(store.settleFireRainWorld(NOON + 30 * MIN), false);
  assert.equal(store.fireRain.chunks.length, 10);
});

test('Lage: Abstand zu allem, was auf der Karte steht', () => {
  const tile = { tileX: 520, tileY: 1040 };
  const spot = { gx: 521, gy: 1041 };
  const pct = { xPct: spot.gx / 12, yPct: spot.gy / 12 };
  const alliance = (parts: object) => (s: PersistentWorldStore) => s.alliances.set('ali', { allianceId: 'ali', members: [], ...parts } as any);
  const obstacles: Record<string, (s: PersistentWorldStore) => unknown> = {
    Dorf: (s) => s.settlements.set('dorf', { uid: 'dorf', tribeName: 'Dorf', ...tile } as any),
    'Haupt-HQ': alliance({ hq: tile }),
    'zweites HQ': alliance({ hq2: tile }),
    Dodonest: alliance({ nest: tile }),
    Totem: alliance({ totems: [tile] }),
    'Allianz-Stelle': (s) => s.allianceNodes.set('a', { nodeId: 'a', ...tile } as any),
    Sammelstelle: (s) => (s.nodeWorld = { n: { id: 'n', ...pct } } as any),
    Dino: (s) => (s.dinoWorld = { d: { id: 'd', ...pct } } as any),
    Boss: (s) => (s.bossWorld.bosses = { b: { id: 'b', ...pct } } as any),
    'vergebener Brocken': (s) => s.fireRain.chunks.push({ id: 'fire_alt', ...pct, takenUntil: NOON + MIN }),
  };
  // Der erste Versuch zielt genau auf das Hindernis
  const nearest = (add: (s: PersistentWorldStore) => unknown) => {
    const store = emptyMap();
    add(store);
    store.settleFireRainWorld(NOON, aimAt([spot]));
    const fresh = store.fireRain.chunks.filter((c) => c.id !== 'fire_alt');
    assert.equal(fresh.length, 10);
    return Math.min(...fresh.map((c) => far(tileOf(c), spot)));
  };
  assert.ok(nearest(() => {}) < 0.1, 'ohne Hindernis fällt ein Brocken genau dorthin, sonst prüft der Test nichts');
  for (const [name, add] of Object.entries(obstacles)) assert.ok(nearest(add) > 21.9, name);
});

test('Lage: nie im Nebel, nie im roten Bereich', () => {
  const store = emptyMap();
  const fog = { gx: 521, gy: 1041 };
  store.spawnAllowed = (gx, gy) => far({ gx, gy }, fog) > 40;
  store.settleFireRainWorld(NOON, aimAt([fog, { gx: 600, gy: 600 }]));
  assert.equal(store.fireRain.chunks.length, 10);
  for (const c of store.fireRain.chunks.map(tileOf)) {
    assert.ok(far(c, fog) > 40);
    assert.ok(!isNoSpawnSpot(c.gx, c.gy));
  }
});

test('Lage: auch 120 Brocken passen ins Startgebiet, mit Abstand zueinander', () => {
  const store = newStore();
  for (let i = 0; i < 60; i++) seen(store, `u${i}`, NOON - MIN);
  store.spawnAllowed = (gx, gy) => isPointOpen(gx, gy, 1);
  store.settleFireRainWorld(NOON, seededRand(5));
  const chunks = store.fireRain.chunks.map(tileOf);
  assert.equal(chunks.length, 120);
  chunks.forEach((c, i) => {
    assert.ok(isPointOpen(c.gx, c.gy, 1));
    for (const other of chunks.slice(i + 1)) assert.ok(far(c, other) > 21.9);
  });
});

test('Lage: ist kein Platz mehr frei, fallen lieber weniger Brocken als einer auf den anderen', () => {
  const store = emptyMap();
  store.spawnAllowed = (gx, gy) => Math.abs(gx - 520) <= 15 && Math.abs(gy - 1040) <= 15;
  store.settleFireRainWorld(NOON, seededRand(6));
  const chunks = store.fireRain.chunks.map(tileOf);
  assert.ok(chunks.length >= 1 && chunks.length < 10, `${chunks.length} Brocken`);
  chunks.forEach((c, i) => {
    assert.ok(store.spawnAllowed(c.gx, c.gy));
    for (const other of chunks.slice(i + 1)) assert.ok(far(c, other) > 21.9);
  });
});

test('Ende: freie Brocken verschwinden, vergebene erst nach der Bergung, abends fallen neue', () => {
  const store = newStore();
  store.settleFireRainWorld(NOON);
  const old = store.fireRain.chunks.map((c) => c.id);
  store.fireRain.chunks[0].takenUntil = NOON + 10 * MIN;
  store.fireRain.chunks[1].takenUntil = NOON + HOUR + MIN;
  const left = (atMs: number) => {
    assert.equal(store.settleFireRainWorld(atMs), false);
    return store.fireRain.chunks.map((c) => c.id);
  };
  assert.deepEqual(left(NOON + 10 * MIN - 1), old);
  assert.deepEqual(left(NOON + 10 * MIN), old.slice(1));
  assert.deepEqual(left(NOON + HOUR - 1), old.slice(1));
  assert.deepEqual(left(NOON + HOUR), [old[1]]);
  assert.deepEqual(left(NOON + HOUR + MIN), []);
  assert.equal(store.settleFireRainWorld(EVENING), true);
  assert.equal(store.fireRain.chunks.length, 10);
  assert.ok(store.fireRain.chunks.every((c) => !old.includes(c.id)), 'neue Kennungen');
});

test('Neustart mitten im Regen: dieselben Brocken und Reservierungen, kein zweiter Schwung', () => {
  for (const Persistence of [SqliteWorldPersistence, FileWorldPersistence]) {
    const dir = mkdtempSync(join(tmpdir(), 'fire-neustart-'));
    const store = new PersistentWorldStore(new Persistence(dir));
    store.flushSync(); // ab jetzt speichert nur noch, was der Regen selbst anstößt
    store.settleFireRainWorld(NOON);
    store.fireRain.chunks[2].takenUntil = NOON + 20 * MIN;
    store.flushSync();
    const again = new PersistentWorldStore(new Persistence(dir));
    assert.deepEqual(again.fireRain, store.fireRain, Persistence.name);
    assert.equal(again.settleFireRainWorld(NOON + 5 * MIN), false);
    assert.equal(again.fireRain.chunks.length, 10);
  }
});

test('Gespeicherter Stand: fehlende oder kaputte Angaben stören nicht', () => {
  const empty = { startsAt: 0, endsAt: 0, chunks: [] };
  for (const bad of [undefined, null, 'x', [], {}, { startsAt: 'a', endsAt: 2, chunks: [] }, { startsAt: 5, endsAt: 4, chunks: [] }, { startsAt: 1, endsAt: 2 }]) {
    assert.deepEqual(sanitizeFireRain(bad), empty);
  }
  const good = { id: 'fire_a_1', xPct: 20, yPct: 80 };
  assert.deepEqual(
    sanitizeFireRain({ startsAt: 1, endsAt: 2, chunks: [good, null, { ...good, id: 'node_49' }, { ...good, xPct: null }, { ...good, yPct: 101 }, { ...good, takenUntil: 'bald' }, { ...good, takenUntil: 9, extra: 1 }] }),
    { startsAt: 1, endsAt: 2, chunks: [good, good, { ...good, takenUntil: 9 }] }
  );
});

test('Neue Dinos, Sammelstellen und Bosse entstehen nicht auf einem Brocken', () => {
  const store = newStore();
  store.updateBossWorld(NOON, true, seededRand(3));
  store.settleFireRainWorld(NOON, seededRand(8));
  const chunk = tileOf(store.fireRain.chunks[0]);
  const dino = Object.values(store.dinoWorld)[0];
  const node = Object.values(store.nodeWorld)[0];
  const boss = Object.values(store.bossWorld.bosses)[0];
  // Was im roten Bereich steht, setzt der Server sofort um. Der erste Versuch landet genau auf dem Brocken.
  Object.assign(dino, { xPct: 50, yPct: 50 });
  Object.assign(node, { xPct: 50, yPct: 50 });
  boss.respawnAt = NOON;
  store.settleDinoWorld(NOON, aimAt([chunk]));
  store.settleNodeWorld(NOON, aimAt([chunk]));
  store.updateBossWorld(NOON, true, aimAt([chunk]));
  for (const [name, x] of Object.entries({ dino, node, boss })) {
    assert.notDeepEqual([x.xPct, x.yPct], [50, 50], `${name} ist nicht umgezogen, der Test prüft nichts`);
    assert.ok(far(tileOf(x), chunk) > 21.9, name);
  }
  // Auch die mit den Spielern wachsende Welt lässt den Brocken frei
  seen(store, 'neu', NOON - MIN);
  const inStart = store.fireRain.chunks.map(tileOf).find((t) => zoneAt(t.gx, t.gy) === 'start')!;
  const grown = store.growWorld(NOON, aimAt([inStart]));
  assert.equal(grown.dinos.length, 2);
  for (const x of [...grown.dinos, ...grown.nodes]) assert.ok(far(tileOf(x), inStart) > 21.9);
});

test('Schalter: FIRE_RAIN=off räumt auf und meldet nichts, FIRE_RAIN=now regnet sofort, aber nie live', () => {
  const quiet = NOON + 3 * HOUR;
  const store = newStore();
  store.settleFireRainWorld(NOON);
  withEnv({ FIRE_RAIN: 'off' }, () => {
    assert.equal(store.settleFireRainWorld(NOON + MIN), false);
    assert.equal(store.fireRain.chunks.length, 0);
    assert.equal(fireRainView(store.fireRain, store.fireRainWindow(NOON + MIN)), undefined);
  });
  const now = Date.now();
  const test1 = newStore();
  withEnv({ FIRE_RAIN: 'now' }, () => {
    assert.equal(test1.settleFireRainWorld(now), true);
    assert.equal(test1.settleFireRainWorld(now + 30 * MIN), false);
    assert.equal(test1.settleFireRainWorld(now + 61 * MIN), true);
    // Nach einem Neustart fällt gleich der nächste Schwung, vom alten bleiben nur vergebene Brocken
    const old = { startsAt: now - 10 * MIN, endsAt: now + 50 * MIN, chunks: [{ id: 'fire_alt_1', xPct: 10, yPct: 80 }, { id: 'fire_alt_2', xPct: 20, yPct: 80, takenUntil: now + MIN }] };
    const again = newStore();
    again.fireRain = old;
    assert.equal(again.settleFireRainWorld(Date.now()), true);
    assert.equal(again.fireRain.chunks.length, 11);
    assert.equal(again.fireRain.chunks[0].id, 'fire_alt_2');
  });
  withEnv({ FIRE_RAIN: 'now', NODE_ENV: 'production' }, () => {
    assert.equal(newStore().settleFireRainWorld(quiet), false);
  });
});

test('Für den Browser: Zeiten und Brocken in einem Paket', () => {
  const store = newStore();
  store.settleFireRainWorld(NOON);
  store.fireRain.chunks[0].takenUntil = NOON + 5 * MIN;
  const view = fireRainView(store.fireRain, store.fireRainWindow(NOON + MIN))!;
  assert.deepEqual(view, { active: true, startsAt: NOON, endsAt: NOON + HOUR, nextStartsAt: EVENING, chunks: store.fireRain.chunks });
});

test('Startmeldung: zählt nur freie Brocken und ist in alle Sprachen übersetzt', () => {
  const store = newStore();
  store.settleFireRainWorld(NOON);
  const n = store.fireRain.chunks.length;
  store.fireRain.chunks[0].takenUntil = NOON + 5 * MIN; // noch vom Regen davor unterwegs
  const text = fireRainStartMessage(store.fireRain);
  assert.equal(text, `☄️ Glutregen! ${n - 1} Glutbrocken liegen 60 Minuten lang auf der Weltkarte. Jeder darf bis zu 3 holen.`);
  for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) {
    const other = tm(text, lang);
    assert.notEqual(other, text, lang);
    for (const number of [n - 1, 60, 3]) assert.match(other, new RegExp(`(?<!\\d)${number}(?!\\d)`), `${lang}: ${other}`);
  }
});

test('server.ts benutzt den Glutregen an allen nötigen Stellen', () => {
  const src = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const uses = (what: string, code: RegExp) => assert.match(src, code, what);
  uses('Abgleich alle 3 Sekunden und vor jedem Befehl', /function settleDinosAndBroadcast\(nowMs: number\) \{\s+const newRain = worldStore\.settleFireRainWorld\(nowMs\) && fireRainPayload\(nowMs\);/);
  uses('Neuer Regen geht an alle, mit Meldung', /if \(newRain\) \{\s+broadcast\(\{ type: 'world:fire_rain', payload: newRain \}\);\s+publishServerEvent\(fireRainStartMessage\(newRain\), 'world', nowMs\);\s+\}/);
  uses('Weltstand', /\.\.\.bossPayload\(nowMs\),\s+fireRain: fireRainPayload\(nowMs\),/);
  uses('Marschzeit und Nebel-Prüfung kennen den Brocken', /type === 'gather_start' \? worldStore\.nodeWorld\[[^\]]+\] \?\? fireChunkById\(body\.targetId\)/);
  uses('Befehle kennen den Regen', /reserved: troopReservation\(identity\.uid\),\s+fireRain: worldStore\.fireRain,/);
  uses('Vergebener oder beschleunigter Brocken geht an alle', /if \(chunk\) broadcast\(\{ type: 'world:fire_chunk', payload: chunk \}\);/);
  uses('Dörfer halten Abstand', /const spawnAvoidPoints = \(\) =>\s+\[[^\n]*\.\.\.worldStore\.fireRain\.chunks\]/);
});
