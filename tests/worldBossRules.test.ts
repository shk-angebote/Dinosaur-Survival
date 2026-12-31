import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_BOSS, addWorldBossAttack, attackDamage, damageLeftForAccount, effectiveStrength, lowerMedian, newWorldBoss, personalTier,
  productionReward, woundedCount, worldBossRanking, worldBossRewards, worldBossSize, worldBossWindow, type WorldBossState,
} from '../src/shared/worldBossRules.ts';

const SAT = Date.UTC(2027, 0, 2, 12); // Samstag
const HOUR = 3_600_000;
const hit = (s: WorldBossState, uid: string, damage: number, allianceId?: string, strength = damage) =>
  addWorldBossAttack(s, { uid, damage, strength, allianceId, atMs: SAT + HOUR });

test('Fenster: Samstag 12 Uhr bis Sonntag 20 Uhr Weltzeit', () => {
  assert.deepEqual(worldBossWindow(SAT), { open: true, startsAt: SAT, endsAt: SAT + 32 * HOUR });
  assert.equal(worldBossWindow(SAT - 1).open, false);
  assert.equal(worldBossWindow(SAT - 1).startsAt, SAT);
  assert.equal(worldBossWindow(SAT + 32 * HOUR - 1).open, true);
  assert.deepEqual(worldBossWindow(SAT + 32 * HOUR), { open: false, startsAt: SAT + 7 * 24 * HOUR, endsAt: SAT + 7 * 24 * HOUR + 32 * HOUR });
  assert.equal(new Date(worldBossWindow(Date.UTC(2027, 0, 6)).startsAt).getUTCDay(), 6);
});

test('Lebenspunkte: die beiden heutigen Welten', () => {
  assert.equal(lowerMedian([644794, 3680, 2625, 2461]), 2625);
  const w1 = worldBossSize([644794, 3680, 2625, 2461]);
  assert.equal(w1.cap, 5250);
  assert.ok(w1.hp > 31_000 && w1.hp < 32_500, String(w1.hp));
  const w2 = worldBossSize([4688548, 4685128, 41791, 4545, 4545, 4140, 4140, 100]);
  assert.ok(w2.hp > 128_000 && w2.hp < 136_000, String(w2.hp));
});

test('Lebenspunkte: allein, niemand, und Stärke über der Grenze wächst nur schwach', () => {
  assert.equal(worldBossSize([10_000]).hp, 18_000);
  assert.equal(worldBossSize([]).hp, WORLD_BOSS.minHp);
  assert.equal(effectiveStrength(5250, 5250), 5250);
  assert.equal(effectiveStrength(10_500, 5250), 5775);
});

test('Ein Konto macht höchstens 60 % der Lebenspunkte, auch mit zweitem Charakter; allein ohne Grenze', () => {
  const s = newWorldBoss(SAT, [1000, 1000]);
  const max = Math.round(s.hp * 0.6);
  assert.equal(hit(s, 'a', max - 100), max - 100);
  assert.equal(hit(s, 'a_c2', 500), 100);
  assert.equal(damageLeftForAccount(s, 'a'), 0);
  assert.equal(hit(s, 'a', 50), 0);
  assert.equal(s.fighters.a.attacks, 2);
  assert.equal(s.defeatedAt, undefined);
  hit(s, 'b', s.hp);
  assert.equal(s.defeatedAt, SAT + HOUR);
  assert.equal(damageLeftForAccount(newWorldBoss(SAT, [1000]), 'a'), Infinity);
});

test('Schaden, Verwundete, Stufen', () => {
  assert.equal(attackDamage(1000, 2000, 0), 900);
  assert.equal(attackDamage(1000, 2000, 1), 1100);
  assert.equal(woundedCount(1000, 2700, 2700), 50);
  assert.equal(woundedCount(10_000, 2700, 2700), 270);
  assert.equal(woundedCount(10_000, 2700, 12), 12);
  assert.equal(woundedCount(10, 2700, 2700), 0);
  assert.deepEqual([0, 999, 1000, 2000, 4000, 10 ** 9].map(personalTier), [0, 0, 1, 2, 3, 10]);
  assert.deepEqual(productionReward({ meat: 4000, wood: 0, stone: 10 ** 9, fur: 100 }, 60, 750), { meat: 4000, wood: 750, stone: 200_000, fur: 750 });
  assert.equal(productionReward({ meat: 4000, wood: 0, stone: 0, fur: 0 }, 0, 0).meat, 0);
});

test('Belohnungen: Platz, Allianz und Sieg nur für den besten Charakter; wenige Teilnehmer halbieren', () => {
  const s = newWorldBoss(SAT, [4000, 4000, 4000]);
  hit(s, 'a', 2400, 'X');
  hit(s, 'a', 2400, 'X');
  hit(s, 'a_c2', 1200, 'X');
  hit(s, 'b', 2000, 'X');
  hit(s, 'c', 1600, 'Y');
  s.defeatedAt = SAT + HOUR;
  assert.deepEqual(worldBossRanking(s).map((e) => e.uid), ['a', 'b', 'c', 'a_c2']);
  const r = worldBossRewards(s);
  // a: Stufe 3 (4800 Schaden), Platz 1 halbiert, Allianz 1, Sieg mit 2 Angriffen
  assert.equal(r.a.tier, 3);
  assert.equal(r.a.place, 1);
  assert.equal(r.a.alliancePlace, 1);
  assert.equal(r.a.defeatBonus, true);
  assert.equal(r.a.sapphires, 30 + 30 + 20);
  assert.equal(r.a.goldenBones, 1 + 2 + 1 + 2);
  assert.equal(r.a.speedups, 2);
  assert.equal(r.a.minutes, 45 + 30);
  assert.equal(r.a.minEach, 2250 + 1500);
  assert.equal(r.b.defeatBonus, false, 'nur ein Angriff');
  assert.equal(r.c.alliancePlace, 0, 'allein in der Allianz');
  assert.deepEqual([r.a_c2.place, r.a_c2.alliancePlace, r.a_c2.sapphires, r.a_c2.tier], [0, 0, 0, 1]);
});

test('Ab 5 Teilnehmern gibt es die vollen Platzbelohnungen', () => {
  const s = newWorldBoss(SAT, [1000, 1000, 1000, 1000, 1000]);
  ['a', 'b', 'c', 'd', 'e'].forEach((u, i) => hit(s, u, 500 - i * 10));
  const r = worldBossRewards(s);
  assert.deepEqual([r.a.sapphires, r.b.sapphires, r.c.sapphires, r.d.sapphires], [60, 45, 30, 20]);
});
