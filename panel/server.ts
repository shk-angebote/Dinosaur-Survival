/**
 * Verwaltungs-Webseite von Ashvale Tribes: eigener Prozess, getrennt vom Spiel. Anmeldung, Übersicht, Spieler, Geschenke und Events.
 * Der Browser spricht nur mit diesem Server; die Welten fragt er selbst über ihre interne Schnittstelle (src/server/panelApi.ts).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getClientIp } from '../src/server/requestGuards.ts';
import type { PanelEventKind, PanelOverviewDTO } from '../src/shared/panelTypes.ts';
import { GIFT_LIMITS, PANEL_GIFTS } from '../src/shared/giftItems.ts';
import { AccountStore, addressKey, base32, LoginGuard, matchTotp, PASSWORD_MIN, SESSION_MAX_MS, Sessions } from './auth.ts';

export interface PanelLogEntry { at: number; who: string; action: string; ip: string; target?: string; note?: string }

/** Protokoll aller Verwaltungs-Aktionen, eine Zeile je Eintrag; bei voller Datei bleibt eine ältere als .1 liegen. */
export class PanelLog {
  private readonly file: string;
  constructor(dir: string, private readonly maxBytes = 2_000_000) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'protokoll.log');
  }
  add(entry: PanelLogEntry): void {
    if (fs.existsSync(this.file) && fs.statSync(this.file).size >= this.maxBytes) fs.renameSync(this.file, `${this.file}.1`);
    fs.appendFileSync(this.file, `${JSON.stringify(entry)}\n`, { mode: 0o600 });
  }
  latest(count: number): PanelLogEntry[] {
    const lines = [`${this.file}.1`, this.file].flatMap((f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n') : []));
    return lines.filter(Boolean).slice(-count).reverse().flatMap((l) => {
      try { return [JSON.parse(l) as PanelLogEntry]; } catch { return []; }
    });
  }
}

export type WorldResult = { ok: true; overview: PanelOverviewDTO } | { ok: false; name: string };

export async function fetchWorld(world: { name: string; url: string }, token: string): Promise<WorldResult> {
  try {
    const r = await fetch(`${world.url}/panel/v1/overview`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000) });
    const body = (await r.json()) as { ok?: boolean; overview?: PanelOverviewDTO };
    if (r.ok && body.ok && body.overview) return { ok: true, overview: body.overview };
    console.warn(`[Panel] ${world.name}: Antwort ${r.status}`);
  } catch (err) {
    console.warn(`[Panel] ${world.name}: ${(err as Error).message}`);
  }
  return { ok: false, name: world.name };
}

export interface PanelAnswer { ok: boolean; code?: string; [key: string]: unknown }

