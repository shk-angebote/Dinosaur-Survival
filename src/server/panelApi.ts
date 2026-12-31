/**
 * Interne Schnittstelle einer Welt für die Verwaltungs-Webseite (panel/): Übersicht, Spieler, Geschenke.
 *
 * Eigener Port, nur auf 127.0.0.1, eigener Schlüssel. Der Schlüssel des Discord-Bots (adminApi.ts) gilt hier nicht.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { listResetBackups } from './villageReset.ts';
import { announce, createCode, listCodes, penalize, resetVillage, searchPlayers, sendGift, sendGiftToAll, stopCode, type PanelPlayerSource, type PanelResult } from './panelPlayers.ts';
import { BACKUP_NAME } from './worldPersistence.ts';
import { EVENT_KINDS } from './eventPlan.ts';
import { CLIENT_REPORT_KINDS } from '../shared/clientReport.ts';
import type { PanelEvent, PanelEventKind, PanelOverviewDTO, PanelReport } from '../shared/panelTypes.ts';

export const MIN_PANEL_TOKEN_LENGTH = 32;
export const PANEL_API_DEFAULT_PORT = 3011;
const DAY = 86_400_000;
const REPORTS_SHOWN = 50;

/**
 * Schlüssel zwischen Welt und Verwaltung. Im Livebetrieb nur aus PANEL_API_TOKEN (leer = Schnittstelle aus).
 * Lokal legt der erste Start eine Datei an, damit niemand etwas einstellen muss.
 */
export function panelApiToken(env: Record<string, string | undefined>, isProd: boolean, keyFile: string): string {
  const given = (env.PANEL_API_TOKEN ?? '').trim();
  if (given || isProd) return given;
  try {
    const saved = fs.readFileSync(keyFile, 'utf8').trim();
    if (saved.length >= MIN_PANEL_TOKEN_LENGTH) return saved;
  } catch { /* gibt es noch nicht */ }
  const fresh = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(path.dirname(keyFile), { recursive: true });
  try {
    fs.writeFileSync(keyFile, fresh, { mode: 0o600, flag: 'wx' });
    return fresh;
  } catch {
    return fs.readFileSync(keyFile, 'utf8').trim(); // der andere Prozess war gerade schneller
  }
}

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

/** „Mozilla/5.0 (iPhone; …“ wird zu „iPhone“. */
export function deviceName(agent: string): string {
  const found = ['iPhone', 'iPad', 'Android', 'Windows', 'Macintosh', 'Linux'].find((n) => agent.includes(n));
  return found === 'Macintosh' ? 'Mac' : (found ?? 'Unbekannt');
}

/** Neueste Meldungen der Geräte zuerst; kaputte Zeilen fallen weg. */
export function readReports(dataDir: string, nameOf: (uid: string) => string): (PanelReport & { atMs: number })[] {
  const lines: string[] = [];
  for (const name of ['client-reports.log.1', 'client-reports.log']) {
    try {
      lines.push(...fs.readFileSync(path.join(dataDir, name), 'utf8').split('\n'));
    } catch { /* noch keine Meldungen */ }
  }
  const out: (PanelReport & { atMs: number })[] = [];
  for (const line of lines) {
    if (!line) continue;
    try {
      const r = JSON.parse(line);
      const atMs = Date.parse(r.at);
      if (!Number.isFinite(atMs) || !CLIENT_REPORT_KINDS.includes(r.kind)) continue;
      out.push({
        atMs, kind: r.kind, player: nameOf(String(r.uid ?? '')), device: deviceName(text(r.agent, 200)), note: text(r.note, 200),
        durationMs: Number(r.durationMs) || 0, trail: Array.isArray(r.trail) ? r.trail.slice(-40).map((s: unknown) => text(s, 120)) : [],
      });
    } catch { /* halbe Zeile */ }
  }
  return out.sort((a, b) => b.atMs - a.atMs);
}

/** Automatische Sicherungen der Welt (data/backups). */
export function readBackups(dataDir: string): PanelOverviewDTO['backup'] {
  const dir = path.join(dataDir, 'backups');
  try {
    const times = fs.readdirSync(dir).filter((n) => BACKUP_NAME.test(n)).map((n) => fs.statSync(path.join(dir, n)).mtimeMs);
    return { count: times.length, lastAt: times.length ? Math.round(Math.max(...times)) : null };
  } catch {
    return { count: 0, lastAt: null };
  }
}

export interface PanelWorldSource {
  world: { id: string; name: string };
  dataDir: string;
  online: () => number;
  villages: () => number;
  alliances: () => number;
  /** Letzter Spielstand je Spieler. */
  lastSeen: () => Iterable<number>;
  phase: () => number;
  startedAt: () => number;
  events: (nowMs: number) => PanelOverviewDTO['events'];
  version: () => string;
  playerName: (uid: string) => string | undefined;
  /** Termine der Events, die sich steuern lassen. */
  eventPlans: (nowMs: number) => PanelEvent[];
  /** Sichert die Welt und ersetzt sie durch eine leere. */
  resetWorld: (nowMs: number) => void;
  /** Sichert die Welt und ersetzt sie durch eine Sicherung aus `reset-sicherungen`. */
  restoreWorld: (name: string, nowMs: number) => void;
  /** Beendet den Prozess, damit die neue Welt lädt. */
  restart: () => void;
  changeEvent: (kind: PanelEventKind, body: Record<string, unknown>, nowMs: number) => { ok: true } | { ok: false; code: string };
}

