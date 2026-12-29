/**
 * Grundschutz für den Spielserver (ohne zusätzliche Pakete):
 * - Anfragelimit pro Adresse bzw. pro Sitzungstoken (gegen Spam und Anfrage-Fluten)
 * - Zugriffsbeschränkung (CORS) auf bekannte Webseiten statt "jeder darf"
 * - Begrenzung gleichzeitiger WebSocket-Verbindungen pro Adresse und Nachrichten pro Verbindung
 *
 * Alles liegt im Arbeitsspeicher des Servers. Das genügt für einen einzelnen Server-Prozess.
 */

import crypto from 'crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

// ---------------------------------------------------------------------------
// Client-Adresse
// ---------------------------------------------------------------------------

/** Anzahl vorgeschalteter Proxys (z. B. 1 bei Cloud Run). 0 = direkt erreichbar (lokal). */
export function parseTrustProxyHops(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 5 ? n : 0;
}

/**
 * Ermittelt die Adresse des Spielers.
 * Wichtig: Der Header X-Forwarded-For ist frei fälschbar. Er wird nur beachtet, wenn
 * ausdrücklich Proxys konfiguriert sind (trustProxyHops > 0). Dann zählt der Eintrag,
 * den der letzte vertrauenswürdige Proxy angehängt hat (gleiche Logik wie in Express).
 */
export function getClientIpFromRaw(
  remoteAddress: string | undefined,
  forwardedFor: string | string[] | undefined,
  trustProxyHops: number
): string {
  if (trustProxyHops > 0 && forwardedFor) {
    const joined = Array.isArray(forwardedFor) ? forwardedFor.join(',') : forwardedFor;
    const parts = joined
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      const idx = Math.max(0, parts.length - trustProxyHops);
      return parts[idx].slice(0, 64);
    }
  }
  return (remoteAddress || 'unbekannt').slice(0, 64);
}

export function getClientIp(req: Request, trustProxyHops: number): string {
  return getClientIpFromRaw(req.socket?.remoteAddress, req.headers['x-forwarded-for'], trustProxyHops);
}

/** Schlüssel nur nach Adresse. */
export function ipKey(req: Request, trustProxyHops: number): string {
  return `ip:${getClientIp(req, trustProxyHops)}`;
}

/** Schlüssel nach Sitzungstoken (pro Spieler). Ohne Token fällt er auf die Adresse zurück. */
export function tokenOrIpKey(req: Request, trustProxyHops: number): string {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.length > 10) {
    return `t:${crypto.createHash('sha256').update(auth).digest('hex').slice(0, 16)}`;
  }
  return ipKey(req, trustProxyHops);
}

// ---------------------------------------------------------------------------
// Anfragelimit
// ---------------------------------------------------------------------------

interface Bucket {
  count: number;
  resetAtMs: number;
}

const MAX_TRACKED_KEYS = 50_000;

export function createRateLimiter(opts: {
  windowMs: number;
  max: number;
  keyFn: (req: Request) => string;
  now?: () => number;
}): RequestHandler {
  const buckets = new Map<string, Bucket>();
  let lastSweepMs = 0;
  const nowFn = opts.now || Date.now;

  return (req: Request, res: Response, next: NextFunction) => {
    const now = nowFn();

    // Abgelaufene Einträge regelmäßig aufräumen, damit der Speicher nicht wächst.
    if (now - lastSweepMs > opts.windowMs) {
      lastSweepMs = now;
      for (const [k, b] of buckets) {
        if (b.resetAtMs <= now) buckets.delete(k);
      }
      if (buckets.size >= MAX_TRACKED_KEYS) {
        let removed = 0;
        for (const k of buckets.keys()) {
          buckets.delete(k);
          if (++removed >= 5000) break;
        }
      }
    }

    const key = opts.keyFn(req);
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAtMs <= now) {
      bucket = { count: 0, resetAtMs: now + opts.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    if (bucket.count > opts.max) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAtMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        ok: false,
        error: 'Zu viele Anfragen. Bitte kurz warten.',
        retryAfterSec,
      });
      return;
    }
    next();
  };
}

/** Wendet einen Limiter nur auf POST-Anfragen an. */
export function onlyPost(limiter: RequestHandler): RequestHandler {
  return (req, res, next) => (req.method === 'POST' ? limiter(req, res, next) : next());
}

// ---------------------------------------------------------------------------
// Zugriffsbeschränkung (CORS)
// ---------------------------------------------------------------------------

export const DEFAULT_ALLOWED_ORIGINS: readonly string[] = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://dinosurvival.dpdns.org',
];

/** Weitere erlaubte Webseiten über die Umgebungsvariable ALLOWED_ORIGINS (kommagetrennt). */
export function buildAllowedOrigins(extraCsv?: string): Set<string> {
  const set = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  for (const raw of (extraCsv || '').split(',')) {
    const clean = raw.trim().replace(/\/+$/, '');
    if (clean) set.add(clean);
  }
  return set;
}

export function createCorsMiddleware(allowed: Set<string>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    const originAllowed = typeof origin === 'string' && allowed.has(origin);
    res.setHeader('Vary', 'Origin');
    if (originAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin as string);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Character-Slot, X-Village-Reset');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') {
      res.status(typeof origin === 'string' && !originAllowed ? 403 : 204).end();
      return;
    }
    next();
  };
}

// ---------------------------------------------------------------------------
// WebSocket-Schutz
// ---------------------------------------------------------------------------

/**
 * Darf diese Webseite eine WebSocket-Verbindung öffnen?
 * - Ohne Origin-Kopf (Test-Bots, Werkzeuge, kein Browser): erlaubt, der Browser-Schutz greift dort nicht.
 * - Webseite des Servers selbst (Origin-Host = Host-Kopf) oder in der Liste erlaubter Webseiten: erlaubt.
 * - Alles andere (fremde Webseite im Browser eines Spielers): abgelehnt.
 */
export function isWebSocketOriginAllowed(origin: unknown, hostHeader: unknown, allowed: Set<string>): boolean {
  if (origin === undefined || origin === null || origin === '') return true;
  if (typeof origin !== 'string') return false;
  const clean = origin.trim().replace(/\/+$/, '');
  if (allowed.has(clean)) return true;
  if (typeof hostHeader !== 'string' || !hostHeader) return false;
  try {
    return new URL(clean).host.toLowerCase() === hostHeader.trim().toLowerCase();
  } catch {
    return false;
  }
}

/** Zählt gleichzeitige Verbindungen pro Adresse. */
export class ConnectionCounter {
  private counts = new Map<string, number>();

  tryAcquire(key: string, max: number): boolean {
    const current = this.counts.get(key) || 0;
    if (current >= max) return false;
    this.counts.set(key, current + 1);
    return true;
  }

  release(key: string): void {
    const current = this.counts.get(key) || 0;
    if (current <= 1) this.counts.delete(key);
    else this.counts.set(key, current - 1);
  }
}

/** Erlaubt höchstens `max` Nachrichten pro Zeitfenster; gibt false zurück, wenn es zu viele sind. */
export function createMessageBudget(
  max: number,
  windowMs: number,
  now: () => number = Date.now
): () => boolean {
  let windowStart = now();
  let count = 0;
  return () => {
    const t = now();
    if (t - windowStart >= windowMs) {
      windowStart = t;
      count = 0;
    }
    count += 1;
    return count <= max;
  };
}
