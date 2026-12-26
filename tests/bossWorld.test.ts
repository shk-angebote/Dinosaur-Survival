import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_RESPAWN_MS, BOSS_SCHEDULE, bossSlots, nextBossUnlockAt } from '../src/shared/bossRules.ts';
import { bossRallyTarget, cancelLoneRallies, ensureBosses, resolveBossRallies, sanitizeBossWorld, settleBosses, visibleBosses } from '../src/server/bossWorld.ts';
import { evaluateRallyCombat, WORLD_RALLY_TARGETS } from '../src/shared/rallyEngine.ts';
import { bossMarchMs } from '../src/shared/bossRules.ts';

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

const BOSS = `${RAPTOR}_1`;
/** Reicht sicher gegen den ersten Boss. */
const WIN = WORLD_RALLY_TARGETS[0].power * 2;
const NOW = T0 + 14 * DAY;
/** Rallye, die zum Zeitpunkt `arrives` beim Boss ankommt. */
const rally = (w: ReturnType<typeof world>, rallyId: string, arrives: number, power: number, targetId = BOSS) => {
  const t = bossRallyTarget(w, { targetId });
  assert.ok(t.ok);
  return {
    rallyId, status: 'gathering', createdAt: arrives - 120_000, gatherEndsAt: arrives - 60_000, marchDurationMs: 60_000, returnDurationMs: 60_000,
    target: t.target, bossSpawn: w.bosses[targetId].spawnVersion, battleResult: null,
    participants: [{ playerId: rallyId, troops: { slinger: 100, rider: 0, clubber: 0 }, power }],
  } as any;
};
const run = (w: ReturnType<typeof world>, rallies: any[], now: number) => resolveBossRallies(w, rallies, now, evaluateRallyCombat);

test('Mehrere Rallyes auf denselben Boss sind erlaubt', () => {
  const w = world(14);
  rally(w, 'r1', NOW, WIN);
  assert.equal(bossRallyTarget(w, { targetId: BOSS }).ok, true);
});

test('Wer zuerst ankommt und gewinnt, bekommt die Beute; die spätere Rallye geht leer und ohne Verluste aus', () => {
  const w = world(14);
  const late = rally(w, 'spaet', NOW + 5000, WIN);
  const early = rally(w, 'frueh', NOW, WIN);
  const done = run(w, [late, early], NOW + 10_000);
  assert.deepEqual(done.map((r) => r.rallyId), ['frueh', 'spaet']);
  const [first, second] = done.map((r) => r.battleResult!);
  assert.equal(first.victory, true);
  assert.ok(first.participantOutcomes.frueh.loot.meat > 0);
  assert.equal(second.victory, false);
  assert.equal(second.missed, true);
  assert.deepEqual(second.participantOutcomes.spaet.loot, { meat: 0, wood: 0, stone: 0, fur: 0 });
  assert.equal(second.participantOutcomes.spaet.surviving.slinger, 100);
  assert.deepEqual([second.participantOutcomes.spaet.wounded.slinger, second.participantOutcomes.spaet.dead.slinger], [0, 0]);
  assert.equal(w.bosses[BOSS].respawnAt, NOW + 10_000 + BOSS_RESPAWN_MS);
});

test('Verliert die erste Rallye, darf die zweite noch kämpfen', () => {
  const w = world(14);
  const done = run(w, [rally(w, 'schwach', NOW, 10), rally(w, 'stark', NOW + 1000, WIN)], NOW + 2000);
  assert.deepEqual(done.map((r) => [r.battleResult!.victory, Boolean(r.battleResult!.missed)]), [[false, false], [true, false]]);
});

test('Noch nicht angekommene und fremde Rallyes bleiben unberührt', () => {
  const w = world(14);
  const open = rally(w, 'unterwegs', NOW + 1000, WIN);
  const other = { ...rally(w, 'ohne', NOW, WIN), bossSpawn: undefined };
  assert.deepEqual(run(w, [open, other], NOW), []);
  assert.equal(w.bosses[BOSS].respawnAt, undefined);
});

