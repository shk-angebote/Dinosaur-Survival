import test from 'node:test';
import assert from 'node:assert/strict';
import { boostDelve, boostGather, boostHunt, boostRallyMarch, MARCH_BOOSTS } from '../src/server/marchBoost.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import { sanitizeNodeWorld } from '../src/server/nodeWorld.ts';
import { joinerArrivesAt, isLateJoiner, participantReturnAt, rallyMarches } from '../src/shared/rallyJoin.ts';
import { WORLD_RALLY_TARGETS } from '../src/shared/rallyEngine.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';

const T0 = 1_800_000_000_000;
const hunt = () => ({ id: 'h1', arriveAt: T0 + 100_000, returnAt: T0 + 200_000 }) as any;

test('Zwei Items: 25 % und 50 %', () => {
  assert.deepEqual(MARCH_BOOSTS, { march_boost_25: 0.25, march_boost_50: 0.5 });
});

test('Jagd: Hinweg verkürzt Ankunft und Rückkehr, Rückweg nur die Rückkehr, danach nichts', () => {
  const out = hunt();
  assert.equal(boostHunt(out, T0 + 20_000, 0.5), true);
  assert.deepEqual([out.arriveAt, out.returnAt], [T0 + 60_000, T0 + 160_000]);
  const back = hunt();
  assert.equal(boostHunt(back, T0 + 120_000, 0.25), true);
  assert.deepEqual([back.arriveAt, back.returnAt], [T0 + 100_000, T0 + 180_000]);
  assert.equal(boostHunt(hunt(), T0 + 200_000, 0.5), false);
});

test('Sammeln: Hinweg und Rückweg ja, beim Sammeln selbst nicht', () => {
  const out = { resolved: false, arriveAt: T0 + 100_000, gatherEndsAt: T0 + 100_000, returnAt: T0 + 100_000 } as any;
  assert.equal(boostGather(out, T0, 0.25), true);
  assert.deepEqual([out.arriveAt, out.gatherEndsAt, out.returnAt], [T0 + 75_000, T0 + 75_000, T0 + 75_000]);
  const at = { resolved: true, arriveAt: T0, gatherEndsAt: T0 + 100_000, returnAt: T0 + 160_000 } as any;
  assert.equal(boostGather(at, T0 + 50_000, 0.5), false);
  assert.equal(boostGather(at, T0 + 100_000, 0.5), true);
  assert.equal(at.returnAt, T0 + 130_000);
  // Ankunft ist vorbei, aber noch nicht ausgewertet: kein Marsch mehr
  assert.equal(boostGather({ resolved: false, arriveAt: T0, gatherEndsAt: T0, returnAt: T0 } as any, T0 + 1, 0.5), false);
});

test('Dino-Höhle: Hinweg und Rückweg ja, in den Kammern nicht', () => {
  const delve = () => ({ arriveAt: T0 + 100_000, leavesAt: T0 + 220_000, returnAt: T0 + 320_000 }) as any;
  const times = (j: any) => [j.arriveAt, j.leavesAt, j.returnAt].map((t) => t - T0);
  const out = delve();
  assert.equal(boostDelve(out, T0 + 20_000, 0.5), true);
  assert.deepEqual(times(out), [60_000, 180_000, 280_000], 'die Zeit in den Kammern bleibt gleich');
  const inside = delve();
  assert.equal(boostDelve(inside, T0 + 150_000, 0.5), false);
  assert.deepEqual(inside, delve());
  const back = delve();
  assert.equal(boostDelve(back, T0 + 240_000, 0.25), true);
  assert.deepEqual(times(back), [100_000, 220_000, 300_000]);
  assert.equal(boostDelve(delve(), T0 + 320_000, 0.5), false);
});

const joiner = { playerId: 'nah', name: 'Nah', troops: { slinger: 1, rider: 0, clubber: 0 }, totalTroops: 1, power: 1, joinedAt: T0, claimed: false, travelMs: 100_000, from: { tileX: 1, tileY: 1 } };
const rally = (battleResult: any = null) => ({ rallyId: 'r', gatherEndsAt: T0 + 60_000, gatherTile: { tileX: 9, tileY: 9 }, target: WORLD_RALLY_TARGETS[0], participants: [joiner], battleResult }) as any;

test('Rallye-Beitritt: mit Item doch noch pünktlich', () => {
  assert.equal(isLateJoiner(rally(), joiner), true);
  const r = boostRallyMarch(rally(), 'nah', 'rj_r_nah_out', T0 + 10_000, 0.5)!;
  assert.equal(joinerArrivesAt(r.participants[0]), T0 + 55_000);
  assert.equal(isLateJoiner(r, r.participants[0]), false);
  assert.equal(rallyMarches([r], T0 + 20_000)[0].endsAt, T0 + 55_000);
});

