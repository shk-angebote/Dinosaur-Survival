import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CLAIM_LIMITS_PER_HOUR,
  CLAIM_WINDOW_MS,
  MAX_CLAIMS_PER_REQUEST,
  MAX_SEEN_CLAIM_IDS,
  reconcileEconomy,
  sanitizeClaims,
  sanitizeLedger,
} from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS, projectEconomy, type ShadowState } from '../src/server/economyShadow.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';

const T0 = 1_800_000_000_000;
const UID = 'guest_buch1';

const baseState = (): ShadowState => ({
  resources: { meat: 100, wood: 100, stone: 50, fur: 20 },
  ember: 80,
  morale: 100,
  pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: {
    hunter: { level: 2, workers: 2 },
    lumber: { level: 3, workers: 2 },
    quarry: { level: 1, workers: 1 },
    bonfire: { level: 2, workers: 1 },
    hut: { level: 2, workers: 0 },
  },
});

function blobFrom(state: ShadowState): Record<string, any> {
  return {
    resources: { ...state.resources },
    ember: state.ember,
    morale: state.morale,
    pop: { ...state.pop },
    buildings: structuredClone(state.buildings),
    completedTechs: [],
    fireMode: 'normal',
    economyInputs: structuredClone(NEUTRAL_INPUTS),
  };
}

/** Das, was ein ehrlicher Browser nach der Zeit von fromMs bis toMs meldet. */
function honestBlob(from: ShadowState, fromMs: number, toMs: number): Record<string, any> {
  return blobFrom(projectEconomy(from, NEUTRAL_INPUTS, UID, fromMs, toMs).state);
}

const opts = { authoritative: true };

/** Erster Abgleich bei T0, danach liefert die Funktion das Buch zurück. */
function startLedger() {
  const first = reconcileEconomy(undefined, blobFrom(baseState()), [], UID, T0, opts);
  assert.ok(first.ok);
  return (first as any).ledger;
}

/** Erwarteter Bestand nach 10 Sekunden reiner Produktion. */
const expectedAfter = (sec: number) => projectEconomy(baseState(), NEUTRAL_INPUTS, UID, T0, T0 + sec * 1000).state;

// ------------------------------------------------------------ Start

test('Erster Abgleich: der gemeldete Stand wird einmalig übernommen', () => {
  const r: any = reconcileEconomy(undefined, blobFrom(baseState()), [{ id: 'a1', reason: 'crate', amounts: { wood: 500 } }], UID, T0, opts);
  assert.equal(r.ok, true);
  assert.equal(r.response.mode, 'initial');
  assert.deepEqual(r.response.resources, baseState().resources);
  assert.deepEqual(r.response.corrections, { meat: 0, wood: 0, stone: 0, fur: 0 });
  assert.deepEqual(r.response.acknowledgedClaimIds, ['a1']);
  assert.equal(r.ledger.atMs, T0);
});

test('Ungültige Wirtschaftsdaten werden abgelehnt', () => {
  for (const bad of [null, 'text', [], {}, { resources: 'x' }]) {
    const r: any = reconcileEconomy(undefined, bad, [], UID, T0, opts);
    assert.equal(r.ok, false);
  }
});

// ------------------------------------------------------------ Produktion, Ausgabe, Betrug

test('Ehrlicher Spieler: Produktion stimmt, kaum Korrektur, nichts Auffälliges', () => {
  const ledger = startLedger();
  const r: any = reconcileEconomy(ledger, honestBlob(baseState(), T0, T0 + 10_000), [], UID, T0 + 10_000, opts);
  assert.equal(r.response.mode, 'online');
  for (const k of ['meat', 'wood', 'stone', 'fur']) assert.ok(Math.abs(r.response.corrections[k]) < 1e-6, k);
  assert.deepEqual(r.diagnostics.surplus, {});
  assert.deepEqual(r.diagnostics.spends, {});
});

test('Ausgabe (Bauen für 16 Holz): der Server folgt dem Browser nach unten', () => {
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  blob.resources.wood -= 16;
  const r: any = reconcileEconomy(ledger, blob, [], UID, T0 + 10_000, opts);
  assert.ok(Math.abs(r.response.resources.wood - blob.resources.wood) < 1e-9);
  assert.ok(r.diagnostics.spends.wood > 15);
  assert.deepEqual(r.diagnostics.surplus, {});
});