test('Ist der Boss inzwischen woanders neu erschienen, gilt die alte Rallye als zu spät', () => {
  const w = world(14);
  const old = rally(w, 'alt', NOW, WIN);
  w.bosses[BOSS].spawnVersion += 1;
  assert.equal(run(w, [old], NOW)[0].battleResult!.missed, true);
  assert.equal(w.bosses[BOSS].respawnAt, undefined);
});

test('Nach dem Sieg: 30 Minuten weg, dann woanders neu', () => {
  assert.equal(BOSS_RESPAWN_MS, 30 * 60_000);
  const w = world(14);
  const before = { ...w.bosses[BOSS] };
  run(w, [rally(w, 'r1', NOW, WIN)], NOW);
  assert.equal(visibleBosses(w).length, 5);
  assert.equal(bossRallyTarget(w, { targetId: BOSS }).ok, false);
  assert.equal(settleBosses(w, NOW + BOSS_RESPAWN_MS - 1, [], rnd()), false);
  const r = rnd(); r(); r(); r(); r();
  assert.equal(settleBosses(w, NOW + BOSS_RESPAWN_MS, [], r), true);
  assert.equal(visibleBosses(w).length, 6);
  assert.equal(w.bosses[BOSS].spawnVersion, before.spawnVersion + 1);
  assert.notDeepEqual([w.bosses[BOSS].xPct, w.bosses[BOSS].yPct], [before.xPct, before.yPct]);
});

test('Marschzeit zum Boss wächst mit der Entfernung vom Dorf des Anführers', () => {
  const boss = { x: 600, y: 600 };
  assert.equal(bossMarchMs({ tileX: 600, tileY: 600 }, boss), 30_000);
  assert.equal(bossMarchMs({ tileX: 600, tileY: 700 }, boss), 80_000);
  assert.equal(bossMarchMs({ tileX: 300, tileY: 200 }, boss), 280_000);
});

test('Ohne bekannte Dorf-Position zählt der Startplatz', () => {
  const boss = { x: 240, y: 940 };
  assert.equal(bossMarchMs(undefined, boss), 30_000);
  assert.equal(bossMarchMs({ tileX: Number.NaN, tileY: 5 }, boss), 30_000);
});

test('Nur der Starter: nach der Sammelzeit wird die Rallye storniert, ohne Kampf und Verluste', () => {
  const w = world(14);
  const r = rally(w, 'allein', NOW + 60_000, WIN); // Sammelzeit endet genau jetzt
  assert.deepEqual(cancelLoneRallies([r], NOW - 1), []);
  const [done] = cancelLoneRallies([r], NOW);
  assert.equal(done.status, 'resolved');
  const br = done.battleResult!;
  assert.equal(br.cancelled, true);
  assert.equal(br.victory, false);
  assert.equal(br.returnEndsAt, NOW); // Truppen sofort frei
  assert.equal(br.participantOutcomes.allein.surviving.slinger, 100);
  assert.deepEqual(br.participantOutcomes.allein.loot, { meat: 0, wood: 0, stone: 0, fur: 0 });
  assert.equal(w.bosses[BOSS].respawnAt, undefined);
  assert.deepEqual(run(w, [done], NOW + 120_000), []);
});

test('Mit einem Mitstreiter läuft die Rallye weiter; fertige und fremde bleiben unberührt', () => {
  const w = world(14);
  const two = rally(w, 'zwei', NOW + 60_000, WIN);
  two.participants.push({ playerId: 'b', troops: { slinger: 1, rider: 0, clubber: 0 }, power: 1 });
  const resolved = { ...rally(w, 'alt', NOW + 60_000, WIN), status: 'resolved' };
  const other = { ...rally(w, 'ohne', NOW + 60_000, WIN), bossSpawn: undefined };
  assert.deepEqual(cancelLoneRallies([two, resolved, other], NOW + 1), []);
});
