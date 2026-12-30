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

// ---- Jagd und Sammeln
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { MARCH_BASE } from '../src/shared/marchSize.ts';
import { canStartMarch, chooseGatherTarget, chooseHuntTarget, splitSquads, totalSoldiers, type MapDino, type MapNode } from '../tools/bots/brain.ts';

const V = { xPct: 50, yPct: 50 };
const weakest = [...DINO_SPECIES].sort((a, b) => getDinoCombatPower(a, a.levelRange[0]) - getDinoCombatPower(b, b.levelRange[0]))[0];
const strongest = [...DINO_SPECIES].sort((a, b) => getDinoCombatPower(b, b.levelRange[1]) - getDinoCombatPower(a, a.levelRange[1]))[0];

test('Jagd: ohne Soldaten kein Ziel, zu starke Dinos werden gemieden, der nächste schwache wird gewählt', () => {
  const dinos: MapDino[] = [
    { id: 'far', speciesId: weakest.id, level: weakest.levelRange[0], xPct: 90, yPct: 90, busy: false },
    { id: 'near', speciesId: weakest.id, level: weakest.levelRange[0], xPct: 55, yPct: 52, busy: false },
    { id: 'busy', speciesId: weakest.id, level: weakest.levelRange[0], xPct: 51, yPct: 50, busy: true },
    { id: 'boss', speciesId: strongest.id, level: strongest.levelRange[1], xPct: 50, yPct: 51, busy: false },
  ];
  const army = { slinger: 2000, clubman: 500, dinorider: 0 }; // Dinos sind sehr stark: ohne Helden braucht es riesige Heere
  assert.equal(chooseHuntTarget(dinos, V, { slinger: 0, clubman: 0, dinorider: 0 }, PERSONALITIES.raider), null);
  assert.equal(chooseHuntTarget(dinos, V, army, PERSONALITIES.raider)?.id, 'near');
  assert.equal(chooseHuntTarget([dinos[3]], V, { slinger: 1, clubman: 0, dinorider: 0 }, PERSONALITIES.raider), null);
});

test('Sammeln: knappster Rohstoff und nahe Stelle gewinnen, leere und belegte Stellen nicht', () => {
  const nodes: MapNode[] = [
    { id: 'w', resource: 'wood', remaining: 50, xPct: 52, yPct: 50 },
    { id: 's', resource: 'stone', remaining: 50, xPct: 52, yPct: 50 },
    { id: 'empty', resource: 'stone', remaining: 0, xPct: 50, yPct: 50 },
    { id: 'taken', resource: 'stone', remaining: 50, xPct: 50, yPct: 50 },
  ];
  const res = { meat: 900, wood: 900, stone: 0, fur: 900 };
  assert.equal(chooseGatherTarget(nodes, V, res, new Set(['taken']), PERSONALITIES.gatherer)?.id, 's');
  assert.equal(chooseGatherTarget(nodes.slice(2, 4), V, res, new Set(['taken']), PERSONALITIES.gatherer), null);
});

test('Trupps teilen: nie mehr als frei, nie über der Marschgröße, jeder Auftrag mindestens 1 Soldat', () => {
  for (const pid of PERSONALITY_ORDER) {
    for (const n of [1, 2, 3, 10, 50, 700]) {
      const free = { slinger: n, clubman: Math.floor(n / 2), dinorider: 0 };
      const total = totalSoldiers(free);
      const both = splitSquads(free, PERSONALITIES[pid], true, true);
      assert.ok(totalSoldiers(both.hunt) + totalSoldiers(both.gather) <= total);
      assert.ok(totalSoldiers(both.hunt) <= MARCH_BASE && totalSoldiers(both.gather) <= MARCH_BASE);
      if (total >= 2 && total <= 2 * MARCH_BASE) { assert.ok(totalSoldiers(both.hunt) >= 1 && totalSoldiers(both.gather) >= 1, `${pid} ${n}`); }
      const onlyG = splitSquads(free, PERSONALITIES[pid], false, true);
      assert.equal(totalSoldiers(onlyG.hunt), 0);
      assert.ok(totalSoldiers(onlyG.gather) >= Math.min(total, MARCH_BASE) - 0);
    }
  }
});

test('Märsche: Obergrenze und Ausdauer werden beachtet', () => {
  assert.equal(canStartMarch(6, 100, false), false);
  assert.equal(canStartMarch(0, 10, true), false);
  assert.equal(canStartMarch(0, 10, false), true);
  assert.equal(canStartMarch(2, 25, true), true);
});

// ---- PvP
import { choosePvpTarget, isBotName, pvpSquad, PVP_MIN_SOLDIERS, type MapSettlement } from '../tools/bots/brain.ts';

const me = { uid: 'me', bonfire: 6, personality: 'raider' as const, soldiers: 100 };
const S = (uid: string, name: string, bf: number, shield = 0): MapSettlement => ({ uid, tribeName: name, bonfireLevel: bf, shieldUntil: shield });
const NOW = 1_000_000;
const KNOWN = new Set(['a', 'b', 'c', 'd', 'me', 'b1']);

