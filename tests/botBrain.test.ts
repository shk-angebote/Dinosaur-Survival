import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_RULES, calcBuildingCost } from '../src/shared/buildingRules.ts';
import { evaluateBuildingRequirements } from '../src/shared/buildingRequirements.ts';
import { getTroopTrainingCost } from '../src/shared/troopRules.ts';
import {
  BOT_NAMES, BOT_PREFIX, PERSONALITIES, PERSONALITY_ORDER, botTribeName, chooseBuild, chooseDonation, chooseTraining, planWorkers,
  type BotView,
} from '../tools/bots/brain.ts';

const view = (over: Partial<BotView> = {}): BotView => ({
  levels: {}, resources: { meat: 100, wood: 160, stone: 50, fur: 35 }, pop: { total: 5 }, buildingNow: [], freeSlot: true, ...over,
});

test('Bot baut zuerst das Signalfeuer, wenn nichts steht', () => {
  for (const id of PERSONALITY_ORDER) assert.equal(chooseBuild(view(), PERSONALITIES[id]), 'bonfire');
});

test('Bot baut nichts ohne freie Bauschleife oder ohne genug Rohstoffe', () => {
  assert.equal(chooseBuild(view({ freeSlot: false }), PERSONALITIES.peaceful), null);
  assert.equal(chooseBuild(view({ resources: { meat: 0, wood: 0, stone: 0, fur: 0 }, levels: { bonfire: 3, hut: 3 } }), PERSONALITIES.peaceful), null);
});

test('Bot wählt nur Gebäude, deren Voraussetzungen erfüllt sind und die er bezahlen kann', () => {
  // Jede Kombination aus Stufen und Persönlichkeiten: die Wahl ist immer baubar und bezahlbar
  const rich = { meat: 1e6, wood: 1e6, stone: 1e6, fur: 1e6 };
  for (const pid of PERSONALITY_ORDER) {
    for (let bf = 0; bf <= 8; bf++) {
      const levels: Record<string, number> = { bonfire: bf, hut: Math.max(0, bf - 1), lumber: bf, hunter: bf, quarry: bf };
      const pick = chooseBuild(view({ levels, resources: rich }), PERSONALITIES[pid]);
      if (!pick) continue;
      const req = evaluateBuildingRequirements(levels, pick);
      assert.ok(req.allMet && !req.isMax, `${pid} bei Feuer ${bf}: ${pick}`);
      assert.ok(Object.values(calcBuildingCost(pick, req.targetLevel)).every((v) => (v ?? 0) <= 1e6));
    }
  }
});

test('Bot baut keine Kaserne, bevor das Signalfeuer hoch genug ist', () => {
  const rich = { meat: 1e6, wood: 1e6, stone: 1e6, fur: 1e6 };
  const pick = chooseBuild(view({ levels: { bonfire: 1, hut: 1, lumber: 1, hunter: 1, quarry: 1 }, resources: rich }), PERSONALITIES.raider);
  assert.ok(!['slinger', 'clubman', 'dinorider'].includes(pick ?? ''));
});

test('Bot baut zuerst, was das Signalfeuer blockiert (Hütte)', () => {
  const rich = { meat: 1e6, wood: 1e6, stone: 1e6, fur: 1e6 };
  const pick = chooseBuild(view({ levels: { bonfire: 1, hut: 0, lumber: 1, hunter: 1, quarry: 1 }, resources: rich }), PERSONALITIES.gatherer);
  assert.equal(pick, 'hut');
});

test('Arbeiter: nie mehr als Bewohner, nie über der Grenze der Stufe, Wächter am Signalfeuer', () => {
  for (const pid of PERSONALITY_ORDER) {
    for (const pop of [0, 1, 2, 5, 12, 40]) {
      const levels = { bonfire: 2, lumber: 3, quarry: 1, hunter: 2 };
      const w = planWorkers(view({ levels, pop: { total: pop } }), PERSONALITIES[pid]);
      const sum = Object.values(w).reduce((a, b) => a + b, 0);
      assert.ok(sum <= pop, `${pid} ${pop}: ${sum}`);
      for (const [id, n] of Object.entries(w)) assert.ok(n <= (BUILDING_RULES[id]?.maxWorkers?.((levels as any)[id] ?? 0) ?? 0), `${id} ${n}`);
      if (pop >= 1) assert.equal(w.bonfire, 1);
    }
  }
});

