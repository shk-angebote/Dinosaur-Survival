import test from 'node:test';
import assert from 'node:assert/strict';
import { countedRallyJoiners, rallyHeroInfo, rallySkillPct } from '../src/shared/rallyHeroes.ts';
import { evaluateRallyCombat, type RallyDTO, type RallyParticipantDTO } from '../src/shared/rallyEngine.ts';

const hero = (pvp: number, pve: number) => ({ unlocked: true, level: 1, stars: 1, skills: { pvp: [pvp, 1, 1], pve: [pve, 1, 1] } }) as never;
const part = (id: string, over: Partial<RallyParticipantDTO> = {}): RallyParticipantDTO => ({
  playerId: id, name: id, troops: { slinger: 0, rider: 0, clubber: 100 }, totalTroops: 100, power: 1000, joinedAt: 0, claimed: false, ...over,
});

test('PvP- oder PvE-Fähigkeiten je nach Ziel; der erste Held ist der Startheld', () => {
  const heroes = { rexar: hero(5, 3), mira: hero(3, 1) };
  const pvp = rallyHeroInfo(['rexar', 'mira'], heroes, undefined, [], 'pvp');
  assert.equal(pvp.skillPct, 15);
  assert.equal(pvp.leadSkillPct, 10);
  const pve = rallyHeroInfo(['rexar', 'mira'], heroes, undefined, [], 'pve');
  assert.equal(pve.skillPct, 4);
  assert.equal(pve.leadSkillPct, 4);
  assert.ok(pve.heroBase > 0 && pve.leadHeroPower > 0);
});

test('Ohne Helden gibt es nichts dazu', () => {
  assert.deepEqual(rallyHeroInfo([], {}, undefined, [], 'pvp'), { heroBase: 0, skillPct: 0, leadSkillPct: 0, leadHeroPower: 0, auraPct: 0, leadAuraPct: 0 });
});

test('Starter alle Fähigkeiten, dazu je eine der 4 Mitstreiter mit den stärksten Startheldern', () => {
  const joiners = [1, 2, 3, 4, 5].map((i) => part(`j${i}`, { leadSkillPct: i * 2, leadHeroPower: 100 - i, skillPct: 99 }));
  const list = [part('lead', { skillPct: 30 }), ...joiners];
  assert.equal(rallySkillPct(list, 'lead'), 30 + 2 + 4 + 6 + 8);
  assert.deepEqual(countedRallyJoiners(list, 'lead').map((p) => p.playerId), ['j1', 'j2', 'j3', 'j4']);
});

test('Im Kampf erhöhen die Fähigkeiten die Gesamtstärke, die Beute teilt sich nach Marschstärke', () => {
  const rally = {
    leaderId: 'lead', returnDurationMs: 60_000,
    target: { power: 2200, hpMax: 1000, rewardResources: { meat: 100, wood: 0, stone: 0, fur: 0 } },
    participants: [part('lead', { skillPct: 20 }), part('j', { leadSkillPct: 10, leadHeroPower: 5 })],
  } as unknown as RallyDTO;
  const { battleResult } = evaluateRallyCombat(rally, 0);
  assert.equal(battleResult.totalRallyPower, 2600);
  assert.equal(battleResult.victory, true);
  assert.equal(battleResult.participantOutcomes.lead.loot.meat, 50);
});
