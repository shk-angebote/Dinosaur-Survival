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

const mailOf = (backup: string) => backup.replace(/\.json$/, '-mail');

/**
 * Tauscht den Weltstand aus: erst sichern, dann die Briefe beiseitelegen, dann den neuen Stand schreiben.
 * `mailFrom` = Ordner mit den Briefen des neuen Stands. Wirft, wenn etwas nicht klappt; dann ist alles wie vorher.
 */
function swapWorld(o: { dataDir: string; label: string; snapshot: string; write: () => void; nowMs: number; mailFrom?: string }): string {
  const name = writeResetBackup(o.dataDir, o.label, o.snapshot, o.nowMs);
  const mail = path.join(o.dataDir, 'mail');
  const kept = path.join(o.dataDir, RESET_BACKUP_DIR, mailOf(name));
  const hasMail = fs.existsSync(mail);
  if (hasMail) fs.renameSync(mail, kept);
  try {
    if (o.mailFrom) fs.cpSync(o.mailFrom, mail, { recursive: true });
    o.write();
  } catch (err) {
    if (o.mailFrom) fs.rmSync(mail, { recursive: true, force: true });
    if (hasMail) fs.renameSync(kept, mail);
    throw err;
  }
  return name;
}

/** Setzt die ganze Welt zurück. */
export const resetWholeWorld = (o: { dataDir: string; snapshot: string; writeFresh: () => void; nowMs: number }): string =>
  swapWorld({ ...o, label: 'welt', write: o.writeFresh });

const BACKUP_NAME = /^(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z-(welt|vorher|dorf-[A-Za-z0-9_-]+)\.json$/;

/** Alle Sicherungen, neueste zuerst. `label`: welt, vorher (vor einem Zurückholen) oder dorf-<Kennung>. */
export function listResetBackups(dataDir: string): { name: string; atMs: number; label: string }[] {
  const dir = path.join(dataDir, RESET_BACKUP_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).flatMap((name) => {
    const m = BACKUP_NAME.exec(name);
    return m ? [{ name, atMs: Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`), label: m[6] }] : [];
  }).sort((a, b) => b.atMs - a.atMs);
}

/** Holt eine Sicherung zurück. Den heutigen Stand sichert es vorher, das Zurückholen lässt sich also selbst zurücknehmen. */
export function restoreWholeWorld(o: { dataDir: string; name: string; snapshot: string; writeRestored: (raw: string) => void; nowMs: number }): string {
  if (!listResetBackups(o.dataDir).some((b) => b.name === o.name)) throw new Error('Unknown reset backup.');
  const file = path.join(o.dataDir, RESET_BACKUP_DIR, o.name);
  const raw = fs.readFileSync(file, 'utf8');
  if (!isValidSnapshotText(raw)) throw new Error('Reset backup is not readable.');
  const mailFrom = mailOf(file);
  // Nach dem Zurücksetzen eines Dorfs blieben die Briefe, dort gibt es keinen Ordner: Dann gelten die Briefe von heute
  if (!fs.existsSync(mailFrom)) {
    const name = writeResetBackup(o.dataDir, 'vorher', o.snapshot, o.nowMs);
    o.writeRestored(raw);
    return name;
  }
  return swapWorld({ ...o, label: 'vorher', write: () => o.writeRestored(raw), mailFrom });
}
