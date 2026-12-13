import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { getExplorationEnemyPower } from '../src/shared/explorationConfig.ts';
import { EXPEDITION_RULES, rollExpeditionOutcome } from '../src/shared/expeditionRules.ts';

test('Jagd-Dinos sind dreimal so stark wie zu Beginn', () => {
  const by = (id: string) => DINO_SPECIES.find((s) => s.id === id)!;
  assert.equal(getDinoCombatPower(by('compsognathus'), 1), 3347);
  assert.equal(getDinoCombatPower(by('velociraptor'), 3), 10196);
});

test('Erkundungs-Gegner sind dreimal so stark', () => {
  assert.equal(getExplorationEnemyPower(1), 885);
  assert.equal(getExplorationEnemyPower(5), 3786); // vorher 1262
});

test('Expeditionen: dreifaches Risiko, über 100 % sind mehrere Späher möglich', () => {
  const injured = (id: string, rnd: number, nets = false) => rollExpeditionOutcome(EXPEDITION_RULES[id], nets, () => rnd).injured;
  assert.equal(injured('amber_river', 0.35), 1); // 36 %
  assert.equal(injured('amber_river', 0.37), 0);
  assert.equal(injured('obsidian_crater', 0.99), 1); // 156 %: einer sicher
  assert.equal(injured('obsidian_crater', 0.5), 2); // und zu 56 % ein zweiter
  assert.equal(injured('obsidian_crater', 0.79, true), 0); // Fangnetze halbieren weiterhin: 78 %
});
