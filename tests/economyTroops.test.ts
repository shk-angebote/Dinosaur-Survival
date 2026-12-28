import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { compareTroops, emptyTroopState } from '../src/server/economyTroops.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import {
  TROOP_RULES,
  getMaxUnlockedTroopTier,
  getTroopTrainingCost,
  getTroopTrainingDurationSec,
  getTroopUpgradeCost,
  getTroopUpgradeDurationSec,
  getTroopMaxBatchSize,
} from '../src/shared/troopRules.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';
import { withHunt } from './fixtures/ledger.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_truppen1';

const tiers = (a: Record<number, number> = {}) => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, ...a });
function blob(over: Record<string, unknown> = {}, lvl = 8) {
  return {
    resources: { meat: 50000, wood: 50000, stone: 50000, fur: 50000 },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: {
      bonfire: { level: 5, workers: 0 },
      hut: { level: 2, workers: 0 },
      slinger: { level: lvl, workers: 0 },
      clubman: { level: lvl, workers: 0 },
      dinorider: { level: 1, workers: 0 },
    },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 100,
    inventory: { speedup5m: 3 },
    vipPoints: 0,
    troopTiers: { slinger: tiers({ 1: 20 }), clubman: tiers({ 1: 10 }), dinorider: tiers({ 1: 2 }) },
    activeTrainings: { slinger: null, clubman: null, dinorider: null },
    ...over,
  };
}
// Kaserne 8 bildet Truppenstufe 3 aus
function first(over: Record<string, unknown> = {}, lvl = 8): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over, lvl), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;
const sync = (l: EconomyLedgerDTO, over: Record<string, unknown>, now: number) => {
  const r: any = reconcileEconomy(l, blob(over), [], UID, now, { authoritative: true });
  assert.ok(r.ok);
  return r;
};
const tiersOf = (a: any) => (Object.fromEntries(Object.entries(a).map(([k, v]: any) => [k, v])) as any);

test('Regeln: Kosten und Dauer wie im Spiel', () => {
  assert.equal(getMaxUnlockedTroopTier(0), 1);
  assert.equal(getMaxUnlockedTroopTier(8), 3);
  assert.equal(getMaxUnlockedTroopTier(25), 8);
  assert.deepEqual(getTroopTrainingCost('slinger', 60, 1), { meat: 48, wood: 38, stone: 32 });
  assert.equal(getTroopTrainingDurationSec('slinger', 60, 1), 270);
  assert.equal(getTroopTrainingDurationSec('slinger', 1, 1), 10);
  assert.ok(getTroopMaxBatchSize('dinorider', 1) >= 240);
  const up = getTroopUpgradeCost('clubman', 1, 3, 60);
  assert.ok(up.meat > 0 && up.fur > 0 && !('stone' in up));
  assert.ok(getTroopUpgradeDurationSec('slinger', 1, 3, 60, 3) >= 8);
  assert.equal(TROOP_RULES.dinorider.powerPerUnit, 42);
});

test('Abgleich: erster Bericht übernommen, danach kann der Browser keine Truppen erfinden', () => {
  const l = first();
  assert.equal(l.troops!.tiers.slinger[1], 20);
  const r = sync(l, { troopTiers: { slinger: tiers({ 1: 999 }), clubman: tiers({ 1: 10 }), dinorider: tiers({ 1: 2 }) } }, T0 + 10_000);
  assert.equal(r.ledger.troops.tiers.slinger[1], 20);
  assert.equal(r.response.troopCorrections.slinger[1], -979);
  assert.equal(r.response.troops.tiers.slinger[1], 20);
});

