/** Welche Dinos nach einem Sieg wiederkommen: Die Mischung je Gebiet bleibt erhalten, egal welche Arten die Spieler besiegen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { engageDino, growDinoWorld, sanitizeDinoWorld, settleDinos, type DinoWorld } from '../src/server/dinoWorld.ts';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { DINO_SPECIES_WEIGHTS_BY_ZONE, type WorldDinoDTO } from '../src/shared/worldDinos.ts';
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
const areaOf = (d: WorldDinoDTO) => (zoneAt(d.xPct * 12, d.yPct * 12) === 'start' ? 'start' : 'inner');
const weak = (d: WorldDinoDTO) => d.speciesId === 'compsognathus' && d.level === 1;

/** Eine Welt mit 44 Dinos (wie Welt 2), in der ein Spieler nach dem anderen den ersten passenden Dino besiegt. */
function world(startPhase: WorldPhase, seed: number) {
  let phase = startPhase;
  const rand = seeded(seed);
  const dinos: DinoWorld = sanitizeDinoWorld(undefined, T0);
  settleDinos(dinos, T0, [], rand, [], openIn(phase));
  growDinoWorld(dinos, 4, T0, [], rand, [], openIn(phase));
  let now = T0;
  return {
    dinos,
    rand,
    all: () => Object.values(dinos),
    /** Weitere Gebiete öffnen sich. */
    open: (next: WorldPhase) => { phase = next; },
    beat: (wanted: (d: WorldDinoDTO) => boolean) => {
      const target = Object.values(dinos).find(wanted);
      if (!target) return false;
      now += 1000;
      engageDino(dinos, target.id, { uid: 'a', marchId: `m${now}`, arriveAt: now, victory: true });
      settleDinos(dinos, now, [], rand, [], openIn(phase));
      return true;
    },
  };
}

test('Schwache Dinos sterben nicht aus, auch wenn Anfänger nur sie besiegen und sich weitere Gebiete öffnen', () => {
  for (const seed of [1, 2, 3]) {
    const w = world(1, seed);
    for (const phase of [1, 2, 3] as const) {
      w.open(phase);
      for (let i = 0; i < 200; i++) assert.ok(w.beat(weak), `Phase ${phase}, Start ${seed}: nach ${i} Siegen keiner der Stufe 1 mehr da`);
      const left = w.all().filter((d) => weak(d) && areaOf(d) === 'start').length;
      assert.ok(left >= 2, `Phase ${phase}, Start ${seed}: am Ende nur ${left} im Startgebiet`);
    }
  }
});

test('Viele Compsognathus der Stufen 2 und 3 verdrängen die Stufe 1 nicht (Welt 1 am 27.12.2026: 3, 10 und 8 Stück)', () => {
  const w = world(1, 4);
  const levels = [1, 1, 1, ...Array(10).fill(2), ...Array(8).fill(3)];
  w.all().forEach((d, i) => Object.assign(d, i < levels.length ? { speciesId: 'compsognathus', level: levels[i] } : { speciesId: 'velociraptor', level: 3 + (i % 4) }));
  w.open(2);
  for (let i = 0; i < 100; i++) assert.ok(w.beat(weak), `nach ${i} Siegen keiner der Stufe 1 mehr da`);
  assert.ok(w.all().filter(weak).length >= 2);
});

test('Fehlt der Compsognathus ganz, kommt zuerst die Stufe 1 zurück, dann 2 und 3', () => {
  const w = world(1, 5);
  w.all().forEach((d, i) => Object.assign(d, { speciesId: 'velociraptor', level: 3 + (i % 4) }));
  const back = [1, 2, 3].map(() => {
    const target = w.all().find((d) => d.speciesId === 'velociraptor')!;
    w.beat((d) => d === target);
    return [target.speciesId, target.level];
  });
  assert.deepEqual(back, [['compsognathus', 1], ['compsognathus', 2], ['compsognathus', 3]]);
});

test('Ein besiegter Dino zählt beim Neusetzen nicht mehr mit: Bei passender Mischung kommt dieselbe Art und Stufe wieder', () => {
  // Genau die Mischung für 39 Dinos: 12 Compsognathus, 12 Raptoren, 9 Dilophosaurus, 6 Stegosaurus (4 : 4 : 3 : 2)
  const mix = [
    ...Array.from({ length: 12 }, (_, i) => ['compsognathus', 1 + (i % 3)]), ...Array.from({ length: 12 }, (_, i) => ['velociraptor', 3 + (i % 4)]),
    ...Array.from({ length: 9 }, (_, i) => ['dilophosaurus', 6 + (i % 4)]), ...Array.from({ length: 6 }, (_, i) => ['stegosaurus', 9 + (i % 5)]),
  ] as [string, number][];
  const w = world(1, 6);
  for (const d of w.all().slice(mix.length)) delete w.dinos[d.id];
  for (const [n, [speciesId, level]] of mix.entries()) {
    w.all().forEach((d, i) => Object.assign(d, { speciesId: mix[i][0], level: mix[i][1] }));
    const target = w.all()[n];
    w.beat((d) => d === target);
    assert.equal(target.speciesId, speciesId);
    if (speciesId !== 'dilophosaurus' && speciesId !== 'stegosaurus') assert.equal(target.level, level);
  }
});

