import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS, type ShadowState } from '../src/server/economyShadow.ts';
import { PersistentWorldStore, type PersistedPlayerSave } from '../src/server/worldStore.ts';
import { SqliteWorldPersistence } from '../src/server/sqlitePersistence.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';
import { CLEAN_START_RESET_VERSION } from '../src/shared/apiTypes.ts';

const T0 = 1_800_000_000_000;
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ashvale-cap-'));

const baseState = (): ShadowState => ({
  resources: { meat: 100, wood: 100, stone: 50, fur: 20 },
  ember: 80,
  morale: 100,
  pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { hunter: { level: 2, workers: 2 }, lumber: { level: 3, workers: 2 }, quarry: { level: 1, workers: 1 }, bonfire: { level: 2, workers: 1 }, hut: { level: 2, workers: 0 } },
});

function templateLedger() {
  const s = baseState();
  const blob = { resources: { ...s.resources }, ember: s.ember, morale: s.morale, pop: { ...s.pop }, buildings: structuredClone(s.buildings), completedTechs: [], fireMode: 'normal', economyInputs: structuredClone(NEUTRAL_INPUTS) };
  const r: any = reconcileEconomy(undefined, blob, [], 'vorlage', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

const save = (uid: string, n: number): PersistedPlayerSave => ({ uid, schemaVersion: 1, tribeName: `Stamm ${n}`, state: { resetVersion: CLEAN_START_RESET_VERSION, n }, updatedAt: T0 + n });

test('SQLite-Speicher: mehr als 500 Spielstände und 5.000 Bücher gehen nicht verloren', () => {
  const dir = tempDir();
  const first = new PersistentWorldStore(new SqliteWorldPersistence(dir));
  const tpl = templateLedger();
  for (let i = 0; i < 650; i++) assert.ok(first.upsertPlayerSave(save(`u${i}`, i)));
  for (let i = 0; i < 5200; i++) first.setEconomyLedger(`u${i}`, { ...structuredClone(tpl), atMs: T0 + i + 1 });
  first.flushSync();
  const second = new PersistentWorldStore(new SqliteWorldPersistence(dir));
  assert.equal(second.playerSaves.size, 650, 'alle Spielstände');
  assert.equal(second.economyLedgers.size, 5200, 'alle Bücher');
});

test('Datei-Speicher (Notausstieg): die alte Obergrenze von 500 Spielständen bleibt erhalten', () => {
  const dir = tempDir();
  const first = new PersistentWorldStore(new FileWorldPersistence(dir));
  for (let i = 0; i < 520; i++) first.upsertPlayerSave(save(`u${i}`, i));
  const w = console.warn;
  console.warn = () => {};
  try {
    first.flushSync();
  } finally {
    console.warn = w;
  }
  const second = new PersistentWorldStore(new FileWorldPersistence(dir));
  assert.equal(second.playerSaves.size, 500);
});
