/**
 * Dasselbe Dorf in zwei Tabs oder auf zwei Geräten (28.12.2026): Der alte Stand der einen Seite darf nicht als Ausgabe
 * gebucht werden, sonst verschwinden Belohnungen der anderen.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { isPlayedElsewhere, pageIdOf } from '../src/server/onePlace.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';
import { applyCorrections, applyInventoryCorrections, applySapphireCorrection } from '../src/shared/economyClaims.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const PC = 'seite-am-pc-1';
const PHONE = 'seite-am-handy-1';
const report = (wood: number, sapphires: number, keys: number, slingers: number) => ({
  resources: { meat: 1000, wood, stone: 1000, fur: 1000 }, ember: 92, morale: 100, pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: 5, workers: 0 }, warehouse: { level: 5, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires, vipPoints: 0, stamina: 120,
  troopTiers: { slinger: { 1: slingers }, clubman: {}, dinorider: {} }, heroes: {}, inventory: { rustyKey: keys }, equipmentBag: [],
});
const old = () => report(1000, 100, 2, 10);
const sync = (ledger: EconomyLedgerDTO | undefined, blob: unknown, atMs: number, page?: string, takeOver = false) =>
  reconcileEconomy(ledger, blob, [], 'konto', atMs, { authoritative: true, claimsClosed: true, page, takeOver }) as any;

/** Am PC gespielt und dort belohnt, das Handy kennt nur den alten Stand. */
function rewardedOnPc(): EconomyLedgerDTO {
  const { ledger } = sync(undefined, old(), T0, PC);
  ledger.resources.wood += 5000;
  ledger.sapphires += 500;
  ledger.inventory.rustyKey += 10;
  ledger.troops.tiers.slinger[1] += 40;
  return ledger;
}
const owned = (l: EconomyLedgerDTO) => [Math.round(l.resources.wood / 10) * 10, l.sapphires, l.inventory?.rustyKey, l.troops?.tiers.slinger[1]];

test('Eine Seite, die nicht mehr dran ist, wird abgewiesen und ändert nichts', () => {
  const ledger = rewardedOnPc();
  const r = sync(ledger, old(), T0 + 5000, PHONE);
  assert.deepEqual([r.ok, r.code, r.ledger], [false, 'other_place', undefined]);
  assert.equal(ledger.page, PC);
});

test('Wer das Spiel neu öffnet, übernimmt: Es gilt das Buch, und die Seite wird auf den Buchstand gehoben', () => {
  const r = sync(rewardedOnPc(), old(), T0 + 5000, PHONE, true);
  assert.ok(r.ok);
  assert.deepEqual(owned(r.ledger), [6000, 600, 12, 50]);
  assert.equal(r.ledger.page, PHONE);
  const { corrections, inventoryCorrections, sapphireCorrection, troopCorrections } = r.response;
  assert.equal(Math.round((applyCorrections(old().resources, corrections).wood ?? 0) / 10) * 10, 6000);
  assert.equal(applyInventoryCorrections({ rustyKey: 2 }, inventoryCorrections).rustyKey, 12);
  assert.equal(applySapphireCorrection(100, sapphireCorrection), 600);
  assert.equal(troopCorrections.slinger[1], 40);
  assert.equal(sync(r.ledger, report(6000, 600, 12, 50), T0 + 10_000, PC).code, 'other_place', 'jetzt ist der PC nicht mehr dran');
});

test('Auch zu viel gemeldete Werte bringt die Übernahme auf den Buchstand', () => {
  const r = sync(rewardedOnPc(), report(90_000, 9000, 99, 9000), T0 + 5000, PHONE, true);
  assert.deepEqual(owned(r.ledger), [6000, 600, 12, 50]);
  assert.equal(r.response.sapphireCorrection, 600 - 9000);
  assert.equal(r.response.troopCorrections.slinger[1], 50 - 9000);
});

test('Die Seite, die dran ist, bucht Ausgaben wie bisher', () => {
  const r = sync(rewardedOnPc(), report(4000, 550, 11, 50), T0 + 5000, PC);
  assert.deepEqual(owned(r.ledger), [4000, 550, 11, 50]);
});

test('Seiten ohne Kennung (Bots, vor dem Update geöffnet) gehen weiter, und die Kennung bleibt im Buch', () => {
  const r = sync(rewardedOnPc(), report(6000, 600, 12, 50), T0 + 5000);
  assert.ok(r.ok);
  assert.equal(r.ledger.page, PC);
  assert.equal(sanitizeLedger(JSON.parse(JSON.stringify(r.ledger)))?.page, PC, 'auch nach einem Server-Neustart');
  assert.equal(sanitizeLedger({ ...r.ledger, page: { x: 1 } })?.page, undefined);
});

test('Nur ordentliche Kennungen zählen', () => {
  assert.deepEqual([pageIdOf(PC), pageIdOf('kurz'), pageIdOf('x'.repeat(65)), pageIdOf('mit leer zeichen'), pageIdOf(5)], [PC, undefined, undefined, undefined, undefined]);
  const ledger = rewardedOnPc();
  assert.deepEqual([isPlayedElsewhere(ledger, PHONE, false), isPlayedElsewhere(ledger, PHONE, true), isPlayedElsewhere(ledger, PC, false), isPlayedElsewhere(undefined, PHONE, false)], [true, false, false, false]);
});

test('Server: Abgleich und Speichern prüfen, ob die Seite noch dran ist', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const route = (p: string) => server.slice(server.indexOf(`app.post('${p}'`), server.indexOf('\n  app.', server.indexOf(`app.post('${p}'`) + 10));
  assert.match(route('/api/v1/economy/sync'), /page: pageIdOf\(body\.page\), takeOver: body\.takeOver === true/);
  assert.match(route('/api/v1/economy/sync'), /OTHER_PLACE_CODE \? 409/);
  const save = route('/api/v1/player/save');
  const guard = save.indexOf('isPlayedElsewhere(');
  assert.ok(guard > 0 && guard < save.indexOf('upsertPlayerSave('), 'geprüft wird vor dem Speichern');
});
