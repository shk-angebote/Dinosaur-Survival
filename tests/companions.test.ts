/** Stall und Begleiter auf dem Server: Befehle, Mitziehen, Dorfwache, Nachschub. Regeln: companionRules.test.ts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { addRallyParcel, awayCompanions, chooseCompanion } from '../src/server/economyCompanions.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { pvpDefender, pvpForce, resolvePvp } from '../src/server/pvpCombat.ts';
import { evaluateRallySquad } from '../src/server/rallyTroops.ts';
import { settleReturns } from '../src/server/rallyReturns.ts';
import { evaluateBuildingRequirements } from '../src/shared/buildingRequirements.ts';
import { calcBuildingCost, maxLevelOf } from '../src/shared/buildingRules.ts';
import { COMPANION_IDS, RECRUIT_PITY, SKILL_COOLDOWN_MS, sanitizeCompanions, utcDay } from '../src/shared/companionRules.ts';
import { WORLD_RALLY_TARGETS } from '../src/shared/rallyEngine.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_stall';
const NONE = { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } };

function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 25, workers: 0 }, stable: { level: 5, workers: 0 }, marketplace: { level: 2, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 10, vipPoints: 0,
    inventory: { companionTicket: 100, companionFood: 50_000, companionKit: 100, companionFragment: 500, companionLeather: 50_000, companionStone: 50_000, companionEssence: 5000 },
    troopTiers: { slinger: { 1: 400 }, clubman: {}, dinorider: { 1: 300 } },
    heroes: { zara: { unlocked: true, level: 1, stars: 1 } }, stamina: 300, staminaRegenAt: T0, marketClaimAt: 0,
    ...over,
  };
}
/** Buch mit Stall Stufe 5 und den genannten Begleitern. */
function book(owned: string[] = COMPANION_IDS as string[], pet: object = {}, over: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  r.ledger.companions = sanitizeCompanions({ pets: Object.fromEntries(owned.map((id) => [id, { unlocked: true, level: 30, stars: 5, ...pet }])) });
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;
const ok = (l: EconomyLedgerDTO, c: any, now?: number) => {
  const r = cmd(l, c, now);
  assert.equal(r.response.ok, true, JSON.stringify(r.response.error));
  return r;
};
const hunt = (o: any = {}) => ({ type: 'hunt_start', expeditionId: 'h1', targetId: 'dino_1', speciesId: 'compsognathus', dinoLevel: 1, huntTroops: { dinorider: 300 }, itemIds: [], travelSec: 100, ...o });

test('Stall bauen: erst ab Signalfeuer 15, fünf Stufen, jede braucht ihr eigenes Signalfeuer', () => {
  const need = [15, 17, 19, 21, 23];
  need.forEach((bonfire, i) => {
    assert.equal(evaluateBuildingRequirements({ bonfire: bonfire - 1, stable: i }, 'stable').allMet, false);
    assert.equal(evaluateBuildingRequirements({ bonfire, stable: i }, 'stable').allMet, true);
  });
  assert.equal(evaluateBuildingRequirements({ bonfire: 25, stable: 5 }, 'stable').isMax, true);
  assert.equal(maxLevelOf('stable'), 5);
  assert.equal(maxLevelOf('hut'), 25);
  assert.ok(calcBuildingCost('stable', 1).wood > 5000, 'kostet so viel wie ein Gebäude der Stufe 15');
});

test('Ohne Stall geht nichts, und der Browser kann sich keine Begleiter dazudichten', () => {
  const none = book([], {}, { buildings: { bonfire: { level: 25, workers: 0 } } });
  assert.equal(cmd(none, { type: 'companion_recruit', count: 1 }).response.code, 'no_stable');
  const forged: any = reconcileEconomy(undefined, blob({ companions: { pets: { wolf: { unlocked: true, level: 30 } } } }), [], UID, T0, { authoritative: true });
  assert.equal(forged.ledger.companions, undefined);
});

test('Rekrutieren: kostet Scheine, würfelt der Server, spätestens der 50. Versuch bringt einen legendären', () => {
  const l = book([]);
  assert.equal(cmd({ ...l, inventory: {} }, { type: 'companion_recruit', count: 1 }).response.code, 'no_ticket');
  let r = ok(l, { type: 'companion_recruit', count: 10 });
  assert.equal(r.response.recruits.length, 10);
  assert.equal(r.response.inventory.companionTicket, 90);
  for (const x of r.response.recruits) assert.equal(r.ledger.companions.pets[x.id].unlocked, true);
  const seen = [...r.response.recruits];
  for (let i = 0; i < 4; i++) { r = ok(r.ledger, { type: 'companion_recruit', count: 10 }); seen.push(...r.response.recruits); }
  assert.equal(seen.length, RECRUIT_PITY);
  assert.ok(seen.some((x) => x.id === 'sabertooth'));
  assert.ok(seen.filter((x) => x.fragments > 0).length >= 44, 'Doppelte werden Fragmente');
});

test('Freischalten, Training, Sterne und Fell: zahlen und Grenzen einhalten', () => {
  let r = ok(book([]), { type: 'companion_unlock', companionId: 'wolf' });
  assert.equal(r.ledger.companions.pets.wolf.unlocked, true);
  assert.equal(cmd(r.ledger, { type: 'companion_unlock', companionId: 'wolf' }).response.code, 'already_unlocked');
  r = ok(r.ledger, { type: 'companion_train', companionId: 'wolf', count: 5 });
  assert.equal(r.ledger.companions.pets.wolf.level, 6);
  assert.ok(r.ledger.inventory.companionFood < 50_000);
  const low = book(['wolf'], { level: 5 }, { buildings: { bonfire: { level: 25, workers: 0 }, stable: { level: 1, workers: 0 } } });
  assert.equal(cmd(low, { type: 'companion_train', companionId: 'wolf' }).response.code, 'stable_level');
  assert.equal(cmd(r.ledger, { type: 'companion_skin', companionId: 'wolf', itemId: 'ember' }).response.code, 'skin_locked');
  for (let i = 0; i < 5; i++) r = ok(r.ledger, { type: 'companion_star', companionId: 'wolf' });
  assert.equal(cmd(r.ledger, { type: 'companion_star', companionId: 'wolf' }).response.code, 'max_stars');
  assert.equal(ok(r.ledger, { type: 'companion_skin', companionId: 'wolf', itemId: 'ember' }).ledger.companions.pets.wolf.skin, 'ember');
  assert.equal(cmd(book(['wolf'], { stars: 3 }, { buildings: { bonfire: { level: 25, workers: 0 }, stable: { level: 4, workers: 0 } } }), { type: 'companion_star', companionId: 'wolf' }).response.code, 'stable_level');
  assert.equal(cmd(r.ledger, { type: 'companion_train', companionId: 'bear' }).response.code, 'invalid_companion');
});

test('Ausrüstung: herstellen, aufwerten, verbessern, Zusatzwert neu würfeln', () => {
  const at = (stable: number) => book(['wolf'], {}, { buildings: { bonfire: { level: 25, workers: 0 }, stable: { level: stable, workers: 0 } } });
  const craft = { type: 'companion_gear_craft', companionId: 'wolf', slot: 'collar' };
  assert.equal(cmd(at(2), craft).response.code, 'stable_level');
  assert.equal(cmd(ok(at(3), craft).ledger, { ...craft, type: 'companion_gear_improve' }).response.code, 'stable_level');
  let r = ok(at(5), craft);
  assert.equal(cmd(r.ledger, { ...craft, type: 'companion_gear_reroll' }).response.code, 'no_extra');
  for (let i = 0; i < 4; i++) r = ok(r.ledger, { ...craft, type: 'companion_gear_improve' });
  assert.equal(cmd(r.ledger, { ...craft, type: 'companion_gear_improve' }).response.code, 'max_level');
  r = ok(ok(r.ledger, craft).ledger, craft);
  const gear = r.ledger.companions.pets.wolf.gear.collar;
  assert.deepEqual([gear.tier, gear.level], [3, 4]);
  assert.ok(gear.extra);
  assert.notEqual(ok(r.ledger, { ...craft, type: 'companion_gear_reroll' }).ledger.companions.pets.wolf.gear.collar.extra, gear.extra);
  assert.equal(cmd({ ...r.ledger, inventory: {} }, craft).response.code, 'no_material');
  assert.equal(cmd(r.ledger, { ...craft, slot: 'waffe' }).response.code, 'invalid_slot');
});

test('Tagesration: einmal am Tag, nach Weltzeit', () => {
  const r = ok(book([]), { type: 'companion_ration' });
  assert.equal(r.response.ration.companionTicket, 1);
  assert.equal(r.ledger.companions.rationDay, utcDay(T0));
  assert.equal(cmd(r.ledger, { type: 'companion_ration' }).response.code, 'already_claimed');
  ok(r.ledger, { type: 'companion_ration' }, T0 + 86_400_000);
});

test('Jagd mit Begleiter: stärker, schneller, mehr Beute; er ist so lange weg, die Spezialfähigkeit ruht', () => {
  const plain = ok(book(), hunt()).ledger.world.hunts[0];
  const r = ok(book(), hunt({ companionId: 'raptor', companionSkill: true }));
  const job = r.ledger.world.hunts[0];
  assert.ok(job.squadPower > plain.squadPower);
  assert.ok(job.arriveAt < plain.arriveAt);
  assert.equal(job.companion.id, 'raptor');
  assert.equal(r.ledger.companions.pets.raptor.skillReadyAt, T0 + 1000 + SKILL_COOLDOWN_MS);
  assert.deepEqual([...awayCompanions(r.ledger)], ['raptor']);
  assert.equal(cmd(r.ledger, hunt({ expeditionId: 'h2', targetId: 'dino_2', huntTroops: { slinger: 50 }, companionId: 'raptor' })).response.code, 'companion_away');
  assert.equal(cmd(r.ledger, { type: 'companion_guard', companionId: 'raptor' }).response.code, 'companion_away');
  const home = ok(r.ledger, { type: 'hunt_collect', expeditionId: 'h1' }, job.returnAt + 1);
  assert.equal(awayCompanions(home.ledger).size, 0);
  assert.equal(cmd(home.ledger, hunt({ expeditionId: 'h3', huntTroops: { slinger: 50 }, companionId: 'raptor', companionSkill: true }), job.returnAt + 2).response.code, 'skill_resting');
  // Der Begleiter übersteht Speichern und Laden, auch mitten im Marsch
  const loaded = sanitizeLedger(JSON.parse(JSON.stringify(r.ledger)))!;
  assert.deepEqual(loaded.companions, r.ledger.companions);
  assert.deepEqual(loaded.world!.hunts[0].companion, job.companion);
});

test('Jagdbeute für den Stall gibt es nur mit Stall', () => {
  assert.ok(ok(book([]), hunt()).ledger.world.hunts[0].items.companionFood > 0);
  const none = book([], {}, { buildings: { bonfire: { level: 25, workers: 0 } } });
  assert.equal(ok(none, hunt()).ledger.world.hunts[0].items.companionFood, undefined);
});

test('Mammut: mehr Soldaten im Trupp als sonst erlaubt', () => {
  const troops = { dinorider: 300, slinger: 10 };
  assert.equal(cmd(book(), hunt({ huntTroops: troops })).response.code, 'march_size');
  ok(book(), hunt({ huntTroops: troops, companionId: 'mammoth' }));
});

test('Dorfwache: schützt das Dorf, zieht nicht mit, setzt ihre Fähigkeit von selbst ein', () => {
  const r = ok(book(), { type: 'companion_guard', companionId: 'bear' });
  assert.equal(cmd(r.ledger, hunt({ companionId: 'bear' })).response.code, 'companion_guard');
  const open = pvpDefender(book(), NONE, T0);
  const guarded = pvpDefender(r.ledger, NONE, T0);
  assert.equal(guarded.companion?.skill, true);
  assert.ok(guarded.bonusPct > open.bonusPct && guarded.lossFactor < open.lossFactor);
  assert.equal(ok(r.ledger, { type: 'companion_guard' }).ledger.companions.guard, undefined);
});

test('Letalität: Der Gegner verliert mehr, die eigenen Verluste ändern sich nicht', () => {
  const l = book();
  const troops = { slinger: 400, clubman: 0, dinorider: 0 };
  const pick: any = chooseCompanion(l, { companionId: 'sabertooth' }, undefined, T0);
  const only = { ...pick.companion, bonus: { lethality: 30 } };
  const fight = (companion?: any) => resolvePvp({ attacker: pvpForce(l, troops, [], 'attack', companion), defender: pvpForce(l, troops, [], 'defense'), barricadeLevel: 0, warehouseLevel: 0, resources: { meat: 0, wood: 0, stone: 0, fur: 0 }, rand: () => 0.5 });
  const [a, b] = [fight(), fight(only)];
  assert.ok(b.defenderLost.slinger > a.defenderLost.slinger);
  assert.equal(b.attackerLost.slinger, a.attackerLost.slinger);
});

test('Rallye: zieht gegen Bosse mit, nicht gegen Festungen', () => {
  const l = book();
  const boss = WORLD_RALLY_TARGETS[0];
  const troops = { slinger: 100, rider: 0, clubber: 0 };
  const plain: any = evaluateRallySquad(l, troops, NONE, boss);
  const with_: any = evaluateRallySquad(l, troops, NONE, boss, [], { companionId: 'wolf' }, T0);
  assert.ok(with_.power > plain.power);
  assert.equal(with_.companion.id, 'wolf');
  const volcano: any = evaluateRallySquad(l, troops, NONE, { ...boss, type: 'volcano', targetId: 'volcano' } as any, [], { companionId: 'wolf' }, T0);
  assert.equal(volcano.companion, undefined);
});

test('Beute einer Boss-Rallye wartet beim Stallmeister und geht beim Abgleich nicht verloren', () => {
  let l = book();
  const none = { slinger: 0, rider: 0, clubber: 0 };
  const troops = { slinger: 100, rider: 0, clubber: 0 };
  const outcome = { surviving: troops, wounded: none, dead: none, loot: { meat: 1, wood: 0, stone: 0, fur: 0 } };
  const rally: any = {
    rallyId: 'r1', leaderId: UID, status: 'resolved', target: WORLD_RALLY_TARGETS[0], createdAt: T0, gatherEndsAt: T0, marchDurationMs: 1000, returnDurationMs: 1000,
    participants: [{ playerId: UID, name: 'x', troops, totalTroops: 100, power: 1, reserved: true, claimed: false, joinedAt: T0 }],
    battleResult: { victory: true, totalRallyPower: 1, targetPower: 1, lossRate: 0, battleTimestamp: T0, returnEndsAt: T0, participantOutcomes: { [UID]: outcome } },
  };
  assert.ok(settleReturns(rally, T0 + 60_000, () => l, (_u, n) => { l = n; }));
  assert.ok(l.companions!.parcel!.companionEssence! > 0);
  const before = l.inventory!.companionEssence;
  const synced: any = reconcileEconomy(l, blob(), [], UID, T0 + 61_000, { authoritative: true, claimsClosed: true });
  assert.deepEqual(synced.ledger.companions.parcel, l.companions!.parcel);
  const r = ok(synced.ledger, { type: 'companion_parcel' }, T0 + 62_000);
  assert.ok(r.ledger.inventory.companionEssence > before);
  assert.equal(cmd(r.ledger, { type: 'companion_parcel' }, T0 + 63_000).response.code, 'no_parcel');
});

test('Boss-Rallyes: Nachschub nur mit echtem Trupp und höchstens fünfmal am Tag', () => {
  const l = book();
  addRallyParcel(l, 99, T0);
  assert.equal(l.companions!.parcel, undefined);
  for (let i = 0; i < 9; i++) addRallyParcel(l, 100, T0 + i);
  assert.equal(l.companions!.parcel!.companionLeather, 50);
  assert.deepEqual(sanitizeCompanions(JSON.parse(JSON.stringify(l.companions))), l.companions, 'der Zähler übersteht das Speichern');
  addRallyParcel(l, 100, T0 + 86_400_000);
  assert.equal(l.companions!.parcel!.companionLeather, 60);
});

test('Hat ein Begleiter alle Sterne, werden Doppelte zu allgemeinen Fragmenten, und die lassen sich tauschen', () => {
  const before = 500;
  const r = ok(book(), { type: 'companion_recruit', count: 10 });
  const got = r.response.recruits.reduce((a: number, x: any) => a + x.fragments, 0);
  assert.ok(r.response.recruits.every((x: any) => x.common && x.fragments >= 4));
  assert.equal(r.response.inventory.companionFragment, before + got);
  const swap = ok(r.ledger, { type: 'companion_exchange' });
  assert.equal(swap.response.inventory.companionFragment, before + got - 10);
  assert.equal(swap.response.inventory.companionKit, 102);
  assert.equal(cmd(book([], {}, { inventory: { companionFragment: 9 } }), { type: 'companion_exchange' }).response.code, 'no_fragments');
  const last = book(['wolf'], { stars: 4, fragments: 111 });
  const star = ok(last, { type: 'companion_star', companionId: 'wolf' });
  assert.equal(star.ledger.companions.pets.wolf.fragments, 0);
  assert.equal(star.ledger.inventory.companionFragment, before + 10, 'von 21 übrigen wird die Hälfte allgemein');
});
