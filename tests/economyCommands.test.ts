import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceLedger, executeEconomyCommand, getBuildCompletionRewards, sanitizeBuildState } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { calcBuildingCost, calcBuildingDuration } from '../src/shared/buildingRules.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = 1_800_000_000_000;
const UID = 'guest_befehl1';

function ledgerWith(over: { resources?: any; buildings?: Record<string, { level: number; workers: number }> } = {}): EconomyLedgerDTO {
  const blob = {
    resources: { meat: 5000, wood: 5000, stone: 5000, fur: 5000, ...(over.resources || {}) },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: {
      bonfire: { level: 3, workers: 0 },
      hut: { level: 2, workers: 0 },
      hunter: { level: 2, workers: 0 },
      lumber: { level: 2, workers: 0 },
      ...(over.buildings || {}),
    },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
  };
  const r: any = reconcileEconomy(undefined, blob, [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

const start = (l: EconomyLedgerDTO, id: string, now = T0 + 1000, ctx = {}) =>
  executeEconomyCommand(l, UID, { type: 'build_start', buildingId: id }, ctx, now);

test('build_start: Kosten werden abgezogen, Job mit Serverzeit angelegt', () => {
  const l = ledgerWith();
  const r = start(l, 'quarry');
  assert.equal(r.response.ok, true);
  const cost = calcBuildingCost('quarry', 1);
  const dur = calcBuildingDuration('quarry', 1, 0);
  assert.equal(r.ledger.build!.slot1!.buildingId, 'quarry');
  assert.equal(r.ledger.build!.slot1!.endsAt, T0 + 1000 + dur * 1000);
  for (const [res, amt] of Object.entries(cost)) {
    assert.ok(r.ledger.resources[res as 'meat'] <= 5000 - amt + 5, res); // Produktion kann minimal dazukommen
    assert.ok(r.ledger.resources[res as 'meat'] >= 5000 - amt - 1e-6 - 5, res);
  }
  assert.equal(l.build, undefined, 'Eingabe bleibt unverändert');
});

test('build_start: VIP-Bonus verkürzt die Bauzeit, wird aber begrenzt', () => {
  const l = ledgerWith();
  const normal = start(l, 'quarry').ledger.build!.slot1!;
  const vip = start(l, 'quarry', T0 + 1000, { vipBuildSpeedPct: 20 }).ledger.build!.slot1!;
  assert.ok(vip.endsAt < normal.endsAt);
  const absurd = start(l, 'quarry', T0 + 1000, { vipBuildSpeedPct: 1e9 }).ledger.build!.slot1!;
  assert.ok(absurd.endsAt - (T0 + 1000) >= 5000, 'Mindestbauzeit 5 s bleibt');
});

test('build_start: Ablehnungsgründe', () => {
  const l = ledgerWith({ resources: { wood: 0, stone: 0, meat: 0, fur: 0 } });
  assert.equal(start(l, 'gibtsnicht').response.code, 'invalid_building');
  assert.equal(start(l, 'quarry').response.code, 'cost');
  const rich = ledgerWith();
  assert.equal(start(rich, 'slinger').response.code, 'requirements');
  const maxed = ledgerWith({ buildings: { hut: { level: 25, workers: 0 } } });
  assert.equal(start(maxed, 'hut').response.code, 'max_level');
});

test('build_start: eine Schleife, zweite nur mit Freischaltung, kein doppelter Ausbau', () => {
  const l1 = start(ledgerWith(), 'quarry').ledger;
  assert.equal(start(l1, 'quarry').response.code, 'already_building');
  assert.equal(start(l1, 'hunter').response.code, 'no_slot');
  l1.build!.secondQueuePermanent = true;
  const r2 = start(l1, 'hunter');
  assert.equal(r2.response.ok, true);
  assert.equal(r2.ledger.build!.slot2!.buildingId, 'hunter');
  const l3 = start(l1, 'hunter');
  assert.equal(l3.response.ok, true);
  // zeitlich begrenzte 2. Schleife läuft ab
  const timed = start(ledgerWith(), 'quarry').ledger;
  timed.build!.secondQueueUntil = T0 + 5000;
  assert.equal(start(timed, 'hunter', T0 + 2000).response.ok, true);
  assert.equal(start(timed, 'hunter', T0 + 9000).response.code, 'no_slot');
});

test('Fertigstellung nach Serverzeit: Stufe, Belohnung, Schleife frei, auch nach langer Offline-Zeit', () => {
  const l = start(ledgerWith(), 'quarry').ledger;
  l.sapphires = 10;
  const dur = calcBuildingDuration('quarry', 1, 0);
  const early = advanceLedger(l, UID, T0 + 1000 + (dur - 1) * 1000);
  assert.equal(early.completed.length, 0);
  assert.equal(early.ledger.buildings.quarry.level, 0);

  const late = advanceLedger(l, UID, T0 + 10 * 3600 * 1000);
  assert.equal(late.completed.length, 1);
  assert.equal(late.completed[0].level, 1);
  assert.deepEqual(late.completed[0].rewards, getBuildCompletionRewards('quarry'));
  assert.equal(late.ledger.buildings.quarry.level, 1);
  assert.equal(late.ledger.build!.slot1, null);
  assert.equal(late.ledger.sapphires, 15);
  // zweites Mal advance: keine Doppelbelohnung
  assert.equal(advanceLedger(late.ledger, UID, T0 + 11 * 3600 * 1000).completed.length, 0);
});

test('Die höhere Stufe wirkt erst ab Fertigstellung auf die Produktion', () => {
  const base = { quarry: { level: 0, workers: 4 }, bonfire: { level: 2, workers: 0 }, hut: { level: 2, workers: 0 } };
  const l = start(ledgerWith({ buildings: base }), 'quarry').ledger;
  const dur = calcBuildingDuration('quarry', 1, 0);
  const noJob = ledgerWith({ buildings: base });
  const t1 = T0 + 1000 + dur * 1000 + 60_000;
  const with1 = advanceLedger(l, UID, t1).ledger.resources.stone;
  const without = advanceLedger(noJob, UID, t1).ledger.resources.stone;
  const cost = calcBuildingCost('quarry', 1).stone || 0;
  assert.ok(with1 + cost > without, 'Steinbruch produziert nach dem Ausbau');
});

test('build_finish_free: nur wenn der Rest klein genug ist', () => {
  const l = start(ledgerWith(), 'lumber').ledger;
  const dur = calcBuildingDuration('lumber', 3, 0);
  const tooEarly = executeEconomyCommand(l, UID, { type: 'build_finish_free', buildingId: 'lumber' }, {}, T0 + 2000);
  assert.equal(tooEarly.response.code, 'too_long');
  assert.equal(tooEarly.ledger.build!.slot1!.buildingId, 'lumber');
  const ok = executeEconomyCommand(l, UID, { type: 'build_finish_free', buildingId: 'lumber' }, {}, T0 + 1000 + (dur - 20) * 1000);
  assert.equal(ok.response.ok, true);
  assert.equal(ok.response.completed!.length, 1);
  assert.equal(ok.ledger.buildings.lumber.level, 3);
  assert.equal(executeEconomyCommand(ok.ledger, UID, { type: 'build_finish_free' }, {}, T0 + 1000 + dur * 1000).response.code, 'no_job');
});

test('Ablehnung nach Offline-Zeit speichert trotzdem die fertigen Ausbauten', () => {
  const l = start(ledgerWith(), 'quarry').ledger;
  const r = executeEconomyCommand(l, UID, { type: 'build_start', buildingId: 'gibtsnicht' }, {}, T0 + 5 * 3600 * 1000);
  assert.equal(r.response.ok, false);
  assert.equal(r.ledger.buildings.quarry.level, 1);
  assert.equal(r.response.completed!.length, 1);
});

test('Speichern: Bauschleifen und Saphire überstehen sanitizeLedger und den Abgleich', () => {
  const l = start(ledgerWith(), 'quarry').ledger;
  l.sapphires = 42;
  const back = sanitizeLedger(JSON.parse(JSON.stringify(l)))!;
  assert.deepEqual(back.build, l.build);
  assert.equal(back.sapphires, 42);
  const blob: any = { resources: l.resources, pop: l.pop, buildings: l.buildings, ember: l.ember, morale: l.morale, economyInputs: NEUTRAL_INPUTS };
  const rec: any = reconcileEconomy(back, blob, [], UID, T0 + 3000, { authoritative: true });
  assert.deepEqual(rec.ledger.build, l.build);
  assert.equal(rec.ledger.sapphires, 42);
});

test('sanitizeBuildState: kaputte Daten werden unschädlich', () => {
  assert.deepEqual(sanitizeBuildState(null).slot1, null);
  const s = sanitizeBuildState({ slot1: { buildingId: 'x', targetLevel: 1, startedAt: 1, endsAt: 2 }, slot2: 'müll', secondQueueUntil: 'a' });
  assert.equal(s.slot1, null);
  assert.equal(s.slot2, null);
  assert.equal(s.secondQueueUntil, 0);
});
