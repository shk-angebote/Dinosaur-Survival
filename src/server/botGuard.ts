/**
 * Schutz rund um Test-Bots (siehe docs/testbots.md).
 *  - Der Namensanfang "[Bot]" ist reserviert: Nur Anfragen mit dem geheimen Bot-Schlüssel (Kopfzeile X-Bot-Key) dürfen ihn setzen.
 *    So kann sich kein echter Spieler als Bot ausgeben und von Bots angegriffen werden, und Bots sind immer erkennbar.
 *  - Ohne BOT_API_KEY (mind. 16 Zeichen) oder mit BOTS_ENABLED=false sind Bots ganz aus.
 *  - BOTS_MAX (Standard 6, höchstens 20) begrenzt die Anzahl der Bot-Dörfer.
 */
import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

export interface BotConfig { enabled: boolean; key: string; max: number }

export function resolveBotConfig(env: Record<string, string | undefined>): BotConfig {
  const key = (env.BOT_API_KEY ?? '').trim();
  const max = Math.floor(Number(env.BOTS_MAX));
  return {
    enabled: key.length >= 16 && (env.BOTS_ENABLED ?? 'true').toLowerCase() !== 'false',
    key,
    max: max >= 1 ? Math.min(20, max) : 6,
  };
}

/** Beginnt der Name mit "[Bot]" (auch mit Leerzeichen, Groß-/Kleinschreibung, Vollbreite-Zeichen oder unsichtbaren Zeichen)? */
export function isReservedBotName(name: unknown): boolean {
  if (typeof name !== 'string') return false;
  const norm = name.normalize('NFKC').toLowerCase().replace(/[\s\u200b-\u200f\u2060\ufeff]/g, '');
  return norm.startsWith('[bot]');
}

export function botKeyValid(cfg: BotConfig, given: unknown): boolean {
  if (!cfg.enabled || typeof given !== 'string' || given.length !== cfg.key.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(cfg.key));
}

/** Wie viele weitere Bot-Dörfer noch erlaubt sind. */
export function botSlotsLeft(cfg: BotConfig, tribeNames: Iterable<string>): number {
  let used = 0;
  for (const n of tribeNames) if (isReservedBotName(n)) used++;
  return Math.max(0, cfg.max - used);
}

/** Lehnt reservierte Namen ohne gültigen Bot-Schlüssel ab (für alle Schnittstellen, die einen Stammesnamen annehmen). */
export function createBotGuard(cfg: BotConfig): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (body && typeof body === 'object' && isReservedBotName(body.tribeName) && !botKeyValid(cfg, req.headers['x-bot-key'])) {
      res.status(403).json({ ok: false, reason: 'Dieser Name ist reserviert.', error: 'Dieser Name ist reserviert.', code: 'reserved_name' });
      return;
    }
    next();
  };
}

/** Aus einer Liste von Kennungen nur die, deren Dorf einen Bot-Namen trägt (nur diese dürfen entfernt werden). */
export function removableBotUids(uids: unknown, tribeNameOf: (uid: string) => string | undefined, max = 50): string[] {
  if (!Array.isArray(uids)) return [];
  const out = new Set<string>();
  for (const u of uids.slice(0, max)) {
    if (typeof u !== 'string' || u.length === 0 || u.length > 128) continue;
    if (isReservedBotName(tribeNameOf(u))) out.add(u);
  }
  return [...out];
}
