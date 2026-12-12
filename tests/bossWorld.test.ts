import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_RESPAWN_MS, BOSS_SCHEDULE, bossSlots, nextBossUnlockAt } from '../src/shared/bossRules.ts';
import { bossRallyTarget, ensureBosses, sanitizeBossWorld, settleBosses, visibleBosses } from '../src/server/bossWorld.ts';
import { WORLD_RALLY_TARGETS } from '../src/shared/rallyEngine.ts';

const T0 = Date.UTC(2027, 0, 10);
const DAY = 86_400_000;
const rnd = () => { let s = 7; return () => ((s = (s * 48271) % 2147483647) / 2147483647); };
const world = (days: number, unlockAll = false) => {
  const w = sanitizeBossWorld(undefined, T0);
  ensureBosses(w, T0 + days * DAY, unlockAll, [], rnd());
  return w;
};
const count = (w: ReturnType<typeof world>, typeId: string) => Object.values(w.bosses).filter((b) => b.typeId === typeId).length;
const [RAPTOR, STEGO, ANKYLO, SPINO, REX] = WORLD_RALLY_TARGETS.map((t) => t.targetId);
const resolved = (rallyId: string, victory: boolean, at: number) => ({ rallyId, status: 'resolved', battleResult: { victory, battleTimestamp: at } }) as any;
const running = (rallyId: string) => ({ rallyId, status: 'gathering' }) as any;

test('Freischaltung: erst nichts, dann nach Plan mehr Typen', () => {
  assert.equal(bossSlots(13 * DAY).length, 0);
  const at = (d: number) => Object.fromEntries([RAPTOR, STEGO, ANKYLO, SPINO, REX].map((t) => [t, count(world(d), t)]));
  assert.deepEqual(at(14), { [RAPTOR]: 3, [STEGO]: 3, [ANKYLO]: 0, [SPINO]: 0, [REX]: 0 });
  assert.equal(count(world(28), ANKYLO), 2);
  assert.equal(count(world(42), SPINO), 2);
  assert.equal(count(world(55), REX), 0);
  assert.equal(Object.keys(world(56).bosses).length, 11);
  assert.equal(Object.keys(world(0, true).bosses).length, 11);
  assert.deepEqual(BOSS_SCHEDULE.map((s) => s.typeId), WORLD_RALLY_TARGETS.map((t) => t.targetId));
});

test('Nächste Freischaltung: Zeitpunkt, am Ende keiner', () => {
  assert.equal(nextBossUnlockAt(T0, T0), T0 + 14 * DAY);
  assert.equal(nextBossUnlockAt(T0, T0 + 14 * DAY), T0 + 28 * DAY);
  assert.equal(nextBossUnlockAt(T0, T0 + 56 * DAY), null);
});

test('Serveralter zählt ab dem gespeicherten Start, auch nach dem Laden', () => {
  const w = world(20);
  const loaded = sanitizeBossWorld(JSON.parse(JSON.stringify(w)), T0 + 40 * DAY);
  assert.equal(loaded.startedAt, T0);
  assert.deepEqual(loaded.bosses, w.bosses);
});

test('Ziel für die Rallye: Werte vom Typ, Ort vom Boss auf der Karte', () => {
  const w = world(14);
  const boss = w.bosses[`${RAPTOR}_1`];
  const t = bossRallyTarget(w, { targetId: boss.id, power: 1, rewardResources: { meat: 1e9 } });
  assert.ok(t.ok);
  assert.equal(t.target.power, WORLD_RALLY_TARGETS[0].power);
  assert.deepEqual(t.target.rewardResources, WORLD_RALLY_TARGETS[0].rewardResources);
  assert.equal(t.target.x, Math.round((boss.xPct / 100) * 1200));
  for (const id of [RAPTOR, 'map_dino_3_lv4', `${REX}_1`, 'constructor', '']) assert.equal(bossRallyTarget(w, { targetId: id }).ok, false, id);
});

test('Ein Boss, eine Rallye', () => {
  const w = world(14);
  const id = `${RAPTOR}_1`;
  w.bosses[id].rallyId = 'r1';
  assert.equal(bossRallyTarget(w, { targetId: id }).ok, false);
});

test('Niederlage oder verschwundene Rallye: Boss bleibt stehen und ist wieder frei', () => {
  for (const rally of [resolved('r1', false, T0 + 14 * DAY), undefined]) {
    const w = world(14);
    const id = `${RAPTOR}_1`;
    const { xPct, yPct } = w.bosses[id];
    w.bosses[id].rallyId = 'r1';
    settleBosses(w, () => rally, T0 + 14 * DAY + 1000, [], rnd());
    assert.deepEqual([w.bosses[id].rallyId, w.bosses[id].xPct, w.bosses[id].yPct], [undefined, xPct, yPct]);
    assert.equal(visibleBosses(w).length, 6);
  }
});

test('Laufende Rallye: nichts ändert sich', () => {
  const w = world(14);
  w.bosses[`${RAPTOR}_1`].rallyId = 'r1';
  assert.equal(settleBosses(w, () => running('r1'), T0 + 14 * DAY, [], rnd()), false);
  assert.equal(w.bosses[`${RAPTOR}_1`].rallyId, 'r1');
});

test('Sieg: verschwindet 30 Minuten und erscheint woanders neu', () => {
  assert.equal(BOSS_RESPAWN_MS, 30 * 60_000);
  const w = world(14);
  const id = `${RAPTOR}_1`;
  const before = { ...w.bosses[id] };
  const t = T0 + 14 * DAY;
  w.bosses[id].rallyId = 'r1';
  assert.equal(settleBosses(w, () => resolved('r1', true, t), t + 1000, [], rnd()), true);
  assert.equal(visibleBosses(w).length, 5);
  assert.equal(bossRallyTarget(w, { targetId: id }).ok, false);
  settleBosses(w, () => undefined, t + BOSS_RESPAWN_MS - 1, [], rnd());
  assert.equal(visibleBosses(w).length, 5);
  const r = rnd(); r(); r(); r(); r();
  settleBosses(w, () => undefined, t + BOSS_RESPAWN_MS, [], r);
  assert.equal(visibleBosses(w).length, 6);
  assert.equal(w.bosses[id].spawnVersion, before.spawnVersion + 1);
  assert.notDeepEqual([w.bosses[id].xPct, w.bosses[id].yPct], [before.xPct, before.yPct]);
});
