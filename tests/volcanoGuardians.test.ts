/** Wächter an Vulkan und Dinonestern: Stärke wie die Dinos der Karte, auch in alten Spielständen, und keine Obergrenze für Angreifer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNests, resetNests } from '../src/server/nests.ts';
import { assaultVolcano } from '../src/server/volcanoAssault.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { caveGuardianPower } from '../src/shared/caveBattle.ts';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { VOLCANO_GUARDIANS, volcanoGuardianPower } from '../src/shared/volcanoGuardians.ts';
import type { VolcanoContribution } from '../src/shared/volcanoGarrison.ts';

const part = (uid: string, power: number): VolcanoContribution => ({
  uid, name: uid, heroIds: [], heroNames: [], troops: { slinger: 1000, clubman: 0, dinorider: 0 },
  heroBase: 0, troopBase: power, pvpPct: 0, leadSkillPct: 0, leadHeroPower: 0, vipPct: 0,
});

/** Speichert eine neue Welt, ändert den Stand und öffnet ihn wieder. */
function open(change: (saved: any) => void): PersistentWorldStore {
  let raw = '';
  const disk = { load: () => (raw ? { raw, source: 'main' as const } : null), save: (next: string) => { raw = next; }, snapshotNow: () => {} };
  const store = new PersistentWorldStore(disk);
  store.schedulePersist();
  store.flushSync();
  const saved = JSON.parse(raw);
  change(saved);
  raw = JSON.stringify(saved);
  return new PersistentWorldStore(disk);
}

test('Die Wächter sind so stark wie ein Dino der Karte: Höhle, dann Nest, dann Vulkan', () => {
  for (const place of ['nest', 'volcano'] as const) {
    const { species, level } = VOLCANO_GUARDIANS[place];
    const dino = DINO_SPECIES.find((s) => s.id === species)!;
    assert.ok(level >= dino.levelRange[0] && level <= dino.levelRange[1], `${place}: diese Stufe gibt es auf der Karte`);
    assert.equal(volcanoGuardianPower(place), getDinoCombatPower(dino, level));
  }
  assert.ok(caveGuardianPower(false) < volcanoGuardianPower('nest'));
  assert.ok(volcanoGuardianPower('nest') < volcanoGuardianPower('volcano'));
});

test('Neue Welt: Nester und Vulkan haben die starken Wächter, auch nach einer Schlacht', () => {
  const nests = createNests();
  for (const n of Object.values(nests)) assert.equal(n.garrisonPower, volcanoGuardianPower('nest'), n.id);
  nests.nest_1.garrisonPower = 5;
  resetNests(nests, 1000);
  assert.equal(nests.nest_1.garrisonPower, volcanoGuardianPower('nest'));
  const store = open(() => {});
  assert.equal(store.volcanoState.garrisonPower, volcanoGuardianPower('volcano'));
  assert.deepEqual(store.volcanoState.garrisonTroops, { slinger: 0, clubman: 0, dinorider: 0 }, 'Wächter sind Dinos und keine Soldaten');
});

test('Alter Spielstand: schwache Wächter werden stark, eine Besatzung behält ihre Kraft', () => {
  const weak = open((saved) => {
    for (const n of Object.values<any>(saved.nests)) n.garrisonPower = 250;
    Object.assign(saved.nests.nest_2, { holderUid: 'a', holderTribeName: 'A', garrisonPower: 777 });
    Object.assign(saved.volcanoState, { garrisonPower: 380, garrisonTroops: { slinger: 20, clubman: 24, dinorider: 10 } });
  });
  assert.equal(weak.nests.nest_1.garrisonPower, volcanoGuardianPower('nest'));
  assert.equal(weak.nests.nest_2.garrisonPower, 777);
  assert.equal(weak.volcanoState.garrisonPower, volcanoGuardianPower('volcano'));
  assert.deepEqual(weak.volcanoState.garrisonTroops, { slinger: 0, clubman: 0, dinorider: 0 });
  const held = open((saved) => Object.assign(saved.volcanoState, { holderUid: 'a', holderTribeName: 'A', garrisonPower: 900, garrisonTroops: { slinger: 9, clubman: 0, dinorider: 0 } }));
  assert.equal(held.volcanoState.garrisonPower, 900);
  assert.equal(held.volcanoState.garrisonTroops.slinger, 9);
});

test('Testschalter VOLCANO_EASY: ein Hundertstel, im Live-Betrieb ohne Wirkung', () => {
  const before = { easy: process.env.VOLCANO_EASY, mode: process.env.NODE_ENV };
  try {
    process.env.VOLCANO_EASY = 'true';
    delete process.env.NODE_ENV;
    assert.equal(createNests().nest_1.garrisonPower, Math.round(volcanoGuardianPower('nest') / 100));
    assert.equal(open(() => {}).volcanoState.garrisonPower, Math.round(volcanoGuardianPower('volcano') / 100));
    process.env.NODE_ENV = 'production';
    assert.equal(createNests().nest_1.garrisonPower, volcanoGuardianPower('nest'));
  } finally {
    if (before.easy === undefined) delete process.env.VOLCANO_EASY; else process.env.VOLCANO_EASY = before.easy;
    if (before.mode === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = before.mode;
  }
});

test('Angriffskraft zählt voll: Eine starke Besatzung lässt sich mit mehr Kraft besiegen', () => {
  const v = { phase: 'battle', cycleNumber: 1, holderUid: 'def', holderTribeName: 'Def', holderSide: 'u:def', contributions: [part('def', 5_000_000)], garrisonPower: 5_000_000, recentBattles: [] } as any;
  const r = assaultVolcano(v, [part('a', 4_000_000), part('b', 4_000_000)], { leaderUid: 'a', side: { key: 'a:1', name: 'A' }, capacity: 20_000, lossFactorOf: () => 1, rand: () => 0.5, nowMs: 1000 });
  assert.equal(r.attackerPower, 8_000_000);
  assert.equal(r.won, true);
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(server, /const squadPower = checked \? checked\.power : Math\.max\(10, Math\.min\(250000, rawPower\)\);/, 'Einzelangriff: Nur eine vom Browser gemeldete Kraft ist begrenzt');
});