/** Eine Anfrage an die interne Schnittstelle einer Welt. */
export async function askWorld(world: { name: string; url: string }, token: string, route: string, body?: unknown): Promise<PanelAnswer> {
  try {
    const r = await fetch(`${world.url}/panel/v1/${route}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    });
    const answer = (await r.json()) as PanelAnswer;
    return r.ok ? answer : { ...answer, ok: false };
  } catch (err) {
    console.warn(`[Panel] ${world.name}: ${(err as Error).message}`);
    return { ok: false, code: 'unreachable' };
  }
}

const PROBLEM: Record<string, string> = {
  unreachable: 'Die Welt hat nicht geantwortet. Schau erst nach, ob die Aktion schon gewirkt hat, bevor du sie wiederholst.',
  empty_code: 'Ein Geschenkcode braucht mindestens eine Belohnung.',
  bad_code: 'Der Code braucht 4 bis 32 Zeichen: Buchstaben ohne Umlaute, Ziffern, - und _. Eingebaute Codes wie BASALT2026 gehen nicht.',
  code_exists: 'Diesen Code gibt es schon.',
  unknown_code: 'Dieser Code ist schon beendet.',
  bad_text: `Die Ankündigung braucht 1 bis ${GIFT_LIMITS.announcement} Zeichen.`,
  event_off: 'Dieses Event ist auf dem Server abgeschaltet oder läuft im Testbetrieb. Ändern geht dann nicht.',
  not_running: 'Dieses Event läuft gerade nicht.',
  unknown_date: 'Diesen Termin gibt es so nicht mehr. Lade die Seite neu.',
  overlap: 'Zu dieser Zeit ist schon ein Termin dieses Events. Dazwischen müssen mindestens 5 Minuten liegen.',
  bad_time: 'Der Termin muss in der Zukunft liegen, höchstens 60 Tage voraus.',
  zone_closed: 'Zu diesem Zeitpunkt liegt das Gebiet noch im Nebel. Dort kann dann niemand hin.',
  too_many_changes: 'Für dieses Event sind schon zu viele Änderungen geplant.',
  bad_confirm: 'Das stimmt nicht überein. Es wurde nichts zurückgesetzt.',
  backup_failed: 'Das Sichern oder Zurücksetzen hat nicht geklappt. Es ist alles wie vorher.',
  restore_failed: 'Das Zurückholen hat nicht geklappt. Es ist alles wie vorher.',
  unknown_player: 'Diesen Spieler gibt es auf dieser Welt nicht mehr.',
  bad_duration: 'Diese Dauer geht nicht.',
  bad_amount: 'Eine der Mengen ist zu groß oder ungültig.',
  empty_gift: 'Wähle mindestens eine Sache aus oder schreibe eine Nachricht.',
  too_many_kinds: `Höchstens ${GIFT_LIMITS.kinds} verschiedene Gegenstände auf einmal.`,
  not_synced: 'Dieser Spieler hat sein Dorf noch nicht betreten. Das Geschenk geht erst danach.',
  mailbox_full: 'Für diesen Spieler warten schon 10 Geschenke. Er muss sie erst im Spiel abholen.',
};
const EVENT_NAME: Record<PanelEventKind, string> = { fire_rain: 'Glutregen', caves: 'Höhlenkampf', volcano: 'Vulkankampf', worldboss: 'Weltboss' };
const EVENT_ACTION: Record<string, string> = { start: 'gestartet', add: 'zusätzlich geplant', move: 'verschoben', cancel: 'abgesagt', restore: 'wieder angesetzt', end: 'beendet' };
const logTime = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const ACTION_NAME: Record<string, string> = { ban: 'Gesperrt', unban: 'Sperre aufgehoben', kick: 'Rausgeworfen', mute: 'Stummgeschaltet', unmute: 'Stummschaltung aufgehoben' };
const RESOURCE_NAME: Record<string, string> = { meat: 'Fleisch', wood: 'Holz', stone: 'Stein', fur: 'Fell' };
const minutesText = (m: number): string => (m % 1440 === 0 ? m === 1440 ? '1 Tag' : `${m / 1440} Tage` : m % 60 === 0 ? `${m / 60} Std.` : `${m} Min.`);

/** `Caldera 1=http://127.0.0.1:3011,Caldera 2=http://127.0.0.1:3012`. Nur Adressen auf dem eigenen Rechner. */
export function parsePanelWorlds(raw: string): { name: string; url: string }[] {
  const worlds = raw.split(',').map((s) => s.trim()).filter(Boolean).map((part) => {
    const at = part.indexOf('=');
    const name = part.slice(0, at).trim();
    const url = part.slice(at + 1).trim();
    if (at < 1 || !/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(url)) throw new Error(`PANEL_WORLDS ist ungültig: ${part}`);
    return { name, url };
  });
  if (!worlds.length) throw new Error('PANEL_WORLDS ist leer.');
  return worlds;
}

export interface PanelDeps {
  dir: string;
  /** Livebetrieb mit https: Cookie nur verschlüsselt. */
  secure: boolean;
  trustProxyHops: number;
  /** Nur für den lokalen Test: Anmeldung ohne Handy-Code. Im Livebetrieb verboten. */
  skipCode?: boolean;
  worlds: () => Promise<WorldResult[]>;
  /** Namen der Welten in fester Reihenfolge; `ask` spricht die Welt über ihre Stelle in dieser Liste an. */
  worldNames: string[];
  ask: (world: number, route: string, body?: unknown) => Promise<PanelAnswer>;
  now?: () => number;
}

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const str = (v: unknown, max: number): string => (typeof v === 'string' && v.length <= max ? v : '');

export function createPanel(deps: PanelDeps): { app: express.Express; setupCode: string | null } {
  const now = deps.now ?? Date.now;
  const skipCode = deps.skipCode === true;
  if (skipCode && (deps.secure || deps.trustProxyHops > 0)) throw new Error('Ohne Handy-Code geht es nur beim lokalen Test, nicht im Livebetrieb.');
  const accounts = new AccountStore(deps.dir);
  const log = new PanelLog(deps.dir);
  const sessions = new Sessions();
  const guard = new LoginGuard();
  const cookieName = deps.secure ? '__Host-ashvale-verwaltung' : 'ashvale-verwaltung';
  // Solange es kein Konto gibt: Nur wer das Serverfenster sieht, kennt den Einrichtungscode.
  let setupCode = accounts.empty ? crypto.randomBytes(8).toString('hex') : null;
  const setupSecret = base32(crypto.randomBytes(20));

  const cookieOf = (req: Request): string =>
    (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1) ?? '';
  const setCookie = (res: Response, value: string, maxAgeMs: number) =>
    res.setHeader('Set-Cookie', `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(maxAgeMs / 1000)}${deps.secure ? '; Secure' : ''}`);
  const ipOf = (req: Request) => getClientIp(req, deps.trustProxyHops);
  const fail = (res: Response, status: number, error: string) => void res.status(status).json({ ok: false, error });
  const guarded = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => void fn(req, res).catch(next);
  /** Bremse; true = Anfrage ist schon beantwortet. */
  const blocked = (req: Request, res: Response): boolean => {
    const wait = guard.attempt(addressKey(ipOf(req)), now());
    if (!wait) return false;
    fail(res, 429, `Zu viele Versuche. Bitte in ${Math.ceil(wait / 60_000)} Min. noch einmal.`);
    return true;
  };
  const setupCodeFits = (given: unknown): boolean =>
    setupCode !== null && crypto.timingSafeEqual(crypto.createHash('sha256').update(str(given, 100).trim()).digest(), crypto.createHash('sha256').update(setupCode).digest());
  const signIn = (req: Request, res: Response, name: string, action: string) => {
    guard.success(addressKey(ipOf(req)));
    sessions.end(cookieOf(req));
    log.add({ at: now(), who: name, action, ip: ipOf(req) });
    setCookie(res, sessions.create(name, now()), SESSION_MAX_MS);
    res.json({ ok: true, name });
  };

  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    if (deps.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  // Schreibende Anfragen nur von der eigenen Seite
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET') return next();
    let host = '';
    try { host = new URL(String(req.headers.origin)).host; } catch { /* fehlt oder ungültig */ }
    if (host !== req.headers.host || !req.is('application/json')) return fail(res, 403, 'Nicht erlaubt.');
    next();
  });
  app.use('/api', express.json({ limit: '10kb' }));

  app.get('/api/state', (req, res) => {
    res.json({ ok: true, setup: accounts.empty, skipCode, name: sessions.get(cookieOf(req), now(), false) });
  });

  app.post('/api/setup/start', (req, res) => {
    if (!accounts.empty) return fail(res, 409, 'Die Verwaltung ist schon eingerichtet.');
    if (blocked(req, res)) return;
    if (!setupCodeFits(req.body?.setupCode)) return fail(res, 403, 'Der Einrichtungscode stimmt nicht. Er steht im Fenster, in dem die Verwaltung läuft.');
    guard.success(addressKey(ipOf(req)));
    res.json({ ok: true, secret: setupSecret });
  });

  app.post('/api/setup', guarded(async (req, res) => {
    if (!accounts.empty) return fail(res, 409, 'Die Verwaltung ist schon eingerichtet.');
    if (blocked(req, res)) return;
    if (!setupCodeFits(req.body?.setupCode)) return fail(res, 403, 'Der Einrichtungscode stimmt nicht.');
    const name = str(req.body?.name, 100).trim();
    const password = str(req.body?.password, 200);
    if (!/^[\p{L}\p{N} _.-]{2,24}$/u.test(name)) return fail(res, 400, 'Der Name braucht 2 bis 24 Buchstaben oder Ziffern.');
    if (password.length < PASSWORD_MIN) return fail(res, 400, `Das Passwort braucht mindestens ${PASSWORD_MIN} Zeichen.`);
    const counter = skipCode ? 0 : matchTotp(setupSecret, str(req.body?.code, 6), now());
    if (counter === null) return fail(res, 400, 'Der Code aus der App stimmt nicht. Prüfe, ob die Uhr am Handy richtig geht.');
    if (!(await accounts.createOwner(name, password, setupSecret, counter, now()))) return fail(res, 409, 'Die Verwaltung ist schon eingerichtet.');
    setupCode = null;
    signIn(req, res, name, 'Verwaltung eingerichtet');
  }));

  app.post('/api/login', guarded(async (req, res) => {
    if (accounts.empty) return fail(res, 409, 'Die Verwaltung ist noch nicht eingerichtet.');
    if (blocked(req, res)) return;
    const name = await accounts.verify(str(req.body?.name, 100).trim(), str(req.body?.password, 200), str(req.body?.code, 6), now(), skipCode);
    if (!name) {
      log.add({ at: now(), who: '', action: 'Anmeldung fehlgeschlagen', ip: ipOf(req) });
      return fail(res, 401, 'Name, Passwort oder Code stimmt nicht. Jeder Code gilt nur einmal.');
    }
    signIn(req, res, name, 'Angemeldet');
  }));

  // Ab hier nur mit Anmeldung. `x-auto` = automatische Aktualisierung, sie verlängert die Anmeldung nicht.
  app.use('/api', (req, res, next) => {
    const name = sessions.get(cookieOf(req), now(), req.headers['x-auto'] !== '1');
    if (!name) return fail(res, 401, 'Bitte melde dich an.');
    res.locals.name = name;
    next();
  });
  app.post('/api/logout', (req, res) => {
    sessions.end(cookieOf(req));
    log.add({ at: now(), who: res.locals.name, action: 'Abgemeldet', ip: ipOf(req) });
    setCookie(res, '', 0);
    res.json({ ok: true });
  });
  app.get('/api/overview', guarded(async (_req, res) => {
    res.json({ ok: true, worlds: await deps.worlds() });
  }));
  /** Stelle der Welt; -1 = schon mit Fehler beantwortet. */
  const worldOf = (raw: unknown, res: Response): number => {
    const i = typeof raw === 'number' ? raw : Number(str(raw, 3) || NaN);
    if (Number.isInteger(i) && i >= 0 && i < deps.worldNames.length) return i;
    fail(res, 400, 'Wähle eine Welt aus.');
    return -1;
  };
  const refuse = (res: Response, a: PanelAnswer) => fail(res, a.code === 'unreachable' ? 502 : 400, PROBLEM[a.code ?? ''] ?? 'Das hat nicht geklappt.');
  /** Wer gemeint ist, sagt die Welt und nicht der Browser: So stimmt der Name im Protokoll. */
  const target = async (world: number, uid: string): Promise<{ ok: true; name: string; playerId: string } | { ok: false; code: string }> => {
    const a = await deps.ask(world, `players?q=${encodeURIComponent(uid)}`);
    if (!a.ok) return { ok: false, code: a.code ?? '' };
    const p = ((a.players ?? []) as { uid: string; name: string; playerId: string }[]).find((x) => x.uid === uid);
    return p ? { ok: true, name: p.name, playerId: p.playerId || 'ohne ID' } : { ok: false, code: 'unknown_player' };
  };

  app.get('/api/worlds', (_req, res) => {
    res.json({ ok: true, worlds: deps.worldNames });
  });
  app.get('/api/items', (_req, res) => {
    res.json({ ok: true, items: PANEL_GIFTS, limits: GIFT_LIMITS });
  });
  app.get('/api/players', guarded(async (req, res) => {
    const world = worldOf(req.query.world, res);
    if (world < 0) return;
    const a = await deps.ask(world, `players?q=${encodeURIComponent(str(req.query.q, 60))}`);
    if (!a.ok) return a.code === 'unreachable' ? fail(res, 502, `${deps.worldNames[world]} antwortet nicht.`) : refuse(res, a);
    res.json({ ok: true, players: a.players, total: a.total });
  }));
  app.post('/api/players/action', guarded(async (req, res) => {
    const { action, minutes } = req.body ?? {};
    const world = worldOf(req.body?.world, res);
    if (world < 0) return;
    if (!Object.hasOwn(ACTION_NAME, String(action))) return fail(res, 400, 'Unbekannte Aktion.');
    const uid = str(req.body?.uid, 160);
    const reason = str(req.body?.reason, 200).trim();
    const who = await target(world, uid);
    if (!who.ok) return refuse(res, who);
    const a = await deps.ask(world, 'players/action', { uid, action, minutes: minutes ?? null, reason });
    // Auch ohne Antwort kann es gewirkt haben, deshalb steht es dann mit Hinweis im Protokoll
    if (a.ok || a.code === 'unreachable') {
      const length = action === 'ban' || action === 'mute' ? (minutes == null ? ', ohne Ende' : `, ${minutesText(Number(minutes))}`) : '';
      log.add({ at: now(), who: res.locals.name, action: `${ACTION_NAME[action]}${length}${a.ok ? '' : ' (keine Antwort der Welt)'}`, target: `${who.name} (${who.playerId}) auf ${deps.worldNames[world]}`, note: reason, ip: ipOf(req) });
    }
    if (!a.ok) return refuse(res, a);
    res.json({ ok: true });
  }));
  app.post('/api/players/reset', guarded(async (req, res) => {
    const world = worldOf(req.body?.world, res);
    if (world < 0) return;
    const uid = str(req.body?.uid, 160);
    const reason = str(req.body?.reason, 200).trim();
    const who = await target(world, uid);
    if (!who.ok) return refuse(res, who);
    const a = await deps.ask(world, 'players/reset', { uid, confirm: str(req.body?.confirm, 80) });
    if (a.ok || a.code === 'unreachable') {
      log.add({ at: now(), who: res.locals.name, action: `Dorf zurückgesetzt${a.ok ? '' : ' (keine Antwort der Welt)'}`, target: `${who.name} (${who.playerId}) auf ${deps.worldNames[world]}`, note: reason, ip: ipOf(req) });
    }
    if (!a.ok) return refuse(res, a);
    res.json({ ok: true });
  }));
  app.get('/api/world/backups', guarded(async (req, res) => {
    const world = worldOf(req.query.world, res);
    if (world < 0) return;
    const a = await deps.ask(world, 'world/backups');
    if (!a.ok) return refuse(res, a);
    res.json({ ok: true, backups: a.backups });
  }));
  /** Ganze Welt zurücksetzen oder (mit `backup`) eine Sicherung zurückholen: Name der Welt, dazu Passwort und ein neuer Handy-Code. Beim Teststart reicht der Name. */
  app.post('/api/world/reset', guarded(async (req, res) => {
    const world = worldOf(req.body?.world, res);
    if (world < 0) return;
    const confirm = str(req.body?.confirm, 80).trim();
    const backup = req.body?.backup === undefined ? undefined : str(req.body.backup, 160);
    // Der Name kommt von der Welt selbst: Zeigt die Liste der Verwaltung auf die falsche Welt, fällt es hier auf
    const state = await deps.ask(world, 'overview');
    if (!state.ok) return refuse(res, state);
    if (!confirm || confirm !== (state.overview as PanelOverviewDTO).world.name) return refuse(res, { ok: false, code: 'bad_confirm' });
    const entry = { who: res.locals.name, target: deps.worldNames[world], ip: ipOf(req) };
    if (!skipCode) {
      if (blocked(req, res)) return;
      if (!(await accounts.verify(res.locals.name, str(req.body?.password, 200), str(req.body?.code, 6), now()))) {
        log.add({ ...entry, at: now(), action: `${backup === undefined ? 'Zurücksetzen' : 'Zurückholen'} der Welt fehlgeschlagen`, note: 'Passwort oder Code falsch' });
        return fail(res, 400, 'Passwort oder Code stimmt nicht. Jeder Code gilt nur einmal, warte also auf den nächsten.');
      }
      guard.success(addressKey(ipOf(req)));
    }
    const a = await deps.ask(world, 'world/reset', { confirm, ...(backup === undefined ? {} : { backup }) });
    if (a.ok || a.code === 'unreachable') log.add({ ...entry, at: now(), action: `${backup === undefined ? 'Welt zurückgesetzt' : 'Welt zurückgeholt'}${a.ok ? '' : ' (keine Antwort der Welt)'}`, note: [backup, str(req.body?.reason, 200).trim()].filter(Boolean).join(', ') });
    if (!a.ok) return refuse(res, a);
    res.json({ ok: true });
  }));
  /** 'all' = alle Welten. Leer = schon mit Fehler beantwortet. */
  const worldsOf = (raw: unknown, res: Response): number[] => {
    if (raw === 'all') return deps.worldNames.map((_, i) => i);
    const one = worldOf(raw, res);
    return one < 0 ? [] : [one];
  };
  interface Chosen { resources?: Record<string, number>; sapphires?: number; items?: Record<string, number> }
  const chosen = (body: Chosen | undefined) => ({ resources: body?.resources ?? {}, sapphires: body?.sapphires ?? 0, items: body?.items ?? {} });
  const listText = ({ resources, sapphires, items }: Required<Chosen>, message: string): string => [
    ...Object.entries(resources).map(([k, n]) => `${n} ${RESOURCE_NAME[k] ?? k}`),
    ...(sapphires ? [`${sapphires} Saphire`] : []),
    ...Object.entries(items).map(([k, n]) => `${n} × ${PANEL_GIFTS.find((i) => i.id === k)?.name ?? k}`),
    ...(message ? [`„${message}“`] : []),
  ].join(', ').slice(0, 1500);
  /** Dieselbe Anfrage an eine oder alle Welten. Jede Welt antwortet für sich, das Ergebnis steht je Welt in der Antwort. */
  const spread = async (req: Request, res: Response, route: string, body: unknown, action: string, target: string, note: string): Promise<void> => {
    const list = worldsOf(req.body?.world, res);
    if (!list.length) return;
    const results = await Promise.all(list.map(async (world) => {
      const a = await deps.ask(world, route, body);
      if (a.ok || a.code === 'unreachable') {
        const count = typeof a.sent === 'number' ? ` (${a.sent} Dörfer${a.skipped ? `, ${a.skipped} ausgelassen` : ''})` : '';
        log.add({ at: now(), who: res.locals.name, action: `${action}${a.ok ? '' : ' (keine Antwort der Welt)'}`, target: `${target ? `${target} auf ` : ''}${deps.worldNames[world]}${count}`, note, ip: ipOf(req) });
      }
      return { world: deps.worldNames[world], ok: a.ok, error: a.ok ? undefined : PROBLEM[a.code ?? ''] ?? 'Das hat nicht geklappt.', sent: a.sent, skipped: a.skipped };
    }));
    res.json({ ok: true, results });
  };
  app.post('/api/gift-all', guarded(async (req, res) => {
    const gift = chosen(req.body);
    const message = str(req.body?.message, GIFT_LIMITS.message);
    await spread(req, res, 'gift-all', { id: req.body?.id, ...gift, message }, 'An alle verschickt', '', listText(gift, message));
  }));
  app.get('/api/codes', guarded(async (_req, res) => {
    const worlds = await Promise.all(deps.worldNames.map(async (name, i) => ({ name, ...(await deps.ask(i, 'codes')) })));
    res.json({ ok: true, worlds });
  }));
  app.post('/api/codes', guarded(async (req, res) => {
    const gift = chosen(req.body);
    const message = str(req.body?.message, GIFT_LIMITS.message);
    const code = str(req.body?.code, 40).trim().toUpperCase();
    await spread(req, res, 'codes', { code, days: req.body?.days ?? null, ...gift, message }, 'Geschenkcode angelegt', code, listText(gift, message));
  }));
  app.post('/api/codes/stop', guarded(async (req, res) => {
    const code = str(req.body?.code, 40);
    await spread(req, res, 'codes/stop', { code }, 'Geschenkcode beendet', code, '');
  }));
  app.get('/api/events', guarded(async (_req, res) => {
    const worlds = await Promise.all(deps.worldNames.map(async (name, i) => ({ name, ...(await deps.ask(i, 'events')) })));
    res.json({ ok: true, worlds });
  }));
  app.post('/api/events', guarded(async (req, res) => {
    const world = worldOf(req.body?.world, res);
    if (world < 0) return;
    const { kind, action, start, at, minutes } = req.body as Record<string, unknown>;
    if (!Object.hasOwn(EVENT_NAME, String(kind)) || !Object.hasOwn(EVENT_ACTION, String(action))) return fail(res, 400, 'Unbekannte Aktion.');
    const a = await deps.ask(world, 'events', { kind, action, start, at, minutes });
    if (a.ok || a.code === 'unreachable') {
      const time = (v: unknown) => (typeof v === 'number' && Math.abs(v) < 8e15 ? logTime.format(v) : '');
      const note = [time(start) && `Termin ${time(start)}`, time(at) && `neu ${time(at)}`, typeof minutes === 'number' && `Dauer ${minutesText(minutes)}`].filter(Boolean).join(', ');
      log.add({ at: now(), who: res.locals.name, action: `${EVENT_NAME[kind as PanelEventKind]} ${EVENT_ACTION[action as string]}${a.ok ? '' : ' (keine Antwort der Welt)'}`, target: deps.worldNames[world], note, ip: ipOf(req) });
    }
    if (!a.ok) return refuse(res, a);
    res.json({ ok: true });
  }));
  app.post('/api/announce', guarded(async (req, res) => {
    const text = str(req.body?.text, 1000).trim();
    await spread(req, res, 'announce', { text }, 'Ankündigung', '', text.slice(0, GIFT_LIMITS.announcement));
  }));
  app.post('/api/gift', guarded(async (req, res) => {
    const world = worldOf(req.body?.world, res);
    if (world < 0) return;
    const uid = str(req.body?.uid, 160);
    const who = await target(world, uid);
    if (!who.ok) return refuse(res, who);
    const gift = chosen(req.body);
    const message = str(req.body?.message, GIFT_LIMITS.message);
    const a = await deps.ask(world, 'gift', { uid, id: req.body?.id, ...gift, message });
    if (a.ok || a.code === 'unreachable') {
      log.add({ at: now(), who: res.locals.name, action: `Post verschickt${a.ok ? '' : ' (keine Antwort der Welt)'}`, target: `${who.name} (${who.playerId}) auf ${deps.worldNames[world]}`, note: listText(gift, message), ip: ipOf(req) });
    }
    if (!a.ok) return refuse(res, a);
    res.json({ ok: true });
  }));
  app.get('/api/log', (_req, res) => {
    res.json({ ok: true, entries: log.latest(100) });
  });
  app.use('/api', (_req, res) => fail(res, 404, 'Gibt es nicht.'));

  app.use(express.static(PUBLIC_DIR, { cacheControl: false, dotfiles: 'ignore' }));
  app.use((_req, res) => void res.status(404).type('text').send('Seite nicht gefunden.'));
  app.use((err: { status?: number; message?: string }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status && err.status < 500 ? err.status : 500;
    if (status === 500) console.error('[Panel]', err.message);
    fail(res, status, status === 500 ? 'Da ging etwas schief. Der Fehler steht im Serverfenster.' : 'Ungültige Anfrage.');
  });
  return { app, setupCode };
}
