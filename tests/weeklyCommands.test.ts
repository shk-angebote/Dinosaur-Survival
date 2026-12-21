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

import { weeklyBump, WEEKLY_GOALS } from '../src/shared/weeklyRules.ts';

function withPoints(points: number): EconomyLedgerDTO {
  const l = ledger();
  l.inventory = { ...(l.inventory ?? {}) };
  l.sapphires = l.sapphires ?? 0;
  let w: ReturnType<typeof weeklyBump> | undefined;
  for (const g of WEEKLY_GOALS.slice(0, points)) w = weeklyBump(w, g.id, g.target, T0);
  l.weekly = w;
  return l;
}

test('weekly_claim: Rohstoffe, Saphire und Knochen werden gutgeschrieben, nur einmal', () => {
  const l = withPoints(6);
  const before = { ...l.resources };
  const sap0 = l.sapphires ?? 0;
  const r = executeEconomyCommand(l, UID, { type: 'weekly_claim', tier: 2 } as any, {}, T0 + 1000);
  assert.equal(r.response.ok, true, JSON.stringify(r.response.error));
  const reward = (r.response as any).weeklyClaimed.reward;
  assert.equal(reward.sapphires, 40);
  assert.equal(r.ledger.sapphires, sap0 + 40);
  assert.equal(r.ledger.inventory!.goldenBones, (l.inventory?.goldenBones ?? 0) + 2);
  for (const k of ['meat', 'wood', 'stone', 'fur'] as const) {
    assert.ok(reward.resources[k] >= 5000);
    assert.ok(r.ledger.resources[k] >= before[k] + reward.resources[k] - 1, k);
  }
  assert.deepEqual(r.ledger.weekly!.claimed, [2]);
  const again = executeEconomyCommand(r.ledger, UID, { type: 'weekly_claim', tier: 2 } as any, {}, T0 + 2000);
  assert.equal(again.response.ok, false);
  assert.equal(again.response.code, 'already_claimed');
  assert.equal(again.ledger.sapphires, r.ledger.sapphires);
});

test('weekly_claim: zu wenig Punkte, falsche Stufe und Fremdwerte werden abgelehnt', () => {
  const few = executeEconomyCommand(withPoints(1), UID, { type: 'weekly_claim', tier: 0 } as any, {}, T0 + 1000);
  assert.equal(few.response.code, 'not_enough_points');
  const bad = executeEconomyCommand(withPoints(6), UID, { type: 'weekly_claim', tier: 9 } as any, {}, T0 + 1000);
  assert.equal(bad.response.code, 'invalid_tier');
  const str = executeEconomyCommand(withPoints(6), UID, { type: 'weekly_claim', tier: '0; DROP' } as any, {}, T0 + 1000);
  assert.equal(str.response.ok, false);
  const nextWeek = executeEconomyCommand(withPoints(6), UID, { type: 'weekly_claim', tier: 0 } as any, {}, T0 + 8 * 86_400_000);
  assert.equal(nextWeek.response.code, 'not_enough_points');
});

test('weekly_claim: abgeholte Stufe übersteht Speichern und Abgleich', () => {
  const r = executeEconomyCommand(withPoints(2), UID, { type: 'weekly_claim', tier: 0 } as any, {}, T0 + 1000);
  assert.equal(r.response.ok, true);
  const again = sanitizeLedger(JSON.parse(JSON.stringify(r.ledger)));
  assert.deepEqual(again?.weekly?.claimed, [0]);
  const l = r.ledger;
  const blob: any = { resources: l.resources, pop: l.pop, buildings: l.buildings, ember: l.ember, morale: l.morale, economyInputs: NEUTRAL_INPUTS };
  const rec: any = reconcileEconomy(l, blob, [], UID, T0 + 3000, { authoritative: true });
  assert.deepEqual(rec.ledger.weekly.claimed, [0]);
});

import { readFileSync } from 'node:fs';

test('Route /economy/command: weekly_claim ist erlaubt und die Stufe 0 wird nicht verschluckt', () => {
  const src = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.ok(src.includes("'weekly_claim',"), 'Befehl fehlt in der Liste der erlaubten Befehle');
  assert.ok(src.includes('tier: Number.isInteger(body.tier) ? Number(body.tier) : undefined'), 'Stufe wird nicht übernommen (0 darf nicht wegfallen)');
});
