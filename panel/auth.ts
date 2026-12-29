/**
 * Anmeldung der Verwaltungs-Webseite: Passwort plus Code aus einer Handy-App (TOTP, RFC 6238).
 * Eigene Konten in einer eigenen Datei, Spielerkonten haben hier nichts zu suchen. Ohne zusätzliche Pakete.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const PASSWORD_MIN = 12;
const SCRYPT = { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_MS = 30_000;

export function base32(buf: Buffer): string {
  let bits = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  return (bits.match(/.{1,5}/g) ?? []).map((g) => BASE32[parseInt(g.padEnd(5, '0'), 2)]).join('');
}
function fromBase32(s: string): Buffer {
  const bits = [...s].map((c) => BASE32.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}

export function totpCode(secret: string, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', fromBase32(secret)).update(msg).digest();
  const at = h[19] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Zeitfenster, zu dem der Code gehört (30 Sekunden davor und danach zählen mit), sonst null. Schon benutzte Fenster zählen nicht. */
export function matchTotp(secret: string, code: string, nowMs: number, usedCounter = 0): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(nowMs / STEP_MS);
  for (const counter of [current, current - 1, current + 1]) {
    if (counter > usedCounter && crypto.timingSafeEqual(Buffer.from(totpCode(secret, counter)), Buffer.from(code))) return counter;
  }
  return null;
}

const hashPassword = (password: string, salt: Buffer): Promise<Buffer> =>
  new Promise((resolve, reject) => crypto.scrypt(password.normalize('NFKC'), salt, 32, SCRYPT, (err, key) => (err ? reject(err) : resolve(key))));

interface Account { name: string; role: 'owner'; salt: string; hash: string; totp: string; usedCounter: number; createdAt: number }

/** Konten in `konten.json`. Etappe 1 kennt genau eines, das der Einrichtung. */
export class AccountStore {
  private accounts: Account[] = [];
  private readonly file: string;
  constructor(dir: string) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'konten.json');
    // Eine kaputte Datei bricht den Start ab: Sonst stünde die Einrichtung plötzlich wieder offen.
    if (fs.existsSync(this.file)) {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (!Array.isArray(raw) || !raw.length || !raw.every((a) => a?.name && a.salt && a.hash && a.totp)) throw new Error(`${this.file} ist beschädigt.`);
      this.accounts = raw;
    }
  }
  get empty(): boolean {
    return this.accounts.length === 0;
  }
  private save(): void {
    fs.writeFileSync(`${this.file}.neu`, JSON.stringify(this.accounts, null, 2), { mode: 0o600 });
    fs.renameSync(`${this.file}.neu`, this.file);
  }
  async createOwner(name: string, password: string, totp: string, usedCounter: number, nowMs: number): Promise<boolean> {
    const salt = crypto.randomBytes(16);
    const hash = await hashPassword(password, salt);
    if (!this.empty) return false;
    this.accounts.push({ name, role: 'owner', salt: salt.toString('hex'), hash: hash.toString('hex'), totp, usedCounter, createdAt: nowMs });
    this.save();
    return true;
  }
  /** Name des Kontos oder null. `skipCode` nur für den lokalen Test. Rechnet auch bei falschem Namen, damit die Antwortzeit nichts verrät. */
  async verify(name: string, password: string, code: string, nowMs: number, skipCode = false): Promise<string | null> {
    const account = this.accounts.find((a) => a.name.toLowerCase() === name.toLowerCase());
    const hash = await hashPassword(password, Buffer.from(account?.salt ?? '00'.repeat(16), 'hex'));
    if (!account || !crypto.timingSafeEqual(hash, Buffer.from(account.hash, 'hex'))) return null;
    if (skipCode) return account.name;
    const counter = matchTotp(account.totp, code, nowMs, account.usedCounter);
    if (counter === null) return null;
    account.usedCounter = counter; // jeder Code gilt nur einmal
    this.save();
    return account.name;
  }
}

/** Bei IPv6 zählt das ganze Heimnetz (/64), sonst hätte ein Angreifer beliebig viele Adressen. */
export function addressKey(ip: string): string {
  const v4 = ip.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) return v4[1];
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const all = ip.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return all.slice(0, 4).map((p) => p.replace(/^0+(?=.)/, '')).join(':');
}

export const LOCK_AFTER = 5;
export const LOCK_MS = 15 * 60_000;
const ALL_PER_MINUTE = 20;

/** Bremse gegen Durchprobieren: nach fünf Fehlern Pause für die Adresse, dazu eine Obergrenze für alle zusammen. */
export class LoginGuard {
  private fails = new Map<string, { n: number; until: number }>();
  private minute = { start: 0, n: 0 };
  /** Wartezeit in ms, 0 = darf. Zählt den Versuch sofort als Fehler; `success` nimmt ihn zurück. */
  attempt(key: string, nowMs: number): number {
    if (nowMs - this.minute.start > 60_000) {
      this.minute = { start: nowMs, n: 0 };
      for (const [k, f] of this.fails) if (f.until <= nowMs) this.fails.delete(k);
    }
    const f = this.fails.get(key);
    if (f && f.until > nowMs && f.n >= LOCK_AFTER) return f.until - nowMs;
    if (++this.minute.n > ALL_PER_MINUTE) return 60_000 - (nowMs - this.minute.start) || 1;
    this.fails.set(key, { n: f && f.until > nowMs ? f.n + 1 : 1, until: nowMs + LOCK_MS });
    return 0;
  }
  success(key: string): void {
    this.fails.delete(key);
  }
}

export const IDLE_MS = 30 * 60_000;
export const SESSION_MAX_MS = 12 * 60 * 60_000;

/** Anmeldungen im Arbeitsspeicher; ein Neustart meldet alle ab. */
export class Sessions {
  private map = new Map<string, { name: string; createdAt: number; seenAt: number }>();
  private key = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
  create(name: string, nowMs: number): string {
    for (const [k, s] of this.map) if (!this.alive(s, nowMs)) this.map.delete(k);
    const token = crypto.randomBytes(32).toString('base64url');
    this.map.set(this.key(token), { name, createdAt: nowMs, seenAt: nowMs });
    return token;
  }
  private alive = (s: { createdAt: number; seenAt: number }, nowMs: number) => nowMs - s.seenAt < IDLE_MS && nowMs - s.createdAt < SESSION_MAX_MS;
  /** `touch` = der Mensch hat etwas getan. Die automatische Aktualisierung verlängert nichts. */
  get(token: string, nowMs: number, touch: boolean): string | null {
    const k = this.key(token);
    const s = this.map.get(k);
    if (!s) return null;
    if (!this.alive(s, nowMs)) {
      this.map.delete(k);
      return null;
    }
    if (touch) s.seenAt = nowMs;
    return s.name;
  }
  end(token: string): void {
    this.map.delete(this.key(token));
  }
}
