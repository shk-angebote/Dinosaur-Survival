import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLIANCE_SKILLS, getSkillXpRequiredForNextLevel } from '../src/shared/allianceConfig.ts';
import {
  ALLIANCE_XP_COST_FACTOR,
  allianceResearchDurationMs,
  finishDueAllianceResearch,
  startAllianceResearch,
  canDonateToAllianceSkill,
  donationPackCount,
  totalAllianceResearchXp,
} from '../src/shared/allianceResearch.ts';

const HOUR = 3_600_000;
const full = (skillId: string, level: number) => ({
  [skillId]: { level, xp: getSkillXpRequiredForNextLevel(skillId, level) },
});

test('Kosten: 50-fach, der ganze Baum liegt bei rund 2 Millionen XP', () => {
  assert.equal(ALLIANCE_XP_COST_FACTOR, 50);
  assert.equal(getSkillXpRequiredForNextLevel('territory_capacity', 0), 6000);
  const total = totalAllianceResearchXp();
  assert.ok(total > 1_800_000 && total < 2_300_000, `Summe ${total}`);
});

test('Dauer: steigt mit Stufe und Tier, mindestens 1 Stunde, höchstens 4 Tage', () => {
  const t1a = allianceResearchDurationMs('territory_capacity', 0);
  const t1b = allianceResearchDurationMs('territory_capacity', 3);
  const t4 = allianceResearchDurationMs('territory_ancestors', 4);
  assert.equal(t1a, HOUR);
  assert.ok(t1b > t1a);
  assert.ok(t4 > t1b);
  for (const s of ALLIANCE_SKILLS) {
    for (let l = 0; l < s.maxLevel; l++) {
      const d = allianceResearchDurationMs(s.id, l);
      assert.ok(d >= HOUR && d <= 4 * 24 * HOUR, `${s.id} L${l}: ${d}`);
    }
  }
});

test('Start: braucht volle Leiste, Voraussetzung und freie Forschung', () => {
  const now = 1_000_000;
  const empty = startAllianceResearch({ skills: {}, activeResearch: null }, 'territory_capacity', now);
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'not_enough_xp');

  const locked = startAllianceResearch({ skills: { territory_hq: { level: 0, xp: 99999999 } }, activeResearch: null }, 'territory_hq', now);
  assert.equal(locked.ok, false);
  if (!locked.ok) assert.equal(locked.code, 'prerequisite');

  const ok = startAllianceResearch({ skills: full('territory_capacity', 0), activeResearch: null }, 'territory_capacity', now);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.skills.territory_capacity.xp, 0, 'XP werden beim Start abgezogen');
    assert.equal(ok.skills.territory_capacity.level, 0, 'Stufe steigt erst am Ende');
    assert.equal(ok.activeResearch.skillId, 'territory_capacity');
    assert.equal(ok.activeResearch.targetLevel, 1);
    assert.equal(ok.activeResearch.endsAt, now + HOUR);
  }

  const busy = startAllianceResearch(
    { skills: full('territory_warehouse', 0), activeResearch: { skillId: 'territory_capacity', targetLevel: 1, startedAt: now, endsAt: now + HOUR } },
    'territory_warehouse',
    now + 10
  );
  assert.equal(busy.ok, false);
  if (!busy.ok) assert.equal(busy.code, 'busy');

  const maxed = startAllianceResearch(
    { skills: { territory_capacity: { level: 5, xp: 0 }, territory_hq: { level: 1, xp: 99999999 } }, activeResearch: null },
    'territory_hq',
    now
  );
  assert.equal(maxed.ok, false);
  if (!maxed.ok) assert.equal(maxed.code, 'max_level');

  const unknown = startAllianceResearch({ skills: {}, activeResearch: null }, 'gibts_nicht', now);
  assert.equal(unknown.ok, false);
});

