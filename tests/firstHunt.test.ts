/** Die erste Jagd: Was die Einsteiger-Führung verlangt, muss für einen sicheren Sieg reichen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { huntSquadPower } from '../src/shared/combatPower.ts';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { resolveHunt } from '../src/shared/huntRules.ts';
import { MISSIONS, type MissionInput } from '../src/shared/missionRules.ts';

const species = (id: string) => DINO_SPECIES.find((s) => s.id === id)!;
const comp = species('compsognathus');
const riders = (dinorider: number) => ({ slinger: 0, clubman: 0, dinorider });
/** Jagd eines neuen Spielers ohne Helden, mit so viel Pech wie möglich. */
const unlucky = (count: number, level: number) =>
  resolveHunt(comp, level, huntSquadPower([], riders(count), comp, {}, undefined, 0).total, riders(count), () => 0.999999);

test('Die Dinoreiter aus Ziel 13 besiegen einen Compsognathus der Stufe 1 auch mit Pech und ohne Verluste', () => {
  const train = MISSIONS.find((m) => m.id === 'train_10')!;
  assert.deepEqual(train.target, { kind: 'train', troopType: 'dinorider' });
  const done = (troopsTotal: number) => train.done({ troopsTotal } as MissionInput);
  assert.deepEqual([done(9), done(10)], [false, true]);
  const hunt = unlucky(10, 1);
  assert.equal(hunt.victory, true);
  assert.equal(hunt.troopsLost.dinorider, 0);
});

test('Ab so vielen Dinoreitern ohne Helden ist der Sieg sicher: 8, 96 und 429', () => {
  for (const [level, need] of [[1, 8], [2, 96], [3, 429]]) {
    assert.deepEqual([unlucky(need - 1, level).victory, unlucky(need, level).victory], [false, true], `Stufe ${level}`);
  }
});

test('Compsognathus: eigene Stärken je Stufe (Entscheidung des Auftraggebers vom 27.12.2026)', () => {
  assert.deepEqual([1, 2, 3].map((level) => getDinoCombatPower(comp, level)), [300, 4000, 18000]);
});

test('Alle anderen Arten behalten ihre Stärke, auch auf Boss-Stufen', () => {
  for (const s of DINO_SPECIES.filter((x) => x !== comp)) {
    for (let level = 1; level <= 30; level++) {
      const before = Math.round((480 + level * 310 + Math.pow(level, 2.15) * 85) * (s.powerFactor * 1.5) * 16);
      assert.equal(getDinoCombatPower(s, level), before, `${s.id} Stufe ${level}`);
    }
  }
});

test('Mehr Stufe heißt immer mehr Stärke, und schon der schwächste Raptor ist stärker als jeder Compsognathus', () => {
  for (const s of DINO_SPECIES) {
    for (let level = 2; level <= 30; level++) assert.ok(getDinoCombatPower(s, level) > getDinoCombatPower(s, level - 1), `${s.id} Stufe ${level}`);
  }
  assert.ok(getDinoCombatPower(species('velociraptor'), 3) > getDinoCombatPower(comp, 3));
});
