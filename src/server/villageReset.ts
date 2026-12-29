/**
 * Zurücksetzen durch die Verwaltung (docs/verwaltung.md): Kennungen gegen alte Spielstände und die Sicherung davor.
 *
 * Jedes Gerät merkt sich sein Dorf. Ohne Kennung käme es nach dem Zurücksetzen von dort wieder. Deshalb merkt sich die Welt je Dorf
 * eine Kennung und weist jede Anfrage ab, die sie nicht nennt. Das Gerät verwirft dann seinen Stand und kennt sie ab da.
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { RESET_MARK } from '../shared/villageReset.ts';
import { isValidSnapshotText } from './worldPersistence.ts';

export type ResetMarks = Record<string, string>;
/** Eigener Ordner: Aus `backups` verschwindet alles nach etwa einem Tag. */
export const RESET_BACKUP_DIR = 'reset-sicherungen';

export const newResetMark = (): string => randomBytes(12).toString('hex');

export function loadResetMarks(raw: unknown): ResetMarks {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([uid, mark]) => uid && typeof mark === 'string' && RESET_MARK.test(mark)));
}

/** Kommt die Anfrage von einem Gerät, das vom Zurücksetzen noch nichts weiß? Dann die Kennung, sonst null. */
export function unseenReset(marks: ResetMarks, uid: string, header: unknown): string | null {
  const mark = Object.hasOwn(marks, uid) ? marks[uid] : undefined;
  if (!mark) return null;
  return typeof header === 'string' && header.split(',').includes(mark) ? null : mark;
}

/** Schreibt den ganzen Weltstand in eine neue Datei und liest ihn zur Kontrolle zurück. Wirft, wenn etwas nicht stimmt. */
export function writeResetBackup(dataDir: string, label: string, snapshot: string, nowMs: number): string {
  const dir = path.join(dataDir, RESET_BACKUP_DIR);
  fs.mkdirSync(dir, { recursive: true });
  const name = `${new Date(nowMs).toISOString().replace(/[:.]/g, '-')}-${label.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60)}.json`;
  const file = path.join(dir, name);
  fs.writeFileSync(file, snapshot, { encoding: 'utf8', flag: 'wx' });
  const written = fs.readFileSync(file, 'utf8');
  if (written !== snapshot || !isValidSnapshotText(written)) throw new Error('Reset backup is not readable.');
  return name;
}

/**
 * Setzt die ganze Welt zurück: erst sichern, dann die Briefe beiseitelegen, dann den leeren Weltstand schreiben.
 * Wirft, wenn etwas nicht klappt; dann ist alles wie vorher.
 */
export function resetWholeWorld(o: { dataDir: string; snapshot: string; writeFresh: () => void; nowMs: number }): string {
  const name = writeResetBackup(o.dataDir, 'welt', o.snapshot, o.nowMs);
  const mail = path.join(o.dataDir, 'mail');
  const kept = path.join(o.dataDir, RESET_BACKUP_DIR, name.replace(/\.json$/, '-mail'));
  const hasMail = fs.existsSync(mail);
  if (hasMail) fs.renameSync(mail, kept);
  try {
    o.writeFresh();
  } catch (err) {
    if (hasMail) fs.renameSync(kept, mail);
    throw err;
  }
  return name;
}
