/** Stärke und Beute der Boss-Dinos: gleiche Formel wie die Dinos der Karte, und ein Sieg muss sich lohnen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRallySquad } from '../src/server/rallyTroops.ts';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { HEAL_COST_PER_UNIT } from '../src/shared/healRules.ts';
import { HERO_ROSTER } from '../src/shared/heroRules.ts';
import { fitTroops, marchCapacity } from '../src/shared/marchSize.ts';
import { evaluateRallyCombat, WORLD_RALLY_TARGETS, type RallyTargetDTO } from '../src/shared/rallyEngine.ts';
import { RESEARCH_LINES } from '../src/shared/researchTree.ts';
import { getMaxUnlockedTroopTier, TROOP_RULES, TROOP_TIER_RULES } from '../src/shared/troopRules.ts';

const sum = (o: object) => Object.values(o).reduce((a, n) => a + Number(n), 0);
const speciesOf = (t: RallyTargetDTO) => {
  const species = DINO_SPECIES.find((s) => s.id === t.icon);
  assert.ok(species, `${t.targetId}: unbekannte Dino-Art`);
  return species;
};

test('Jeder Boss ist so stark wie ein Dino seiner Art auf seiner Stufe', () => {
  for (const t of WORLD_RALLY_TARGETS) {
    assert.equal(t.power, getDinoCombatPower(speciesOf(t), t.level), t.targetId);
    assert.deepEqual([t.hpMax, t.hpCurrent], [t.power * 5, t.power * 5], t.targetId);
  }
});

test('Jeder Boss ist stärker als der stärkste normale Dino seiner Art und als der Boss davor', () => {
  WORLD_RALLY_TARGETS.forEach((t, i) => {
    const species = speciesOf(t);
    assert.ok(t.power > getDinoCombatPower(species, species.levelRange[1]), t.targetId);
    if (i > 0) assert.ok(t.power > WORLD_RALLY_TARGETS[i - 1].power, t.targetId);
  });
});

/** Beispiel-Trupp eines Spielers: drei Helden und ein volles Dorf, die Soldaten je zu einem Drittel Stufe 1, zweithöchste und höchste. */
function exampleSquad(target: RallyTargetDTO, p: { bonfire: number; heroLevel: number; stars: number; skill: number; perType: number; techs: number; tavern?: number }) {
  const heroIds = Object.keys(HERO_ROSTER).filter((id) => HERO_ROSTER[id] === 'epic').slice(0, 3);
  const skills = () => [p.skill, p.skill, p.skill];
  const heroes = Object.fromEntries(heroIds.map((id) => [id, { unlocked: true, level: p.heroLevel, stars: p.stars, starTier: 0, shards: 0, skills: { pvp: skills(), pve: skills() } }])) as any;
  const completedTechs = RESEARCH_LINES.flatMap((l) => Array.from({ length: p.techs }, (_, i) => `${l.key}_${i + 1}`));
  const top = getMaxUnlockedTroopTier(p.bonfire);
  const third = p.perType / 3;
  const tiers = () => ({ 1: third, [top - 1]: third, [top]: third });
  const ledger = {
    buildings: { tavern: { level: p.tavern ?? 0 } },
    troops: { tiers: { slinger: tiers(), clubman: tiers(), dinorider: tiers() }, away: { slinger: {}, clubman: {}, dinorider: {} }, jobs: {} },
    vip: { points: 0 }, heroes, gear: {}, inputs: { completedTechs },
  } as any;
  const home = { slinger: p.perType, clubman: p.perType, dinorider: p.perType };
  const troops = fitTroops(home, marchCapacity(heroIds, heroes, (id) => completedTechs.includes(id), p.tavern ?? 0));
  const squad = evaluateRallySquad(ledger, { slinger: troops.slinger, rider: troops.dinorider, clubber: troops.clubman }, { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } }, target, heroIds);
  assert.ok(squad.ok);
  return { squad, tier: top - 1 };
}

test('Ein knapper Sieg lohnt sich: Die Beute deckt Heilung und Ersatz der Soldaten', () => {
  const players = {
    'Signalfeuer 10': { bonfire: 10, heroLevel: 22, stars: 2, skill: 2, perType: 1500, techs: 2 },
    'Signalfeuer 15': { bonfire: 15, heroLevel: 32, stars: 3, skill: 4, perType: 4200, techs: 3 },
  };
  for (const target of WORLD_RALLY_TARGETS) {
    for (const [name, player] of Object.entries(players)) {
      const { squad, tier } = exampleSquad(target, player);
      const fight = (n: number) =>
        evaluateRallyCombat({ rallyId: 'r', leaderId: 'p0', target, participants: Array.from({ length: n }, (_, i) => ({ ...squad, playerId: `p${i}`, name: '', totalTroops: 0, joinedAt: 0, claimed: false })) } as any, 1).battleResult;
      let n = 2; // Eine Rallye braucht immer zwei
      while (!fight(n).victory) n += 1;
      const mine = fight(n).participantOutcomes.p1;
      const replace = { slinger: 'slinger', rider: 'dinorider', clubber: 'clubman' } as const;
      let cost = sum(mine.wounded) * sum(HEAL_COST_PER_UNIT);
      for (const key of ['slinger', 'rider', 'clubber'] as const) {
        const rule = TROOP_RULES[replace[key]];
        cost += (mine.dead[key] * sum(rule.cost) * TROOP_TIER_RULES[tier].costMult) / rule.batchSize;
      }
      assert.ok(sum(mine.loot) > cost * 2, `${target.targetName}, ${n} Spieler mit ${name}: Beute ${sum(mine.loot)}, Verluste kosten ${Math.round(cost)}`);
    }
  }
});

test('Mit Taverne und vollem Marsch passt zu jedem Ausbaustand ein Boss: allein zu stark, zu dritt machbar', () => {
  const boss = (id: string) => WORLD_RALLY_TARGETS.find((t) => t.targetId === id)!;
  /** Kraft eines einzelnen Trupps im Kampf, mit den Boni seiner Helden. */
  const share = (target: RallyTargetDTO, p: Parameters<typeof exampleSquad>[1]) =>
    evaluateRallyCombat({ rallyId: 'r', leaderId: 'p0', target, participants: [{ ...exampleSquad(target, p).squad, playerId: 'p0', name: '', totalTroops: 0, joinedAt: 0, claimed: false }] } as any, 1).battleResult.totalRallyPower / target.power;
  const rows = {
    sf10: share(boss('boss_alpha_raptor'), { bonfire: 10, heroLevel: 22, stars: 2, skill: 2, perType: 7200, techs: 2, tavern: 10 }),
    sf15: share(boss('boss_obsidian_stego'), { bonfire: 15, heroLevel: 32, stars: 3, skill: 4, perType: 15_600, techs: 3, tavern: 15 }),
    sf20: share(boss('boss_magma_ankylo'), { bonfire: 20, heroLevel: 45, stars: 4, skill: 5, perType: 27_900, techs: 4, tavern: 20 }),
  };
  for (const [name, part] of Object.entries(rows)) assert.ok(part > 1 / 3 && part < 0.8, `${name}: ${part.toFixed(2)} der Boss-Stärke`);
});
