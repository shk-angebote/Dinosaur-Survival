/**
 * Weltspeicher in einer SQLite-Datenbank (Stufe 2a: Tabellen, nur Geändertes wird geschrieben).
 *
 * Aufteilung des Weltstands:
 * - `players`:   eine Zeile pro Spieler (Siedlung, Spielstand, Wirtschaftsbuch, Profilbild)
 * - `alliances`: eine Zeile pro Allianz (Allianz und Allianz-Chat)
 * - `kv`:        alle übrigen Teile als je ein Eintrag (Dinos, Sammelstellen, Vulkan, Handel, Chat, unbekannte neue Felder ...)
 *
 * Beim Speichern wird jede Zeile in Text umgewandelt und mit dem Stand des letzten Speicherns verglichen. Nur
 * geänderte Zeilen werden geschrieben, entfernte gelöscht, alles in EINER Transaktion. Der Spielcode muss dafür nichts
 * markieren. Das Zusammensetzen beim Laden liefert denselben Gesamtstand wie früher die Datei.
 *
 * Übernahme: Eine Stufe-1-Datenbank (Tabelle `world` mit dem Gesamtstand) oder eine alte `world-state.json` wird beim
 * ersten Start in Tabellen verteilt. Die alte Zeile und die alte Datei bleiben unverändert liegen und werden danach nicht
 * mehr benutzt.
 *
 * Eine defekte Zelle verhindert den Start (mit Angabe der Zeile), statt Daten zu überschreiben. Backups bleiben einfache
 * JSON-Dateien in `data/backups` (alle 30 Minuten, die letzten 48).
 *
 * Benutzt das in Node eingebaute `node:sqlite`, es wird kein zusätzliches Paket gebraucht.
 */

import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import {
  BACKUP_INTERVAL_MS,
  BACKUP_KEEP_COUNT,
  BACKUP_NAME,
  isValidSnapshotText,
  timestampForFileName,
  type LoadedWorldData,
  type WorldPersistence,
} from './worldPersistence.ts';

const BACKUP_ON_START_MIN_AGE_MS = 10 * 60 * 1000;
const SCHEMA_KEY = '__schema';
const SCHEMA_VERSION = '2';

type Json = Record<string, unknown>;
type Cells = Array<string | null>;

const PLAYER_COLS = ['settlement', 'save', 'ledger', 'avatar'] as const;
const ALLIANCE_COLS = ['alliance', 'chat'] as const;

const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): string | null => (v === undefined ? null : JSON.stringify(v));
const same = (a: Cells, b: Cells) => a.length === b.length && a.every((x, i) => x === b[i]);

interface RowPlan {
  table: 'players' | 'alliances' | 'kv';
  key: string;
  cells: Cells;
}

export class SqliteWorldPersistence implements WorldPersistence {
  private readonly dataDir: string;
  private readonly legacyFile: string;
  private readonly backupDir: string;
  private readonly now: () => number;
  private readonly db: DatabaseSync;
  private lastBackupMs = 0;
  /** Zuletzt gespeicherte Zellen je Zeile ("tabelle|schlüssel"). Grundlage für den Vergleich. */
  private cache = new Map<string, Cells>();
  /** Für Tests und Messungen: was das letzte Speichern getan hat. */
  lastWriteStats = { rowsWritten: 0, rowsDeleted: 0 };

  constructor(dataDir: string, options?: { now?: () => number }) {
    this.dataDir = path.resolve(dataDir);
    this.legacyFile = path.join(this.dataDir, 'world-state.json');
    this.backupDir = path.join(this.dataDir, 'backups');
    this.now = options?.now || Date.now;
    fs.mkdirSync(this.dataDir, { recursive: true });
    try {
      this.db = new DatabaseSync(path.join(this.dataDir, 'world.db'));
      this.db.exec(
        'CREATE TABLE IF NOT EXISTS players (uid TEXT PRIMARY KEY, settlement TEXT, save TEXT, ledger TEXT, avatar TEXT);' +
          'CREATE TABLE IF NOT EXISTS alliances (id TEXT PRIMARY KEY, alliance TEXT, chat TEXT);' +
          'CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, json TEXT NOT NULL);'
      );
    } catch (err) {
      throw new Error(
        `Die Welt-Datenbank ${path.join(this.dataDir, 'world.db')} konnte nicht geöffnet werden (${String(err)}). ` +
          'Bitte die Datei nicht löschen, sondern sichern oder umbenennen.'
      );
    }
    this.lastBackupMs = this.readNewestBackupTimeMs();
  }

  // ------------------------------------------------------------------ Laden

