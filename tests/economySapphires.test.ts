import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { SAPPHIRE_CLAIM_LIMITS_PER_HOUR, reconcileEconomy, sanitizeClaims, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { addClaim, applySapphireCorrection, normalizePendingClaims } from '../src/shared/economyClaims.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = 1_800_000_000_000;
const UID = 'guest_saphir1';

function blob(sapphires?: number) {
  return {
    resources: { meat: 5000, wood: 5000, stone: 5000, fur: 5000 },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 3, workers: 0 }, hut: { level: 2, workers: 0 }, hunter: { level: 2, workers: 0 }, lumber: { level: 2, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    ...(sapphires === undefined ? {} : { sapphires }),
  };
}
function first(sap?: number): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(sap), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
function sync(prev: EconomyLedgerDTO, sap: number | undefined, claims: unknown[] = [], now = T0 + 10_000) {
  const r: any = reconcileEconomy(prev, blob(sap), claims, UID, now, { authoritative: true });
  assert.ok(r.ok);
  return r as { ledger: EconomyLedgerDTO; response: any };
}

test('Saphire: erster Abgleich übernimmt, erfundene Saphire werden abgelehnt', () => {
  const l = first(100);
  assert.equal(l.sapphires, 100);
  const r = sync(l, 5000);
  assert.equal(r.ledger.sapphires, 100);
  assert.equal(r.response.sapphireCorrection, -4900);
  assert.equal(r.response.sapphires, 100);
});

test('Saphire: weniger gemeldet (ausgegeben) wird übernommen, Zurückholen wird nicht geglaubt', () => {
  const l = first(100);
  const r = sync(l, 40);
  assert.equal(r.ledger.sapphires, 40);
  const again = sync(r.ledger, 100, [], T0 + 20_000);
  assert.equal(again.ledger.sapphires, 40);
});

test('Saphire: Gutschrift nur mit Grund-Code, einmalig und unter dem Stundenlimit', () => {
  const l = first(0);
  const claim = { id: 's1', reason: 'daily_reward', amounts: {}, sapphires: 25 };
  const r1 = sync(l, 25, [claim]);
  assert.equal(r1.ledger.sapphires, 25);
  assert.equal(r1.response.claimResults[0].status, 'approved');
  const r2 = sync(r1.ledger, 50, [claim], T0 + 20_000);
  assert.equal(r2.response.claimResults[0].status, 'duplicate');
  assert.equal(r2.ledger.sapphires, 25);
  const big = { id: 's2', reason: 'daily_reward', amounts: {}, sapphires: 5000 };
  const r3 = sync(r2.ledger, 25 + 5000, [big], T0 + 30_000);
  assert.equal(r3.response.claimResults[0].status, 'partial');
  assert.equal(r3.ledger.sapphires, 25 + (SAPPHIRE_CLAIM_LIMITS_PER_HOUR.daily_reward - 25));
});

test('Saphire: Gründe ohne Saphir-Quelle (Kisten, Handel) und unbekannte Gründe geben praktisch nichts', () => {
  const l = first(0);
  const r = sync(l, 500, [{ id: 'c', reason: 'crate', amounts: {}, sapphires: 500 }]);
  assert.equal(r.ledger.sapphires, 0);
  const r2 = sync(l, 500, [{ id: 'd', reason: 'erfunden', amounts: {}, sapphires: 500 }]);
  assert.equal(r2.ledger.sapphires, SAPPHIRE_CLAIM_LIMITS_PER_HOUR.other);
});

test('Saphire: Bau-Belohnung (+5) bleibt erhalten, auch wenn der Bericht sie noch nicht kennt', () => {
  const l = first(10);
  const s: any = executeEconomyCommand(l, UID, { type: 'build_start', buildingId: 'quarry' }, {}, T0 + 1000);
  const endsAt = s.ledger.build.slot1.endsAt;
  const r = sync(s.ledger, 10, [], endsAt + 1000);
  assert.equal(r.response.completed.length, 1);
  assert.equal(r.ledger.sapphires, 15);
  assert.equal(r.response.sapphireCorrection, 0);
  const r2 = sync(r.ledger, 15, [], endsAt + 11_000);
  assert.equal(r2.ledger.sapphires, 15);
});

test('Saphire: ohne gemeldeten Wert bleibt der Serverwert; Feuerschalter aus ändert nichts', () => {
  const l = first(30);
  assert.equal(sync(l, undefined).ledger.sapphires, 30);
  const off: any = reconcileEconomy(l, blob(9999), [], UID, T0 + 10_000, { authoritative: false });
  assert.equal(off.ledger.sapphires, 30);
  assert.equal(off.response.sapphireCorrection, undefined);
});

test('Saphire: Befehle nutzen den Serverbestand (Saphir-Abschluss, 2. Schleife)', () => {
  const l = first(1);
  const s: any = executeEconomyCommand(l, UID, { type: 'build_start', buildingId: 'quarry' }, {}, T0 + 1000);
  const x: any = executeEconomyCommand(s.ledger, UID, { type: 'build_unlock_second_queue' }, {}, T0 + 2000);
  assert.equal(x.response.ok, false);
  assert.equal(x.response.code, 'sapphires');
});

test('Saphire: Speichern/Laden und Claim-Warteschlange im Browser', () => {
  const l = first(77);
  const back = sanitizeLedger(JSON.parse(JSON.stringify(sync(l, 80, [{ id: 'k', reason: 'daily_reward', amounts: {}, sapphires: 3 }]).ledger)));
  assert.equal(back!.sapphires, 80);
  assert.equal(back!.usage.daily_reward.sapphires, 3);
  assert.equal(sanitizeClaims([{ id: 'a', reason: 'mailbox', amounts: {}, sapphires: 7.9 }])[0].sapphires, 7);
  const q = addClaim([], { id: 'a', reason: 'mailbox', amounts: {}, sapphires: 12 });
  assert.deepEqual(normalizePendingClaims(JSON.parse(JSON.stringify(q))), [{ id: 'a', reason: 'mailbox', amounts: {}, sapphires: 12 }]);
  assert.deepEqual(addClaim([], { id: 'b', reason: 'x', amounts: {}, sapphires: 0 }), []);
  assert.equal(applySapphireCorrection(100, -40), 60);
  assert.equal(applySapphireCorrection(10, -40), 0);
  assert.equal(applySapphireCorrection(10, 0), null);
});
