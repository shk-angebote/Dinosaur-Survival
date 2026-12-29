import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBuildingDurationSec,
  getBuildingUpgradeCost,
  getChunkKey,
  getMaxMarchQueuesForBonfire,
  validateBuildingUpgrade,
} from '../src/shared/gameEngine.ts';
import { BUILDING_CONFIGS, MAX_LEVEL, WORLD_CHUNK_SIZE } from '../src/shared/gameConfig.ts';

const RICH = { meat: 1e9, wood: 1e9, stone: 1e9, fur: 1e9 };
const NOW = 1_800_000_000_000;

test('Marsch-Warteschlangen: mindestens 1, höchstens 5, steigt mit dem Signalfeuer', () => {
  assert.equal(getMaxMarchQueuesForBonfire(1), 1);
  assert.equal(getMaxMarchQueuesForBonfire(4), 2);
  assert.equal(getMaxMarchQueuesForBonfire(25), 5);
  assert.ok(getMaxMarchQueuesForBonfire(9) >= getMaxMarchQueuesForBonfire(4));
});

test('Kartenbereich (Chunk): gleiche Kachel ergibt gleichen Schlüssel, Nachbarbereich einen anderen', () => {
  assert.equal(getChunkKey(0, 0), '0_0');
  assert.equal(getChunkKey(WORLD_CHUNK_SIZE - 1, 0), '0_0');
  assert.equal(getChunkKey(WORLD_CHUNK_SIZE, 0), '1_0');
  assert.equal(getChunkKey(0, WORLD_CHUNK_SIZE * 2), '0_2');
});

test('Baukosten: unbekanntes Gebäude kostet nichts, Kosten steigen mit der Stufe', () => {
  assert.deepEqual(getBuildingUpgradeCost('gibt-es-nicht', 5), { meat: 0, wood: 0, stone: 0, fur: 0 });
  for (const id of Object.keys(BUILDING_CONFIGS).filter((x) => x !== 'stable')) { // der Stall endet bei Stufe 5
    const l1 = getBuildingUpgradeCost(id, 1);
    const l5 = getBuildingUpgradeCost(id, 5);
    const l20 = getBuildingUpgradeCost(id, 20);
    assert.ok(l5.wood > l1.wood, `${id}: Stufe 5 teurer als Stufe 1`);
    assert.ok(l20.wood > l5.wood, `${id}: Stufe 20 teurer als Stufe 5`);
  }
});

test('Baukosten: Stufe wird begrenzt (kein Absturz bei unsinnigen Werten)', () => {
  assert.deepEqual(getBuildingUpgradeCost('bonfire', -5), getBuildingUpgradeCost('bonfire', 1));
  assert.deepEqual(getBuildingUpgradeCost('bonfire', 9999), getBuildingUpgradeCost('bonfire', MAX_LEVEL));
});

test('Bauzeit: mindestens 5 Sekunden, Forschungsbonus verkürzt, Bonus ist nach oben begrenzt', () => {
  assert.equal(getBuildingDurationSec('gibt-es-nicht', 3), 15);
  assert.ok(getBuildingDurationSec('bonfire', 1) >= 5);
  const normal = getBuildingDurationSec('bonfire', 10, 0);
  const fast = getBuildingDurationSec('bonfire', 10, 0.5);
  assert.ok(fast < normal);
  assert.equal(getBuildingDurationSec('bonfire', 10, 2), getBuildingDurationSec('bonfire', 10, 50));
  assert.equal(getBuildingDurationSec('bonfire', 10, -3), normal);
});

test('Bau prüfen: unbekanntes Gebäude wird abgelehnt', () => {
  const r = validateBuildingUpgrade({ buildingId: 'xyz', currentLevel: 1, bonfireLevel: 10, resources: RICH }, NOW);
  assert.equal(r.allowed, false);
});

test('Bau prüfen: maximale Stufe wird abgelehnt', () => {
  const r = validateBuildingUpgrade({ buildingId: 'bonfire', currentLevel: MAX_LEVEL, bonfireLevel: MAX_LEVEL, resources: RICH }, NOW);
  assert.equal(r.allowed, false);
});

test('Bau prüfen: Gebäude darf nicht höher sein als das Signalfeuer', () => {
  const r = validateBuildingUpgrade({ buildingId: 'lumber', currentLevel: 3, bonfireLevel: 3, resources: RICH }, NOW);
  assert.equal(r.allowed, false);
  const ok = validateBuildingUpgrade({ buildingId: 'lumber', currentLevel: 2, bonfireLevel: 3, resources: RICH }, NOW);
  assert.equal(ok.allowed, true);
});

test('Bau prüfen: zu wenig Ressourcen werden abgelehnt, genau genug reicht', () => {
  const cost = getBuildingUpgradeCost('bonfire', 2);
  const poor = validateBuildingUpgrade(
    { buildingId: 'bonfire', currentLevel: 1, bonfireLevel: 1, resources: { ...cost, wood: cost.wood - 1 } },
    NOW
  );
  assert.equal(poor.allowed, false);
  assert.match(String(poor.reason), /wood/);
  const exact = validateBuildingUpgrade({ buildingId: 'bonfire', currentLevel: 1, bonfireLevel: 1, resources: cost }, NOW);
  assert.equal(exact.allowed, true);
});

test('Bau prüfen: Endzeit = Serverzeit + Bauzeit', () => {
  const r = validateBuildingUpgrade({ buildingId: 'bonfire', currentLevel: 1, bonfireLevel: 1, resources: RICH }, NOW);
  assert.equal(r.allowed, true);
  assert.equal(r.targetLevel, 2);
  assert.equal(r.endsAtMs, NOW + r.durationSec * 1000);
  assert.deepEqual(r.cost, getBuildingUpgradeCost('bonfire', 2));
});