test('Abgleich: Verluste werden übernommen und dürfen zurückkehren, aber nur so viele', () => {
  const l = first();
  // 8 Schleuderer verlassen das Dorf (Rally/Verlust)
  const a = sync(l, { troopTiers: { slinger: tiers({ 1: 12 }), clubman: tiers({ 1: 10 }), dinorider: tiers({ 1: 2 }) } }, T0 + 10_000);
  assert.equal(a.ledger.troops.tiers.slinger[1], 12);
  assert.equal(a.ledger.troops.away.slinger[1], 8);
  // 5 kommen zurück: erlaubt
  const b = sync(a.ledger, { troopTiers: { slinger: tiers({ 1: 17 }), clubman: tiers({ 1: 10 }), dinorider: tiers({ 1: 2 }) } }, T0 + 20_000);
  assert.equal(b.ledger.troops.tiers.slinger[1], 17);
  assert.equal(b.ledger.troops.away.slinger[1], 3);
  assert.equal(b.response.troopCorrections.slinger, undefined);
  // 10 melden, obwohl nur 3 zurückdürfen: Rest abgelehnt
  const c = sync(b.ledger, { troopTiers: { slinger: tiers({ 1: 27 }), clubman: tiers({ 1: 10 }), dinorider: tiers({ 1: 2 }) } }, T0 + 30_000);
  assert.equal(c.ledger.troops.tiers.slinger[1], 20);
  assert.equal(c.response.troopCorrections.slinger[1], -7);
});

test('Rückkehr in falscher Stufe (Browser-Eigenheit) wird dem Ursprung zugeordnet', () => {
  const base = { ...emptyTroopState(), tiers: { ...emptyTroopState().tiers, slinger: tiers({ 1: 10 }) } };
  const gone = compareTroops(base, { slinger: tiers({ 1: 6 }), clubman: tiers(), dinorider: tiers() });
  assert.equal(gone.away.slinger[1], 4);
  const back = compareTroops({ ...base, tiers: { ...base.tiers, slinger: tiers({ 1: 6 }) }, away: gone.away }, { slinger: tiers({ 1: 6, 3: 4 }), clubman: tiers(), dinorider: tiers() });
  assert.equal(back.tiers.slinger[1], 10);
  assert.equal(back.tiers.slinger[3], 0, 'keine Gratis-Aufwertung');
  assert.deepEqual(back.corrections.slinger, { 1: 4, 3: -4 });
});

test('Stufentausch im selben Abgleich hebt sich auf (kein Verlust, keine Gutschrift)', () => {
  const base = { ...emptyTroopState(), tiers: { ...emptyTroopState().tiers, slinger: tiers({ 1: 10 }) } };
  const r = compareTroops(base, { slinger: tiers({ 1: 6, 3: 4 }), clubman: tiers(), dinorider: tiers() });
  assert.equal(r.tiers.slinger[1], 10);
  assert.equal(r.away.slinger[1], 0);
});

test('troop_train: Kosten, Dauer, Menge nach Serverregeln; ein Auftrag pro Kaserne', () => {
  const l = first();
  const r = cmd(l, { type: 'troop_train', troopType: 'slinger', count: 60 });
  assert.equal(r.response.ok, true);
  const dur = getTroopTrainingDurationSec('slinger', 60, 8);
  assert.equal(r.ledger.troops.jobs.slinger.endsAt, T0 + 1000 + dur * 1000);
  assert.equal(r.ledger.troops.jobs.slinger.toTier, 3);
  const cost = getTroopTrainingCost('slinger', 60, 8);
  assert.equal(Math.round(l.resources.meat - r.ledger.resources.meat), cost.meat);
  assert.equal(cmd(r.ledger, { type: 'troop_train', troopType: 'slinger', count: 5 }).response.code, 'busy');
  const huge = cmd(l, { type: 'troop_train', troopType: 'clubman', count: 9_999_999 });
  assert.equal(huge.response.trainedCount, getTroopMaxBatchSize('clubman', 8));
});

test('troop_train: Ablehnungen', () => {
  const l = first();
  assert.equal(cmd(l, { type: 'troop_train', troopType: 'quatsch', count: 5 }).response.code, 'invalid_troop');
  assert.equal(cmd(l, { type: 'troop_train', troopType: 'slinger', count: 0 }).response.code, 'invalid_count');
  const noBarracks = first({}, 0);
  assert.equal(cmd(noBarracks, { type: 'troop_train', troopType: 'slinger', count: 5 }).response.code, 'no_barracks');
  const poor = first({ resources: { meat: 1, wood: 1, stone: 1, fur: 1 } });
  assert.equal(cmd(poor, { type: 'troop_train', troopType: 'slinger', count: 60 }).response.code, 'cost');
});

