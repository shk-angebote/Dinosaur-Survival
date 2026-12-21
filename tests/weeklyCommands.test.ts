import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { weekIndex } from '../src/shared/weeklyRules.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2026, 11, 22, 10); // Dienstag
const UID = 'guest_woche1';

function ledger(): EconomyLedgerDTO {
  const blob = {
    resources: { meat: 50000, wood: 50000, stone: 50000, fur: 50000 },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 3, workers: 0 }, hut: { level: 2, workers: 0 }, hunter: { level: 2, workers: 0 }, lumber: { level: 2, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
  };
  const r: any = reconcileEconomy(undefined, blob, [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

test('Wochenzähler: angenommener Bau zählt, abgelehnter nicht', () => {
  const l = ledger();
  const ok = executeEconomyCommand(l, UID, { type: 'build_start', buildingId: 'quarry' }, {}, T0 + 1000);
  assert.equal(ok.response.ok, true);
  assert.equal(ok.ledger.weekly?.counts.builds, 1);
  assert.equal(ok.ledger.weekly?.week, weekIndex(T0 + 1000));
  const bad = executeEconomyCommand(ok.ledger, UID, { type: 'build_start', buildingId: 'gibt_es_nicht' }, {}, T0 + 2000);
  assert.equal(bad.response.ok, false);
  assert.equal(bad.ledger.weekly?.counts.builds, 1);
  assert.equal(l.weekly, undefined, 'Eingabe bleibt unverändert');
});

test('Wochenzähler: Speichern und Laden behält den Stand, Unsinn wird verworfen', () => {
  const l = ledger();
  const ok = executeEconomyCommand(l, UID, { type: 'build_start', buildingId: 'quarry' }, {}, T0 + 1000);
  const again = sanitizeLedger(JSON.parse(JSON.stringify(ok.ledger)));
  assert.equal(again?.weekly?.counts.builds, 1);
  const dirty: any = JSON.parse(JSON.stringify(ok.ledger));
  dirty.weekly = { week: 'x', counts: { hunts: -5, cheat: 9, builds: 3.7 } };
  const clean = sanitizeLedger(dirty);
  assert.equal(clean?.weekly?.counts.cheat, undefined);
  assert.equal(clean?.weekly?.counts.hunts, undefined);
});

test('Wochenzähler übersteht den Abgleich (economy/sync baut das Buch neu auf)', () => {
  const ok = executeEconomyCommand(ledger(), UID, { type: 'build_start', buildingId: 'quarry' }, {}, T0 + 1000);
  const l = ok.ledger;
  const blob: any = { resources: l.resources, pop: l.pop, buildings: l.buildings, ember: l.ember, morale: l.morale, economyInputs: NEUTRAL_INPUTS };
  const rec: any = reconcileEconomy(l, blob, [], UID, T0 + 3000, { authoritative: true });
  assert.ok(rec.ok);
  assert.deepEqual(rec.ledger.weekly, l.weekly);
  assert.equal(rec.ledger.weekly.counts.builds, 1);
});
