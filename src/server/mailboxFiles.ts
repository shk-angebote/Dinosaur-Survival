/**
 * Postfächer als eine Datei je Spieler (data/mail), damit die Weltdatei klein bleibt.
 * Eine defekte Datei wird aufgehoben, nicht überschrieben.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { MailEntry } from '../shared/mailboxStore.ts';
import { MAIL_MAX, sanitizeMail } from '../shared/mailSync.ts';

const MAX_DELETED_IDS = 500;

export interface Mailbox {
  /** Steigt bei jeder Änderung, damit der Browser Unverändertes nicht neu laden muss. */
  rev: number;
  entries: MailEntry[];
  /** Gelöschte Kennungen, damit ein zweites Gerät sie nicht zurückbringt. */
  deleted: string[];
}

export interface MailSyncInput {
  upsert: unknown[];
  remove: unknown[];
}

const empty = (): Mailbox => ({ rev: 0, entries: [], deleted: [] });

/** Neueste zuerst, höchstens MAIL_MAX. */
const trim = (entries: MailEntry[]) => entries.sort((a, b) => b.createdAt - a.createdAt).slice(0, MAIL_MAX);

export class MailboxFiles {
  /** Die Welt wurde zurückgesetzt: Der alte Prozess schreibt keine Briefe mehr. */
  closed = false;

  constructor(private readonly dir: string) {}

  private file(uid: string): string {
    return path.join(this.dir, `${createHash('sha256').update(uid).digest('hex').slice(0, 40)}.json`);
  }

  load(uid: string): Mailbox {
    const file = this.file(uid);
    if (!fs.existsSync(file)) return empty();
    try {
      const box = JSON.parse(fs.readFileSync(file, 'utf8')) as Mailbox;
      if (!Array.isArray(box.entries) || !Array.isArray(box.deleted)) throw new Error('Unbekannter Aufbau');
      return box;
    } catch (err) {
      const aside = file.replace(/\.json$/, `.defekt-${Date.now()}.json`);
      fs.renameSync(file, aside);
      console.error(`[Postfach] Defekte Datei aufgehoben als ${aside}:`, err);
      return empty();
    }
  }

  private save(uid: string, box: Mailbox): Mailbox {
    if (this.closed) return box;
    fs.mkdirSync(this.dir, { recursive: true });
    const file = this.file(uid);
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(box), 'utf8');
    fs.renameSync(`${file}.tmp`, file);
    return box;
  }

  sync(uid: string, input: MailSyncInput): Mailbox {
    const box = this.load(uid);
    const before = JSON.stringify([box.entries, box.deleted]);
    const byId = new Map(box.entries.map((m) => [m.id, m]));
    const deleted = new Set(box.deleted);

    for (const raw of input.upsert) {
      const mail = sanitizeMail(raw);
      if (!mail || deleted.has(mail.id)) continue;
      const old = byId.get(mail.id);
      if (!old) {
        byId.set(mail.id, mail);
        continue;
      }
      const next: MailEntry = { ...old, read: mail.read, starred: mail.starred };
      if (old.rewards && mail.rewards?.claimed && !old.rewards.claimed) {
        next.rewards = { ...old.rewards, claimed: true, claimedAt: mail.rewards.claimedAt };
      }
      byId.set(mail.id, next);
    }

    for (const id of input.remove) {
      if (typeof id !== 'string' || id.length > 120) continue;
      byId.delete(id);
      deleted.add(id);
    }

    const next = { rev: box.rev, entries: trim([...byId.values()]), deleted: [...deleted].slice(-MAX_DELETED_IDS) };
    if (JSON.stringify([next.entries, next.deleted]) === before) return box;
    next.rev += 1;
    return this.save(uid, next);
  }

  /** Brief vom Server (Bericht für Abwesende). */
  deliver(uid: string, mail: MailEntry): Mailbox {
    return this.sync(uid, { upsert: [mail], remove: [] });
  }

  /** Wie deliver. Ein Brief, den es schon gibt oder den der Spieler gelöscht hat, kommt aber nicht noch einmal. */
  deliverOnce(uid: string, mail: MailEntry): Mailbox {
    const box = this.load(uid);
    return box.deleted.includes(mail.id) || box.entries.some((m) => m.id === mail.id) ? box : this.deliver(uid, mail);
  }

  /** Gast-Konto wird zum angemeldeten Konto. */
  move(fromUid: string, toUid: string): void {
    const from = this.load(fromUid);
    if (from.rev === 0) return;
    this.sync(toUid, { upsert: from.entries, remove: [] });
    fs.rmSync(this.file(fromUid), { force: true });
  }
}