test('Fertigstellung nach Serverzeit: Truppen kommen genau einmal, in der Höchststufe', () => {
  const l = first();
  const s = cmd(l, { type: 'troop_train', troopType: 'slinger', count: 30 });
  const endsAt = s.ledger.troops.jobs.slinger.endsAt;
  const early = sync(s.ledger, {}, endsAt - 1000);
  assert.equal(early.ledger.troops.tiers.slinger[3], 0);
  assert.equal(early.response.completedTraining, undefined);
  const done = sync(s.ledger, {}, endsAt + 1000);
  assert.equal(done.ledger.troops.tiers.slinger[3], 30);
  assert.equal(done.ledger.troops.jobs.slinger, null);
  assert.equal(done.response.completedTraining.length, 1);
  assert.equal(done.response.completedTraining[0].count, 30);
  assert.equal(done.response.troopCorrections.slinger, undefined, 'Fertigmeldung kommt als Ereignis, nicht als Korrektur');
  // Browser hat die Truppen jetzt gebucht und meldet sie
  const again = sync(done.ledger, { troopTiers: { slinger: tiers({ 1: 20, 3: 30 }), clubman: tiers({ 1: 10 }), dinorider: tiers({ 1: 2 }) } }, endsAt + 11_000);
  assert.equal(again.ledger.troops.tiers.slinger[3], 30);
  assert.equal(again.response.completedTraining, undefined);
});

test('Browser meldet Auftrag nicht mehr: Server behält ihn (kann ihn nicht löschen)', () => {
  const l = first();
  const s = cmd(l, { type: 'troop_train', troopType: 'slinger', count: 30 });
  const r = sync(s.ledger, { activeTrainings: { slinger: null, clubman: null, dinorider: null } }, T0 + 5000);
  assert.ok(r.ledger.troops.jobs.slinger);
});

test('troop_upgrade: Soldaten werden sofort abgezogen, kommen in Höchststufe, Prüfungen', () => {
  const l = first();
  const r = cmd(l, { type: 'troop_upgrade', troopType: 'slinger', fromTier: 1, count: 15 });
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.troops.tiers.slinger[1], 5);
  assert.equal(r.ledger.troops.jobs.slinger.mode, 'upgrade');
  const done = sync(r.ledger, { troopTiers: { slinger: tiers({ 1: 5 }), clubman: tiers({ 1: 10 }), dinorider: tiers({ 1: 2 }) } }, r.ledger.troops.jobs.slinger.endsAt + 1000);
  assert.equal(done.ledger.troops.tiers.slinger[3], 15);
  assert.equal(done.ledger.troops.tiers.slinger[1], 5);
  assert.equal(cmd(l, { type: 'troop_upgrade', troopType: 'slinger', fromTier: 3, count: 1 }).response.code, 'invalid_tier');
  assert.equal(cmd(l, { type: 'troop_upgrade', troopType: 'slinger', fromTier: 2, count: 1 }).response.code, 'no_troops_in_tier');
  const maxOut = cmd(l, { type: 'troop_upgrade', troopType: 'slinger', fromTier: 1, count: 500 });
  assert.equal(maxOut.ledger.troops.tiers.slinger[1], 0, 'nur vorhandene Soldaten');
  const lvl1 = first({}, 1);
  assert.equal(cmd(lvl1, { type: 'troop_upgrade', troopType: 'slinger', fromTier: 1, count: 1 }).response.code, 'no_upgrade');
});

