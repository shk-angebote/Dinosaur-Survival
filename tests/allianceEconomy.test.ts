import test from 'node:test';
import assert from 'node:assert/strict';
import { chargeLedger, creditLedger } from '../src/server/allianceEconomy.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const res = (n: number) => ({ meat: n, wood: n, stone: n, fur: n });
function blob(resources = res(60000)) {
  return {
    resources, ember: 50, morale: 90,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 8, workers: 0 }, warehouse: { level: 5, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), inventory: {}, sapphires: 0,
    troopTiers: { slinger: {}, clubman: {}, dinorider: {} },
  };
}
function ledger(resources = res(60000)): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(resources), [], 'u', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

test('Kleine Ausgabe bleibt abgezogen, auch bei vollem Lager', () => {
  const before = ledger();
  const charged = chargeLedger(before, { wood: 200 })!;
  assert.equal(charged.resources.wood, 59800);
  assert.equal(before.resources.wood, 60000, 'Eingabe bleibt unverändert');
  // Browser zieht danach dasselbe ab: kein Zurückstellen, keine Korrektur
  const same: any = reconcileEconomy(charged, blob({ ...res(60000), wood: 59800 }), [], 'u', T0, { authoritative: true });
  assert.equal(same.ledger.resources.wood, 59800);
  assert.equal(same.response.corrections.wood, 0);
  // Browser zieht NICHT ab: der Server holt ihn herunter
  const old: any = reconcileEconomy(charged, blob(), [], 'u', T0, { authoritative: true });
  assert.equal(old.ledger.resources.wood, 59800);
  assert.equal(old.response.corrections.wood, -200);
});

test('Zu wenig Vorrat: nichts wird abgezogen', () => {
  const l = ledger(res(100));
  assert.equal(chargeLedger(l, { wood: 50, stone: 200 }), null);
  assert.equal(l.resources.wood, 100);
  assert.equal(chargeLedger(l, { wood: -50 }), null, 'negative Beträge sind ungültig');
});

test('Gutschrift wartet und kommt genau einmal beim nächsten Abgleich an', () => {
  const l = creditLedger(creditLedger(ledger(), { stone: 510 }), { stone: 10, wood: 5 });
  assert.deepEqual(l.pendingCredits, { stone: 520, wood: 5 });
  const a: any = reconcileEconomy(l, blob(), [], 'u', T0, { authoritative: true });
  assert.deepEqual(a.response.tradeCredits, { stone: 520, wood: 5 });
  assert.equal(a.ledger.resources.stone, 60520);
  const b: any = reconcileEconomy(a.ledger, blob({ ...res(60000), stone: 60520, wood: 60005 }), [], 'u', T0, { authoritative: true });
  assert.equal(b.response.tradeCredits, undefined);
  assert.equal(b.ledger.resources.stone, 60520);
});

test('Nachbar-Signalfeuer unterstützen: Server zieht 20 Holz ab', () => {
  const r: any = executeEconomyCommand(ledger(), 'u', { type: 'support_bonfire' } as any, {}, T0);
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.resources.wood, 59980);
  assert.equal(r.ledger.ember, 58);
  assert.equal(r.ledger.morale, 93);
  const poor: any = executeEconomyCommand(ledger(res(10)), 'u', { type: 'support_bonfire' } as any, {}, T0);
  assert.equal(poor.response.code, 'resources');
  assert.equal(poor.ledger.resources.wood, 10);
});
