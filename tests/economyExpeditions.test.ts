import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand, advanceLedger } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { sanitizeExpeditionState, completeExpeditions } from '../src/server/economyExpeditions.ts';
import { EXPEDITION_RULES, calcExpeditionDuration, calcExpeditionRisk, getMaxExpeditions, rollExpeditionOutcome } from '../src/shared/expeditionRules.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_exp1';

function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80,
    morale: 100,
    pop: { total: 20, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 }, scout: { level: 3, workers: 2 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10,
    inventory: { bones: 1 },
    vipPoints: 0,
    activeExpeditions: [],
    ...over,
  };
}
function first(over: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, ctx: any = {}, now = T0 + 1000) => executeEconomyCommand(l, UID, c, ctx, now) as any;

test('Regeln: Dauer, Risiko, Plätze', () => {
  const d = EXPEDITION_RULES.amber_river;
  assert.equal(calcExpeditionDuration(d, { trackers: 0, heroMarch: 0, volcanoSpeed: 0, vipMarchPct: 0, hasNets: false }), 90);
  assert.equal(calcExpeditionDuration(d, { trackers: 2, heroMarch: 0, volcanoSpeed: 0, vipMarchPct: 0, hasNets: false }), Math.round(90 / 1.12));
  assert.equal(calcExpeditionDuration(d, { trackers: 0, heroMarch: 0, volcanoSpeed: 0, vipMarchPct: 0, hasNets: true }), 72);
  assert.ok(Math.abs(calcExpeditionRisk(d, true) - 0.18) < 1e-9);
  assert.equal(calcExpeditionRisk({ ...d, baseRisk: 0.01 }, false), 0.09);
  assert.deepEqual([0, 1, 2, 3, 5, 6].map(getMaxExpeditions), [0, 1, 1, 2, 2, 3]);
});

test('Regeln: Beute liegt in der Spanne, Zusatzbeute nach Stufe', () => {
  const lo = rollExpeditionOutcome(EXPEDITION_RULES.mammoth_grave, false, () => 0);
  const hi = rollExpeditionOutcome(EXPEDITION_RULES.mammoth_grave, false, () => 0.999);
  assert.equal(lo.loot.meat, 140);
  assert.equal(hi.loot.meat, 210);
  assert.deepEqual(lo.items, { bones: 3, gearChest: 2, pvePaint: 5, pvpPaint: 3, goldenBones: 1, volcanicAsh: 1 });
  assert.equal(lo.heroXp, 240);
  assert.equal(lo.injured, 2, 'Risiko 120 %: einer sicher, ein zweiter bei Wurf 0');
  assert.equal(hi.injured, 1, 'einer ist sicher verletzt');
  assert.equal(rollExpeditionOutcome(EXPEDITION_RULES.amber_river, false, () => 0.05).injured, 1);
  assert.deepEqual(rollExpeditionOutcome(EXPEDITION_RULES.amber_river, false, () => 0.5).items, { bones: 1, gearChest: 1, pvePaint: 3 });
});

test('Start: Server rechnet Dauer, Späher und Plätze selbst', () => {
  const l = first();
  const r = cmd(l, { type: 'expedition_start', targetId: 'amber_river' });
  assert.equal(r.response.ok, true);
  const job = r.ledger.expeditions.active[0];
  assert.equal(job.targetId, 'amber_river');
  assert.equal(job.endsAt - job.startedAt, Math.round(90 / 1.12) * 1000, '2 Späher-Arbeiter beschleunigen');
  assert.equal(job.completed, false);
  assert.equal(r.response.expeditions.length, 1);
});

