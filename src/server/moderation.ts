/**
 * Sperren und Stummschalten (Verwaltungs-Webseite, docs/verwaltung.md). Gilt je Welt für das ganze Konto, also für beide Charaktere.
 * Eigene kleine Datei `data/moderation.json`, damit die Weltdatenbank davon unberührt bleibt.
 */
import fs from 'node:fs';
import path from 'node:path';
import { accountUidOf } from '../shared/characterRules.ts';

export const BANNED_CODE = 'banned';
/** „Rauswerfen“ ist eine sehr kurze Sperre, sonst wäre der Spieler nach zwei Sekunden wieder da. */
export const KICK_MS = 5 * 60_000;
export const MAX_REASON = 200;

export interface Penalty {
  /** null = ohne Ende. */
  until: number | null;
  reason: string;
  at: number;
}
type Kind = 'bans' | 'mutes';

const active = (p: Penalty | undefined, nowMs: number): p is Penalty => Boolean(p && (p.until === null || p.until > nowMs));
/** Läuft a länger als b? */
const longer = (a: Penalty, b: Penalty) => a.until === null || (b.until !== null && a.until > b.until);

export class Moderation {
  private readonly bans = new Map<string, Penalty>();
  private readonly mutes = new Map<string, Penalty>();

  /** `file` = null: nur im Arbeitsspeicher (Tests). Eine kaputte Datei bricht den Start ab, sonst wären alle Sperren still weg. */
  constructor(private readonly file: string | null) {
    if (!file || !fs.existsSync(file)) return;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Record<Kind, Record<string, Penalty>>>;
    for (const kind of ['bans', 'mutes'] as const) {
      for (const [uid, p] of Object.entries(raw[kind] ?? {})) {
        if (p && (p.until === null || Number.isFinite(p.until))) this[kind].set(uid, { until: p.until, reason: String(p.reason ?? ''), at: Number(p.at) || 0 });
      }
    }
  }

  private save(nowMs: number): void {
    for (const map of [this.bans, this.mutes]) for (const [uid, p] of map) if (!active(p, nowMs)) map.delete(uid);
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify({ bans: Object.fromEntries(this.bans), mutes: Object.fromEntries(this.mutes) }, null, 2), 'utf8');
    fs.renameSync(`${this.file}.tmp`, this.file);
  }

  private get(kind: Kind, uid: string, nowMs: number): Penalty | null {
    const p = this[kind].get(accountUidOf(uid));
    return active(p, nowMs) ? p : null;
  }
  ban = (uid: string, nowMs: number) => this.get('bans', uid, nowMs);
  mute = (uid: string, nowMs: number) => this.get('mutes', uid, nowMs);
  anyBan(nowMs: number): boolean {
    for (const p of this.bans.values()) if (active(p, nowMs)) return true;
    return false;
  }

  /** `durationMs` null = ohne Ende. Ersetzt eine laufende Strafe. */
  set(kind: Kind, uid: string, durationMs: number | null, reason: string, nowMs: number): Penalty {
    const p: Penalty = { until: durationMs === null ? null : nowMs + durationMs, reason: reason.trim().slice(0, MAX_REASON), at: nowMs };
    this[kind].set(accountUidOf(uid), p);
    this.save(nowMs);
    return p;
  }
  /** Rauswerfen verkürzt eine längere Sperre nie. */
  kick(uid: string, reason: string, nowMs: number): void {
    const p = this.ban(uid, nowMs);
    if (!p || !longer(p, { until: nowMs + KICK_MS, reason: '', at: nowMs })) this.set('bans', uid, KICK_MS, reason, nowMs);
  }
  lift(kind: Kind, uid: string, nowMs: number): void {
    this[kind].delete(accountUidOf(uid));
    this.save(nowMs);
  }
  /** Ein Gast verknüpft sein Google-Konto: Die Stummschaltung wandert mit. */
  move(fromUid: string, toUid: string, nowMs: number): void {
    const from = this.mute(fromUid, nowMs);
    const to = this.mute(toUid, nowMs);
    if (!from) return;
    if (!to || longer(from, to)) this.mutes.set(accountUidOf(toUid), from);
    this.mutes.delete(accountUidOf(fromUid));
    this.save(nowMs);
  }
}
