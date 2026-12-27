/** Wo geleerte Sammelstellen wiederkommen: Jedes offene Gebiet behält seinen Anteil, egal wo die Spieler sammeln. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { growNodeWorld, sanitizeNodeWorld, settleNodes, takeFromNode, type NodeWorld } from '../src/server/nodeWorld.ts';
import type { WorldNodeDTO } from '../src/shared/worldNodes.ts';
import { isPointOpen, zoneAt, type WorldPhase } from '../src/shared/worldZones.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
/** Zufall mit festem Start (mulberry32), damit jeder Lauf gleich ist. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const openIn = (phase: WorldPhase) => (gx: number, gy: number) => isPointOpen(gx, gy, phase);
const inStart = (x: WorldNodeDTO) => zoneAt(x.xPct * 12, x.yPct * 12) === 'start';
const notInStart = (x: WorldNodeDTO) => !inStart(x);

/** Eine Welt mit 52 Stellen, davon 32 im Startgebiet (wie Welt 2), in der eine Stelle nach der anderen geleert wird. */
function world(seed: number) {
  let phase: WorldPhase = 1;
  let now = T0;
  const rand = seeded(seed);
  const nodes = sanitizeNodeWorld(undefined);
  growNodeWorld(nodes, 4, T0, [], rand, [], openIn(1));
  return {
    /** Weitere Gebiete öffnen sich. */
    open: (next: WorldPhase) => { phase = next; },
    inStart: () => Object.values(nodes).filter(inStart).length,
    reachable: () => Object.values(nodes).filter((x) => openIn(phase)(x.xPct * 12, x.yPct * 12)).length,
    empty: (count: number, wanted: (x: WorldNodeDTO) => boolean) => {
      for (let i = 0; i < count; i++) {
        const pool = Object.values(nodes).filter((x) => openIn(phase)(x.xPct * 12, x.yPct * 12) && wanted(x));
        assert.ok(pool.length > 0, `Phase ${phase}, Start ${seed}: nach ${i} geleerten Stellen keine passende mehr da`);
        now += 1000;
        takeFromNode(nodes, pool[Math.floor(rand() * pool.length)].id, 99_999, now);
        settleNodes(nodes, now, [], rand, [], openIn(phase));
      }
    },
  };
}

/** Eine Karte mit genau so vielen Stellen im Startgebiet, im 2. Gebiet und im Kampfbereich (in Phase 2 noch im Nebel). */
function map(start: number, second: number, battle = 0): NodeWorld {
  const places = [...Array(start).fill(6), ...Array(second).fill(22), ...Array(battle).fill(30)] as number[];
  const all = Object.values(sanitizeNodeWorld(undefined)).slice(0, places.length);
  return Object.fromEntries(all.map((x, i) => [x.id, { ...x, xPct: places[i], yPct: 30 }]));
}

test('Das Startgebiet läuft nicht leer, auch wenn nur dort gesammelt wird und sich weitere Gebiete öffnen', () => {
  for (const seed of [1, 2, 3]) {
    const w = world(seed);
    for (const [phase, least] of [[1, 32], [2, 25], [3, 25]] as const) {
      w.open(phase);
      w.empty(200, inStart);
      assert.ok(w.inStart() >= least, `Phase ${phase}, Start ${seed}: nur noch ${w.inStart()} im Startgebiet`);
    }
  }
});

test('Wird nur weiter innen gesammelt, bleiben die Stellen dort', () => {
  for (const phase of [2, 3] as const) {
    const w = world(4);
    w.open(phase);
    w.empty(200, notInStart);
    assert.equal(w.inStart(), 32, `Phase ${phase}`);
  }
});

test('Wird überall gesammelt, steht rund die Hälfte im Startgebiet, so groß ist sein Anteil an der offenen Fläche', () => {
  for (const phase of [2, 3] as const) {
    for (const seed of [5, 6, 7]) {
      const w = world(seed);
      w.open(phase);
      w.empty(500, () => true);
      assert.ok(w.inStart() >= 25 && w.inStart() <= 27, `Phase ${phase}, Start ${seed}: ${w.inStart()} von 52`);
    }
  }
});

test('Keine Stelle verschwindet mit der Zeit im Nebel: Nach 3000 geleerten sind noch alle 48 erreichbar', () => {
  const w = world(10);
  w.open(2);
  assert.equal(w.reachable(), 48);
  w.empty(3000, () => true);
  assert.equal(w.reachable(), 48);
});

test('Eine neue Stelle kommt dorthin, wo nach der Fläche eine fehlt. Stellen im Nebel zählen nicht mit', () => {
  const next = (nodes: NodeWorld) => (inStart(growNodeWorld(nodes, 1, T0, [], seeded(8), [], openIn(2))[0]) ? 'start' : 'innen');
  assert.equal(next(map(0, 0)), 'start');
  assert.equal(next(map(1, 1)), 'start');
  assert.equal(next(map(2, 0)), 'innen');
  assert.equal(next(map(2, 0, 5)), 'innen', 'fünf weitere im Nebel ändern nichts');
});

test('Die geleerte Stelle zählt selbst nicht mit: Eine von zwei im Startgebiet kommt dorthin zurück', () => {
  const nodes = map(2, 0);
  const [emptied] = Object.values(nodes);
  takeFromNode(nodes, emptied.id, 99_999, T0);
  settleNodes(nodes, T0, [], seeded(9), [], openIn(2));
  assert.equal(emptied.spawnVersion, 1);
  assert.ok(inStart(emptied));
});