test('Start: Ablehnungen (Ziel, Stufe, Plätze, Späher)', () => {
  const l = first();
  assert.equal(cmd(l, { type: 'expedition_start', targetId: 'gibt_es_nicht' }).response.code, 'invalid_target');
  assert.equal(cmd(l, { type: 'expedition_start', targetId: 'obsidian_crater' }).response.code, 'requirements');
  const a = cmd(l, { type: 'expedition_start', targetId: 'amber_river' });
  const b = cmd(a.ledger, { type: 'expedition_start', targetId: 'raptor_nest' });
  assert.equal(b.response.ok, true);
  assert.equal(cmd(b.ledger, { type: 'expedition_start', targetId: 'amber_river' }).response.code, 'busy', 'Stufe 3 = 2 Plätze');
  const few = first({ pop: { total: 3, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings: { bonfire: { level: 5, workers: 0 }, scout: { level: 3, workers: 2 } } });
  assert.equal(cmd(few, { type: 'expedition_start', targetId: 'mammoth_grave' }).response.code, 'no_scouts');
});

test('Boni aus dem Browser werden begrenzt', () => {
  const l = first();
  const r = cmd(l, { type: 'expedition_start', targetId: 'amber_river' }, { heroMarchPct: 50, volcanoMarchPct: 50 });
  const sec = (r.ledger.expeditions.active[0].endsAt - r.ledger.expeditions.active[0].startedAt) / 1000;
  assert.equal(sec, Math.round(90 / (1 + 0.12 + 0.5 + 0.5)));
});

test('Abschluss: Beute wird bei Serverzeit gewürfelt, Einsammeln schreibt sie gut, einmalig', () => {
  const l = first();
  const s = cmd(l, { type: 'expedition_start', targetId: 'amber_river' });
  const id = s.ledger.expeditions.active[0].id;
  assert.equal(cmd(s.ledger, { type: 'expedition_collect', expeditionId: id }, {}, T0 + 5000).response.code, 'not_ready');
  const later = T0 + 200_000;
  const done = advanceLedger(s.ledger, UID, later).ledger;
  assert.equal(done.expeditions!.active[0].completed, true);
  const before = done.resources.wood;
  const c = cmd(s.ledger, { type: 'expedition_collect', expeditionId: id }, {}, later);
  assert.equal(c.response.ok, true);
  const got = c.response.expeditionCollected;
  assert.ok(got.loot.wood >= 45 && got.loot.wood <= 75);
  assert.ok(Math.abs(c.ledger.resources.wood - before - got.loot.wood) < 0.01, 'Beute gutgeschrieben');
  assert.equal(c.ledger.inventory.bones, 2);
  assert.equal(c.ledger.inventory.heroXp, 80);
  assert.equal(c.ledger.expeditions.active.length, 0);
  assert.equal(cmd(c.ledger, { type: 'expedition_collect', expeditionId: id }, {}, later).response.code, 'no_expedition');
  void before;
});

test('Übernahme: laufende Expedition aus altem Spielstand wird einmalig übernommen, Beute begrenzt', () => {
  const rep = [
    { id: 'old1', targetId: 'amber_river', scouts: 1, startedAt: T0 - 1000, endsAt: T0 + 50_000, completed: false, loot: null, injured: 0 },
    { id: 'old2', targetId: 'amber_river', scouts: 1, startedAt: T0 - 9000, endsAt: T0 - 1000, completed: true, loot: { meat: 99999, wood: 50, stone: 30, fur: 10 }, injured: 3 },
    { id: 'kaputt', targetId: 'xx', startedAt: 1, endsAt: 2 },
  ];
  const l = first({ activeExpeditions: rep });
  assert.equal(l.expeditions!.active.length, 2);
  assert.equal(l.expeditions!.active[1].loot!.meat, 30, 'auf Maximum der Spanne gekürzt');
  assert.equal(l.expeditions!.active[1].injured, 3);
  assert.deepEqual(l.expeditions!.active[1].items, { bones: 1, gearChest: 1, pvePaint: 3 });
  // Danach kann der Browser nichts mehr setzen
  const r: any = reconcileEconomy(l, blob({ activeExpeditions: [], resources: l.resources }), [], UID, T0 + 10_000, { authoritative: true });
  assert.equal(r.ledger.expeditions.active.length, 2);
  assert.equal(r.response.expeditions.length, 2);
});

test('Speichern/Laden übersteht und bereinigt', () => {
  const l = first();
  const s = cmd(l, { type: 'expedition_start', targetId: 'raptor_nest' });
  const back = sanitizeLedger(JSON.parse(JSON.stringify(s.ledger)));
  assert.equal(back!.expeditions!.active[0].targetId, 'raptor_nest');
  assert.equal(sanitizeExpeditionState({ active: [{ id: 'a', targetId: 'amber_river', startedAt: 1, endsAt: 2 }, { id: 'a', targetId: 'amber_river', startedAt: 1, endsAt: 2 }] }).active.length, 1, 'doppelte Kennung');
});

test('Netze (Forschung) senken Risiko beim Abschluss', () => {
  const st = sanitizeExpeditionState({ active: [{ id: 'a', targetId: 'obsidian_crater', startedAt: 1, endsAt: 2 }] });
  completeExpeditions(st, 5, true, () => 0.8); // Risiko 0.52*0.5*3=0.78 -> 0.8 verletzt nicht
  assert.equal(st.active[0].injured, 0);
  const st2 = sanitizeExpeditionState({ active: [{ id: 'a', targetId: 'obsidian_crater', startedAt: 1, endsAt: 2 }] });
  completeExpeditions(st2, 5, false, () => 0.8);
  assert.equal(st2.active[0].injured, 1);
});

test('Verletzte Späher: der Server bucht sie und sie erholen sich erst nach 10 Minuten', () => {
  const a = cmd(first(), { type: 'expedition_start', targetId: 'amber_river' });
  const l = a.ledger;
  Object.assign(l.expeditions!.active[0], { completed: true, injured: 1, loot: {}, items: {} });
  const at = T0 + 200_000;
  const r = cmd(l, { type: 'expedition_collect', expeditionId: l.expeditions!.active[0].id }, {}, at);
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.pop.injured, 1);
  assert.equal(r.ledger.pop.injuryHealsAt, at + 10 * 60_000);
});

test('Verletzte Späher: bereits Genesene zählen bei neuen Verletzten nicht mit', () => {
  const a = cmd(first(), { type: 'expedition_start', targetId: 'amber_river' });
  const l = a.ledger;
  Object.assign(l.expeditions!.active[0], { completed: true, injured: 1, loot: {}, items: {} });
  l.pop.injured = 5;
  l.pop.injuryHealsAt = T0;
  const r = cmd(l, { type: 'expedition_collect', expeditionId: l.expeditions!.active[0].id }, {}, T0 + 200_000);
  assert.equal(r.ledger.pop.injured, 1);
});
