/** Das Rallye-Fenster zeigt dieselbe Kampfkraft, mit der der Server kämpft (mit Helden und ihren Fähigkeiten). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { previewSquad, projectedRally, rallyPowerNow, squadUnitPower } from '../src/game/rallyView.ts';
import { garrisonContribution } from '../src/server/economyCombat.ts';
import { evaluateRallySquad } from '../src/server/rallyTroops.ts';
import { parseRallyDoc } from '../src/services/rallyService.ts';
import { bossTarget } from '../src/shared/bossRules.ts';
import { heroPower } from '../src/shared/combatPower.ts';
import { computeRallyTargetMatchup, evaluateRallyCombat, WORLD_RALLY_TARGETS, type RallyTargetDTO } from '../src/shared/rallyEngine.ts';
import { averageUnitPower } from '../src/shared/rallyPower.ts';
import { getVipRule } from '../src/shared/vipRules.ts';
import { garrisonPowerOf } from '../src/shared/volcanoGarrison.ts';
import { caveTarget, nestTarget, volcanoTarget } from '../src/shared/volcanoRallyTarget.ts';

const FREE = { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } };
const TECHS = ['war_slinger_1', 'war_slinger_2', 'war_clubman_1', 'war_rider_1', 'war_heroes_1'];
const hero = (level: number, pvp: number[], pve: number[]) => ({ unlocked: true, level, stars: 2, starTier: 0, shards: 0, skills: { pvp, pve } });

/** Zwei Spieler mit gemischten Soldatenstufen, Forschung, VIP und Fähigkeiten; der Mitstreiter führt mit Kaya. */
const LEDGERS: Record<string, any> = {
  chef: {
    troops: { tiers: { slinger: { 1: 700, 3: 333 }, clubman: { 2: 500 }, dinorider: { 1: 100, 4: 250 } }, away: { slinger: {}, clubman: {}, dinorider: {} }, jobs: {} },
    vip: { points: 100_000 }, gear: {}, inputs: { completedTechs: TECHS },
    heroes: { rexar: hero(20, [5, 4, 3], [4, 3, 2]), mira: hero(12, [2, 2, 2], [3, 3, 3]) },
  },
  freund: {
    troops: { tiers: { slinger: { 2: 400 }, clubman: { 1: 300 }, dinorider: { 3: 200 } }, away: { slinger: {}, clubman: {}, dinorider: {} }, jobs: {} },
    vip: { points: 0 }, gear: {}, inputs: { completedTechs: [] },
    heroes: { kaya: hero(15, [4, 2, 2], [5, 2, 2]), valkor: hero(10, [3, 3, 3], [3, 3, 3]) },
  },
};
const SENT = {
  chef: { troops: { slinger: 400, rider: 250, clubber: 350 }, heroIds: ['rexar', 'mira'] },
  freund: { troops: { slinger: 300, rider: 150, clubber: 200 }, heroIds: ['kaya', 'valkor'] },
};
type Who = keyof typeof SENT;

/** Was das Spiel im Browser über den Spieler weiß. */
const snapshot = (who: Who): any => {
  const l = LEDGERS[who];
  return {
    unitPower: averageUnitPower(l.troops.tiers, l.inputs.completedTechs),
    troopTiers: l.troops.tiers,
    vipPowerPct: getVipRule(l.vip.points).troopPowerPct,
    volcanoPowerPct: getVipRule(l.vip.points).troopPowerPct,
    heroes: Object.keys(l.heroes).map((id) => ({ id, name: id, power: heroPower(id, l.heroes[id], l.gear) })),
    heroState: l.heroes,
    completedTechs: l.inputs.completedTechs,
  };
};
/** So steht der Teilnehmer nach der Prüfung durch den Server in der Rallye. */
const onServer = (who: Who, target: RallyTargetDTO): any => {
  const squad = evaluateRallySquad(LEDGERS[who], SENT[who].troops, FREE, target, SENT[who].heroIds);
  assert.ok(squad.ok);
  return { ...squad, playerId: who, name: who, totalTroops: 0, joinedAt: 0, claimed: false };
};
const own = (who: Who, target: RallyTargetDTO) => previewSquad(target, SENT[who].troops, SENT[who].heroIds, snapshot(who));
const rallyOf = (target: RallyTargetDTO, participants: any[]): any => ({ rallyId: 'r', leaderId: 'chef', gatherEndsAt: 1000, target, participants });

const BOSS = bossTarget({ id: 'boss_1', typeId: WORLD_RALLY_TARGETS[4].targetId, xPct: 50, yPct: 50 })!;
const FORTRESSES = {
  Vulkan: volcanoTarget(5000),
  Nest: nestTarget({ id: 'nest_nw', name: 'Nest', x: 1, y: 1, garrisonPower: 5000 }),
  Höhle: caveTarget({ id: 'cave_west', name: 'Höhle', x: 1, y: 1, garrisonPower: 5000 }),
};