test('Rallye-Beitritt: Heimweg verkürzen; fremde oder beendete Märsche nicht', () => {
  const done = rally({ returnEndsAt: T0 + 150_000, participantOutcomes: {} });
  done.participants = [{ ...joiner, travelMs: 40_000 }];
  const r = boostRallyMarch(done, 'nah', 'rj_r_nah_back', T0 + 170_000, 0.5)!;
  assert.equal(participantReturnAt(r, r.participants[0]), T0 + 180_000);
  assert.equal(rallyMarches([r], T0 + 171_000)[0].endsAt, T0 + 180_000);
  // Der Heimweg hat noch nicht begonnen
  assert.equal(boostRallyMarch(done, 'nah', 'rj_r_nah_back', T0 + 149_000, 0.5), null);
  assert.equal(boostRallyMarch(done, 'fremd', 'rj_r_nah_back', T0 + 170_000, 0.5), null);
  assert.equal(boostRallyMarch(done, 'nah', 'rj_r_nah_out', T0 + 170_000, 0.5), null);
  assert.equal(boostRallyMarch(done, 'nah', 'rj_r_nah_back', T0 + 190_000, 0.5), null);
});

const T1 = Date.UTC(2027, 0, 10, 12, 0, 0);
function ledger(inventory: Record<string, number>) {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 0, wood: 0, stone: 0, fur: 0 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings: { bonfire: { level: 5, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 0, inventory, vipPoints: 0,
    troopTiers: { slinger: { 1: 100 }, clubman: {}, dinorider: {} }, heroes: {}, stamina: 100, staminaRegenAt: T1, marketClaimAt: 0,
  }, [], 'u', T1, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

test('Befehl: verbraucht genau ein Item, sonst nichts; Dino und Sammelstelle ziehen mit', () => {
  const dinos = sanitizeDinoWorld(undefined, T1);
  const nodes = sanitizeNodeWorld(undefined);
  const run = (l: any, c: any, ctx: any = {}, now = T1) => executeEconomyCommand(l, 'u', c, ctx, now, dinos, nodes) as any;
  let l = ledger({ march_boost_50: 2 });
  l = run(l, { type: 'hunt_start', expeditionId: 'h1', targetId: 'dino_1', huntTroops: { slinger: 50 }, itemIds: [], travelSec: 100 }).ledger;
  l = run(l, { type: 'gather_start', expeditionId: 'g1', targetId: 'wood_south', huntTroops: { slinger: 20 }, itemIds: [], travelSec: 100 }).ledger;
  let r = run(l, { type: 'march_boost', itemId: 'march_boost_50', expeditionId: 'h1' });
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.world.hunts[0].arriveAt, T1 + 50_000);
  assert.equal(dinos.dino_1.engagedBy!.arriveAt, T1 + 50_000);
  assert.equal(r.ledger.inventory.march_boost_50, 1);
  r = run(r.ledger, { type: 'march_boost', itemId: 'march_boost_50', expeditionId: 'g1' });
  assert.equal(nodes.wood_south.pending![0].arriveAt, T1 + 50_000);
  assert.equal(r.ledger.inventory.march_boost_50, 0);
  assert.equal(run(r.ledger, { type: 'march_boost', itemId: 'march_boost_50', expeditionId: 'h1' }).response.code, 'no_item');

  // Zurückgerufen nach 20 s: Das Item verkürzt den Heimweg, der freie Dino bleibt außen vor
  l = run(ledger({ march_boost_50: 1 }), { type: 'hunt_start', expeditionId: 'h2', targetId: 'dino_2', huntTroops: { slinger: 50 }, itemIds: [], travelSec: 100 }).ledger;
  l = run(l, { type: 'hunt_recall', expeditionId: 'h2' }, {}, T1 + 20_000).ledger;
  r = run(l, { type: 'march_boost', itemId: 'march_boost_50', expeditionId: 'h2' }, {}, T1 + 20_000);
  assert.deepEqual([r.response.ok, r.ledger.world.hunts[0].returnAt, dinos.dino_2.engagedBy], [true, T1 + 30_000, undefined]);

  const cave = { ok: true as const, caveId: 'cave_west', fight: T1 - 1, easy: true };
  let c = ledger({ march_boost_50: 2 });
  c = run(c, { type: 'delve_start', expeditionId: 'd1', depth: 1, huntTroops: { slinger: 50 }, itemIds: [], travelSec: 100 }, { cave }).ledger;
  r = run(c, { type: 'march_boost', itemId: 'march_boost_50', expeditionId: 'd1' });
  assert.deepEqual([r.response.ok, r.ledger.world.delves[0].arriveAt, r.ledger.inventory.march_boost_50], [true, T1 + 50_000, 1]);
  r = run(r.ledger, { type: 'march_boost', itemId: 'march_boost_50', expeditionId: 'd1' }, {}, T1 + 60_000);
  assert.deepEqual([r.response.code, r.ledger.inventory.march_boost_50], ['no_march', 1], 'in der Kammer: nichts verbraucht');

  const rich = ledger({ march_boost_25: 1, bones: 1 });
  assert.equal(run(rich, { type: 'march_boost', itemId: 'bones', expeditionId: 'h1' }).response.code, 'invalid_item');
  const miss = run(rich, { type: 'march_boost', itemId: 'march_boost_25', expeditionId: 'gibtsnicht' });
  assert.equal(miss.response.code, 'no_march');
  assert.equal(miss.ledger.inventory.march_boost_25, 1);
  const join = run(rich, { type: 'march_boost', itemId: 'march_boost_25', expeditionId: 'rj_x' }, { boostJoin: (id: string, pct: number) => id === 'rj_x' && pct === 0.25 });
  assert.equal(join.response.ok, true);
  assert.equal(join.ledger.inventory.march_boost_25, 0);
});
