import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';

const newStore = () => new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'ep-'))));
const base = (extra: Record<string, unknown> = {}) =>
  ({
    allianceId: 'a1', name: 'Bund', tag: 'BND', leaderUid: 'u1', leaderTribeName: 'A', createdAt: 1,
    members: [{ uid: 'u1', tribeName: 'A', rank: 5, joinedAt: 1, power: 1, contributionXp: 0 }],
    skills: {}, ...extra,
  }) as any;

test('Allianz-EP: bestehende Allianz ohne EP startet mit Start-EP aus Spenden, Forschung und Mitgliedern', () => {
  const s = newStore();
  const a = s.normalizeAlliance(base({ warehouseTotalDonated: 1_000, skills: { territory_capacity: { level: 3, xp: 0 } } }));
  assert.equal(a.ep, 900 + 3 * 200 + 50);
  assert.equal(a.allianceLevel, 1);
});

test('Allianz-EP: ein vorhandener Wert bleibt unverändert, auch 0', () => {
  const s = newStore();
  assert.equal(s.normalizeAlliance(base({ ep: 0, warehouseTotalDonated: 99_999 })).ep, 0);
  assert.equal(s.normalizeAlliance(base({ ep: 7_000 })).ep, 7_000);
  assert.equal(s.normalizeAlliance(base({ ep: 7_000 })).allianceLevel, 3);
});

test('Allianz-EP: kaputte Werte zählen wie "noch keine EP" und bekommen Start-EP', () => {
  const s = newStore();
  for (const bad of [-5, NaN, 'abc', null]) assert.equal(s.normalizeAlliance(base({ ep: bad })).ep, 50);
});

test('Allianz-EP: mehrfaches Normalisieren verändert die EP nicht', () => {
  const s = newStore();
  const once = s.normalizeAlliance(base({ ep: 3_000 }));
  const twice = s.normalizeAlliance(once);
  assert.equal(twice.ep, 3_000);
});

test('Allianz-EP: fertige Forschung bringt 200 EP je Zielstufe, laufende nichts', () => {
  const s = newStore();
  const done = s.normalizeAlliance(base({ ep: 100, activeResearch: { skillId: 'territory_capacity', targetLevel: 3, startedAt: 1, endsAt: 2 } }));
  assert.equal(done.ep, 100 + 600);
  assert.equal(done.activeResearch, null);
  assert.equal(done.skills.territory_capacity.level, 3);
  const running = s.normalizeAlliance(base({ ep: 100, activeResearch: { skillId: 'territory_capacity', targetLevel: 1, startedAt: 1, endsAt: Date.now() + 3_600_000 } }));
  assert.equal(running.ep, 100);
  // Ist die Forschung einmal abgeschlossen, zählt sie nicht noch einmal
  assert.equal(s.normalizeAlliance(done).ep, 700);
});

const rally = (extra: Record<string, unknown> = {}, result: Record<string, unknown> = {}) =>
  ({
    rallyId: 'r1', serverId: 's', allianceId: 'a1', leaderId: 'u1', leaderName: 'A', status: 'resolved',
    target: { targetId: 'boss1', targetName: 'Boss', type: 'dino_boss', icon: '', x: 0, y: 0, level: 1, power: 1, hpMax: 1, hpCurrent: 0, rewardResources: {} },
    createdAt: 1, gatherEndsAt: 1, marchDurationMs: 1, returnDurationMs: 1, maxTroopCapacity: 1, currentTroopCount: 1, participants: [],
    battleResult: { victory: true, totalRallyPower: 1, targetPower: 1, lossRate: 0, battleTimestamp: 1, returnEndsAt: 1, participantOutcomes: {}, ...result },
    ...extra,
  }) as any;

const withAlliance = () => {
  const s = newStore();
  s.upsertAlliance(base({ ep: 1_000 }));
  return s;
};
const epOf = (s: PersistentWorldStore) => s.alliances.get('a1')!.ep;

test('Allianz-EP: Boss-Sieg bringt 300 EP, Vulkan-Sieg 1.000, Nest ebenfalls', () => {
  const s = withAlliance();
  s.saveRally(rally());
  assert.equal(epOf(s), 1_300);
  s.saveRally(rally({ rallyId: 'r2', target: { ...rally().target, type: 'volcano' } }));
  assert.equal(epOf(s), 2_300);
  s.saveRally(rally({ rallyId: 'r3', target: { ...rally().target, type: 'nest' } }));
  assert.equal(epOf(s), 3_300);
});

test('Allianz-EP: Der Kampf um die Dino-Höhlen bringt keine', () => {
  const s = withAlliance();
  s.saveRally(rally({ target: { ...rally().target, type: 'volcano', targetId: 'cave_west' } }));
  assert.equal(epOf(s), 1_000);
  assert.equal(s.rallies.size, 1);
});

test('Allianz-EP: derselbe Sieg zählt nur einmal, auch wenn die Rallye später erneut gespeichert wird', () => {
  const s = withAlliance();
  const resolved = rally();
  s.saveRally(resolved);
  s.saveRally(resolved); // veralteter Stand ohne Markierung
  s.saveRally({ ...resolved, currentTroopCount: 5 });
  assert.equal(epOf(s), 1_300);
});

test('Allianz-EP: Niederlage, verpasster Boss, abgebrochene Rallye und laufende Rallye geben nichts', () => {
  const s = withAlliance();
  s.saveRally(rally({ rallyId: 'x1' }, { victory: false }));
  s.saveRally(rally({ rallyId: 'x2' }, { missed: true }));
  s.saveRally(rally({ rallyId: 'x3' }, { cancelled: true }));
  s.saveRally(rally({ rallyId: 'x4', status: 'evaluating' }));
  s.saveRally(rally({ rallyId: 'x5', battleResult: null }));
  s.saveRally(rally({ rallyId: 'x6', target: { ...rally().target, type: 'volcano' } }, { reinforced: true })); // eigene Besatzung nur aufgefüllt
  assert.equal(epOf(s), 1_000);
});

test('Allianz-EP: Rallye einer unbekannten Allianz oder mit fremdem Zieltyp bricht nichts', () => {
  const s = withAlliance();
  s.saveRally(rally({ rallyId: 'y1', allianceId: 'gibt-es-nicht' }));
  s.saveRally(rally({ rallyId: 'y2', target: { ...rally().target, type: 'etwas_neues' } }));
  assert.equal(epOf(s), 1_000);
  assert.ok(s.rallies.get('y1'));
});