test('Eigener Trupp: Das Fenster rechnet Kraft und Fähigkeiten wie der Server', () => {
  for (const target of [BOSS, ...Object.values(FORTRESSES)]) {
    for (const who of ['chef', 'freund'] as const) {
      const mine: any = own(who, target);
      const server = onServer(who, target);
      for (const key of ['power', 'heroBase', 'skillPct', 'leadSkillPct', 'leadHeroPower', 'auraPct', 'leadAuraPct', 'vipPct']) {
        assert.equal(mine[key], server[key], `${target.targetId} ${who} ${key}`);
      }
    }
  }
});

test('Boss: Die Vorschau stimmt mit dem Kampf überein, allein und beim Beitreten', () => {
  const fight = (list: any[]) => evaluateRallyCombat(rallyOf(BOSS, list), 0).battleResult.totalRallyPower;
  const chef = onServer('chef', BOSS);
  assert.equal(projectedRally(BOSS, null, own('chef', BOSS)).power, fight([chef]));
  const joined = projectedRally(BOSS, rallyOf(BOSS, [chef]), own('freund', BOSS));
  assert.equal(joined.power, fight([chef, onServer('freund', BOSS)]));
  assert.ok(joined.power > chef.power + own('freund', BOSS).power, 'die Fähigkeiten zählen mit');
  assert.equal(joined.skillPct, chef.skillPct + own('freund', BOSS).leadSkillPct);
});

test('Karte der laufenden Rallye: gleiche Zahl wie im Kampf, wer zu spät kommt, zählt nicht', () => {
  const chef = onServer('chef', BOSS);
  const late = { ...onServer('freund', BOSS), joinedAt: 0, travelMs: 5000 };
  assert.equal(rallyPowerNow(rallyOf(BOSS, [chef, onServer('freund', BOSS)])), projectedRally(BOSS, rallyOf(BOSS, [chef]), own('freund', BOSS)).power);
  assert.equal(rallyPowerNow(rallyOf(BOSS, [chef, late])), projectedRally(BOSS, null, own('chef', BOSS)).power);
});

test('Der Browser übernimmt alles vom Server, was für die Kampfkraft zählt', () => {
  for (const target of [BOSS, FORTRESSES.Höhle]) {
    const rally = rallyOf(target, [onServer('chef', target), onServer('freund', target)]);
    assert.equal(rallyPowerNow(parseRallyDoc('r', JSON.parse(JSON.stringify(rally)))), rallyPowerNow(rally), target.targetId);
  }
});

test('Vulkan, Nest und Höhle: Vorschau wie der Kampf dort, mit gemischten Soldatenstufen', () => {
  const contribution = (who: Who) =>
    garrisonContribution(LEDGERS[who], {
      uid: who, name: who, heroIds: SENT[who].heroIds, heroNames: [],
      troops: { slinger: SENT[who].troops.slinger, clubman: SENT[who].troops.clubber, dinorider: SENT[who].troops.rider },
    }, 0);
  const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) <= 3, `${what}: Fenster ${a}, Kampf ${b}`);
  for (const [name, target] of Object.entries(FORTRESSES)) {
    near(projectedRally(target, null, own('chef', target)).power, garrisonPowerOf([contribution('chef')], 'chef', null), `${name} allein`);
    near(projectedRally(target, null, own('freund', target)).power, garrisonPowerOf([contribution('freund')], 'freund', null), `${name} allein mit Kaya`);
    near(
      projectedRally(target, rallyOf(target, [onServer('chef', target)]), own('freund', target)).power,
      garrisonPowerOf([contribution('chef'), contribution('freund')], 'chef', null),
      `${name} zu zweit`,
    );
  }
});

test('Truppenkarten im Fenster: je Soldat dieselbe Kraft, mit der gerechnet wird', () => {
  for (const target of [BOSS, FORTRESSES.Höhle]) {
    const snap = snapshot('chef');
    const cards = computeRallyTargetMatchup(target, SENT.chef.troops, { unitPower: squadUnitPower(target, snap), bonusPct: snap.vipPowerPct }).totalSelectedEffectivePower;
    const troopsOnly = previewSquad(target, SENT.chef.troops, [], snap).power;
    assert.ok(Math.abs(cards - troopsOnly) <= 3, `${target.targetId}: Karten ${cards}, Rechnung ${troopsOnly}`);
  }
});

test('Steht in einer Boss-Rallye eine Aura, stärkt sie wie bisher die Heldenkraft aller', () => {
  const p = (playerId: string, over: object) => ({ playerId, name: playerId, troops: { slinger: 1, rider: 0, clubber: 0 }, totalTroops: 1, power: 5000, heroBase: 1000, joinedAt: 0, claimed: false, ...over });
  assert.equal(evaluateRallyCombat(rallyOf(BOSS, [p('chef', { auraPct: 10 }), p('freund', {})]), 0).battleResult.totalRallyPower, 10_200);
});
