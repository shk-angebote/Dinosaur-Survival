import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESEARCH_RULES } from '../src/shared/researchRules.ts';
import { researchTreeOf } from '../src/shared/researchTree.ts';
import { ASH_ITEM, ASH_EXPEDITION_DAILY_CAP, expeditionAsh, grantExpeditionAsh } from '../src/shared/volcanicAsh.ts';
import { calcExplorationIdle } from '../src/shared/explorationConfig.ts';
import { EXPEDITION_RULES, rollExpeditionOutcome } from '../src/shared/expeditionRules.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const HOUR = 3_600_000;
const UID = 'guest_ash1';

test('Kosten: Stufe 1 frei, dann 5/15/40/80, große 300, zusammen 5.440', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => RESEARCH_RULES[`eco_wood_${n}`].ash ?? 0), [0, 5, 15, 40, 80]);
  assert.equal(RESEARCH_RULES.war_alpha.ash, 300);
  assert.equal(RESEARCH_RULES.axes.ash ?? 0, 0);
  const total = Object.keys(RESEARCH_RULES).filter((id) => researchTreeOf(id)).reduce((sum, id) => sum + (RESEARCH_RULES[id].ash ?? 0), 0);
  assert.equal(total, 5440);
});

test('Expeditionen: Mengen je Ziel', () => {
  assert.equal(expeditionAsh('amber_river', () => 0), 0);
  assert.equal(expeditionAsh('raptor_nest', () => 0.1), 1);
  assert.equal(expeditionAsh('raptor_nest', () => 0.2), 0);
  assert.equal(expeditionAsh('mammoth_grave', () => 0.4), 1);
  assert.equal(expeditionAsh('mammoth_grave', () => 0.6), 0);
  assert.equal(expeditionAsh('obsidian_crater', () => 0.99), 2);
  assert.equal(rollExpeditionOutcome(EXPEDITION_RULES.obsidian_crater, false, () => 0.5).items[ASH_ITEM], 2);
  assert.equal(ASH_ITEM in rollExpeditionOutcome(EXPEDITION_RULES.amber_river, false, () => 0).items, false);
});

test('Expeditionen: höchstens 15 Asche pro Tag, am nächsten Tag wieder', () => {
  const a = grantExpeditionAsh(undefined, 14, T0);
  assert.equal(a.granted, 14);
  const b = grantExpeditionAsh(a.daily, 2, T0 + HOUR);
  assert.equal(b.granted, ASH_EXPEDITION_DAILY_CAP - 14);
  assert.equal(grantExpeditionAsh(b.daily, 2, T0 + HOUR).granted, 0);
  assert.equal(grantExpeditionAsh(b.daily, 2, T0 + 24 * HOUR).granted, 2);
});

test('Auto-Idle: 0,3 bis 1 Asche je Stunde, höchstens 12 Stunden, Bruchteile bleiben erhalten', () => {
  assert.equal(calcExplorationIdle(0, T0, T0 + 12 * HOUR).items[ASH_ITEM], 0);
  assert.equal(calcExplorationIdle(120, T0, T0 + 12 * HOUR).items[ASH_ITEM], 12);
  assert.equal(calcExplorationIdle(120, T0, T0 + 48 * HOUR).items[ASH_ITEM], 12);
  const one = calcExplorationIdle(1, T0, T0 + 2 * HOUR);
  assert.equal(one.items[ASH_ITEM], 0);
  assert.ok(one.ashCarry > 0.6);
  assert.equal(calcExplorationIdle(1, T0, T0 + 2 * HOUR, one.ashCarry).items[ASH_ITEM], 1);
});

function ledger(inventory: Record<string, number>, over: Record<string, unknown> = {}) {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 1e5, wood: 1e5, stone: 1e5, fur: 1e5 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 20, workers: 0 }, workshop: { level: 20, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 10, inventory, vipPoints: 0,
    completedTechs: ['axes', 'eco_wood_1'], research: { completed: ['axes', 'eco_wood_1'], active: null },
    exploration: { season: 2, highestCleared: 1, idleSince: T0, battles: 1, wins: 1 }, ...over,
  }, [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: any, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;

test('Forschung ohne genug Asche wird abgelehnt, mit Asche abgebucht', () => {
  const poor = cmd(ledger({ [ASH_ITEM]: 4 }), { type: 'research_start', techId: 'eco_wood_2' });
  assert.equal(poor.response.code, 'ash');
  const rich = cmd(ledger({ [ASH_ITEM]: 7 }), { type: 'research_start', techId: 'eco_wood_2' });
  assert.equal(rich.response.ok, true);
  assert.equal(rich.ledger.inventory[ASH_ITEM], 2);
});

test('Server: Idle-Bruchteil und Tageszähler überstehen Speichern und Laden', () => {
  const claimed = cmd(ledger({}), { type: 'exploration_claim_idle' }, T0 + 2 * HOUR).ledger;
  assert.ok(claimed.exploration.ashCarry > 0.6);
  claimed.ashDaily = { day: 1, count: 3 };
  const loaded = sanitizeLedger(JSON.parse(JSON.stringify(claimed)))!;
  assert.ok(loaded.exploration!.ashCarry! > 0.6);
  assert.deepEqual(loaded.ashDaily, { day: 1, count: 3 });
});

test('Das Tageslimit gilt auch, wenn der Browser zwischendurch abgleicht', () => {
  const browser = (l: any) => ({
    resources: { ...l.resources }, ember: 80, morale: 100, pop: { ...l.pop }, buildings: l.buildings, economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: l.sapphires, inventory: { ...l.inventory }, vipPoints: 0, completedTechs: ['axes', 'eco_wood_1'], activeExpeditions: [],
  });
  let l = ledger({ [ASH_ITEM]: 0 });
  /** Eine fertige Expedition in den Obsidian-Krater (2 Asche) abholen, danach gleicht der Browser ab. */
  const trip = (i: number, now: number) => {
    const none = { meat: 0, wood: 0, stone: 0, fur: 0 };
    l.expeditions = { active: [{ id: `exp_${i}`, targetId: 'obsidian_crater', scouts: 0, startedAt: now - 1000, endsAt: now - 1, completed: true, loot: none, injured: 0, items: { [ASH_ITEM]: 2 } }] };
    const r = cmd(l, { type: 'expedition_collect', expeditionId: `exp_${i}` }, now);
    assert.equal(r.response.ok, true, JSON.stringify(r.response));
    const synced: any = reconcileEconomy(r.ledger, browser(r.ledger), [], UID, now + 500, { authoritative: true, claimsClosed: true });
    assert.ok(synced.ok);
    l = synced.ledger;
  };
  for (let i = 0; i < 12; i++) trip(i, T0 + i * 10_000);
  assert.equal(l.inventory[ASH_ITEM], ASH_EXPEDITION_DAILY_CAP);
  trip(12, T0 + 24 * HOUR);
  assert.equal(l.inventory[ASH_ITEM], ASH_EXPEDITION_DAILY_CAP + 2, 'am nächsten Tag geht es weiter');
});