  load(): LoadedWorldData | null {
    if (this.readKv(SCHEMA_KEY) === SCHEMA_VERSION) {
      const raw = this.assemble();
      this.backupIfDue(BACKUP_ON_START_MIN_AGE_MS);
      return { raw, source: 'main' };
    }

    // Stufe-1-Datenbank: ein Gesamtstand in der Tabelle `world`.
    const legacyRow = this.legacyWorldRow();
    if (legacyRow !== undefined) {
      if (isValidSnapshotText(legacyRow)) {
        this.writeBackupText(legacyRow); // Sicherheitskopie des Stands vor der Umstellung
        this.saveSnapshot(JSON.parse(legacyRow) as Json);
        console.log('[WorldStore] Welt wurde aus dem Gesamtstand in Tabellen verteilt (die alte Zeile bleibt als Sicherheitskopie liegen).');
        return { raw: legacyRow, source: 'main' };
      }
      console.error('[WorldStore] Der Gesamtstand der Stufe-1-Datenbank ist defekt. Er bleibt unverändert liegen.');
      const backup = this.findNewestValidBackup();
      if (backup) {
        console.warn(`[WorldStore] Stelle die Welt aus dem Backup ${backup.name} wieder her.`);
        this.saveSnapshot(JSON.parse(backup.raw) as Json);
        return { raw: backup.raw, source: 'backup', backupFile: backup.name };
      }
      console.error('[WorldStore] Kein gültiges Backup gefunden, starte mit einer frischen Welt.');
      return null;
    }

    // Leere Datenbank: eine vorhandene alte Weltdatei einmalig übernehmen.
    if (fs.existsSync(this.legacyFile)) {
      let raw = '';
      try {
        raw = fs.readFileSync(this.legacyFile, 'utf8');
      } catch (err) {
        console.error('[WorldStore] Alte Weltdatei nicht lesbar:', err);
      }
      if (isValidSnapshotText(raw)) {
        this.saveSnapshot(JSON.parse(raw) as Json);
        console.log('[WorldStore] Alte Weltdatei wurde in die Datenbank übernommen (die Datei bleibt unverändert liegen).');
        return { raw, source: 'main' };
      }
      console.error('[WorldStore] Alte Weltdatei ist leer oder defekt und wurde nicht übernommen. Sie bleibt unverändert liegen.');
    }
    return null;
  }

  private legacyWorldRow(): string | undefined {
    const t = this.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'world'").get();
    if (!t) return undefined;
    const row = this.db.prepare('SELECT json FROM world WHERE id = 1').get() as { json: string } | undefined;
    return row?.json;
  }

  private readKv(key: string): string | undefined {
    const row = this.db.prepare('SELECT json FROM kv WHERE key = ?').get(key) as { json: string } | undefined;
    return row?.json;
  }

  /** Setzt den Gesamtstand aus den Tabellen zusammen und füllt dabei den Vergleichsspeicher. */
  private assemble(): string {
    const out: Json = {};
    const cache = new Map<string, Cells>();
    const parse = (cell: string | null, where: string): unknown => {
      if (cell === null) return undefined;
      try {
        return JSON.parse(cell);
      } catch {
        throw new Error(
          `Die Welt-Datenbank ist beschädigt: ${where} enthält ungültigen Text. ` +
            'Der Server startet nicht, damit nichts überschrieben wird. Bitte data/world.db sichern und ein Backup aus data/backups einspielen.'
        );
      }
    };

    const settlements: unknown[] = [];
    const playerSaves: Json = {};
    const economyLedgers: Json = {};
    const avatars: Json = {};
    const players = this.db.prepare('SELECT uid, settlement, save, ledger, avatar FROM players ORDER BY rowid').all() as Array<Record<string, string | null>>;
    for (const r of players) {
      const cells: Cells = PLAYER_COLS.map((c) => r[c] ?? null);
      cache.set(`players|${r.uid}`, cells);
      const s = parse(cells[0], `Spieler ${r.uid} (Siedlung)`);
      const sv = parse(cells[1], `Spieler ${r.uid} (Spielstand)`);
      const l = parse(cells[2], `Spieler ${r.uid} (Wirtschaftsbuch)`);
      const a = parse(cells[3], `Spieler ${r.uid} (Profilbild)`);
      if (s !== undefined) settlements.push(s);
      if (sv !== undefined) playerSaves[r.uid as string] = sv;
      if (l !== undefined) economyLedgers[r.uid as string] = l;
      if (a !== undefined) avatars[r.uid as string] = a;
    }

    const alliances: unknown[] = [];
    const allianceChats: Json = {};
    const arows = this.db.prepare('SELECT id, alliance, chat FROM alliances ORDER BY rowid').all() as Array<Record<string, string | null>>;
    for (const r of arows) {
      const cells: Cells = ALLIANCE_COLS.map((c) => r[c] ?? null);
      cache.set(`alliances|${r.id}`, cells);
      const al = parse(cells[0], `Allianz ${r.id}`);
      const ch = parse(cells[1], `Allianz-Chat ${r.id}`);
      if (al !== undefined) alliances.push(al);
      if (ch !== undefined) allianceChats[r.id as string] = ch;
    }

    const kvRows = this.db.prepare('SELECT key, json FROM kv').all() as Array<{ key: string; json: string }>;
    for (const r of kvRows) {
      cache.set(`kv|${r.key}`, [r.json]);
      if (r.key.startsWith('__')) continue;
      out[r.key] = parse(r.json, `Eintrag ${r.key}`);
    }

    // Einträge ohne Spieler bzw. Allianz (Reste) stehen im kv und werden hier angehängt.
    const orphanSettlements = Array.isArray(out.settlements) ? (out.settlements as unknown[]) : [];
    if (settlements.length || orphanSettlements.length) out.settlements = [...settlements, ...orphanSettlements];
    if (Object.keys(playerSaves).length) out.playerSaves = playerSaves;
    if (Object.keys(economyLedgers).length) out.economyLedgers = economyLedgers;
    if (Object.keys(avatars).length) out.avatars = avatars;
    const orphanAlliances = Array.isArray(out.alliances) ? (out.alliances as unknown[]) : [];
    if (alliances.length || orphanAlliances.length) out.alliances = [...alliances, ...orphanAlliances];
    const orphanChats = isObj(out.allianceChats) ? (out.allianceChats as Json) : {};
    if (Object.keys(allianceChats).length || Object.keys(orphanChats).length) out.allianceChats = { ...allianceChats, ...orphanChats };

    this.cache = cache;
    return JSON.stringify(out);
  }

