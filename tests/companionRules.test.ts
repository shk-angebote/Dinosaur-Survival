/** Regeln der Begleiter: Chancen, Garantie, Stufen, Ausrüstung, Deckel und bereinigte Stände. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPANIONS, COMPANION_CAP, COMPANION_IDS, COMPANION_MAX_LEVEL, COMPANION_SLOTS, COMPANION_STATS, GEAR_LEVEL_CAP, RECRUIT_ODDS, RECRUIT_PITY,
  cleanCompanionMarch, companionAttackPct, companionBonus, companionLevelCap, companionLossFactor, companionPower, companionsPower, nextStarPartCost, withStarPart, gatherSupply, gearTierCap, passiveRank,
  boostSupply, rollCompanion, rollExtra, sanitizeCompanions, SKILL_ACTIVE_MS, SKILL_COOLDOWN_MS, activeCompanion, withCompanionCapacity, withCompanionSpeed, type CompanionStateDTO, type CompanionId,
} from '../src/shared/companionRules.ts';

const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const full = (id: CompanionId): CompanionStateDTO => ({
  unlocked: true, level: 30, stars: 5, starTier: 0, fragments: 0, skillReadyAt: 0, skin: 'natural',
  gear: Object.fromEntries(COMPANION_SLOTS.map((s, i) => [s, { tier: 5, level: 20, ...(i ? {} : { extra: Object.keys(COMPANIONS[id].base)[0] }) }])),
} as CompanionStateDTO);

test('Rekrutieren hält die angezeigten Chancen ein', () => {
  assert.equal(Object.values(RECRUIT_ODDS).reduce((a, b) => a + b), 100);
  const rand = seeded(7);
  const seen = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const n = 60_000;
  for (let i = 0; i < n; i++) seen[COMPANIONS[rollCompanion(0, rand)].rarity]++;
  for (const r of [1, 2, 3, 4] as const) assert.ok(Math.abs((seen[r] / n) * 100 - RECRUIT_ODDS[r]) < 0.7, `Seltenheit ${r}: ${seen[r]}`);
});

test('Der 50. Versuch ist sicher legendär, der 49. nicht', () => {
  assert.equal(COMPANIONS[rollCompanion(RECRUIT_PITY - 1, () => 0)].rarity, 4);
  assert.equal(COMPANIONS[rollCompanion(RECRUIT_PITY - 2, () => 0)].rarity, 1);
});

test('Voll ausgebaut bleibt jeder Wert unter dem Deckel, mit Spezialfähigkeit ist er höher', () => {
  for (const id of COMPANION_IDS) {
    const plain = companionBonus(id, full(id));
    const skill = companionBonus(id, full(id), true);
    for (const s of COMPANION_STATS) assert.ok((skill[s] ?? 0) <= COMPANION_CAP[s]);
    const main = Object.keys(COMPANIONS[id].base)[0] as 'attack';
    assert.ok(plain[main]! >= COMPANION_CAP[main] * 0.55, `${id}: ${main} ${plain[main]}`);
    assert.ok(skill[main]! > plain[main]!, `${id}: Fähigkeit wirkungslos (${plain[main]})`);
  }
});

test('Jede Stufe, jeder Stern und jedes Teil machen stärker', () => {
  const sum = (p: CompanionStateDTO) => Object.values(companionBonus('wolf', p)).reduce((a, b) => a + b, 0);
  const p: CompanionStateDTO = { ...full('wolf'), level: 1, stars: 0, gear: {} };
  assert.ok(sum(p) > 0);
  assert.ok(sum({ ...p, level: 10 }) > sum(p));
  assert.ok(sum({ ...p, stars: 1 }) > sum(p));
  for (const id of COMPANION_IDS) {
    let at = { ...full(id), stars: 0, starTier: 0, gear: {} };
    for (let i = 0; i < 25; i++) {
      const next = { ...at, ...withStarPart(at) };
      assert.ok(companionPower(id, next) > companionPower(id, at), id);
      for (const [s, v] of Object.entries(companionBonus(id, at))) assert.ok(companionBonus(id, next)[s as 'attack']! >= v, `${id} ${s}`);
      at = next;
    }
    assert.equal(at.stars, 5);
    assert.equal(nextStarPartCost(at), undefined);
  }
  assert.ok(sum({ ...p, gear: { collar: { tier: 1, level: 0 } } }) > sum(p));
});

test('Stall-Stufen geben Training und Farben frei, passive Fähigkeiten kommen mit 5/10/20', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(companionLevelCap), [0, 5, 10, 15, 20, COMPANION_MAX_LEVEL]);
  assert.deepEqual([1, 2, 3, 4, 5].map(gearTierCap), [0, 0, 2, 4, 5]);
  assert.deepEqual([4, 5, 14, 15].map((l) => passiveRank(0, l)), [0, 1, 1, 2]);
});

test('Wirkung im Kampf', () => {
  assert.equal(companionAttackPct({ attack: 10, lethality: 8 }, 'players'), 10);
  assert.equal(companionAttackPct({ attack: 10, lethality: 10 }, 'dinos'), 13);
  assert.equal(companionAttackPct(undefined, 'dinos'), 0);
  assert.ok(Math.abs(companionLossFactor({ defense: 10, health: 10 }) - 0.81) < 1e-9);
  assert.equal(companionLossFactor({ defense: 25, health: 20 }), 0.66);
  assert.equal(companionLossFactor(undefined), 1);
  assert.equal(withCompanionCapacity(1000, { capacity: 10 }), 1100);
  assert.equal(withCompanionSpeed(120, { march: 20 }), 100);
});

test('Kaputte Stände werden bereinigt', () => {
  const c = sanitizeCompanions({
    pity: 999, active: 'wolf',
    pets: { wolf: { unlocked: true, level: 99, stars: 9, starTier: 3, fragments: -5, skin: 'ember', gear: { collar: { tier: 1, level: 50, extra: 'attack' }, x: {} } }, bear: { level: 20, stars: 4, gear: { collar: { tier: 5 } } }, drache: {} },
  });
  assert.deepEqual(Object.keys(c.pets), COMPANION_IDS);
  assert.equal(c.pity, RECRUIT_PITY - 1);
  assert.equal(c.active, 'wolf');
  assert.deepEqual(c.pets.wolf, { unlocked: true, level: 30, stars: 5, starTier: 0, fragments: 0, gear: { collar: { tier: 1, level: GEAR_LEVEL_CAP[1] } }, skillReadyAt: 0, skin: 'ember' });
  assert.deepEqual(c.pets.bear, { unlocked: false, level: 1, stars: 0, starTier: 0, fragments: 0, gear: {}, skillReadyAt: 0, skin: 'natural' });
  assert.equal(sanitizeCompanions({ active: 'bear' }).active, undefined);
  assert.deepEqual(sanitizeCompanions(sanitizeCompanions(c)), c);
  assert.equal(cleanCompanionMarch({ id: '__proto__' }), undefined);
  assert.deepEqual(cleanCompanionMarch({ id: 'wolf', bonus: { attack: 900, quatsch: 5 } }), { id: 'wolf', skill: false, bonus: { attack: COMPANION_CAP.attack } });
});

test('Nur der gewählte Begleiter wirkt, seine Fähigkeit genau eine Stunde', () => {
  const now = 1_800_000_000_000;
  const c = sanitizeCompanions({ active: 'wolf', pets: { wolf: { unlocked: true, level: 10, skillReadyAt: now + SKILL_COOLDOWN_MS }, bear: { unlocked: true } } });
  const at = (ms: number) => activeCompanion(c, ms)!;
  assert.deepEqual([at(now).id, at(now).skill, at(now + SKILL_ACTIVE_MS - 1).skill, at(now + SKILL_ACTIVE_MS).skill], ['wolf', true, true, false]);
  assert.deepEqual(at(now).bonus, companionBonus('wolf', c.pets.wolf, true));
  assert.equal(activeCompanion({ ...c, active: undefined }, now), undefined);
  assert.equal(activeCompanion(undefined, now), undefined);
});

test('Zusatzwert wechselt immer', () => {
  for (let i = 0; i < 50; i++) assert.ok(!['attack', 'march'].includes(rollExtra({ collar: { tier: 3, level: 0, extra: 'attack' }, legs: { tier: 3, level: 0, extra: 'march' } }, Math.random)));
});

test('Wer kaum sammelt, bekommt keine Steine', () => {
  assert.deepEqual(gatherSupply(8, 0.01), {});
  assert.deepEqual(gatherSupply(8, 1), { companionStone: 9 });
});

test('Voll ausgebaut bleibt der Zuschlag gegen Dinos bei höchstens 30 %, der Bär braucht seine Fähigkeit auch auf Märschen', () => {
  for (const id of COMPANION_IDS) assert.ok(companionAttackPct(companionBonus(id, full(id), true), 'dinos') <= 30, id);
  assert.ok(companionLossFactor(companionBonus('bear', full('bear'), true)) < companionLossFactor(companionBonus('bear', full('bear'))));
});

test('Beute- und Sammelbonus wirken auch auf kleine Mengen Stallmaterial', () => {
  assert.deepEqual(boostSupply({ companionLeather: 3 }, 18, () => 0), { companionLeather: 3 });
  assert.deepEqual(boostSupply({ companionLeather: 3 }, 18, () => 0.5), { companionLeather: 4 });
  assert.deepEqual(boostSupply({ companionLeather: 3 }, undefined, () => 0.9), { companionLeather: 3 });
});

// ---------------------------------------------------------------- Kampfkraft

const petState = (level: number, stars: number, gear: object = {}) => sanitizeCompanions({ pets: { wolf: { unlocked: true, level, stars, gear } } }).pets.wolf;

test('Begleiterkraft: alle voll ausgebaut rund 60 Mio., ein frischer bleibt klein, gesperrte zählen nicht', () => {
  const gear = Object.fromEntries(COMPANION_SLOTS.map((s) => [s, { tier: 5, level: 20 }]));
  const full = sanitizeCompanions({ pets: Object.fromEntries(COMPANION_IDS.map((id) => [id, { unlocked: true, level: 30, stars: 5, gear }])) });
  assert.ok(Math.abs(companionsPower(full) - 60_000_000) < 1_000_000, String(companionsPower(full)));
  assert.equal(companionsPower(full), COMPANION_IDS.reduce((s, id) => s + companionPower(id, full.pets[id]), 0));
  for (const id of COMPANION_IDS) assert.ok(companionPower(id, petState(1, 0)) < 500, id);
  assert.equal(companionPower('wolf', { ...petState(30, 5), unlocked: false }), 0);
  assert.equal(companionsPower(undefined), 0);
});

test('Begleiterkraft: Stufe, Stern, Farbe, Verbesserung und Seltenheit zählen jeweils mehr', () => {
  const kk = (...a: Parameters<typeof petState>) => companionPower('wolf', petState(...a));
  for (let l = 1; l < 30; l++) assert.ok(kk(l + 1, 0) > kk(l, 0));
  for (let s = 0; s < 5; s++) assert.ok(kk(10, s + 1) > kk(10, s));
  for (const t of [1, 2, 3, 4]) assert.ok(kk(10, 0, { head: { tier: t + 1, level: 4 * t } }) > kk(10, 0, { head: { tier: t, level: 4 * t } }), 'Farbe ' + t);
  assert.ok(kk(10, 0, { head: { tier: 1, level: 1 } }) > kk(10, 0, { head: { tier: 1, level: 0 } }));
  assert.ok(companionPower('sabertooth', petState(10, 1)) > companionPower('bear', petState(10, 1)));
  assert.ok(companionPower('bear', petState(10, 1)) > companionPower('boar', petState(10, 1)));
});
