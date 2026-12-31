import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { getExplorationEnemyPower, getExplorationStage } from '../src/shared/explorationConfig.ts';
import { EXPEDITION_RULES, rollExpeditionOutcome } from '../src/shared/expeditionRules.ts';

test('Jagd-Dinos: Raptor Stufe 3 für Anfänger, T-Rex Stufe 25 für ausgebaute Spieler', () => {
  const by = (id: string) => DINO_SPECIES.find((s) => s.id === id)!;
  assert.equal(getDinoCombatPower(by('velociraptor'), 3), 90_000);
  assert.equal(getDinoCombatPower(by('velociraptor'), 6), 531_752);
  const top = getDinoCombatPower(by('tyrannosaurus'), 25);
  assert.ok(top > 39_000_000 && top < 39_300_000, String(top));
});

test('Erkundungs-Gegner: 200 Stufen, Stufe 40 rund 150.000, Stufe 200 rund 8 Mio.', () => {
  assert.equal(getExplorationEnemyPower(1), 1015);
  assert.ok(Math.abs(getExplorationEnemyPower(41) - 150_000) < 40_000);
  const p100 = getExplorationEnemyPower(100) / 1.25; // Stufe 100 ist eine Abschlussstufe
  assert.ok(p100 > 1_400_000 && p100 < 1_600_000, String(p100));
  assert.ok(getExplorationEnemyPower(200) > 8_000_000);
  assert.equal(getExplorationStage(200).areaName, 'Urwald der Alten');
  assert.equal(getExplorationStage(201).stage, 200);
  for (let n = 2; n <= 200; n++) assert.ok(getExplorationEnemyPower(n) > getExplorationEnemyPower(n - 1) || n % 10 === 1, String(n));
});

test('Expeditionen: dreifaches Risiko, über 100 % sind mehrere Späher möglich', () => {
  const injured = (id: string, rnd: number, nets = false) => rollExpeditionOutcome(EXPEDITION_RULES[id], nets, () => rnd).injured;
  assert.equal(injured('amber_river', 0.35), 1); // 36 %
  assert.equal(injured('amber_river', 0.37), 0);
  assert.equal(injured('obsidian_crater', 0.99), 1); // 156 %: einer sicher
  assert.equal(injured('obsidian_crater', 0.5), 2); // und zu 56 % ein zweiter
  assert.equal(injured('obsidian_crater', 0.79, true), 0); // Fangnetze halbieren weiterhin: 78 %
});
