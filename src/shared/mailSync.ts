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
