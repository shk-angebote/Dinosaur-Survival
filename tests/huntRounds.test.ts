import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as Battle from '../src/game/worldHuntAndCombat.js';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { resolveExplorationBattle } from '../src/shared/gameEngine.ts';

const HEROES = [
  { id: 'rexar', name: 'Rexar', shortName: 'Rexar', role: 'Nahkampf', rarity: 'epic', color: '#fff', level: 5, skillName: 'Glutklaue' },
  { id: 'krag', name: 'Krag', shortName: 'Krag', role: 'Tank', rarity: 'epic', color: '#fff', level: 5, skillName: 'Bollwerk' },
  { id: 'zara', name: 'Zara', shortName: 'Zara', role: 'Fernkampf', rarity: 'epic', color: '#fff', level: 5, skillName: 'Aschepfeil' },
];
type Round = { round: number; actorSide: string; damage: number; dinoHp: number; squadHp: number; dinoHpPct: number; logText: string };
type Fight = { rounds: Round[]; dinoHpMax: number; squadHpMax: number; victory: boolean };

/** Ein Kampfbericht der Dinojagd, so wie ihn der Browser aufzeichnet. */
function hunt(victory: boolean, ratio: number, heroes: number, lostTotal = 0): Fight {
  const species = DINO_SPECIES.find((s) => s.id === 'velociraptor')!;
  return (Battle as any).generateDinoBattleLog({
    march: { heroes: HEROES.slice(0, heroes).map((h) => h.id), squadPower: Math.round(60_000 * ratio), dinoId: 'dino_1', dinoLevel: 3 },
    arriveTs: 1, species, dinoPower: 60_000, ratio, victory,
    troopsSent: { slinger: 100, clubman: 0, dinorider: 0 }, troopsLost: { slinger: lostTotal, clubman: 0, dinorider: 0 }, lostTotal,
    resources: {}, items: {}, xp: 0, newlyDiscovered: false,
    state: { heroes: Object.fromEntries(HEROES.map((h) => [h.id, { level: 5 }])) }, heroesList: HEROES, rarityMeta: { rare: { color: '#fff' } }, heroSkillsMap: {}, fmtNum: String,
  });
}

function checkVictory(fight: Fight, what: string): void {
  const own = fight.rounds.filter((r) => r.actorSide === 'squad');
  assert.ok(own.every((r) => r.damage > 0), `${what}: Runde ohne Schaden, ${JSON.stringify(own.map((r) => r.damage))}`);
  assert.equal(own.reduce((sum, r) => sum + r.damage, 0), fight.dinoHpMax, `${what}: Der Schaden ergibt zusammen nicht die Lebenskraft des Dinos`);
  const before = fight.rounds.at(-2)!;
  assert.ok(before.dinoHp > 0 && before.dinoHpPct > 0, `${what}: Der Dino war schon vor dem letzten Schlag besiegt`);
  assert.equal(fight.rounds.at(-1)!.actorSide, 'squad');
  assert.equal(fight.rounds.at(-1)!.dinoHp, 0);
}

test('Dinojagd: Bei einem Sieg macht jeder Schlag des Trupps Schaden, erst der letzte besiegt den Dino', () => {
  for (const ratio of [0.8, 1, 1.3, 1.45, 2, 5, 40]) {
    for (const heroes of [0, 1, 2, 3]) {
      for (let i = 0; i < 60; i++) checkVictory(hunt(true, ratio, heroes), `Verhältnis ${ratio}, ${heroes} Helden`);
    }
  }
});

test('Dinojagd: Bei einem klaren Sieg verliert der Trupp so viel Lebenskraft, wie der Bericht am Ende zeigt', () => {
  for (let i = 0; i < 60; i++) {
    const fight = hunt(true, 2, 0);
    const hits = fight.rounds.filter((r) => r.actorSide === 'dino');
    assert.equal(hits.length, 1, 'vier Runden, der Dino ist nur in der zweiten dran');
    assert.equal(fight.squadHpMax - hits[0].damage, fight.rounds.at(-1)!.squadHp);
    assert.equal(Math.round((fight.rounds.at(-1)!.squadHp / fight.squadHpMax) * 100), 92, 'der einzige Treffer ist zugleich der letzte und bringt den ganzen Verlust');
  }
});

test('Dinojagd: Bei einer Niederlage bleibt der Dino stehen, und auch da macht jeder Schlag Schaden', () => {
  for (const ratio of [0.05, 0.5, 0.9]) {
    for (let i = 0; i < 60; i++) {
      const fight = hunt(false, ratio, 3, 25);
      const own = fight.rounds.filter((r) => r.actorSide === 'squad');
      assert.equal(own.length, 3);
      assert.ok(own.every((r) => r.damage > 0));
      const left = fight.rounds.at(-1)!.dinoHp;
      assert.ok(left > 0);
      assert.equal(fight.dinoHpMax - own.reduce((sum, r) => sum + r.damage, 0), left);
    }
  }
});

test('Erkundung: Bei einem Sieg macht jeder Schlag des Trupps Schaden', () => {
  for (const stage of [1, 10, 57, 200]) {
    for (const heroes of [0, 1, 3]) {
      for (let i = 0; i < 60; i++) {
        const fight = resolveExplorationBattle({ stage, squadPower: 1e9, heroes: HEROES.slice(0, heroes) as any }, 1);
        assert.ok(fight.victory);
        checkVictory(fight, `Stufe ${stage}, ${heroes} Helden`);
      }
    }
  }
});
