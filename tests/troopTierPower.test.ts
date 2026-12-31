/** Die Soldatenstufe zählt in jedem Kampf, so wie es das Ausbildungsfenster verspricht (bis zum 5,6-Fachen). */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';
import { previewSquad, squadUnitPower } from '../src/game/rallyView.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { startDelve } from '../src/server/economyCaves.ts';
import { buildExplorationSquad, garrisonContribution } from '../src/server/economyCombat.ts';
import { prepareSquad } from '../src/server/economyGather.ts';
import { startHunt } from '../src/server/economyHunt.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { evaluateVolcanoSquad } from '../src/server/economyVolcano.ts';
import { pvpForce } from '../src/server/pvpCombat.ts';
import { evaluateRallySquad } from '../src/server/rallyTroops.ts';
import { averageTierMult, huntSquadPower } from '../src/shared/combatPower.ts';
import { averageUnitPower } from '../src/shared/rallyPower.ts';
import { TROOP_RULES, TROOP_TIER_RULES } from '../src/shared/troopRules.ts';
import { caveTarget, nestTarget, volcanoTarget } from '../src/shared/volcanoRallyTarget.ts';
import { chooseHuntTarget, PERSONALITIES } from '../tools/bots/brain.ts';

const T0 = Date.UTC(2027, 0, 10, 12);
const NONE = { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } };
const TROOPS = { slinger: 100, clubman: 100, dinorider: 100 };
const allOf = (tier: number, n = 400) => ({ slinger: { [tier]: n }, clubman: { [tier]: n }, dinorider: { [tier]: n } });

function ledger(troopTiers: Record<string, Record<number, number>>): any {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 6, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 0, inventory: {}, vipPoints: 0, troopTiers,
    heroes: { rexar: { unlocked: true, level: 1, stars: 1 } },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0,
  }, [], 'x', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { assert.ok(r.ok, JSON.stringify(r)); return r as Extract<T, { ok: true }>; };

/** Kraft desselben Trupps in jedem Kampf, den der Server rechnet. */
const FIGHTS: Record<string, (l: any) => number> = {
  Jagd: (l) => ok(startHunt(l, { marchId: 'm', dinoId: 'd', speciesId: 'triceratops', dinoLevel: 15, troops: TROOPS }, T0, () => 0.5)).job.squadPower,
  'Sammelstelle und Glutbrocken': (l) => ok(prepareSquad(l, { troops: TROOPS }, T0)).squad.squadPower,
  Vulkan: (l) => ok(evaluateVolcanoSquad(l, [], TROOPS, NONE, false)).power,
  'Besatzung (Vulkan, Nest, Höhle)': (l) => garrisonContribution(l, { uid: 'x', name: 'x', heroIds: [], heroNames: [], troops: TROOPS }, 0).troopBase,
  Siedlung: (l) => pvpForce(l, TROOPS, []).troopBase,
  'Rallye auf den Vulkan': (l) => ok(evaluateRallySquad(l, { slinger: 100, clubber: 100, rider: 100 }, NONE, volcanoTarget(5000))).power,
};

test('In jedem Kampf ist ein Trupp aus Stufe 3 genau 1,75-mal so stark wie aus Stufe 1', () => {
  const base = 100 * 14 + 100 * 16 + 100 * 42;
  for (const [name, power] of Object.entries(FIGHTS)) {
    assert.equal(power(ledger(allOf(1))), base, `${name}, Stufe 1`);
    assert.equal(power(ledger(allOf(3))), base * 1.75, `${name}, Stufe 3`);
    assert.equal(power(ledger(allOf(8))), Math.round(base * 5.6), `${name}, Stufe 8`);
  }
});

test('In der Erkundung zählen Soldaten keiner Stufe', () => {
  const squad = (tier: number) => buildExplorationSquad(ledger(allOf(tier, 10)), null)!.power;
  assert.equal(squad(3).troopBase, 0);
  assert.deepEqual(squad(8), squad(1));
});

test('In den Kammern einer Dino-Höhle kommen höhere Stufen weiter', () => {
  const access = { ok: true, caveId: 'cave_west', fight: 1, easy: false } as const;
  const reached = (tier: number) => {
    const l = ledger(allOf(tier, 3000));
    return ok(startDelve(l, access, { marchId: 'm', depth: 10, troops: { slinger: 0, clubman: 0, dinorider: 300 } }, T0, () => 0.5)).job.reached;
  };
  assert.ok(reached(8) > reached(1), `Stufe 8 bis Kammer ${reached(8)}, Stufe 1 bis Kammer ${reached(1)}`);
});

