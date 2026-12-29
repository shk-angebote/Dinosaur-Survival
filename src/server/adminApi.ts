/**
 * Interne Schnittstelle für den Discord-Bot (Geschenkcodes).
 *
 * WICHTIG: Sie läuft auf einem eigenen Port und lauscht nur auf 127.0.0.1. Aus dem Internet ist sie nicht
 * erreichbar (auch nicht über Caddy). Zusätzlich verlangt jede Anfrage den geheimen Schlüssel `ADMIN_API_TOKEN`.
 *
 * Funktionen (alles fest vorgegeben, es gibt keine freien Befehle):
 *   GET  /admin/v1/health
 *   GET  /admin/v1/gift-codes
 *   POST /admin/v1/gift-codes             neuen Code anlegen
 *   POST /admin/v1/players/lookup         PlayerID prüfen
 *   POST /admin/v1/gift-codes/grant       Code für eine PlayerID gutschreiben
 *   GET  /admin/v1/patchnotes[?after=0.1.0]   Patchnotes (nur lesen), älteste zuerst
 *   GET  /admin/v1/patchnotes/latest      neuester Eintrag
 */
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  findUidByPlayerId,
  giftCodeActive,
  resolveGiftCodeForBot,
  trimPendingGifts,
  type GiftCodeRegistry,
} from './giftCodeRegistry.ts';
import { normalizeGiftCode } from '../shared/giftCodeStore.ts';
import type { EconomyLedgerDTO, PendingGiftDTO } from '../shared/apiTypes.ts';
import { loadPatchNotes, patchNotesAfter } from './patchnotes.ts';

export interface AdminApiWorldStore {
  readonly playerSaves: Map<string, { uid: string; tribeName?: string; state?: Record<string, unknown> }>;
  readonly dinoWorld?: any;
  readonly nodeWorld?: any;
  getEconomyLedger(uid: string): EconomyLedgerDTO | undefined;
  setEconomyLedger(uid: string, ledger: EconomyLedgerDTO): void;
}

export interface AdminApiDeps {
  /** Geheimer Schlüssel (mindestens 32 Zeichen). */
  token: string;
  registry: GiftCodeRegistry;
  worldStore: AdminApiWorldStore;
  /** Ordner mit den Patchnotes (Standard: `patchnotes/` im Programmordner). */
  patchnotesDir?: string;
  now?: () => number;
  log?: (message: string) => void;
}

export const MIN_ADMIN_TOKEN_LENGTH = 32;

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value).digest();
}

