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
  assert.equal(l.build!.slot1, null, 'Eingabe bleibt unverändert');
});

test('build_start: VIP-Bonus kommt aus dem Buch, Zahlen aus der Anfrage zählen nicht (Fund M1)', () => {
  const l = ledgerWith();
  const normal = start(l, 'quarry').ledger.build!.slot1!;
  const cheat = start(l, 'quarry', T0 + 1000, { vipBuildSpeedPct: 1e9 } as any).ledger.build!.slot1!;
  assert.equal(cheat.endsAt, normal.endsAt, 'ohne VIP-Konto im Buch gilt VIP 0');
  const vipLedger: EconomyLedgerDTO = { ...structuredClone(l), vip: { points: 1e9, dailyClaimDay: null } };
  const vip = start(vipLedger, 'quarry').ledger.build!.slot1!;
  assert.ok(vip.endsAt < normal.endsAt, 'hoher VIP-Stand aus dem Buch verkürzt die Bauzeit');
  assert.ok(vip.endsAt - (T0 + 1000) >= 5000, 'Mindestbauzeit 5 s bleibt');
});

test('build_finish_free: Gratis-Zeit aus der Anfrage zählt nicht (Fund M1)', () => {
  const l = ledgerWith();
  const s = start(l, 'lumber');
  const dur = calcBuildingDuration('lumber', 3, 0);
  const cheat = executeEconomyCommand(s.ledger, UID, { type: 'build_finish_free', buildingId: 'lumber' }, { freeFinishSec: 3600 } as any, T0 + 2000);
  assert.equal(cheat.response.code, 'too_long', `Rest ${dur} s ist zu lang, trotz gemeldeter 3600 s`);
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

// ------------------------------------------------------------ M3a Etappe 2a: Abgleich mit Bauschleifen und weitere Befehle

const blobOf = (l: EconomyLedgerDTO, extra: Record<string, unknown> = {}) => ({
  resources: { ...l.resources },
  pop: { ...l.pop },
  buildings: structuredClone(l.buildings),
  ember: l.ember,
  morale: l.morale,
  economyInputs: structuredClone(NEUTRAL_INPUTS),
  ...extra,
});
const opts = { authoritative: true };

test('Abgleich: erster Abgleich übernimmt Bauschleifen und Saphire des Browsers einmalig', () => {
  const job = { buildingId: 'quarry', targetLevel: 1, startedAt: T0 - 1000, endsAt: T0 + 60_000 };
  const blob = { ...blobOf(ledgerWith()), activeBuild: job, secondBuildQueueUnlockedUntil: T0 + 5000, isSecondBuildQueuePermanent: false, sapphires: 77 };
  const r: any = reconcileEconomy(undefined, blob, [], UID, T0, opts);
  assert.deepEqual(r.ledger.build.slot1, job);
  assert.equal(r.ledger.build.secondQueueUntil, T0 + 5000);
  assert.equal(r.ledger.sapphires, 77);
  assert.deepEqual(r.response.build, r.ledger.build);
  assert.equal(r.response.buildingLevels.quarry, 0);
});

test('Abgleich: der Browser kann Gebäudestufen nicht mehr selbst anheben, der Server schließt Bauten ab', () => {
  const started = start(ledgerWith(), 'quarry').ledger;
  const dur = calcBuildingDuration('quarry', 1, 0);
  // Der Browser behauptet Stufe 5 und meldet den Job nicht mehr
  const cheat = blobOf(started);
  (cheat.buildings as any).quarry.level = 5;
  const early: any = reconcileEconomy(started, cheat, [], UID, T0 + 5000, opts);
  assert.equal(early.ledger.buildings.quarry.level, 0);
  assert.equal(early.response.buildingLevels.quarry, 0);
  assert.equal(early.ledger.build.slot1.buildingId, 'quarry');
  // Nach Ablauf der Zeit schließt der Server ab und meldet die Belohnung
  const late: any = reconcileEconomy(early.ledger, blobOf(early.ledger), [], UID, T0 + 1000 + dur * 1000 + 1000, opts);
  assert.equal(late.ledger.buildings.quarry.level, 1);
  assert.equal(late.response.completed.length, 1);
  assert.equal(late.ledger.build.slot1, null);
});

test('Abgleich: Arbeiterzahl kommt weiter vom Browser, Stufen vom Server', () => {
  const started = start(ledgerWith(), 'quarry').ledger;
  const blob = blobOf(started);
  (blob.buildings as any).hunter.workers = 2;
  const r: any = reconcileEconomy(started, blob, [], UID, T0 + 3000, opts);
  assert.equal(r.ledger.buildings.hunter.workers, 2);
});

test('Abgleich: Ausgaben für den Ausbau (Server hat bereits abgezogen) gelten nicht doppelt', () => {
  const l = ledgerWith();
  const started = start(l, 'quarry').ledger;
  const r: any = reconcileEconomy(started, blobOf(started), [], UID, T0 + 2000, opts);
  assert.ok(Math.abs(r.response.corrections.stone) < 1, 'keine Korrektur nötig');
  assert.deepEqual(r.diagnostics.surplus, {});
});

test('Abgleich: Feuerschalter aus (nicht autoritativ) übernimmt nichts am Bauzustand', () => {
  const started = start(ledgerWith(), 'quarry').ledger;
  const r: any = reconcileEconomy(started, blobOf(started), [], UID, T0 + 2000, { authoritative: false });
  assert.equal(r.response.build, undefined);
  assert.equal(r.ledger.build.slot1.buildingId, 'quarry');
});

test('Abgleich: altes Buch ohne Bauschleifen wird beim ersten Abgleich übernommen', () => {
  const old = ledgerWith();
  delete (old as any).build;
  const blob = { ...blobOf(old), activeBuild: { buildingId: 'quarry', targetLevel: 1, startedAt: T0, endsAt: T0 + 90_000 }, sapphires: 12 };
  const r: any = reconcileEconomy(old, blob, [], UID, T0 + 3000, opts);
  assert.equal(r.ledger.build.slot1.buildingId, 'quarry');
  assert.equal(r.ledger.sapphires, 12);
});

test('build_speedup_item: verkürzt, meldet Überschuss, lehnt falsche Gegenstände ab', () => {
  const l = start(ledgerWith(), 'lumber').ledger; // 120 s
  const ok = executeEconomyCommand(l, UID, { type: 'build_speedup_item', itemId: 'speedup5m' }, {}, T0 + 2000);
  assert.equal(ok.response.ok, true);
  assert.equal(ok.response.usedItemSec, 300);
  assert.equal(ok.response.completed!.length, 1);
  assert.ok(ok.response.excessSec! > 150);
  assert.equal(ok.ledger.buildings.lumber.level, 3);
  assert.equal(executeEconomyCommand(l, UID, { type: 'build_speedup_item', itemId: 'speedup_research_1h' }, {}, T0 + 2000).response.code, 'wrong_item');
  assert.equal(executeEconomyCommand(l, UID, { type: 'build_speedup_item', itemId: 'gibtsnicht' }, {}, T0 + 2000).response.code, 'invalid_item');
  // Bau-Beschleuniger (1 Std.) auf langen Ausbau: nur verkürzt, nicht fertig
  const longJob = start(ledgerWith({ resources: { meat: 1e9, wood: 1e9, stone: 1e9, fur: 1e9 }, buildings: { bonfire: { level: 25, workers: 0 }, hut: { level: 24, workers: 0 }, lumber: { level: 20, workers: 0 } } }), 'lumber').ledger;
  assert.ok(longJob.build!.slot1, 'langer Ausbau läuft');
  const part = executeEconomyCommand(longJob, UID, { type: 'build_speedup_item', itemId: 'speedup5m' }, {}, T0 + 2000);
  assert.equal(part.response.completed!.length, 0);
  assert.equal(part.response.excessSec, 0);
  assert.equal(part.ledger.build!.slot1!.endsAt, longJob.build!.slot1!.endsAt - 300_000);
});

test('build_speedup_sapphires: Kosten nach Restzeit, Saphire reichen oder nicht', () => {
  const started = start(ledgerWith(), 'lumber').ledger; // 120 s -> ca. 4 Saphire
  started.sapphires = 3;
  assert.equal(executeEconomyCommand(started, UID, { type: 'build_speedup_sapphires' }, {}, T0 + 1000).response.code, 'sapphires');
  started.sapphires = 100;
  const r = executeEconomyCommand(started, UID, { type: 'build_speedup_sapphires', buildingId: 'lumber' }, {}, T0 + 1000);
  assert.equal(r.response.ok, true);
  assert.equal(r.response.sapphiresSpent, 4);
  assert.equal(r.ledger.sapphires, 100 - 4 + 5); // + Belohnung für den fertigen Ausbau
  assert.equal(r.ledger.buildings.lumber.level, 3);
});

test('2. Bauschleife: Saphir-Kauf für 3 Tage, dauerhafte Freischaltung', () => {
  const l = ledgerWith();
  l.sapphires = 1499;
  assert.equal(executeEconomyCommand(l, UID, { type: 'build_unlock_second_queue' }, {}, T0 + 1000).response.code, 'sapphires');
  l.sapphires = 2000;
  const r = executeEconomyCommand(l, UID, { type: 'build_unlock_second_queue' }, {}, T0 + 1000);
  assert.equal(r.ledger.sapphires, 500);
  assert.equal(r.ledger.build!.secondQueueUntil, T0 + 1000 + 72 * 3600 * 1000);
  const again = executeEconomyCommand(r.ledger, UID, { type: 'build_unlock_second_queue' }, {}, T0 + 2000);
  assert.equal(again.response.code, 'sapphires', 'zweiter Kauf scheitert mangels Saphiren');
  // Dauerhaft nur noch über den Shop (tests/shop.test.ts)
  const perm = executeEconomyCommand(l, UID, { type: 'build_activate_permanent_queue' }, {}, T0 + 1000);
  assert.equal(perm.response.code, 'shop_only');
});

test('sanitizeBuildState: ein durch Beschleuniger vorgezogener Ausbau bleibt erhalten und wird fällig', () => {
  const s = sanitizeBuildState({ slot1: { buildingId: 'quarry', targetLevel: 1, startedAt: 5000, endsAt: 1000 } });
  assert.equal(s.slot1?.buildingId, 'quarry');
});

test('Beschleuniger-Überschuss: der Server schreibt die kleineren Beschleuniger selbst gut', () => {
  const l = start(ledgerWith(), 'lumber').ledger; // 120 s
  l.inventory = { speedup15m: 1 };
  const r = executeEconomyCommand(l, UID, { type: 'build_speedup_item', itemId: 'speedup15m' }, {}, T0 + 2000);
  assert.equal(r.response.ok, true);
  // 900 s eingesetzt, rund 119 s gebraucht: 781 s Überschuss = 2 × 5 Minuten
  assert.deepEqual(r.response.speedupRefunds, [{ itemId: 'speedup5m', count: 2 }]);
  assert.equal(r.ledger.inventory!.speedup5m, 2);
  assert.equal(r.ledger.inventory!.speedup15m, 0);
  assert.equal(r.response.inventory!.speedup5m, 2);
});

test('Beschleuniger-Überschuss: unter 5 Minuten gibt es nichts zurück', () => {
  const l = start(ledgerWith(), 'lumber').ledger;
  l.inventory = { speedup5m: 1 };
  const r = executeEconomyCommand(l, UID, { type: 'build_speedup_item', itemId: 'speedup5m' }, {}, T0 + 2000);
  assert.equal(r.response.ok, true);
  assert.equal(r.response.speedupRefunds, undefined);
});

test('build_start: Baumeister verkürzt die Bauzeit auf dem Server', () => {
  const l = ledgerWith();
  l.inputs = { ...l.inputs, completedTechs: ['set_build_1', 'set_build_2'] };
  l.research = { completed: ['set_build_1', 'set_build_2'], active: null };
  const r = start(l, 'quarry');
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.build!.slot1!.endsAt, T0 + 1000 + calcBuildingDuration('quarry', 1, 10) * 1000);
  assert.ok(calcBuildingDuration('quarry', 1, 10) < calcBuildingDuration('quarry', 1, 0));
});

test('Taverne: der Server baut sie erst ab Signalfeuer 5', () => {
  const at = (level: number) => start(ledgerWith({ buildings: { bonfire: { level, workers: 0 } } }), 'tavern').response;
  assert.equal(at(4).ok, false);
  assert.equal(at(5).ok, true, JSON.stringify(at(5).error));
});
