import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';
import { computeAllianceStatsWithLevel } from '../src/shared/allianceLevel.ts';
import { ALLIANCE_BASE_MEMBER_LIMIT, ALLIANCE_WAREHOUSE_BASE_CAPACITY, computeAllianceTerritoryStats } from '../src/shared/allianceConfig.ts';

const newStore = () => new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'lvl-'))));
const base = (extra: Record<string, unknown> = {}) =>
  ({
    allianceId: 'a1', name: 'Bund', tag: 'BND', leaderUid: 'u1', leaderTribeName: 'A', createdAt: 1,
    members: [{ uid: 'u1', tribeName: 'A', rank: 5, joinedAt: 1, power: 1, contributionXp: 0 }],
    skills: {}, ...extra,
  }) as any;

test('Level-Wirkung: Level 1 ändert nichts gegenüber der reinen Forschung', () => {
  const skills = { territory_capacity: { level: 2, xp: 0 }, territory_warehouse: { level: 1, xp: 0 } };
  assert.deepEqual(computeAllianceStatsWithLevel(skills, 0), computeAllianceTerritoryStats(skills));
  assert.deepEqual(computeAllianceStatsWithLevel(skills, 1_999), computeAllianceTerritoryStats(skills));
});

test('Level-Wirkung: ungültige EP zählen als Level 1', () => {
  for (const bad of [undefined, null, NaN, -1, 'x']) {
    assert.equal(computeAllianceStatsWithLevel({}, bad).memberLimit, ALLIANCE_BASE_MEMBER_LIMIT);
  }
});

test('Level-Wirkung: Mitglieder-Limit und Lager wachsen mit dem Level', () => {
  const l4 = computeAllianceStatsWithLevel({}, 14_000); // Level 4
  assert.equal(l4.memberLimit, ALLIANCE_BASE_MEMBER_LIMIT + 6);
  assert.equal(l4.warehouseCapacity, ALLIANCE_WAREHOUSE_BASE_CAPACITY + 1_500);
  const l10 = computeAllianceStatsWithLevel({}, 250_000);
  assert.equal(l10.memberLimit, ALLIANCE_BASE_MEMBER_LIMIT + 18);
  assert.equal(l10.warehouseCapacity, ALLIANCE_WAREHOUSE_BASE_CAPACITY + 4_500);
});

test('Level-Wirkung: Zusatz-Totems nur mit freigeschalteter Totem-Forschung', () => {
  const noSkill = computeAllianceStatsWithLevel({}, 250_000);
  assert.equal(noSkill.maxTotems, 0);
  const withSkill = computeAllianceStatsWithLevel({ territory_totems: { level: 1, xp: 0 } }, 250_000);
  assert.equal(withSkill.maxTotems, computeAllianceTerritoryStats({ territory_totems: { level: 1, xp: 0 } }).maxTotems + 3);
});

test('Level-Wirkung: der Server-Speicher meldet Limit und Lager-Obergrenze inklusive Level-Bonus', () => {
  const s = newStore();
  const low = s.normalizeAlliance(base({ ep: 0 }));
  const high = s.normalizeAlliance(base({ ep: 250_000 }));
  assert.equal(low.memberLimit, ALLIANCE_BASE_MEMBER_LIMIT);
  assert.equal(high.memberLimit, ALLIANCE_BASE_MEMBER_LIMIT + 18);
  assert.equal(high.warehouseCapacity, ALLIANCE_WAREHOUSE_BASE_CAPACITY + 4_500);
});

test('Level-Wirkung: Lager wird auf die neue, größere Obergrenze begrenzt, nicht auf die alte', () => {
  const s = newStore();
  const out = s.normalizeAlliance(base({ ep: 250_000, warehouse: { meat: 14_000, wood: 99_999, stone: 0, fur: 0 } }));
  assert.equal(out.warehouse.meat, 14_000);
  assert.equal(out.warehouse.wood, ALLIANCE_WAREHOUSE_BASE_CAPACITY + 4_500);
});

test('Level-Wirkung: Forschung, die in diesem Durchgang fertig wird, zählt sofort ins Level', () => {
  const s = newStore();
  // 1.900 EP + 200 EP aus fertiger Forschung = 2.100 -> Level 2 -> +2 Plätze (Forschung Stufe 1 = +5 Plätze)
  const out = s.normalizeAlliance(base({ ep: 1_900, activeResearch: { skillId: 'territory_capacity', targetLevel: 1, startedAt: 1, endsAt: 2 } }));
  assert.equal(out.allianceLevel, 2);
  assert.equal(out.memberLimit, ALLIANCE_BASE_MEMBER_LIMIT + 5 + 2);
});
