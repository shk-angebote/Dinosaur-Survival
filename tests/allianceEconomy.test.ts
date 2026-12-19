import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLIANCE_ECONOMY_BONUS_CAP_PCT, NO_ALLIANCE_BONUS, allianceEconomyBonusFor, sanitizeAllianceBonus } from '../src/shared/allianceEconomy.ts';

const sk = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, level]) => [k, { level, xp: 0 }]));

test('Allianz-Bonus: ohne Allianz gibt es nichts', () => {
  assert.deepEqual(allianceEconomyBonusFor(null), NO_ALLIANCE_BONUS);
  assert.deepEqual(allianceEconomyBonusFor(undefined), NO_ALLIANCE_BONUS);
});

test('Allianz-Bonus: Forschung und Level werden addiert', () => {
  // Steinbruch 1 = +6 %, Level 4 (14.000 EP) = +3 %
  const b = allianceEconomyBonusFor({ skills: sk({ territory_quarries: 1 }), ep: 14_000 });
  assert.equal(b.woodStonePct, 9);
  assert.equal(b.meatFurPct, 3);
  assert.equal(b.trainingPct, 3);
  assert.equal(b.healingPct, 3);
});

test('Allianz-Bonus: jeder Wert ist auf 25 % begrenzt', () => {
  const b = allianceEconomyBonusFor({
    skills: sk({ territory_quarries: 50, territory_hunting: 50, territory_barracks: 50, territory_infirmary: 50 }),
    ep: 10_000_000,
  });
  assert.equal(ALLIANCE_ECONOMY_BONUS_CAP_PCT, 25);
  assert.deepEqual(b, { woodStonePct: 25, meatFurPct: 25, trainingPct: 25, healingPct: 25 });
});

test('Allianz-Bonus: Meldungen des Browsers werden bereinigt und begrenzt', () => {
  assert.deepEqual(sanitizeAllianceBonus({ woodStonePct: 9999, meatFurPct: -5, trainingPct: 'x', healingPct: 12.5 }),
    { woodStonePct: 25, meatFurPct: 0, trainingPct: 0, healingPct: 12.5 });
  for (const bad of [null, undefined, 5, 'x', []]) assert.deepEqual(sanitizeAllianceBonus(bad), NO_ALLIANCE_BONUS);
});

test('Allianz-Bonus: der Rückgabewert ist eine Kopie, die Vorgabe bleibt unverändert', () => {
  const b = allianceEconomyBonusFor(null);
  b.woodStonePct = 99;
  assert.equal(NO_ALLIANCE_BONUS.woodStonePct, 0);
});
