/** Die erste Jagd: Was die Einsteiger-Führung verlangt, muss für einen sicheren Sieg reichen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { huntSquadPower } from '../src/shared/combatPower.ts';
import { DINO_SPECIES, dinoResourceFactor, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { pickHuntTarget, resolveHunt } from '../src/shared/huntRules.ts';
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

test('Der passende Dino ist der nächste, den der Trupp sicher und ohne Verluste besiegt', () => {
  const dinos = [
    { id: 'zu stark', ratio: 0.9, travelSec: 20 },
    { id: 'Sieg mit Verlusten', ratio: 1.34, travelSec: 30 },
    { id: 'weit weg', ratio: 40, travelSec: 90 },
    { id: 'passt', ratio: 1.35, travelSec: 60 },
  ];
  assert.equal(pickHuntTarget(dinos)?.id, 'passt');
});

test('Reicht der Trupp für keinen, ist es der schwächste, bei Gleichstand der nächste; ohne Dinos keiner', () => {
  const dinos = [
    { id: 'nah, aber stark', ratio: 0.01, travelSec: 10 },
    { id: 'schwach und weit', ratio: 0.47, travelSec: 80 },
    { id: 'schwach und nah', ratio: 0.47, travelSec: 50 },
  ];
  assert.equal(pickHuntTarget(dinos)?.id, 'schwach und nah');
  assert.equal(pickHuntTarget([]), undefined);
});

test('Ab so vielen Dinoreitern ohne Helden ist der Sieg sicher: 8, 96 und 429', () => {
  for (const [level, need] of [[1, 8], [2, 96], [3, 429]]) {
    assert.deepEqual([unlucky(need - 1, level).victory, unlucky(need, level).victory], [false, true], `Stufe ${level}`);
  }
});

test('Compsognathus: eigene Stärken je Stufe (Entscheidung des Auftraggebers vom 27.12.2026)', () => {
  assert.deepEqual([1, 2, 3].map((level) => getDinoCombatPower(comp, level)), [300, 4000, 18000]);
});

test('Rohstoffbeute: beim Compsognathus wie immer, sonst wächst sie mit der Stufe', () => {
  assert.deepEqual([1, 2, 3].map((level) => Math.round(dinoResourceFactor(comp, level) * 100) / 100), [1, 1.14, 1.28]);
  assert.equal(dinoResourceFactor(species('velociraptor'), 3), 12);
  assert.equal(dinoResourceFactor(species('tyrannosaurus'), 25), 142);
});

test('Jagd: Die Beute kommt mit dem Stufenfaktor an, Gegenstände wachsen nicht mit', () => {
  const ankylo = species('ankylosaurus');
  const none = { slinger: 0, clubman: 0, dinorider: 0 };
  const loot = resolveHunt(ankylo, 19, 1e9, none, () => 0);
  const entry = (key: string) => ankylo.lootTable.find((l) => l.resKey === key || l.itemKey === key)!;
  assert.equal(loot.resources.meat, Math.round(entry('meat').min * 1.56 * 76));
  assert.equal(loot.items.goldenBones, entry('goldenBones').min);
});

test('Mehr Stufe heißt immer mehr Stärke, und schon der schwächste Raptor ist stärker als jeder Compsognathus', () => {
  for (const s of DINO_SPECIES) {
    for (let level = 2; level <= 30; level++) assert.ok(getDinoCombatPower(s, level) > getDinoCombatPower(s, level - 1), `${s.id} Stufe ${level}`);
  }
  assert.ok(getDinoCombatPower(species('velociraptor'), 3) > getDinoCombatPower(comp, 3));
});
