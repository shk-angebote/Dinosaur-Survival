/**
 * Dateispeicher für die Server-Welt mit Schutz vor Datenverlust.
 *
 * Aufgaben:
 * - Speichern: erst in eine Hilfsdatei schreiben, dann umbenennen (ein Absturz mitten im Schreiben
 *   zerstört die Hauptdatei nicht).
 * - Backups: automatisch in data/backups, höchstens alle 30 Minuten, die letzten 48 bleiben erhalten.
 * - Laden: Ist die Hauptdatei kaputt oder leer, wird sie NICHT überschrieben. Sie wird unter einem
 *   neuen Namen aufgehoben (world-state.defekt-<Zeit>.json), und der Server versucht es mit dem
 *   neuesten gültigen Backup.
 * - Fehlt die Hauptdatei ganz, startet eine frische Welt (so funktioniert ein bewusstes Zurücksetzen,
 *   indem man die Datei umbenennt). Backups werden dann nicht automatisch zurückgespielt.
 *
 * Diese Klasse kennt den Inhalt der Welt nicht, sie verwaltet nur den Text der Datei. Dadurch kann sie
 * später durch eine Datenbank ersetzt werden, ohne die Spielregeln anzufassen.
 */

import fs from 'fs';
import path from 'path';

export interface LoadedWorldData {
  raw: string;
  source: 'main' | 'backup';
  backupFile?: string;
}

export interface WorldPersistence {
  /** Gibt null zurück, wenn keine gespeicherte Welt existiert. Wirft nur bei einem nicht lösbaren Fehler. */
  load(): LoadedWorldData | null;
  save(raw: string): void;
  /** Optional: speichert den Weltstand als Objekt. Der Tabellen-Speicher schreibt damit nur Geändertes. */
  saveSnapshot?(snapshot: Record<string, unknown>): void;
  /** Legt sofort ein Backup des aktuellen Hauptstands an (falls gültig). */
  snapshotNow(): void;
}

export const BACKUP_KEEP_COUNT = 48;
export const BACKUP_INTERVAL_MS = 30 * 60 * 1000;
const BACKUP_ON_START_MIN_AGE_MS = 10 * 60 * 1000;
export const BACKUP_NAME = /^world-state-\d{4}-\d{2}-\d{2}T[\d-]+Z\.json$/;

export function isValidSnapshotText(raw: string): boolean {
  if (!raw || !raw.trim()) return false;
  try {
    const value = JSON.parse(raw);
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  } catch {
    return false;
  }
}

export function timestampForFileName(ms: number): string {
  return new Date(ms).toISOString().replace(/[:.]/g, '-');
}

export class FileWorldPersistence implements WorldPersistence {
  private readonly dataDir: string;
  private readonly stateFile: string;
  private readonly tempFile: string;
  private readonly backupDir: string;
  private readonly now: () => number;
  private lastBackupMs = 0;

  constructor(dataDir: string, options?: { now?: () => number }) {
    this.dataDir = path.resolve(dataDir);
    this.stateFile = path.join(this.dataDir, 'world-state.json');
    this.tempFile = path.join(this.dataDir, 'world-state.json.tmp');
    this.backupDir = path.join(this.dataDir, 'backups');
    this.now = options?.now || Date.now;
    this.lastBackupMs = this.readNewestBackupTimeMs();
  }

  load(): LoadedWorldData | null {
    if (!fs.existsSync(this.stateFile)) return null;

    let raw = '';
    try {
      raw = fs.readFileSync(this.stateFile, 'utf8');
    } catch (err) {
      console.error('[WorldStore] Hauptdatei nicht lesbar:', err);
    }

    if (isValidSnapshotText(raw)) {
      this.backupIfDue(BACKUP_ON_START_MIN_AGE_MS);
      return { raw, source: 'main' };
    }

    // Hauptdatei ist leer oder kaputt: aufheben statt überschreiben.
    const quarantineName = `world-state.defekt-${timestampForFileName(this.now())}.json`;
    const quarantinePath = path.join(this.dataDir, quarantineName);
    try {
      fs.renameSync(this.stateFile, quarantinePath);
    } catch (err) {
      // Ohne Aufheben dürfen wir nicht weitermachen, sonst würde die Datei beim nächsten Speichern überschrieben.
      throw new Error(
        `Die Weltdatei ist defekt und konnte nicht beiseitegelegt werden (${String(err)}). ` +
          `Bitte die Datei ${this.stateFile} von Hand sichern oder umbenennen.`
      );
    }
    console.error(
      `[WorldStore] Weltdatei war leer oder defekt. Sie wurde aufgehoben als ${quarantinePath}.`
    );

    const backup = this.findNewestValidBackup();
    if (backup) {
      console.warn(`[WorldStore] Stelle die Welt aus dem Backup ${backup.name} wieder her.`);
      return { raw: backup.raw, source: 'backup', backupFile: backup.name };
    }
    console.error('[WorldStore] Kein gültiges Backup gefunden, starte mit einer frischen Welt.');
    return null;
  }

  save(raw: string): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.backupIfDue(BACKUP_INTERVAL_MS); // sichert den bisherigen Stand, bevor er überschrieben wird
    fs.writeFileSync(this.tempFile, raw, 'utf8');
    fs.renameSync(this.tempFile, this.stateFile);
  }

  snapshotNow(): void {
    this.backupIfDue(0);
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
    const names = this.listBackupNames().reverse();
    for (const name of names) {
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
      if (!fs.existsSync(this.stateFile)) return;
      const current = fs.readFileSync(this.stateFile, 'utf8');
      if (!isValidSnapshotText(current)) return; // nie eine kaputte Datei als Backup ablegen
      fs.mkdirSync(this.backupDir, { recursive: true });
      const target = path.join(this.backupDir, `world-state-${timestampForFileName(nowMs)}.json`);
      fs.writeFileSync(target, current, 'utf8');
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
