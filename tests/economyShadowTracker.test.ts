import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NEUTRAL_INPUTS, projectEconomy, type ShadowState } from '../src/server/economyShadow.ts';
import { EconomyShadowTracker, createFileLogSink, extractShadowSnapshot } from '../src/server/economyShadowTracker.ts';

const T0 = 1_800_000_000_000;
const UID = 'guest_tracker1';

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

/** So sieht der vom Browser gemeldete Spielstand aus (nur die relevanten Felder). */
function blobFrom(state: ShadowState, inputs = NEUTRAL_INPUTS): Record<string, unknown> {
  return {
    resetVersion: 'glut_basalt_clean_start_v4',
    resources: { ...state.resources },
    ember: state.ember,
    morale: state.morale,
    pop: { ...state.pop },
    buildings: structuredClone(state.buildings),
    completedTechs: [...inputs.completedTechs],
    fireMode: inputs.fireMode,
    economyInputs: structuredClone(inputs),
  };
}

function newTracker() {
  const lines: string[] = [];
  const tracker = new EconomyShadowTracker({ log: (l) => lines.push(l) });
  return { tracker, lines };
}

/** Ehrlicher Browser: meldet nach Zeit t genau das, was die Rechnung ergibt. */
function honestBlobAt(fromMs: number, toMs: number, from = baseState()) {
  return blobFrom(projectEconomy(from, NEUTRAL_INPUTS, UID, fromMs, toMs).state);
}

// ------------------------------------------------------------ Einlesen und Absichern der Browser-Daten

test('Einlesen: gültiger Spielstand wird übernommen', () => {
  const snap = extractShadowSnapshot(blobFrom(baseState()));
  assert.ok(snap);
  assert.equal(snap!.state.resources.wood, 100);
  assert.equal(snap!.state.buildings.hunter.level, 2);
  assert.equal(snap!.state.pop.total, 5);
  assert.equal(snap!.inputs.fireMode, 'normal');
});

test('Einlesen: fehlende Pflichtfelder und falsche Typen ergeben null', () => {
  assert.equal(extractShadowSnapshot(null), null);
  assert.equal(extractShadowSnapshot('text'), null);
  assert.equal(extractShadowSnapshot([]), null);
  assert.equal(extractShadowSnapshot({}), null);
  const noRes: any = blobFrom(baseState());
  delete noRes.resources;
  assert.equal(extractShadowSnapshot(noRes), null);
  const badRes: any = blobFrom(baseState());
  badRes.resources.wood = 'viel';
  assert.equal(extractShadowSnapshot(badRes), null);
});

test('Einlesen: unsinnige Zahlen werden begrenzt', () => {
  const blob: any = blobFrom(baseState());
  blob.resources.wood = -500;
  blob.resources.meat = 1e300;
  blob.ember = 999;
  blob.buildings.hunter.level = 9999;
  blob.buildings.hunter.workers = -4;
  blob.pop.total = 1e9;
  blob.economyInputs.vipResProdPct = 1e9;
  blob.economyInputs.hero.meat = -3;
  const snap = extractShadowSnapshot(blob)!;
  assert.equal(snap.state.resources.wood, 0);
  assert.equal(snap.state.resources.meat, 1e12);
  assert.equal(snap.state.ember, 100);
  assert.equal(snap.state.buildings.hunter.level, 25);
  assert.equal(snap.state.buildings.hunter.workers, 0);
  assert.equal(snap.state.pop.total, 10000);
  assert.equal(snap.inputs.vipResProdPct, 200);
  assert.equal(snap.inputs.hero.meat, 0);
});

test('Einlesen: Forschungsliste wird gefiltert und begrenzt, fehlende Gebäude zählen als Stufe 0', () => {
  const blob: any = blobFrom(baseState());
  blob.economyInputs.completedTechs = ['flint', 42, '', 'x'.repeat(100), ...Array.from({ length: 500 }, (_, i) => `t${i}`)];
  const snap = extractShadowSnapshot(blob)!;
  assert.ok(snap.inputs.completedTechs.includes('flint'));
  assert.ok(snap.inputs.completedTechs.length <= 100);
  assert.ok(snap.inputs.completedTechs.every((t) => typeof t === 'string' && t.length > 0 && t.length <= 40));
  assert.deepEqual(snap.state.buildings.warehouse, { level: 0, workers: 0 });
});

// ------------------------------------------------------------ Beobachten

test('Erster Spielstand setzt nur den Ausgangspunkt', () => {
  const { tracker, lines } = newTracker();
  assert.equal(tracker.observe(UID, blobFrom(baseState()), T0), null);
  assert.equal(tracker.trackedPlayers, 1);
  assert.equal(lines.length, 0);
});

test('Ehrlicher Spieler: kein Alarm, nichts im Protokoll', () => {
  const { tracker, lines } = newTracker();
  tracker.observe(UID, blobFrom(baseState()), T0);
  const report = tracker.observe(UID, honestBlobAt(T0, T0 + 3000), T0 + 3000);
  assert.ok(report);
  assert.equal(report!.mode, 'online');
  assert.deepEqual(report!.flags, []);
  assert.equal(lines.length, 0);
  assert.deepEqual({ ...tracker.stats }, { observed: 2, compared: 1, online: 1, offline: 0, flagged: 0, errors: 0 });
});

test('Normale Ausgabe (Bauen) ist unauffällig', () => {
  const { tracker, lines } = newTracker();
  tracker.observe(UID, blobFrom(baseState()), T0);
  const blob: any = honestBlobAt(T0, T0 + 3000);
  blob.resources.wood -= 80;
  const report = tracker.observe(UID, blob, T0 + 3000)!;
  assert.deepEqual(report.flags, []);
  assert.ok((report.spends.wood as number) > 70);
  assert.equal(lines.length, 0);
});