  // ------------------------------------------------------------------ Speichern

  save(raw: string): void {
    this.saveSnapshot(JSON.parse(raw) as Json);
  }

  saveSnapshot(snapshot: Json): void {
    this.backupIfDue(BACKUP_INTERVAL_MS); // sichert den bisherigen Stand, bevor er überschrieben wird

    // 1. Alles in Zeilen umwandeln (kann fehlschlagen, bevor etwas geschrieben wurde).
    const plan = this.planRows(snapshot);
    plan.push({ table: 'kv', key: SCHEMA_KEY, cells: [SCHEMA_VERSION] });

    // 2. Nur Geändertes bestimmen.
    const present = new Set(plan.map((r) => `${r.table}|${r.key}`));
    const toWrite = plan.filter((r) => {
      const prev = this.cache.get(`${r.table}|${r.key}`);
      return !prev || !same(prev, r.cells);
    });
    const toDelete = [...this.cache.keys()].filter((k) => !present.has(k));

    // 3. In einer Transaktion schreiben.
    this.db.exec('BEGIN');
    try {
      for (const r of toWrite) this.upsert(r);
      for (const k of toDelete) {
        const sep = k.indexOf('|');
        this.deleteRow(k.slice(0, sep), k.slice(sep + 1));
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    // 4. Vergleichsspeicher erst nach erfolgreichem Schreiben nachführen.
    for (const r of toWrite) this.cache.set(`${r.table}|${r.key}`, r.cells);
    for (const k of toDelete) this.cache.delete(k);
    // Das Schema-Kennzeichen zählt nicht als "Änderung" für die Statistik, wenn es schon da war.
    this.lastWriteStats = { rowsWritten: toWrite.filter((r) => r.key !== SCHEMA_KEY).length, rowsDeleted: toDelete.length };
  }

  private planRows(snapshot: Json): RowPlan[] {
    const plan: RowPlan[] = [];
    const players = new Map<string, Cells>();
    const ensure = (uid: string): Cells => {
      let c = players.get(uid);
      if (!c) {
        c = [null, null, null, null];
        players.set(uid, c);
      }
      return c;
    };
    const orphanSettlements: unknown[] = [];
    for (const s of Array.isArray(snapshot.settlements) ? snapshot.settlements : []) {
      if (isObj(s) && typeof s.uid === 'string') ensure(s.uid)[0] = text(s);
      else orphanSettlements.push(s);
    }
    const byUid = (field: string, idx: number) => {
      const o = snapshot[field];
      if (!isObj(o)) return;
      for (const [uid, v] of Object.entries(o)) ensure(uid)[idx] = text(v);
    };
    byUid('playerSaves', 1);
    byUid('economyLedgers', 2);
    byUid('avatars', 3);
    for (const [uid, cells] of players) plan.push({ table: 'players', key: uid, cells });

    const alliances = new Map<string, Cells>();
    const orphanAlliances: unknown[] = [];
    for (const a of Array.isArray(snapshot.alliances) ? snapshot.alliances : []) {
      if (isObj(a) && typeof a.allianceId === 'string') alliances.set(a.allianceId, [text(a), null]);
      else orphanAlliances.push(a);
    }
    const orphanChats: Json = {};
    if (isObj(snapshot.allianceChats)) {
      for (const [aid, chat] of Object.entries(snapshot.allianceChats)) {
        const row = alliances.get(aid);
        if (row) row[1] = text(chat);
        else orphanChats[aid] = chat;
      }
    }
    for (const [id, cells] of alliances) plan.push({ table: 'alliances', key: id, cells });

    const handled = new Set(['settlements', 'playerSaves', 'economyLedgers', 'avatars', 'alliances', 'allianceChats']);
    for (const [k, v] of Object.entries(snapshot)) {
      if (handled.has(k) || v === undefined || k.startsWith('__')) continue;
      plan.push({ table: 'kv', key: k, cells: [JSON.stringify(v)] });
    }
    if (orphanSettlements.length) plan.push({ table: 'kv', key: 'settlements', cells: [JSON.stringify(orphanSettlements)] });
    if (orphanAlliances.length) plan.push({ table: 'kv', key: 'alliances', cells: [JSON.stringify(orphanAlliances)] });
    if (Object.keys(orphanChats).length) plan.push({ table: 'kv', key: 'allianceChats', cells: [JSON.stringify(orphanChats)] });
    return plan;
  }

  private upsert(r: RowPlan): void {
    if (r.table === 'players') {
      this.db
        .prepare(
          'INSERT INTO players (uid, settlement, save, ledger, avatar) VALUES (?, ?, ?, ?, ?) ON CONFLICT(uid) DO UPDATE SET settlement = excluded.settlement, save = excluded.save, ledger = excluded.ledger, avatar = excluded.avatar'
        )
        .run(r.key, r.cells[0], r.cells[1], r.cells[2], r.cells[3]);
    } else if (r.table === 'alliances') {
      this.db
        .prepare('INSERT INTO alliances (id, alliance, chat) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET alliance = excluded.alliance, chat = excluded.chat')
        .run(r.key, r.cells[0], r.cells[1]);
    } else {
      this.db.prepare('INSERT INTO kv (key, json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json').run(r.key, r.cells[0] as string);
    }
  }

  private deleteRow(table: string, key: string): void {
    if (table === 'players') this.db.prepare('DELETE FROM players WHERE uid = ?').run(key);
    else if (table === 'alliances') this.db.prepare('DELETE FROM alliances WHERE id = ?').run(key);
    else this.db.prepare('DELETE FROM kv WHERE key = ?').run(key);
  }

  snapshotNow(): void {
    this.backupIfDue(0);
  }

  /** Schließt die Datenbank (für Tests und ein sauberes Beenden). */
  close(): void {
    this.db.close();
  }

  // ------------------------------------------------------------------ Backups

  private listBackupNames(): string[] {
    try {
      return fs
        .readdirSync(this.backupDir)
        .filter((n) => BACKUP_NAME.test(n))
        .sort();
    } catch {
      return [];
    }
  }

  private readNewestBackupTimeMs(): number {
    const names = this.listBackupNames();
    if (names.length === 0) return 0;
    try {
      return fs.statSync(path.join(this.backupDir, names[names.length - 1])).mtimeMs;
    } catch {
      return 0;
    }
  }

  private findNewestValidBackup(): { name: string; raw: string } | null {
    for (const name of this.listBackupNames().reverse()) {
      try {
        const raw = fs.readFileSync(path.join(this.backupDir, name), 'utf8');
        if (isValidSnapshotText(raw)) return { name, raw };
      } catch {
        // nächstes Backup versuchen
      }
    }
    return null;
  }

  private writeBackupText(raw: string): void {
    const nowMs = this.now();
    fs.mkdirSync(this.backupDir, { recursive: true });
    fs.writeFileSync(path.join(this.backupDir, `world-state-${timestampForFileName(nowMs)}.json`), raw, 'utf8');
    this.lastBackupMs = nowMs;
    const names = this.listBackupNames();
    for (const old of names.slice(0, Math.max(0, names.length - BACKUP_KEEP_COUNT))) {
      try {
        fs.unlinkSync(path.join(this.backupDir, old));
      } catch {
        // ignorieren
      }
    }
  }

  private backupIfDue(minAgeMs: number): void {
    try {
      if (this.now() - this.lastBackupMs < minAgeMs) return;
      if (this.readKv(SCHEMA_KEY) !== SCHEMA_VERSION) return; // noch nichts gespeichert
      const raw = this.assemble();
      if (!isValidSnapshotText(raw)) return; // nie einen kaputten Stand als Backup ablegen
      this.writeBackupText(raw);
    } catch (err) {
      // Ein Backup-Fehler darf das Speichern der Welt nie verhindern.
      console.error('[WorldStore] Backup fehlgeschlagen:', err);
    }
  }
}
