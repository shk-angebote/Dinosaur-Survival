/**
 * Weltspeicher in einer SQLite-Datenbank (Stufe 1).
 *
 * Gleiche Aufgabe wie `FileWorldPersistence`, aber:
 * - Speichern geschieht in einer Transaktion: Entweder der neue Stand ist komplett da oder der alte bleibt.
 * - Die Welt liegt weiter als ein Gesamtstand (JSON-Text) in einer Tabelle. Das Speichern einzelner Spieler
 *   folgt in einer späteren Stufe.
 * - Beim ersten Start wird eine vorhandene `world-state.json` übernommen. Sie wird nicht verändert und nicht
 *   gelöscht. Danach gilt nur noch die Datenbank.
 * - Ist der Datenbankeintrag defekt, wird er in die Tabelle `quarantine` verschoben (nicht gelöscht), und der
 *   Server versucht es mit dem neuesten gültigen Backup.
 * - Backups bleiben einfache JSON-Dateien in `data/backups` (alle 30 Minuten, die letzten 48). So sind sie auch
 *   lesbar, wenn die Datenbank selbst einmal beschädigt wäre.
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

export class SqliteWorldPersistence implements WorldPersistence {
  private readonly dataDir: string;
  private readonly legacyFile: string;
  private readonly backupDir: string;
  private readonly now: () => number;
  private readonly db: DatabaseSync;
  private lastBackupMs = 0;

  constructor(dataDir: string, options?: { now?: () => number }) {
    this.dataDir = path.resolve(dataDir);
    this.legacyFile = path.join(this.dataDir, 'world-state.json');
    this.backupDir = path.join(this.dataDir, 'backups');
    this.now = options?.now || Date.now;
    fs.mkdirSync(this.dataDir, { recursive: true });
    try {
      this.db = new DatabaseSync(path.join(this.dataDir, 'world.db'));
      this.db.exec(
        'CREATE TABLE IF NOT EXISTS world (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL, saved_at INTEGER NOT NULL);' +
          'CREATE TABLE IF NOT EXISTS quarantine (id INTEGER PRIMARY KEY AUTOINCREMENT, json TEXT, moved_at INTEGER NOT NULL);'
      );
    } catch (err) {
      throw new Error(
        `Die Welt-Datenbank ${path.join(this.dataDir, 'world.db')} konnte nicht geöffnet werden (${String(err)}). ` +
          'Bitte die Datei nicht löschen, sondern sichern oder umbenennen.'
      );
    }
    this.lastBackupMs = this.readNewestBackupTimeMs();
  }

  load(): LoadedWorldData | null {
    const row = this.db.prepare('SELECT json FROM world WHERE id = 1').get() as { json: string } | undefined;

    if (row) {
      if (isValidSnapshotText(row.json)) {
        this.backupIfDue(BACKUP_ON_START_MIN_AGE_MS);
        return { raw: row.json, source: 'main' };
      }
      // Eintrag defekt: aufheben statt überschreiben.
      this.db.exec('BEGIN');
      try {
        this.db.prepare('INSERT INTO quarantine (json, moved_at) VALUES (?, ?)').run(row.json, this.now());
        this.db.prepare('DELETE FROM world WHERE id = 1').run();
        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw new Error(`Der defekte Welt-Eintrag konnte nicht beiseitegelegt werden (${String(err)}).`);
      }
      console.error('[WorldStore] Welt-Eintrag in der Datenbank war defekt und wurde in die Tabelle quarantine verschoben.');
      const backup = this.findNewestValidBackup();
      if (backup) {
        console.warn(`[WorldStore] Stelle die Welt aus dem Backup ${backup.name} wieder her.`);
        return { raw: backup.raw, source: 'backup', backupFile: backup.name };
      }
      console.error('[WorldStore] Kein gültiges Backup gefunden, starte mit einer frischen Welt.');
      return null;
    }

    // Datenbank ist leer: eine vorhandene alte Weltdatei einmalig übernehmen.
    if (fs.existsSync(this.legacyFile)) {
      let raw = '';
      try {
        raw = fs.readFileSync(this.legacyFile, 'utf8');
      } catch (err) {
        console.error('[WorldStore] Alte Weltdatei nicht lesbar:', err);
      }
      if (isValidSnapshotText(raw)) {
        this.writeRow(raw);
        console.log('[WorldStore] Alte Weltdatei wurde in die Datenbank übernommen (die Datei bleibt unverändert liegen).');
        return { raw, source: 'main' };
      }
      console.error('[WorldStore] Alte Weltdatei ist leer oder defekt und wurde nicht übernommen. Sie bleibt unverändert liegen.');
    }
    return null;
  }

  save(raw: string): void {
    this.backupIfDue(BACKUP_INTERVAL_MS); // sichert den bisherigen Stand, bevor er überschrieben wird
    this.writeRow(raw);
  }

  snapshotNow(): void {
    this.backupIfDue(0);
  }

  private writeRow(raw: string): void {
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare('INSERT INTO world (id, json, saved_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, saved_at = excluded.saved_at')
        .run(raw, this.now());
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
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

  private backupIfDue(minAgeMs: number): void {
    try {
      const nowMs = this.now();
      if (nowMs - this.lastBackupMs < minAgeMs) return;
      const row = this.db.prepare('SELECT json FROM world WHERE id = 1').get() as { json: string } | undefined;
      if (!row || !isValidSnapshotText(row.json)) return; // nie einen kaputten Stand als Backup ablegen
      fs.mkdirSync(this.backupDir, { recursive: true });
      fs.writeFileSync(path.join(this.backupDir, `world-state-${timestampForFileName(nowMs)}.json`), row.json, 'utf8');
      this.lastBackupMs = nowMs;
      const names = this.listBackupNames();
      for (const old of names.slice(0, Math.max(0, names.length - BACKUP_KEEP_COUNT))) {
        try {
          fs.unlinkSync(path.join(this.backupDir, old));
        } catch {
          // ignorieren
        }
      }
    } catch (err) {
      // Ein Backup-Fehler darf das Speichern der Welt nie verhindern.
      console.error('[WorldStore] Backup fehlgeschlagen:', err);
    }
  }
}