export function createAdminApp(deps: AdminApiDeps): express.Express {
  if (typeof deps.token !== 'string' || deps.token.length < MIN_ADMIN_TOKEN_LENGTH) {
    throw new Error(`ADMIN_API_TOKEN muss mindestens ${MIN_ADMIN_TOKEN_LENGTH} Zeichen haben.`);
  }
  const now = deps.now ?? (() => Date.now());
  const log = deps.log ?? ((m: string) => console.log(m));
  const tokenHash = sha256(deps.token);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));

  // Schlüssel prüfen (zeitkonstant, damit man ihn nicht über Antwortzeiten erraten kann)
  app.use((req: Request, res: Response, next: NextFunction) => {
    const header = String(req.headers.authorization ?? '');
    const given = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!given || !crypto.timingSafeEqual(sha256(given), tokenHash)) {
      res.status(401).json({ ok: false, code: 'unauthorized', error: 'Nicht erlaubt.' });
      return;
    }
    next();
  });

  app.get('/admin/v1/health', (_req, res) => {
    res.json({ ok: true, giftCodes: deps.registry.list().length, serverTimeMs: now() });
  });

  const notesDir = deps.patchnotesDir ?? 'patchnotes';
  app.get('/admin/v1/patchnotes', (req, res) => {
    const after = typeof req.query.after === 'string' ? req.query.after : undefined;
    res.json({ ok: true, notes: patchNotesAfter(loadPatchNotes(notesDir), after) });
  });

  app.get('/admin/v1/patchnotes/latest', (_req, res) => {
    const notes = loadPatchNotes(notesDir);
    const note = notes[notes.length - 1];
    if (!note) {
      res.status(404).json({ ok: false, code: 'no_patchnotes', error: 'No patch notes yet.' });
      return;
    }
    res.json({ ok: true, note });
  });

  app.get('/admin/v1/gift-codes', (_req, res) => {
    res.json({
      ok: true,
      codes: deps.registry.list().filter((c) => giftCodeActive(c, now())).map((c) => ({
        code: c.code,
        title: c.title,
        summary: c.summary,
        createdAt: c.createdAt,
        resources: c.resources ?? {},
        sapphires: c.sapphires ?? 0,
        items: c.items ?? [],
      })),
    });
  });

  app.post('/admin/v1/gift-codes', (req, res) => {
    const result = deps.registry.add(req.body, now());
    if (!result.ok) {
      const status = result.reason === 'exists' ? 409 : result.reason === 'storage' ? 500 : 400;
      res.status(status).json({ ok: false, code: result.reason, error: result.error });
      return;
    }
    log(`[AdminAPI] Geschenkcode ${result.code.code} angelegt`);
    res.json({ ok: true, code: result.code.code });
  });

  app.post('/admin/v1/players/lookup', (req, res) => {
    const found = findUidByPlayerId(deps.worldStore.playerSaves.values(), req.body?.playerId);
    if (found.status === 'found') {
      // Die interne Konto-Kennung (uid) gibt die Schnittstelle nie heraus
      const hasLedger = Boolean(deps.worldStore.getEconomyLedger(found.uid));
      res.json({ ok: true, found: true, tribeName: found.tribeName, ready: hasLedger });
      return;
    }
    if (found.status === 'invalid') {
      res.status(400).json({ ok: false, code: 'invalid_player_id', error: 'Die PlayerID hat kein gültiges Format.' });
      return;
    }
    res.json({ ok: true, found: false, ambiguous: found.status === 'ambiguous' });
  });

  app.post('/admin/v1/gift-codes/grant', (req, res) => {
    const code = normalizeGiftCode(String(req.body?.code ?? ''));
    const def = resolveGiftCodeForBot(deps.registry, code);
    if (!def) {
      res.status(404).json({ ok: false, code: 'unknown_code', error: 'Diesen Geschenkcode gibt es nicht.' });
      return;
    }

    const found = findUidByPlayerId(deps.worldStore.playerSaves.values(), req.body?.playerId);
    if (found.status === 'invalid') {
      res.status(400).json({ ok: false, code: 'invalid_player_id', error: 'Die PlayerID hat kein gültiges Format.' });
      return;
    }
    if (found.status === 'none') {
      res.status(404).json({ ok: false, code: 'unknown_player', error: 'Diese PlayerID ist dem Server nicht bekannt.' });
      return;
    }
    if (found.status === 'ambiguous') {
      res.status(409).json({ ok: false, code: 'ambiguous_player', error: 'Diese PlayerID gehört mehreren Konten.' });
      return;
    }

    const ledger = deps.worldStore.getEconomyLedger(found.uid);
    if (!ledger) {
      res.status(409).json({ ok: false, code: 'not_synced', error: 'Das Konto ist noch nicht abgeglichen.' });
      return;
    }
    if ((ledger.giftCodes ?? []).includes(code) || (ledger.pendingGifts ?? []).some((g) => g.code === code)) {
      res.status(409).json({ ok: false, code: 'already_redeemed', error: 'Dieser Code ist für das Konto schon vergeben.' });
      return;
    }

    // Nur RESERVIEREN: Der Saldo bleibt unberührt. Beim nächsten Abgleich des Spielers rechnet der Server das
    // Geschenk dazu und meldet es dem Browser einmalig (wie Handels-Gutschriften). So geht nichts verloren,
    // auch wenn der Browser gerade noch einen älteren Stand meldet.
    const gift: PendingGiftDTO = {
      code,
      title: def.title,
      summary: def.summary,
      body: def.body,
      sender: def.sender,
      rewards: {
        resources: { ...(def.resources ?? {}) },
        sapphires: Math.max(0, Math.floor(Number(def.sapphires || 0))),
        items: (def.items ?? []).map((it) => ({ id: it.id, label: it.label, quantity: Math.max(0, Math.floor(Number(it.quantity) || 0)) })),
      },
      grantedAt: now(),
    };
    const next = structuredClone(ledger);
    next.pendingGifts = trimPendingGifts([...(next.pendingGifts ?? []), gift], now());
    deps.worldStore.setEconomyLedger(found.uid, next);
    log(`[AdminAPI] Geschenkcode ${code} für PlayerID ${String(req.body?.playerId).toUpperCase().slice(0, 24)} reserviert`);
    res.json({ ok: true, code, tribeName: found.tribeName });
  });

  // Ungültiges JSON und alles andere: klare, kurze Antwort statt Fehlerseite
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const bad = (err as { type?: string }).type === 'entity.parse.failed';
    res.status(bad ? 400 : 500).json({ ok: false, code: bad ? 'bad_json' : 'server_error', error: bad ? 'Ungültige Anfrage.' : 'Serverfehler.' });
  });
  app.use((_req, res) => {
    res.status(404).json({ ok: false, code: 'not_found', error: 'Unbekannte Funktion.' });
  });

  return app;
}