test('BETRUG: 5.000 Holz ohne Gutschrift werden abgelehnt und im Browser korrigiert', () => {
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  const honestWood = blob.resources.wood;
  blob.resources.wood += 5000;
  const r: any = reconcileEconomy(ledger, blob, [], UID, T0 + 10_000, opts);
  assert.ok(Math.abs(r.response.resources.wood - honestWood) < 1e-6);
  assert.ok(Math.abs(r.response.corrections.wood + 5000) < 1e-3);
  assert.ok(r.diagnostics.surplus.wood > 4999);
});

test('BETRUG: wiederholtes Aufstocken in jedem Abgleich summiert sich nicht', () => {
  let ledger = startLedger();
  let t = T0;
  for (let i = 0; i < 60; i++) {
    t += 10_000;
    const blob = blobFrom({ ...baseState(), resources: { ...ledger.resources }, ember: ledger.ember, pop: ledger.pop, buildings: ledger.buildings, morale: ledger.morale });
    blob.resources.stone += 500;
    const r: any = reconcileEconomy(ledger, blob, [], UID, t, opts);
    ledger = r.ledger;
  }
  const honest = projectEconomy(baseState(), NEUTRAL_INPUTS, UID, T0, T0 + 600_000).state.resources;
  assert.ok(ledger.resources.stone < honest.stone + 50, `Stein: ${ledger.resources.stone} statt ca. ${honest.stone}`);
});

test('Ressourcen werden nie negativ, auch bei ungültigen Meldungen', () => {
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  blob.resources.fur = -50;
  const r: any = reconcileEconomy(ledger, blob, [], UID, T0 + 10_000, opts);
  assert.ok(r.response.resources.fur >= 0);
});

// ------------------------------------------------------------ Gutschriften

test('Angemeldete Gutschrift (Kiste, +5.000 Holz) wird zugelassen', () => {
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  const expectedWood = blob.resources.wood;
  blob.resources.wood += 5000;
  const r: any = reconcileEconomy(ledger, blob, [{ id: 'k1', reason: 'crate', amounts: { wood: 5000 } }], UID, T0 + 10_000, opts);
  assert.deepEqual(r.response.claimResults, [{ id: 'k1', status: 'approved' }]);
  assert.ok(Math.abs(r.response.resources.wood - (expectedWood + 5000)) < 1e-6);
  assert.deepEqual(r.diagnostics.claimIssues, []);
});

test('Gutschrift über der Obergrenze wird gekürzt, der Rest abgelehnt', () => {
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  const expectedWood = blob.resources.wood;
  blob.resources.wood += 30_000;
  const r: any = reconcileEconomy(ledger, blob, [{ id: 'k2', reason: 'crate', amounts: { wood: 30_000 } }], UID, T0 + 10_000, opts);
  assert.equal(r.response.claimResults[0].status, 'partial');
  assert.ok(Math.abs(r.response.resources.wood - (expectedWood + CLAIM_LIMITS_PER_HOUR.crate)) < 1e-6);
  assert.ok(r.diagnostics.surplus.wood > 4999);
});

test('Das Stunden-Kontingent ist verbraucht, eine weitere Gutschrift wird abgelehnt, nach einer Stunde geht es wieder', () => {
  let ledger = startLedger();
  const cap = CLAIM_LIMITS_PER_HOUR.crate;
  const step = (t: number, id: string, amount: number) => {
    const blob = blobFrom({ ...baseState(), resources: { ...ledger.resources }, ember: ledger.ember, pop: ledger.pop, buildings: ledger.buildings, morale: ledger.morale });
    const r: any = reconcileEconomy(ledger, blob, [{ id, reason: 'crate', amounts: { fur: amount } }], UID, t, opts);
    ledger = r.ledger;
    return r.response.claimResults[0].status;
  };
  assert.equal(step(T0 + 10_000, 'f1', cap), 'approved');
  assert.equal(step(T0 + 20_000, 'f2', 100), 'rejected');
  assert.equal(step(T0 + 10_000 + CLAIM_WINDOW_MS + 1000, 'f3', 100), 'approved');
});