test('Zusätzliche Dinos für neue Spieler füllen die Lücken der Mischung', () => {
  const w = world(1, 7);
  w.all().forEach((d, i) => Object.assign(d, { speciesId: 'velociraptor', level: 3 + (i % 4) }));
  const added = growDinoWorld(w.dinos, 3, T0, [], w.rand, [], openIn(1));
  assert.deepEqual(added.map((d) => [d.speciesId, d.level]), [['compsognathus', 1], ['compsognathus', 2], ['compsognathus', 3]]);
});

test('Dinos im Nebel zählen nicht mit: Stehen alle T-Rex in der gesperrten Mitte, kommt im 2. Gebiet einer dazu', () => {
  const w = world(2, 8);
  // Genau die Mischung beider Gebiete (26 und 18 Dinos), nur die beiden T-Rex stehen im Nebel
  const mix = (['start', 'start', 'inner'] as const).flatMap((area) =>
    DINO_SPECIES.flatMap((s, i) => Array.from({ length: DINO_SPECIES_WEIGHTS_BY_ZONE[area][i] ?? 0 }, () => ({ s, xPct: area === 'start' ? 6 : s.id === 'tyrannosaurus' ? 50 : 22 }))));
  assert.equal(mix.length, w.all().length);
  const count: Record<string, number> = {};
  w.all().forEach((d, i) => {
    const { s: { id, levelRange: [low, high] }, xPct } = mix[i];
    count[id] = (count[id] ?? -1) + 1;
    Object.assign(d, { speciesId: id, level: low + (count[id] % (high - low + 1)), xPct, yPct: 50 });
  });
  const [added] = growDinoWorld(w.dinos, 1, T0, [], w.rand, [], openIn(2));
  assert.deepEqual([added.speciesId, areaOf(added)], ['tyrannosaurus', 'inner']);
});

test('Mit der Zeit erscheinen alle Arten in allen Stufen, auch die höchsten', () => {
  const w = world(2, 9);
  const seen = new Set<string>();
  for (let i = 0; i < 1500; i++) {
    const target = w.all()[Math.floor(w.rand() * w.all().length)];
    w.beat((d) => d === target);
    seen.add(`${target.speciesId} ${target.level}`);
  }
  for (const { id, levelRange: [low, high] } of DINO_SPECIES) {
    for (let level = low; level <= high; level++) assert.ok(seen.has(`${id} ${level}`), `${id} Stufe ${level} kam nie`);
  }
});

test('Auch die stärksten Dinos bleiben im 2. Gebiet, wenn starke Spieler nur sie jagen', () => {
  for (const seed of [1, 2, 3]) {
    const w = world(2, seed);
    for (let i = 0; i < 200; i++) { const all = w.all(); w.beat((d) => d === all[Math.floor(w.rand() * all.length)]); }
    for (let i = 0; i < 300; i++) assert.ok(w.beat((d) => d.speciesId === 'tyrannosaurus' && areaOf(d) === 'inner'), `Start ${seed}: nach ${i} Siegen kein T-Rex mehr da`);
  }
});

test('Die Mischung je Gebiet folgt der Gewichtung, egal wen die Spieler besiegen', () => {
  for (const phase of [1, 2, 3] as const) {
    for (const seed of [1, 2, 3]) {
      const w = world(phase, seed);
      for (let i = 0; i < 500; i++) { const all = w.all(); w.beat((d) => d === all[Math.floor(w.rand() * all.length)]); }
      for (const area of ['start', 'inner'] as const) {
        const here = w.all().filter((d) => areaOf(d) === area);
        const weights = DINO_SPECIES_WEIGHTS_BY_ZONE[area];
        const total = weights.reduce((a, b) => a + b, 0);
        for (const [i, weight] of weights.entries()) {
          const have = here.filter((d) => d.speciesId === DINO_SPECIES[i].id).length;
          const want = (weight / total) * here.length;
          assert.ok(Math.abs(have - want) <= 1.5, `Phase ${phase}, ${area}, ${DINO_SPECIES[i].id}: ${have} statt ${want.toFixed(1)} von ${here.length}`);
        }
      }
    }
  }
});

test('Jedes offene Gebiet bekommt Dinos nach seiner Fläche: im Startgebiet steht immer gut die Hälfte', () => {
  const inStart = (phase: WorldPhase, seed: number, hunted: (d: WorldDinoDTO) => boolean) => {
    const w = world(phase, seed);
    for (let i = 0; i < 500; i++) { const pool = w.all().filter(hunted); w.beat((d) => d === pool[Math.floor(w.rand() * pool.length)]); }
    return w.all().filter((d) => areaOf(d) === 'start').length;
  };
  const everyone = () => true;
  for (const seed of [1, 2, 3]) {
    assert.equal(inStart(1, seed, everyone), 44);
    for (const phase of [2, 3] as const) {
      const n = inStart(phase, seed, everyone);
      assert.ok(n >= 22 && n <= 27, `Phase ${phase}: ${n} von 44`);
      const onlyStrong = inStart(phase, seed, (d) => d.level >= 9);
      assert.ok(onlyStrong >= 22, `Phase ${phase}, nur starke gejagt: ${onlyStrong} von 44`);
    }
  }
});