test('Arbeiter: ohne Gebäude gibt es keine Zuteilung, knapper Rohstoff bekommt mehr Arbeiter', () => {
  assert.deepEqual(planWorkers(view({ levels: {} }), PERSONALITIES.peaceful), {});
  const levels = { bonfire: 1, lumber: 4, quarry: 4, hunter: 4 };
  const lowWood = planWorkers(view({ levels, pop: { total: 7 }, resources: { meat: 2000, wood: 0, stone: 2000, fur: 2000 } }), PERSONALITIES.peaceful);
  assert.ok((lowWood.lumber ?? 0) >= (lowWood.quarry ?? 0));
  assert.ok((lowWood.lumber ?? 0) >= 2);
});

test('Truppen: ohne Kaserne nichts, mit Kaserne eine bezahlbare Menge, Friedliche sparen mehr', () => {
  assert.equal(chooseTraining(view(), PERSONALITIES.raider), null);
  const levels = { bonfire: 6, slinger: 3, clubman: 3 };
  const res = { meat: 5000, wood: 5000, stone: 5000, fur: 5000 };
  const t = chooseTraining(view({ levels, resources: res }), PERSONALITIES.raider);
  assert.ok(t && t.count >= 1);
  const cost = getTroopTrainingCost(t!.troopType, t!.count, (levels as Record<string, number>)[t!.troopType] ?? 0, []);
  for (const [k, v] of Object.entries(cost)) assert.ok((v as number) <= (res as any)[k]);
  const peaceful = chooseTraining(view({ levels, resources: res }), PERSONALITIES.peaceful);
  assert.ok(peaceful && peaceful.count <= t!.count);
});

test('Truppen: ohne Rohstoff-Überschuss wird nichts ausgebildet', () => {
  assert.equal(chooseTraining(view({ levels: { slinger: 3 }, resources: { meat: 10, wood: 10, stone: 10, fur: 10 } }), PERSONALITIES.raider), null);
});

test('Spende: nur bei echtem Überschuss, nie mehr als der Überschuss', () => {
  assert.equal(chooseDonation({ meat: 100, wood: 100, stone: 100, fur: 100 }, PERSONALITIES.peaceful), null);
  const d = chooseDonation({ meat: 400, wood: 2450, stone: 250, fur: 150 }, PERSONALITIES.gatherer)!;
  assert.equal(d.resource, 'wood');
  assert.ok(d.amount >= 50 && d.amount <= 2000);
});

test('Namen: immer als Bot erkennbar und nicht länger als 28 Zeichen', () => {
  for (let i = 0; i < 80; i++) {
    const n = botTribeName(i);
    assert.ok(n.startsWith(BOT_PREFIX) && n.length <= 28, n);
  }
  assert.equal(new Set(Array.from({ length: 40 }, (_, i) => botTribeName(i))).size, 40);
  assert.ok(BOT_NAMES.length >= 16);
});

test('Bot kommt nicht ins Stocken: fehlt ein Rohstoff, baut er zuerst das Gebäude dafür', () => {
  // Signalfeuer 1 will Stufe 2 (teuer), aber es fehlt Holz: stattdessen Holzfäller, der Holz erzeugt
  const levels = { bonfire: 1, hut: 1, hunter: 1 };
  const res = { meat: 500, wood: 30, stone: 5000, fur: 5000 };
  const pick = chooseBuild(view({ levels, resources: res }), PERSONALITIES.peaceful);
  assert.ok(pick === null || ['lumber', 'quarry', 'hunter'].includes(pick));
  const poor = chooseBuild(view({ levels: { bonfire: 1, hut: 1, hunter: 1 }, resources: { meat: 5000, wood: 85, stone: 5000, fur: 5000 } }), PERSONALITIES.peaceful);
  assert.ok(poor === null || evaluateBuildingRequirements({ bonfire: 1, hut: 1, hunter: 1 }, poor).allMet);
});