test('Doppelt gesendete Gutschrift (gleiche Kennung) zählt nur einmal', () => {
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  const baseWood = blob.resources.wood;
  blob.resources.wood += 1000;
  const claim = { id: 'dop1', reason: 'hunt_loot', amounts: { wood: 1000 } };
  const first: any = reconcileEconomy(ledger, blob, [claim], UID, T0 + 10_000, opts);
  assert.equal(first.response.claimResults[0].status, 'approved');

  // Wiederholung: der Browser sendet dieselbe Gutschrift erneut und meldet wieder +1000 gegenüber der Erwartung
  const blob2 = blobFrom({ ...baseState(), resources: { ...first.ledger.resources, wood: first.ledger.resources.wood + 1000 }, ember: first.ledger.ember, pop: first.ledger.pop, buildings: first.ledger.buildings, morale: first.ledger.morale });
  const second: any = reconcileEconomy(first.ledger, blob2, [claim], UID, T0 + 20_000, opts);
  assert.equal(second.response.claimResults[0].status, 'duplicate');
  assert.ok(second.response.resources.wood < baseWood + 1000 + 200, 'die Wiederholung wurde nicht erneut gutgeschrieben');
  assert.ok(second.diagnostics.surplus.wood > 900);
});

test('Unbekannter Grund-Code zählt als "other" mit kleiner Obergrenze', () => {
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  blob.resources.meat += 10_000;
  const r: any = reconcileEconomy(ledger, blob, [{ id: 'z1', reason: 'zauberei', amounts: { meat: 10_000 } }], UID, T0 + 10_000, opts);
  assert.equal(r.response.claimResults[0].status, 'partial');
  assert.ok(r.diagnostics.surplus.meat > 9000);
});

test('Gutschrift mit mehreren Rohstoffen wird für jeden einzeln geprüft', () => {
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  const exp = { ...blob.resources };
  for (const k of ['meat', 'wood', 'stone', 'fur']) blob.resources[k] += 450;
  const r: any = reconcileEconomy(ledger, blob, [{ id: 'm1', reason: 'crate', amounts: { meat: 450, wood: 450, stone: 450, fur: 450 } }], UID, T0 + 10_000, opts);
  assert.equal(r.response.claimResults[0].status, 'approved');
  for (const k of ['meat', 'wood', 'stone', 'fur']) assert.ok(Math.abs(r.response.resources[k] - (exp[k] + 450)) < 1e-6);
});

test('Gutschriften einlesen: ungültige werden verworfen, Beträge begrenzt, höchstens 50 pro Abgleich', () => {
  const many = Array.from({ length: 80 }, (_, i) => ({ id: `c${i}`, reason: 'crate', amounts: { wood: 1 } }));
  assert.equal(sanitizeClaims(many).length, MAX_CLAIMS_PER_REQUEST);
  assert.deepEqual(sanitizeClaims('x'), []);
  const claims = sanitizeClaims([
    { reason: 'crate', amounts: { wood: 5 } },
    { id: '', reason: 'crate', amounts: { wood: 5 } },
    { id: 'x'.repeat(100), reason: 'crate', amounts: { wood: 5 } },
    { id: 'ok1', reason: 'crate', amounts: { wood: -5, stone: 'abc', fur: 1e30, meat: 7 } },
    null,
    42,
  ]);
  assert.equal(claims.length, 1);
  assert.deepEqual(claims[0].amounts, { fur: 1e9, meat: 7 });
});

test('Die Liste gesehener Gutschrift-Kennungen bleibt begrenzt', () => {
  let ledger = startLedger();
  let t = T0;
  for (let i = 0; i < 6; i++) {
    t += 10_000;
    const claims = Array.from({ length: 40 }, (_, j) => ({ id: `id_${i}_${j}`, reason: 'other', amounts: {} }));
    const blob = blobFrom({ ...baseState(), resources: { ...ledger.resources }, ember: ledger.ember, pop: ledger.pop, buildings: ledger.buildings, morale: ledger.morale });
    ledger = (reconcileEconomy(ledger, blob, claims, UID, t, opts) as any).ledger;
  }
  assert.ok(ledger.seenClaimIds.length <= MAX_SEEN_CLAIM_IDS);
});

