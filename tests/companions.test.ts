/** Stall und Begleiter auf dem Server: Befehle, Wirkung auf Märsche und Verteidigung, Nachschub. Regeln: companionRules.test.ts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { addRallyParcel } from '../src/server/economyCompanions.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { pvpDefender, pvpForce, resolvePvp } from '../src/server/pvpCombat.ts';
import { evaluateVolcanoSquad } from '../src/server/economyVolcano.ts';
import { serverMarchSec } from '../src/server/marchTime.ts';
import { evaluateRallySquad } from '../src/server/rallyTroops.ts';
import { settleReturns } from '../src/server/rallyReturns.ts';
import { evaluateBuildingRequirements } from '../src/shared/buildingRequirements.ts';
import { calcBuildingCost, maxLevelOf } from '../src/shared/buildingRules.ts';
import { COMPANIONS, COMPANION_CAP, COMPANION_IDS, COMPANION_SLOTS, COMPANION_STATS, RECRUIT_PITY, companionBonus, SKILL_ACTIVE_MS, SKILL_COOLDOWN_MS, activeCompanion, sanitizeCompanions, utcDay } from '../src/shared/companionRules.ts';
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
/** Dasselbe Buch mit diesem gewählten Begleiter. */
const withPet = (id: string, over: Record<string, unknown> = {}) => {
  const l = book(undefined, {}, over);
  l.companions = sanitizeCompanions({ ...l.companions, active: id });
  return l;
};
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
  assert.deepEqual([r.ledger.companions.pets.wolf.stars, r.ledger.companions.pets.wolf.starTier], [0, 0], 'neu ohne Stern');
  r.ledger.inventory.companionFragment = 1000;
  const had = 1000;
  for (let i = 1; i <= 25; i++) {
    r = ok(r.ledger, { type: 'companion_star', companionId: 'wolf' });
    const { stars, starTier } = r.ledger.companions.pets.wolf;
    assert.deepEqual([stars, starTier], [Math.floor(i / 5), i % 5]);
    if (i === 5) assert.equal(had - r.ledger.inventory.companionFragment, 24, 'erster Stern');
  }
  assert.equal(had - r.ledger.inventory.companionFragment, 704, 'alle fünf Sterne');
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

test('Der gewählte Begleiter wirkt auf jeden Marsch zugleich; Angaben des Browsers zählen nicht', () => {
  const plain = ok(book(), hunt()).ledger.world.hunts[0];
  assert.equal(ok(book(), hunt({ companionId: 'raptor', companionSkill: true })).ledger.world.hunts[0].companion, undefined);
  const r = ok(withPet('raptor'), hunt({ huntTroops: { dinorider: 150 } }));
  const full = ok(withPet('raptor'), hunt()).ledger.world.hunts[0];
  assert.ok(full.squadPower > plain.squadPower);
  assert.equal(full.companion.id, 'raptor');
  const second = ok(r.ledger, hunt({ expeditionId: 'h2', targetId: 'dino_2', huntTroops: { slinger: 50 } }));
  assert.deepEqual(second.ledger.world.hunts.map((h: any) => h.companion.id), ['raptor', 'raptor']);
  // Der Bonus eines Trupps steht seit dem Losschicken fest, auch nach Wechsel, Speichern und Laden
  const switched = ok(second.ledger, { type: 'companion_active', companionId: 'wolf' }).ledger;
  assert.deepEqual(switched.world.hunts, second.ledger.world.hunts);
  const loaded = sanitizeLedger(JSON.parse(JSON.stringify(switched)))!;
  assert.deepEqual(loaded.companions, switched.companions);
  assert.deepEqual(loaded.world!.hunts, switched.world.hunts);
});

test('Spezialfähigkeit: nur für den gewählten, wirkt eine Stunde, nach 8 Stunden wieder bereit', () => {
  const at = T0 + 1000;
  const l = withPet('raptor');
  assert.equal(cmd(l, { type: 'companion_skill', companionId: 'wolf' }).response.code, 'not_active');
  const on = ok(l, { type: 'companion_skill', companionId: 'raptor' }).ledger;
  assert.equal(on.companions.pets.raptor.skillReadyAt, at + SKILL_COOLDOWN_MS);
  assert.equal(cmd(on, { type: 'companion_skill', companionId: 'raptor' }, at + SKILL_COOLDOWN_MS - 1).response.code, 'skill_resting');
  assert.equal(activeCompanion(on.companions, at + SKILL_ACTIVE_MS - 1)!.skill, true);
  assert.equal(activeCompanion(on.companions, at + SKILL_ACTIVE_MS)!.skill, false);
  assert.equal(ok(on, hunt(), at + 1000).ledger.world.hunts[0].companion.skill, true);
  ok(on, { type: 'companion_skill', companionId: 'raptor' }, at + SKILL_COOLDOWN_MS);
});