test('PvP: Bots greifen nie echte Spieler an', () => {
  const list = [S('real', 'Echter Spieler', 8), S('real2', 'Bot ohne Klammer', 8), S('b1', '[Bot] Fuchs', 7)];
  assert.equal(choosePvpTarget(me, list, new Map(), NOW, KNOWN)?.uid, 'b1');
  assert.equal(choosePvpTarget(me, list.slice(0, 2), new Map(), NOW, KNOWN), null);
  assert.ok(isBotName('[Bot] X') && !isBotName('Bot X') && !isBotName('x [Bot] '));
});

test('PvP: nur Angreifer-Bots ab Signalfeuer 6 und genug Soldaten; geschützte, schwache und zuletzt angegriffene Ziele nicht', () => {
  const list = [S('a', '[Bot] A', 9), S('b', '[Bot] B', 7, NOW + 1), S('c', '[Bot] C', 5), S('d', '[Bot] D', 8), S('me', '[Bot] Ich', 6)];
  assert.equal(choosePvpTarget({ ...me, personality: 'peaceful' }, list, new Map(), NOW, KNOWN), null);
  assert.equal(choosePvpTarget({ ...me, personality: 'gatherer' }, list, new Map(), NOW, KNOWN), null);
  assert.equal(choosePvpTarget({ ...me, bonfire: 5 }, list, new Map(), NOW, KNOWN), null);
  assert.equal(choosePvpTarget({ ...me, soldiers: PVP_MIN_SOLDIERS - 1 }, list, new Map(), NOW, KNOWN), null);
  assert.equal(choosePvpTarget(me, list, new Map(), NOW, KNOWN)?.uid, 'd'); // B geschützt, C zu klein, Ich selbst, D schwächer als A
  assert.equal(choosePvpTarget(me, list, new Map([['d', NOW + 5]]), NOW, KNOWN)?.uid, 'a');
});

test('PvP-Trupp: nur ein Teil der Soldaten, nie über der Marschgröße', () => {
  const s = pvpSquad({ slinger: 100, clubman: 50, dinorider: 0 });
  assert.deepEqual(s, { slinger: 60, clubman: 30, dinorider: 0 });
  const big = pvpSquad({ slinger: 5000, clubman: 5000, dinorider: 5000 });
  assert.ok(totalSoldiers(big) <= MARCH_BASE);
});

test('PvP: ein Dorf mit Bot-Namen, das nicht zu den eigenen Konten gehört, wird nie angegriffen', () => {
  const list = [S('fremd', '[Bot] Falle', 8)];
  assert.equal(choosePvpTarget(me, list, new Map(), NOW, new Set(['andere'])), null);
  assert.equal(choosePvpTarget(me, list, new Map(), NOW, new Set(['fremd']))?.uid, 'fremd');
});

// ---- Ausbau: alle Gebäude, kein Stillstand
import { MAX_BEHIND } from '../tools/bots/brain.ts';
import { BUILDING_UNLOCK_BONFIRE_LEVEL } from '../src/shared/buildingRequirements.ts';
import { maxLevelOf } from '../src/shared/buildingRules.ts';

test('Ausbau: Jede Bot-Art kennt alle Gebäude (sonst bleibt sie stecken, wie bei der Werkstatt vor Signalfeuer 5)', () => {
  for (const id of PERSONALITY_ORDER) assert.deepEqual(Object.keys(PERSONALITIES[id].buildWeights).sort(), Object.keys(BUILDING_RULES).sort(), id);
});

test('Ausbau: Mit genug Rohstoffen baut jeder Bot jedes Gebäude bis zur letzten Stufe, keines bleibt weit zurück', () => {
  const rich = { meat: 1e12, wood: 1e12, stone: 1e12, fur: 1e12 };
  for (const pid of PERSONALITY_ORDER) {
    const levels: Record<string, number> = {};
    for (;;) {
      const pick = chooseBuild(view({ levels, resources: rich }), PERSONALITIES[pid]);
      if (!pick) break;
      if (pick === 'bonfire') {
        for (const id of Object.keys(BUILDING_RULES)) {
          if (id === 'stable' || (levels.bonfire ?? 0) < BUILDING_UNLOCK_BONFIRE_LEVEL[id]) continue;
          assert.ok((levels.bonfire ?? 0) - (levels[id] ?? 0) <= MAX_BEHIND, `${pid}: ${id} ${levels[id] ?? 0} bei Feuer ${levels.bonfire}`);
        }
      }
      levels[pick] = (levels[pick] ?? 0) + 1;
    }
    for (const id of Object.keys(BUILDING_RULES)) assert.equal(levels[id], maxLevelOf(id), `${pid}: ${id}`);
  }
});

test('Ausbau: Der Stand der Bots vom 30.12.2026 (Signalfeuer 4, keine Werkstatt) geht weiter', () => {
  const levels = { bonfire: 4, lumber: 4, quarry: 4, hunter: 4, hut: 4, infirmary: 4, warehouse: 4, hero_cave: 4, marketplace: 4, barricade: 4, dinorider: 4, graveyard: 4, scout: 4 };
  for (const pid of PERSONALITY_ORDER) assert.equal(chooseBuild(view({ levels, resources: { meat: 1e6, wood: 1e6, stone: 1e6, fur: 6e5 } }), PERSONALITIES[pid]), 'workshop');
});