// ------------------------------------------------------------ Zeit, Feuerschalter

test('Abwesenheit (30 Minuten): Offline-Rechnung, ehrlicher Stand bleibt unbeanstandet', () => {
  const ledger = startLedger();
  const to = T0 + 30 * 60_000;
  const r: any = reconcileEconomy(ledger, honestBlob(baseState(), T0, to), [], UID, to, opts);
  assert.equal(r.response.mode, 'offline');
  assert.deepEqual(r.diagnostics.surplus, {});
});

test('Offline: ein erhöhter lastTick-Gewinn (viel mehr als möglich) wird abgelehnt', () => {
  const ledger = startLedger();
  const to = T0 + 30 * 60_000;
  const blob = honestBlob(baseState(), T0, to);
  blob.resources.wood += 200_000;
  const r: any = reconcileEconomy(ledger, blob, [], UID, to, opts);
  assert.ok(r.diagnostics.surplus.wood > 190_000);
  assert.ok(r.response.resources.wood < 100_000);
});

test('Sehr lange Abwesenheit wird auf 7 Tage begrenzt und stürzt nicht ab', () => {
  const ledger = startLedger();
  const r: any = reconcileEconomy(ledger, blobFrom(baseState()), [], UID, T0 + 60 * 24 * 3600 * 1000, opts);
  assert.equal(r.ok, true);
  assert.equal(r.response.mode, 'offline');
});

test('Zeit rückwärts (Server-Uhr-Sprung): keine negative Produktion', () => {
  const ledger = startLedger();
  const r: any = reconcileEconomy(ledger, blobFrom(baseState()), [], UID, T0 - 60_000, opts);
  assert.equal(r.ok, true);
  for (const k of ['meat', 'wood', 'stone', 'fur']) assert.ok(r.response.resources[k] >= 0);
});

test('Feuerschalter aus: der Server folgt dem Browser und korrigiert nichts', () => {
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  blob.resources.wood += 1_000_000;
  const r: any = reconcileEconomy(ledger, blob, [], UID, T0 + 10_000, { authoritative: false });
  assert.equal(r.response.authoritative, false);
  assert.equal(r.response.resources.wood, blob.resources.wood);
  assert.deepEqual(r.response.corrections, { meat: 0, wood: 0, stone: 0, fur: 0 });
  assert.equal(r.ledger.resources.wood, blob.resources.wood);
});

test('Browser-Sicht: nach Anwendung der Korrektur entspricht sein Bestand dem des Servers', () => {
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  blob.resources.stone += 9999;
  const r: any = reconcileEconomy(ledger, blob, [], UID, T0 + 10_000, opts);
  const browserAfter = blob.resources.stone + r.response.corrections.stone;
  assert.ok(Math.abs(browserAfter - r.response.resources.stone) < 1e-3);
});

// ------------------------------------------------------------ Speichern und Laden

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ashvale-buch-'));

test('Das Wirtschaftsbuch überlebt Speichern und Neuladen der Weltdatei', () => {
  const dir = tempDir();
  const store1 = new PersistentWorldStore(new FileWorldPersistence(dir));
  const ledger = startLedger();
  const r: any = reconcileEconomy(ledger, honestBlob(baseState(), T0, T0 + 10_000), [{ id: 'p1', reason: 'crate', amounts: { wood: 10 } }], UID, T0 + 10_000, opts);
  store1.setEconomyLedger(UID, r.ledger);
  store1.flushSync();

  const store2 = new PersistentWorldStore(new FileWorldPersistence(dir));
  const loaded = store2.getEconomyLedger(UID)!;
  assert.ok(loaded);
  assert.equal(loaded.atMs, r.ledger.atMs);
  assert.deepEqual(loaded.resources, r.ledger.resources);
  assert.deepEqual(loaded.seenClaimIds, ['p1']);
  assert.ok(loaded.usage.crate.used.wood >= 10);
});