test('troop_upgrade: Wer auf einem Marsch oder in einer Rallye ist, lässt sich nicht aufwerten', () => {
  const away = (n: number) => withHunt(first(), T0, { slinger: n });
  const upgrade = (l: EconomyLedgerDTO, ctx: any = {}, troopType = 'slinger') =>
    executeEconomyCommand(l, UID, { type: 'troop_upgrade', troopType, fromTier: 1, count: 500 } as any, ctx, T0 + 1000) as any;
  // 20 Schleuderer, 12 auf der Jagd: nur die übrigen 8, bezahlt werden auch nur 8
  const part = upgrade(away(12));
  assert.equal(part.response.trainedCount, 8);
  assert.equal(part.ledger.troops.tiers.slinger[1], 12, 'der Jagdtrupp behält seine Stufe');
  assert.ok(Math.abs(50000 - part.ledger.resources.meat - getTroopUpgradeCost('slinger', 1, 3, 8, []).meat) < 100, String(part.ledger.resources.meat));
  // Rallye, Besatzung, Angriff: vom Server gebundene Soldaten zählen genauso
  const reserved = { heroIds: [], troops: { slinger: 5, clubman: 0, dinorider: 0 } };
  assert.equal(upgrade(away(12), { reserved }).response.trainedCount, 3);
  // Sind alle weg, sagt der Server das und nimmt nichts
  const none = upgrade(away(20));
  assert.equal(none.response.code, 'troops_away');
  assert.equal(none.ledger.troops.jobs.slinger, null);
  assert.equal(none.ledger.troops.tiers.slinger[1], 20);
  // Andere Arten stört das nicht
  assert.equal(upgrade(away(20), {}, 'clubman').response.trainedCount, 10);
});

test('troop_upgrade: Von mehreren Stufen gehen so viele, wie Soldaten dieser Art im Dorf sind', () => {
  const l = first({ troopTiers: { slinger: tiers({ 1: 20, 2: 30 }), clubman: tiers(), dinorider: tiers() } });
  const trained = (away: number) => cmd(withHunt(l, T0, { slinger: away }), { type: 'troop_upgrade', troopType: 'slinger', fromTier: 1, count: 500 }).response.trainedCount;
  assert.equal(trained(35), 15);
  assert.equal(trained(10), 20, 'nicht mehr, als auf der Stufe stehen');
});

test('Beschleuniger-Gegenstand und Saphire für Ausbildung', () => {
  const l = first();
  const s = cmd(l, { type: 'troop_train', troopType: 'slinger', count: 5 }); // kurz
  const a = cmd(s.ledger, { type: 'troop_speedup_item', troopType: 'slinger', itemId: 'speedup5m' }, T0 + 2000);
  assert.equal(a.response.ok, true);
  assert.equal(a.ledger.inventory.speedup5m, 2);
  assert.equal(a.response.completedTraining.length, 1);
  assert.equal(a.ledger.troops.tiers.slinger[3], 5);
  const none = first({ inventory: {} });
  const s2 = cmd(none, { type: 'troop_train', troopType: 'slinger', count: 60 });
  assert.equal(cmd(s2.ledger, { type: 'troop_speedup_item', troopType: 'slinger', itemId: 'speedup5m' }, T0 + 2000).response.code, 'no_item');
  const sap = cmd(cmd(first(), { type: 'troop_train', troopType: 'clubman', count: 60 }).ledger, { type: 'troop_speedup_sapphires', troopType: 'clubman' }, T0 + 1000 + 60_000);
  assert.equal(sap.response.ok, true);
  assert.ok(sap.response.sapphiresSpent > 0);
  assert.equal(sap.response.completedTraining.length, 1);
  const poor = first({ sapphires: 0 });
  const s3 = cmd(poor, { type: 'troop_train', troopType: 'slinger', count: 60 });
  assert.equal(cmd(s3.ledger, { type: 'troop_speedup_sapphires', troopType: 'slinger' }, T0 + 2000).response.code, 'sapphires');
});

test('Speichern/Laden und Befehl ohne Truppen-Konto', () => {
  const l = first();
  const s = cmd(l, { type: 'troop_train', troopType: 'slinger', count: 30 });
  const back = sanitizeLedger(JSON.parse(JSON.stringify(s.ledger)));
  assert.deepEqual(back!.troops!.jobs.slinger, s.ledger.troops!.jobs.slinger);
  assert.equal(back!.troops!.tiers.slinger[1], 20);
  const noTroops = { ...l };
  delete (noTroops as any).troops;
  assert.equal(cmd(noTroops, { type: 'troop_train', troopType: 'slinger', count: 5 }).response.code, 'no_troops');
});
