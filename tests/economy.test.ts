import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';
import {
  createEmptyEconomyState,
  getPlayerEconomyState,
  setPlayerEconomyState,
} from '../src/server/economy.ts';

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ashvale-econ-test-'));

// ─── 1. createEmptyEconomyState ───────────────────────────────────────────────

test('createEmptyEconomyState: Startressourcen vorhanden, keine Gebäude/Warteschlange', () => {
  const state = createEmptyEconomyState(1_000_000);
  assert.equal(state.resources.wood, 160);
  assert.equal(state.resources.stone, 50);
  assert.equal(state.resources.meat, 100);
  assert.equal(state.resources.fur, 35);
  assert.deepEqual(state.buildings, {});
  assert.deepEqual(state.queues.builds, []);
  assert.equal(state.lastUpdatedAt, 1_000_000);
});

// ─── 2. getPlayerEconomyState ─────────────────────────────────────────────────

test('getPlayerEconomyState: gibt vorhandenen Zustand unveraendert zurueck', () => {
  const existing = createEmptyEconomyState(500);
  existing.buildings.bonfire = { level: 3, workers: 2 };
  const result = getPlayerEconomyState(existing, 999);
  assert.equal(result.buildings.bonfire.level, 3);
  assert.equal(result.lastUpdatedAt, 500);
});

test('getPlayerEconomyState: gibt leeren Zustand wenn undefined uebergeben wird', () => {
  const result = getPlayerEconomyState(undefined, 1_000_000);
  assert.equal(result.resources.wood, 160);
  assert.deepEqual(result.buildings, {});
  assert.deepEqual(result.queues.builds, []);
  assert.equal(result.lastUpdatedAt, 1_000_000);
});

// ─── 3. setPlayerEconomyState ─────────────────────────────────────────────────

test('setPlayerEconomyState: aktualisiert lastUpdatedAt auf Date.now()', () => {
  const before = Date.now();
  const existing = createEmptyEconomyState(100);
  const next = createEmptyEconomyState(200);
  next.buildings.lumber = { level: 1, workers: 1 };
  const result = setPlayerEconomyState(existing, next);
  assert.equal(result.lastUpdatedAt >= before, true);
  assert.equal(result.buildings.lumber.level, 1);
});

// ─── 4. Alte Weltdateien ohne economy-Feld laden ──────────────────────────────

test('Alte Weltdatei ohne economy: getPlayerEconomy liefert leere Startstruktur', () => {
  const dir = tempDir();
  // Weltdatei OHNE economy-Feld schreiben (simuliert alte Datei)
  const snapshot = {
    version: 1,
    resetVersion: 'glut_basalt_clean_start_v4',
    savedAt: Date.now(),
    settlements: [
      {
        uid: 'old_player',
        tribeName: 'Altstamm',
        bonfireLevel: 5,
        power: 800,
        tileX: 10,
        tileY: 12,
        chunkKey: '0_0',
        updatedAt: Date.now(),
      },
    ],
    chatHistory: [],
    playerSaves: {
      old_player: {
        uid: 'old_player',
        schemaVersion: 1,
        tribeName: 'Altstamm',
        state: { resetVersion: 'glut_basalt_clean_start_v4' },
        updatedAt: Date.now(),
      },
    },
  };
  fs.writeFileSync(path.join(dir, 'world-state.json'), JSON.stringify(snapshot));

  const store = new PersistentWorldStore(new FileWorldPersistence(dir));
  const economy = store.getPlayerEconomy('old_player');
  assert.equal(economy.resources.wood, 160);
  assert.deepEqual(economy.buildings, {});
  assert.deepEqual(economy.queues.builds, []);
});

// ─── 5. Wirtschaftsdaten ueberleben Speichern und Neuladen ────────────────────

test('Wirtschaftsdaten ueberleben Speichern und Neuladen der Weltdatei', () => {
  const dir = tempDir();

  // Ersten Store anlegen und Wirtschaftsdaten setzen
  const store1 = new PersistentWorldStore(new FileWorldPersistence(dir));

  // Direkt in playerSaves eintragen (so würde es 9b später tun)
  const economy = createEmptyEconomyState(Date.now());
  economy.buildings.bonfire = { level: 2, workers: 1 };
  economy.buildings.lumber = { level: 1, workers: 0 };
  economy.queues.builds.push({
    buildingKey: 'quarry',
    startedAt: Date.now(),
    completesAt: Date.now() + 60_000,
  });
  store1.playerSaves.set('econ_player', {
    uid: 'econ_player',
    schemaVersion: 1,
    tribeName: 'Wirtschaftsstamm',
    state: { resetVersion: 'glut_basalt_clean_start_v4' },
    economy,
    updatedAt: Date.now(),
  });
  store1.flushSync();

  // Zweiten Store aus derselben Datei laden
  const store2 = new PersistentWorldStore(new FileWorldPersistence(dir));
  const loaded = store2.getPlayerEconomy('econ_player');

  assert.equal(loaded.buildings.bonfire.level, 2);
  assert.equal(loaded.buildings.bonfire.workers, 1);
  assert.equal(loaded.buildings.lumber.level, 1);
  assert.equal(loaded.queues.builds.length, 1);
  assert.equal(loaded.queues.builds[0].buildingKey, 'quarry');
  assert.equal(loaded.resources.wood, 160);
});

// ─── 6. Spieler ohne economy-Feld bekommt leere Struktur ─────────────────────

test('Spieler existiert aber hat keine economy: leere Startstruktur', () => {
  const dir = tempDir();
  const store = new PersistentWorldStore(new FileWorldPersistence(dir));
  store.playerSaves.set('no_econ', {
    uid: 'no_econ',
    schemaVersion: 1,
    tribeName: 'NurBrowser',
    state: { resetVersion: 'glut_basalt_clean_start_v4' },
    updatedAt: Date.now(),
  });
  const economy = store.getPlayerEconomy('no_econ');
  assert.equal(economy.resources.wood, 160);
  assert.deepEqual(economy.buildings, {});
  assert.deepEqual(economy.queues.builds, []);
});