test('Betrug: 1.000.000 Holz aus dem Nichts wird markiert und protokolliert', () => {
  const { tracker, lines } = newTracker();
  tracker.observe(UID, blobFrom(baseState()), T0);
  const blob: any = honestBlobAt(T0, T0 + 3000);
  blob.resources.wood += 1_000_000;
  const report = tracker.observe(UID, blob, T0 + 3000)!;
  assert.ok(report.flags.some((f) => f.startsWith('gain:wood:')));
  assert.equal(lines.length, 1);
  const entry = JSON.parse(lines[0]);
  assert.equal(entry.uid, UID);
  assert.ok(entry.gains.wood > 999_000);
  assert.equal(tracker.stats.flagged, 1);
});

test('Betrug: die Vorausrechnung läuft vom letzten gemeldeten Stand, nicht vom Betrugsstand', () => {
  const { tracker } = newTracker();
  tracker.observe(UID, blobFrom(baseState()), T0);
  const cheat: any = honestBlobAt(T0, T0 + 3000);
  cheat.resources.stone += 5000;
  tracker.observe(UID, cheat, T0 + 3000);
  // Danach meldet der Browser denselben (hohen) Stand weiter ehrlich fort: kein erneuter Alarm
  const afterCheat = extractShadowSnapshot(cheat)!.state;
  const next = tracker.observe(UID, blobFrom(projectEconomy(afterCheat, NEUTRAL_INPUTS, UID, T0 + 3000, T0 + 6000).state), T0 + 6000)!;
  assert.deepEqual(next.flags, []);
});

test('Offline-Zeitraum (10 Minuten) wird als offline erkannt und immer protokolliert', () => {
  const { tracker, lines } = newTracker();
  tracker.observe(UID, blobFrom(baseState()), T0);
  const to = T0 + 10 * 60_000;
  const report = tracker.observe(UID, honestBlobAt(T0, to), to)!;
  assert.equal(report.mode, 'offline');
  assert.equal(lines.length, 1);
  assert.equal(JSON.parse(lines[0]).mode, 'offline');
});

test('Zurücksetzen (Neustart des Stammes) löscht den Ausgangspunkt', () => {
  const { tracker } = newTracker();
  tracker.observe(UID, blobFrom(baseState()), T0);
  assert.equal(tracker.observe(UID, blobFrom(baseState()), T0 + 3000, { reset: true }), null);
  assert.ok(tracker.observe(UID, honestBlobAt(T0 + 3000, T0 + 6000), T0 + 6000));
});

test('Sehr schnell aufeinanderfolgende Spielstände werden nicht verglichen', () => {
  const { tracker } = newTracker();
  tracker.observe(UID, blobFrom(baseState()), T0);
  assert.equal(tracker.observe(UID, blobFrom(baseState()), T0 + 100), null);
  assert.equal(tracker.stats.compared, 0);
});

test('Unbrauchbare Spielstände lösen keinen Fehler aus und löschen den Ausgangspunkt', () => {
  const { tracker } = newTracker();
  tracker.observe(UID, blobFrom(baseState()), T0);
  assert.equal(tracker.observe(UID, { resources: 'kaputt' }, T0 + 3000), null);
  assert.equal(tracker.trackedPlayers, 0);
  assert.equal(tracker.stats.errors, 0);
});

test('Wirft der Spielstand beim Lesen einen Fehler, wird er gezählt und nicht weitergegeben', () => {
  const { tracker, lines } = newTracker();
  const evil = new Proxy({}, { get() { throw new Error('böse'); }, ownKeys() { throw new Error('böse'); } });
  assert.doesNotThrow(() => tracker.observe(UID, evil, T0));
  assert.equal(tracker.stats.errors, 1);
  assert.ok(lines.some((l) => l.startsWith('Fehler in der Schattenrechnung')));
});

test('Speicher ist begrenzt: höchstens 5000 Spieler werden gemerkt', () => {
  const { tracker } = newTracker();
  const blob = blobFrom(baseState());
  for (let i = 0; i < 5100; i++) tracker.observe(`guest_masse_${i}`, blob, T0);
  assert.ok(tracker.trackedPlayers <= 5000);
});

test('Zusammenfassung nach 100 Spielständen', () => {
  const { tracker, lines } = newTracker();
  const blob = blobFrom(baseState());
  for (let i = 0; i < 100; i++) tracker.observe(`guest_sum_${i}`, blob, T0);
  assert.ok(lines.some((l) => l.startsWith('Zusammenfassung: 100 Spielstände')));
});

// ------------------------------------------------------------ Protokolldatei

test('Protokolldatei: Zeilen werden angehängt, große Dateien werden ersetzt', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ashvale-shadowlog-'));
  const sink = createFileLogSink(dir);
  sink('erste Zeile');
  sink('zweite Zeile');
  assert.equal(fs.readFileSync(path.join(dir, 'economy-shadow.log'), 'utf8'), 'erste Zeile\nzweite Zeile\n');

  fs.writeFileSync(path.join(dir, 'economy-shadow.log'), 'x'.repeat(1_100_000));
  sink('nach der Drehung');
  assert.ok(fs.existsSync(path.join(dir, 'economy-shadow.log.old')));
  assert.equal(fs.readFileSync(path.join(dir, 'economy-shadow.log'), 'utf8'), 'nach der Drehung\n');
});

test('Protokolldatei: ein nicht beschreibbarer Ordner wirft keinen Fehler', () => {
  const sink = createFileLogSink('/dev/null/gibt-es-nicht');
  assert.doesNotThrow(() => sink('egal'));
});