test('Gemischte Stufen: Es zählt der Durchschnitt je Soldatenart im Dorf', () => {
  assert.equal(averageTierMult({ slinger: { 1: 10, 3: 10 } }, 'slinger'), 1.375);
  assert.equal(averageTierMult({ slinger: { 1: 10, 3: 10 } }, 'clubman'), 1, 'keine Soldaten dieser Art');
  assert.equal(averageTierMult(undefined, 'slinger'), 1);
  assert.equal(averageTierMult({ slinger: { 2: -5, 4: 1 } }, 'slinger'), TROOP_TIER_RULES[4].powerMult);
  const l = ledger({ slinger: { 1: 300, 5: 100 }, clubman: {}, dinorider: {} });
  const power = ok(prepareSquad(l, { troops: { slinger: 80 } }, T0)).squad.squadPower;
  assert.equal(power, Math.round(80 * 14 * ((300 + 100 * 2.85) / 400)));
});

test('Browser und Server zeigen dieselbe Kraft, auch mit gemischten Stufen und Forschung', () => {
  const { calcHuntSquadPower, calcGatherSquadPower } = BrowserModule as any;
  const troopTiers = { slinger: { 1: 30, 2: 11, 6: 3 }, clubman: { 4: 9 }, dinorider: { 1: 5, 8: 2 } };
  const completedTechs = ['war_slinger_1', 'war_rider_1'];
  const args = {
    heroIds: [], troops: { slinger: 21, clubman: 9, dinorider: 6 }, species: null, state: { heroes: {}, troopTiers, completedTechs },
    heroesList: [], troopDefs: Object.fromEntries(Object.entries(TROOP_RULES).map(([k, r]) => [k, { powerPerUnit: r.powerPerUnit }])), getHeroPower: () => 0,
  };
  const server = huntSquadPower([], args.troops, null, {}, undefined, 0, completedTechs, troopTiers);
  assert.ok(server.troopBase > huntSquadPower([], args.troops, null, {}, undefined, 0, completedTechs).troopBase);
  assert.equal(calcHuntSquadPower(args).troopBase, server.troopBase);
  assert.equal(calcGatherSquadPower(args).troopBase, server.troopBase);
});

test('Rallye-Fenster für Vulkan, Nest und Höhle: dieselbe Zahl wie der Server, auch je Soldat', () => {
  const l = ledger({ slinger: { 1: 300, 5: 100 }, clubman: { 2: 200 }, dinorider: { 1: 50, 4: 150 } });
  const snap: any = { unitPower: averageUnitPower(l.troops.tiers, []), vipPowerPct: 0, volcanoPowerPct: 0, heroes: [], heroState: {}, completedTechs: [], troopTiers: l.troops.tiers };
  const troops = { slinger: 120, clubber: 100, rider: 80 };
  for (const target of [volcanoTarget(5000), nestTarget({ id: 'nest_nw', name: 'Nest', x: 1, y: 1, garrisonPower: 5000 }), caveTarget({ id: 'cave_west', name: 'Höhle', x: 1, y: 1, garrisonPower: 5000 })]) {
    const server = ok(evaluateRallySquad(l, troops, NONE, target)).power;
    assert.equal(previewSquad(target, troops, [], snap).power, server, target.targetId);
    const unit = squadUnitPower(target, snap);
    assert.ok(Math.abs(troops.slinger * unit.slinger + troops.clubber * unit.clubber + troops.rider * unit.rider - server) <= 1, target.targetId);
  }
});

test('Bots kennen die Stufe ihrer Soldaten und trauen sich damit an stärkere Dinos', () => {
  const dino = [{ id: 'd', speciesId: 'compsognathus', level: 2, xPct: 50, yPct: 50, busy: false }];
  const pick = (tiers?: any) => chooseHuntTarget(dino, { xPct: 50, yPct: 50 }, { slinger: 200, clubman: 0, dinorider: 0 }, PERSONALITIES.raider, tiers);
  assert.equal(pick(), null, '2.800 gegen 4.000');
  assert.equal(pick({ slinger: { 3: 200 } })?.id, 'd', '4.900 gegen 4.000');
});