test('Dauerhaft und auf Zeit: Die besondere Stärke zählt immer, die Spezialfähigkeit kommt auch voll ausgebaut ganz dazu', () => {
  const gear = Object.fromEntries(COMPANION_SLOTS.map((slot) => [slot, { tier: 5, level: 20 }]));
  for (const id of COMPANION_IDS) {
    for (const p of [{ unlocked: true }, { unlocked: true, level: 30, stars: 5, gear }]) {
      const pet = sanitizeCompanions({ pets: { [id]: p } }).pets[id];
      const [lasting, hour] = [companionBonus(id, pet), companionBonus(id, pet, true)];
      for (const [stat, v] of Object.entries(COMPANIONS[id].trait)) assert.ok((lasting as any)[stat] >= Math.min(v, (COMPANION_CAP as any)[stat]), `${id} ${stat}`);
      for (const stat of COMPANION_STATS) {
        assert.ok(Math.abs((hour[stat] ?? 0) - (lasting[stat] ?? 0) - (COMPANIONS[id].skill[stat] ?? 0)) < 0.001, `${id} ${stat}`);
        assert.ok((hour[stat] ?? 0) <= COMPANION_CAP[stat]);
      }
    }
  }
  assert.deepEqual(COMPANIONS.sabertooth.skill, { lethality: 2 });
});

test('Wählen: nur freigeschaltete; der erste freigeschaltete ist von selbst gewählt', () => {
  assert.equal(cmd(book(['wolf']), { type: 'companion_active', companionId: 'bear' }).response.ok, false);
  const l = book([]);
  l.companions = sanitizeCompanions({ pets: { boar: { fragments: 500 }, wolf: { fragments: 500 } } });
  const first = ok(l, { type: 'companion_unlock', companionId: 'boar' }).ledger;
  assert.equal(first.companions.active, 'boar');
  assert.equal(ok(first, { type: 'companion_unlock', companionId: 'wolf' }).ledger.companions.active, 'boar');
});

test('Jagdbeute für den Stall gibt es nur mit Stall', () => {
  assert.ok(ok(book([]), hunt()).ledger.world.hunts[0].items.companionFood > 0);
  const none = book([], {}, { buildings: { bonfire: { level: 25, workers: 0 } } });
  assert.equal(ok(none, hunt()).ledger.world.hunts[0].items.companionFood, undefined);
});

test('Mammut: mehr Soldaten im Trupp als sonst erlaubt', () => {
  const troops = { dinorider: 1000, slinger: 10 };
  const army = { troopTiers: { slinger: { 1: 400 }, clubman: {}, dinorider: { 1: 1500 } } };
  assert.equal(cmd(book(undefined, {}, army), hunt({ huntTroops: troops })).response.code, 'march_size');
  ok(withPet('mammoth', army), hunt({ huntTroops: troops }));
});

test('Verteidigung: Der gewählte Begleiter schützt das Dorf, auch während seine Trupps unterwegs sind', () => {
  const r = ok(withPet('bear'), hunt({ huntTroops: { dinorider: 150 } }));
  const open = pvpDefender(ok(book(), hunt({ huntTroops: { dinorider: 150 } })).ledger, NONE, T0);
  const guarded = pvpDefender(r.ledger, NONE, T0);
  assert.ok(guarded.bonusPct > open.bonusPct && guarded.lossFactor < open.lossFactor);
  const skill = pvpDefender(ok(r.ledger, { type: 'companion_skill', companionId: 'bear' }).ledger, NONE, T0 + 2000);
  assert.ok(skill.bonusPct > guarded.bonusPct || skill.lossFactor < guarded.lossFactor);
});

test('Letalität: Der Gegner verliert mehr, die eigenen Verluste ändern sich nicht', () => {
  const l = book();
  const troops = { slinger: 400, clubman: 0, dinorider: 0 };
  const only = { id: 'sabertooth', skill: false, bonus: { lethality: 30 } };
  const fight = (companion?: any) => resolvePvp({ attacker: pvpForce(l, troops, [], 'attack', companion), defender: pvpForce(l, troops, [], 'defense'), barricadeLevel: 0, warehouseLevel: 0, resources: { meat: 0, wood: 0, stone: 0, fur: 0 }, rand: () => 0.5 });
  const [a, b] = [fight(), fight(only)];
  assert.ok(b.defenderLost.slinger > a.defenderLost.slinger);
  assert.equal(b.attackerLost.slinger, a.attackerLost.slinger);
});

test('Rallye und Besatzung: Der Begleiter zählt gegen Bosse und am Vulkan', () => {
  const boss = WORLD_RALLY_TARGETS[0];
  const troops = { slinger: 100, rider: 0, clubber: 0 };
  const volcano: any = { ...boss, type: 'volcano', targetId: 'volcano' };
  for (const target of [boss, volcano]) {
    const plain: any = evaluateRallySquad(book(), troops, NONE, target, [], T0);
    const with_: any = evaluateRallySquad(withPet('wolf'), troops, NONE, target, [], T0);
    assert.ok(with_.power > plain.power, target.type);
    assert.equal(with_.companion.id, 'wolf');
  }
  const men = { slinger: 100, clubman: 0, dinorider: 0 };
  const [a, b]: any[] = [book(), withPet('wolf')].map((l) => evaluateVolcanoSquad(l, [], men, NONE, false, T0));
  assert.ok(b.power > a.power, 'Vulkan');
});

test('Marschzeit: Der Server kürzt jeden Weg mit dem gewählten Begleiter', () => {
  const way = (l: EconomyLedgerDTO) => serverMarchSec(l, { tileX: 100, tileY: 100 }, { xPct: 60, yPct: 60 }, 0, 0, T0);
  assert.ok(way(withPet('raptor')) < way(book()));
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
  const last = book(['wolf'], { stars: 4, starTier: 4, fragments: 121 });
  const star = ok(last, { type: 'companion_star', companionId: 'wolf' });
  assert.equal(star.ledger.companions.pets.wolf.fragments, 0);
  assert.equal(star.ledger.inventory.companionFragment, before + 10, 'von 21 übrigen wird die Hälfte allgemein');
});