test('Alte Weltdateien ohne Wirtschaftsbuch laden ohne Fehler', () => {
  const dir = tempDir();
  const store = new PersistentWorldStore(new FileWorldPersistence(dir));
  store.flushSync();
  const raw = JSON.parse(fs.readFileSync(path.join(dir, 'world-state.json'), 'utf8'));
  delete raw.economyLedgers;
  fs.writeFileSync(path.join(dir, 'world-state.json'), JSON.stringify(raw));
  const reloaded = new PersistentWorldStore(new FileWorldPersistence(dir));
  assert.equal(reloaded.economyLedgers.size, 0);
});

test('Kaputte Bücher in der Weltdatei werden übersprungen, gute bleiben', () => {
  const dir = tempDir();
  const store = new PersistentWorldStore(new FileWorldPersistence(dir));
  store.setEconomyLedger('gut', startLedger());
  store.flushSync();
  const raw = JSON.parse(fs.readFileSync(path.join(dir, 'world-state.json'), 'utf8'));
  raw.economyLedgers.kaputt = { atMs: 'x', resources: 5 };
  raw.economyLedgers.leer = null;
  fs.writeFileSync(path.join(dir, 'world-state.json'), JSON.stringify(raw));
  const reloaded = new PersistentWorldStore(new FileWorldPersistence(dir));
  assert.ok(reloaded.getEconomyLedger('gut'));
  assert.equal(reloaded.getEconomyLedger('kaputt'), undefined);
  assert.equal(reloaded.getEconomyLedger('leer'), undefined);
});

test('sanitizeLedger: Unbrauchbares ergibt null, Übertriebenes wird begrenzt', () => {
  assert.equal(sanitizeLedger(null), null);
  assert.equal(sanitizeLedger('x'), null);
  assert.equal(sanitizeLedger({}), null);
  const good: any = structuredClone(startLedger());
  good.resources.wood = 1e300;
  good.usage = { crate: { windowStartMs: T0, used: { meat: -5, wood: 'x', stone: 3, fur: 1e300 } } };
  const out = sanitizeLedger(good)!;
  assert.equal(out.resources.wood, 1e12);
  assert.equal(out.usage.crate.used.meat, 0);
  assert.equal(out.usage.crate.used.wood, 0);
  assert.equal(out.usage.crate.used.stone, 3);
});

test('Zurücksetzen des Stammes löscht das Wirtschaftsbuch', () => {
  const store = new PersistentWorldStore(new FileWorldPersistence(tempDir()));
  store.setEconomyLedger(UID, startLedger());
  store.resetPlayerWorldState(UID);
  assert.equal(store.getEconomyLedger(UID), undefined);
});

test('Übertragung eines Gast-Kontos auf ein Google-Konto nimmt das Wirtschaftsbuch mit', () => {
  const store = new PersistentWorldStore(new FileWorldPersistence(tempDir()));
  const ledger = startLedger();
  store.setEconomyLedger('guest_alt', ledger);
  store.migrateGuestToVerifiedUid('guest_alt', 'google_neu');
  assert.equal(store.getEconomyLedger('guest_alt'), undefined);
  assert.deepEqual(store.getEconomyLedger('google_neu')?.resources, ledger.resources);
});

test('Neue Grundcodes (Vulkan, Heldenhöhle, Postfach) haben eigene Limits statt "other"', () => {
  for (const code of ['volcano_loot', 'hero_cave', 'mailbox']) {
    assert.ok(CLAIM_LIMITS_PER_HOUR[code] >= CLAIM_LIMITS_PER_HOUR.other, code);
  }
  const ledger = startLedger();
  const blob = honestBlob(baseState(), T0, T0 + 10_000);
  blob.resources.meat += 1_050;
  const r: any = reconcileEconomy(ledger, blob, [{ id: 'v1', reason: 'volcano_loot', amounts: { meat: 1_050 } }], UID, T0 + 10_000, opts);
  assert.equal(r.response.claimResults[0].status, 'approved');
});

test('M5: Postfach- und Geschenkcode-Claims sind stark begrenzt (Geschenkcodes laufen nur noch über den Server-Befehl)', () => {
  assert.equal(CLAIM_LIMITS_PER_HOUR.gift_code, 0);
  assert.ok(CLAIM_LIMITS_PER_HOUR.mailbox <= 500);
});