/** Welt zurücksetzen oder (mit `backup`) zurückholen: Name der Welt abgetippt. Beides wirft, wenn nichts passiert ist. */
export function resetWorldChecked(s: Pick<PanelWorldSource, 'world' | 'resetWorld' | 'restoreWorld'>, body: Record<string, unknown>, nowMs: number): PanelResult {
  if (typeof body.confirm !== 'string' || body.confirm.trim() !== s.world.name) return { ok: false, code: 'bad_confirm' };
  try {
    if (body.backup === undefined) s.resetWorld(nowMs);
    else s.restoreWorld(String(body.backup), nowMs);
  } catch (err) {
    console.error('[PanelAPI] World was not replaced, nothing changed:', (err as Error).message);
    return { ok: false, code: body.backup === undefined ? 'backup_failed' : 'restore_failed' };
  }
  return { ok: true };
}

export function panelOverview(s: PanelWorldSource, nowMs: number, process: { upMs: number; memoryMb: number }): PanelOverviewDTO {
  const seen = [...s.lastSeen()];
  const within = (ms: number) => seen.filter((t) => t > nowMs - ms).length;
  const reports = readReports(s.dataDir, (uid) => s.playerName(uid) ?? 'Unbekannt');
  const today = reports.filter((r) => r.atMs > nowMs - DAY);
  return {
    world: s.world,
    version: s.version(),
    serverTimeMs: nowMs,
    upMs: process.upMs,
    memoryMb: process.memoryMb,
    startedAt: s.startedAt(),
    phase: s.phase(),
    online: s.online(),
    villages: s.villages(),
    alliances: s.alliances(),
    activeDay: within(DAY),
    activeWeek: within(7 * DAY),
    events: s.events(nowMs),
    backup: readBackups(s.dataDir),
    crashesDay: today.filter((r) => r.kind === 'crash').length,
    lostDay: today.filter((r) => r.kind === 'lost').length,
    reports: reports.slice(0, REPORTS_SHOWN),
  };
}

const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest();

export function createPanelApi(token: string, source: PanelWorldSource, players: PanelPlayerSource, now: () => number = Date.now): express.Express {
  if (token.length < MIN_PANEL_TOKEN_LENGTH) throw new Error(`PANEL_API_TOKEN needs at least ${MIN_PANEL_TOKEN_LENGTH} characters.`);
  const expected = sha256(`Bearer ${token}`);
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    if (!crypto.timingSafeEqual(sha256(String(req.headers.authorization ?? '')), expected)) {
      res.status(401).json({ ok: false, code: 'unauthorized' });
      return;
    }
    next();
  });
  app.get('/panel/v1/overview', (_req, res) => {
    const process_ = { upMs: Math.round(process.uptime() * 1000), memoryMb: Math.round(process.memoryUsage().rss / 1_048_576) };
    res.json({ ok: true, overview: panelOverview(source, now(), process_) });
  });
  app.get('/panel/v1/players', (req, res) => {
    res.json({ ok: true, ...searchPlayers(players, typeof req.query.q === 'string' ? req.query.q.slice(0, 160) : '', now()) });
  });
  const post = (route: string, run: (src: PanelPlayerSource, body: Record<string, unknown>, nowMs: number) => PanelResult, after?: () => void) =>
    app.post(route, express.json({ limit: '20kb' }), (req, res) => {
      const result = run(players, (req.body ?? {}) as Record<string, unknown>, now());
      if (result.ok && after) res.on('close', after);
      res.status(result.ok ? 200 : 400).json(result);
    });
  post('/panel/v1/players/action', penalize);
  post('/panel/v1/players/reset', resetVillage);
  post('/panel/v1/gift', sendGift);
  post('/panel/v1/gift-all', sendGiftToAll);
  app.get('/panel/v1/codes', (_req, res) => void res.json({ ok: true, codes: listCodes(players, now()) }));
  post('/panel/v1/codes', createCode);
  post('/panel/v1/codes/stop', stopCode);
  post('/panel/v1/announce', announce);
  app.get('/panel/v1/world/backups', (_req, res) => {
    const backups = listResetBackups(source.dataDir).map((b) => ({ ...b, player: b.label.startsWith('dorf-') ? source.playerName(b.label.slice(5)) ?? b.label.slice(5) : '' }));
    res.json({ ok: true, backups });
  });
  post('/panel/v1/world/reset', (_src, body, nowMs) => resetWorldChecked(source, body, nowMs), source.restart);
  app.get('/panel/v1/events', (_req, res) => void res.json({ ok: true, serverTimeMs: now(), events: source.eventPlans(now()) }));
  post('/panel/v1/events', (_src, body, nowMs) => {
    const kind = EVENT_KINDS.find((k) => k === body.kind);
    return kind ? source.changeEvent(kind, body, nowMs) : { ok: false, code: 'bad_action' };
  });
  app.use((err: Error & { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (!err.status) console.error('[PanelAPI] Error:', err.message);
    res.status(err.status ?? 500).json({ ok: false, code: 'server_error' });
  });
  return app;
}
