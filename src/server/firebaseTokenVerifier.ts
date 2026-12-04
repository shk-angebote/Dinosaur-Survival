/**
 * Kryptographische Token-Prüfung für den Dinosaur-Survival-Spielserver:
 * 1) Verifiziert Firebase Auth ID-Tokens (RS256) gegen Googles offizielle X509-Zertifikate
 *    — funktioniert ohne IAM sowohl im AI-Studio Starter-Tier als auch später auf Cloud Run.
 * 2) Erzeugt und prüft signierte Gast-Sitzungstokens (HMAC-SHA256) mit Timing-Safe-Vergleich,
 *    damit Gast-Spieler ihre eigene Siedlung sicher steuern können, ohne fremde UIDs zu überschreiben.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

/**
 * Geheimnis für Gast-Tokens und Wiederherstellungsschlüssel.
 * 1) Umgebungsvariable GAME_SESSION_SECRET (Produktivbetrieb).
 * 2) Sonst: lokal erzeugte Datei data/.session-secret (Ordner data/ ist nicht in Git),
 *    damit Gast-Konten beim lokalen Testen einen Neustart überleben.
 * 3) Notfall: zufälliges Geheimnis nur für diesen Serverlauf.
 */
function loadSessionSecret(): Buffer {
  const isProduction = process.env.NODE_ENV === 'production';
  if (process.env.GAME_SESSION_SECRET) {
    if (isProduction && process.env.GAME_SESSION_SECRET.length < 32) {
      throw new Error(
        'GAME_SESSION_SECRET ist zu kurz. Im Produktivbetrieb sind mindestens 32 Zeichen nötig.'
      );
    }
    return Buffer.from(process.env.GAME_SESSION_SECRET, 'utf8');
  }
  if (isProduction) {
    throw new Error(
      'GAME_SESSION_SECRET fehlt. Im Produktivbetrieb muss ein geheimer Wert (mindestens 32 Zeichen) gesetzt sein, sonst verfallen alle Gast-Anmeldungen bei jedem Neustart.'
    );
  }
  try {
    const dataDir = path.resolve(__dirname, '../../data');
    const secretPath = path.join(dataDir, '.session-secret');
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 32) return Buffer.from(existing, 'utf8');
    }
    fs.mkdirSync(dataDir, { recursive: true });
    const created = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, created, { encoding: 'utf8', mode: 0o600 });
    return Buffer.from(created, 'utf8');
  } catch {
    return crypto.randomBytes(32);
  }
}

const SESSION_SECRET: Buffer = loadSessionSecret();

function loadFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(__dirname, '../../firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

export const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

let cachedCerts: Record<string, string> = {};
let certsExpiresAtMs = 0;

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certsExpiresAtMs > now && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch(GOOGLE_CERTS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Google X509 Zertifikate konnten nicht geladen werden (${res.status})`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;
  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAtMs = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const decoded = Buffer.from(normalized + pad, 'base64').toString('utf8');
    return JSON.parse(decoded) as T;
  } catch {
    return null;
  }
}

function decodeBase64UrlBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

export interface VerifiedAuthIdentity {
  uid: string;
  isGuest: boolean;
  email: string | null;
  provider: 'firebase' | 'guest';
}

const GUEST_UID_PATTERN = /^guest_[a-zA-Z0-9_-]{6,64}$/;

/** Wiederherstellungsschlüssel eines Gast-Kontos (ohne Speicherung berechenbar, nur mit Server-Geheimnis). */
function deriveGuestRecoveryKey(uid: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`guest-recovery:${uid}`)
    .digest('base64url');
}

function isValidGuestRecoveryKey(uid: string, key: unknown): boolean {
  if (typeof key !== 'string' || key.length === 0 || key.length > 128) return false;
  const expected = Buffer.from(deriveGuestRecoveryKey(uid), 'utf8');
  const actual = Buffer.from(key, 'utf8');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * Stellt eine Gast-Sitzung aus.
 * - Ohne Nachweis (oder mit falschem Schlüssel) bekommt der Spieler IMMER eine neue, vom Server
 *   vergebene Kennung. Eine fremde Kennung (die z. B. auf der Weltkarte sichtbar ist) kann so
 *   nicht übernommen werden.
 * - Eine bestehende Kennung wird nur erneuert, wenn der zugehörige Wiederherstellungsschlüssel
 *   mitgeschickt wird, den der Server beim ersten Gastzugang ausgegeben hat.
 */
export function issueGuestSessionToken(
  existingGuestUid?: string,
  recoveryKey?: string
): {
  uid: string;
  token: string;
  expiresAtMs: number;
  recoveryKey: string;
  isNewIdentity: boolean;
} {
  const canReuse =
    typeof existingGuestUid === 'string' &&
    GUEST_UID_PATTERN.test(existingGuestUid) &&
    isValidGuestRecoveryKey(existingGuestUid, recoveryKey);

  const uid = canReuse
    ? (existingGuestUid as string)
    : `guest_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;

  const expiresAtMs = Date.now() + 30 * 24 * 60 * 60 * 1000; // 30 Tage
  const payload = Buffer.from(JSON.stringify({ uid, exp: expiresAtMs }), 'utf8').toString(
    'base64url'
  );
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return {
    uid,
    token: `guest.${payload}.${sig}`,
    expiresAtMs,
    recoveryKey: deriveGuestRecoveryKey(uid),
    isNewIdentity: !canReuse,
  };
}

export function verifyGuestSessionToken(token: string): VerifiedAuthIdentity | null {
  if (!token.startsWith('guest.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest();
  const actualSig = decodeBase64UrlBuffer(sigB64);
  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  const payload = decodeBase64UrlJson<{ uid?: string; exp?: number }>(payloadB64);
  if (!payload || typeof payload.uid !== 'string' || typeof payload.exp !== 'number') return null;
  if (!/^guest_[a-zA-Z0-9_-]{6,64}$/.test(payload.uid)) return null;
  if (payload.exp < Date.now()) return null;

  return {
    uid: payload.uid,
    isGuest: true,
    email: null,
    provider: 'guest',
  };
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedAuthIdentity | null> {
  if (!FIREBASE_PROJECT_ID || FIREBASE_PROJECT_ID === 'remixed-project-id') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
  }>(payloadB64);

  if (!header || !payload) return null;
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
  if (typeof payload.sub !== 'string' || payload.sub.length < 1 || payload.sub.length > 128) {
    return null;
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(payload.sub)) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

  let certs = await getGooglePublicCerts(false);
  let pem = certs[header.kid];
  if (!pem) {
    certs = await getGooglePublicCerts(true);
    pem = certs[header.kid];
  }
  if (!pem) return null;

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = decodeBase64UrlBuffer(sigB64);
  const ok = crypto.verify('RSA-SHA256', signingInput, pem, signature);
  if (!ok) return null;

  return {
    uid: payload.sub,
    isGuest: false,
    email: typeof payload.email === 'string' ? payload.email : null,
    provider: 'firebase',
  };
}

export async function verifyBearerHeader(
  authHeader: string | undefined
): Promise<VerifiedAuthIdentity | null> {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  if (!token) return null;

  if (token.startsWith('guest.')) {
    return verifyGuestSessionToken(token);
  }
  try {
    return await verifyFirebaseIdToken(token);
  } catch {
    return null;
  }
}