test('Abschluss: erst nach Ablauf, dann Stufe +1 und Forschung frei', () => {
  const now = 5_000_000;
  const active = { skillId: 'territory_capacity', targetLevel: 2, startedAt: now - HOUR, endsAt: now + 1000 };
  const running = finishDueAllianceResearch({ territory_capacity: { level: 1, xp: 7 } }, active, now);
  assert.equal(running.finished, false);
  assert.equal(running.skills.territory_capacity.level, 1);
  assert.equal(running.activeResearch, active);

  const done = finishDueAllianceResearch({ territory_capacity: { level: 1, xp: 7 } }, active, now + 1000);
  assert.equal(done.finished, true);
  assert.equal(done.skills.territory_capacity.level, 2);
  assert.equal(done.skills.territory_capacity.xp, 7, 'gesammelte XP bleiben');
  assert.equal(done.activeResearch, null);

  const none = finishDueAllianceResearch({}, null, now);
  assert.equal(none.finished, false);
  assert.equal(none.activeResearch, null);

  // Kaputter Eintrag (unbekannter Skill) darf die Allianz nicht blockieren
  const broken = finishDueAllianceResearch({}, { skillId: 'weg', targetLevel: 1, startedAt: 0, endsAt: 1 }, now);
  assert.equal(broken.activeResearch, null);
});

test('Spenden: nicht in den Skill, der gerade erforscht wird', () => {
  const act = { skillId: 'territory_capacity', targetLevel: 1, startedAt: 0, endsAt: 10 };
  assert.equal(canDonateToAllianceSkill(act, 'territory_capacity'), false);
  assert.equal(canDonateToAllianceSkill(act, 'territory_warehouse'), true);
  assert.equal(canDonateToAllianceSkill(null, 'territory_capacity'), true);
});

test('Weltspeicher: abgelaufene Forschung wird beim Lesen abgeschlossen, Wirkung erst dann', async () => {
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { PersistentWorldStore } = await import('../src/server/worldStore.ts');
  const { FileWorldPersistence } = await import('../src/server/worldPersistence.ts');
  const { computeAllianceTerritoryStats } = await import('../src/shared/allianceConfig.ts');
  const s = new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'aliresearch-'))));
  const base: any = {
    allianceId: 'a1', name: 'Bund', tag: 'BND', leaderUid: 'u1', leaderTribeName: 'A', createdAt: 1,
    members: [{ uid: 'u1', tribeName: 'A', rank: 5, power: 1, bonfireLevel: 1, contributionXp: 0, joinedAt: 1 }],
    skills: { territory_capacity: { level: 1, xp: 0 } },
  };
  const running = s.upsertAlliance({ ...base, activeResearch: { skillId: 'territory_capacity', targetLevel: 2, startedAt: Date.now(), endsAt: Date.now() + HOUR } });
  assert.equal(running.skills.territory_capacity.level, 1, 'läuft noch: Stufe unverändert');
  assert.ok(running.activeResearch);
  const before = computeAllianceTerritoryStats(running.skills).memberLimit;

  const done = s.upsertAlliance({ ...base, activeResearch: { skillId: 'territory_capacity', targetLevel: 2, startedAt: Date.now() - 2 * HOUR, endsAt: Date.now() - HOUR } });
  assert.equal(done.skills.territory_capacity.level, 2);
  assert.equal(done.activeResearch, null);
  assert.ok(computeAllianceTerritoryStats(done.skills).memberLimit > before, 'Bonus gilt erst nach Abschluss');
  assert.equal(s.getAllianceByUid('u1')!.skills.territory_capacity.level, 2);
});

test('Spenden-Pakete: 1 bis 100, nie mehr als bis zur vollen Leiste', () => {
  assert.equal(donationPackCount(undefined, 1000, 30), 1);
  assert.equal(donationPackCount('abc', 1000, 30), 1);
  assert.equal(donationPackCount(10, 1000, 30), 10);
  assert.equal(donationPackCount(500, 1e9, 30), 100, 'höchstens 100');
  assert.equal(donationPackCount(50, 100, 30), 4, 'nur so viele wie nötig (4 x 30 >= 100)');
  assert.equal(donationPackCount(-5, 1000, 30), 1);
});
