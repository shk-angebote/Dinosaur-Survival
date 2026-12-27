/** Siegchance und Verluste der Jagd: Ein hoffnungsloser Trupp gewinnt nie, und eine Niederlage kostet immer jemanden. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { huntSquadPower } from '../src/shared/combatPower.ts';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { HUNT_HOPELESS_RATIO, HUNT_SAFE_RATIO, huntWinChance, resolveHunt } from '../src/shared/huntRules.ts';

const species = (id: string) => DINO_SPECIES.find((s) => s.id === id)!;
const comp = species('compsognathus');
const troops = (slinger: number, clubman = 0, dinorider = 0) => ({ slinger, clubman, dinorider });
/** Niederlage gegen einen Dino mit dem 0,6-Fachen seiner Kraft. */
const lose = (squad: ReturnType<typeof troops>) => resolveHunt(comp, 1, getDinoCombatPower(comp, 1) * 0.6, squad, () => 0.99);

test('Siegchance: sicher ab gleicher Kraft, darunter immer kleiner, unter der Hälfte keine', () => {
  assert.equal(HUNT_HOPELESS_RATIO, 0.5);
  const at = (ratio: number) => Math.round(huntWinChance(ratio) * 100);
  assert.deepEqual([2, 1, 0.99, 0.86, 0.72, 0.71, 0.5, 0.4999, 0.1, 0].map(at), [100, 100, 97, 60, 20, 8, 8, 0, 0, 0]);
});

test('Ein einzelner Soldat gewinnt nie gegen den stärksten Dino, auch mit allem Glück', () => {
  const rex = species('tyrannosaurus');
  const one = troops(0, 0, 1);
  const out = resolveHunt(rex, 25, huntSquadPower([], one, rex, {}, undefined, 0).total, one, () => 0);
  assert.equal(out.victory, false);
  assert.deepEqual([out.resources, out.items, out.xp], [{}, {}, 0]);
  assert.deepEqual(out.troopsLost, one);
});

test('Eine Niederlage kostet ein Viertel, bei winzigen Trupps einen Soldaten der größten Gruppe', () => {
  assert.deepEqual(lose(troops(1)).troopsLost, troops(1));
  assert.deepEqual(lose(troops(1, 2)).troopsLost, troops(0, 1));
  assert.deepEqual(lose(troops(3, 3, 3)).troopsLost, troops(1));
  assert.deepEqual(lose(troops(8, 0, 4)).troopsLost, troops(2, 0, 1));
  assert.deepEqual(lose(troops(0)).troopsLost, troops(0), 'ohne Soldaten verliert niemand');
  assert.deepEqual(resolveHunt(comp, 1, getDinoCombatPower(comp, 1), troops(3), () => 0.5).troopsLost, troops(0), 'ein Sieg kostet so wenig wie bisher');
});

test('Browser: gleiche Siegchance, und das Jagdfenster sagt, wenn es keine gibt', () => {
  const game = readFileSync(new URL('../src/game/gameRuntime.js', import.meta.url), 'utf8');
  assert.ok(game.includes('const winChance = huntWinChance(ratio);'));
  const verdict = game.slice(game.indexOf('          const verdict =\n'.replace('\n', game.includes('\r\n') ? '\r\n' : '\n')));
  const label = new Function('ratio', 'totalSelectedSoldiers', 'HUNT_SAFE_RATIO', 'HUNT_HOPELESS_RATIO', `${verdict.slice(0, verdict.indexOf(';') + 1)} return verdict.label;`);
  const seen = [0.1, 0.49, 0.5, 0.8, 1, 2].map((ratio) => label(ratio, 10, HUNT_SAFE_RATIO, HUNT_HOPELESS_RATIO) === 'Kein Sieg möglich');
  assert.deepEqual(seen, [true, true, false, false, false, false]);
});
