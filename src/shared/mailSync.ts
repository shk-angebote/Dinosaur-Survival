/**
 * Postfach-Abgleich (reine Funktionen für Browser und Server).
 * Der Inhalt eines Briefs ändert sich nie, nur "gelesen", "markiert" und "eingesammelt".
 */
import type { MailEntry } from './mailboxStore.ts';

export const MAIL_MAX = 100;
export const MAIL_MAX_CHARS = 32_000;
/** Höchstgröße einer Anfrage (der Server nimmt 512 KB an). */
export const MAIL_BATCH_CHARS = 200_000;

const CATEGORIES = ['combat', 'scout', 'gather', 'alliance', 'reward', 'system'];

export function sanitizeMail(raw: unknown): MailEntry | null {
  const m = raw as Partial<MailEntry> | null | undefined;
  if (!m || typeof m.id !== 'string' || !m.id || m.id.length > 120) return null;
  if (!CATEGORIES.includes(m.category as string) || !Number.isFinite(m.createdAt)) return null;
  if (typeof m.title !== 'string' || typeof m.body !== 'string') return null;
  if (JSON.stringify(m).length > MAIL_MAX_CHARS) return null;
  return { ...(m as MailEntry), read: Boolean(m.read), starred: Boolean(m.starred) };
}

/** Die veränderlichen Teile eines Briefs, so wie der Server sie zuletzt bestätigt hat. */
export const mailFlags = (m: MailEntry): string => `${+Boolean(m.read)}${+Boolean(m.starred)}${+Boolean(m.rewards?.claimed)}`;

export type MailSynced = Record<string, string>;

/** Was der Server noch nicht kennt, in Portionen. Zu große Briefe bleiben nur im Browser. */
export function diffMailbox(local: MailEntry[], synced: MailSynced): { upsert: MailEntry[]; remove: string[] } {
  const upsert: MailEntry[] = [];
  let size = 0;
  for (const m of local) {
    if (synced[m.id] === mailFlags(m) || !sanitizeMail(m)) continue;
    size += JSON.stringify(m).length;
    if (size > MAIL_BATCH_CHARS) break;
    upsert.push(m);
  }
  const have = new Set(local.map((m) => m.id));
  return { upsert, remove: Object.keys(synced).filter((id) => !have.has(id)) };
}
