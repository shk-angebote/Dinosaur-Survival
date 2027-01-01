/**
 * Geschenkcodes, die zur Laufzeit angelegt werden (z. B. vom Discord-Bot), statt fest im Programm zu stehen.
 *
 * - Die festen Codes aus `giftCodeStore.ts` bleiben unverändert gültig.
 * - Dynamische Codes liegen in einer kleinen JSON-Datei (`data/gift-codes.json`), nicht in der Weltdatenbank.
 * - Hier steht auch das Suchen eines Kontos über die PlayerID und die Aufbereitung der "offenen Geschenke":
 *   Wird ein Code vom Bot gutgeschrieben, merkt sich das Konto das Geschenk, bis der Browser den Beleg
 *   ins Postfach gelegt hat.
 */
import fs from 'node:fs';
import path from 'node:path';
import { GIFT_CODE_CATALOG, normalizeGiftCode, type GiftCodeDefinition } from '../shared/giftCodeStore.ts';
import { RESOURCE_KEYS } from '../shared/economyClaims.ts';
import type { PendingGiftDTO, ResourceKey } from '../shared/apiTypes.ts';

/** Diese Codes sind nur für Entwicklung gedacht und dürfen nie über den Bot vergeben werden. */
const ADMIN_ONLY_CODES = new Set(['ADMINTEST2026', 'TEMPO2026']);

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{3,31}$/;
const ITEM_ID_PATTERN = /^[A-Za-z0-9_-]{1,48}$/;
const PLAYER_ID_PATTERN = /^[A-Z0-9-]{6,24}$/;

const MAX_RESOURCE = 1_000_000;
const MAX_SAPPHIRES = 100_000;
const MAX_ITEM_QUANTITY = 100_000;
const MAX_ITEMS = 20;

/** Wie viele noch nicht abgeholte Geschenke ein Konto höchstens merkt, und wie lange. */
export const MAX_PENDING_GIFTS = 10;
export const PENDING_GIFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export interface StoredGiftCode extends GiftCodeDefinition {
  createdAt: number;
  /** Ab dann nicht mehr einlösbar; fehlt = unbegrenzt gültig. */
  expiresAt?: number;
}
export const giftCodeActive = (c: StoredGiftCode, nowMs: number): boolean => c.expiresAt === undefined || c.expiresAt > nowMs;

export type GiftCodeValidation = { ok: true; def: GiftCodeDefinition } | { ok: false; error: string };

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function wholeNumber(value: unknown, min: number, max: number): number | null {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

/** Prüft die Eingabe für einen neuen Code. Streng: lieber ablehnen als stillschweigend kürzen. */
export function validateGiftCodeInput(raw: unknown): GiftCodeValidation {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Ungültige Eingabe.' };
  const r = raw as Record<string, unknown>;

  const code = normalizeGiftCode(String(r.code ?? ''));
  if (!CODE_PATTERN.test(code)) {
    return { ok: false, error: 'Der Code muss 4 bis 32 Zeichen haben (Buchstaben, Zahlen, - und _).' };
  }
  if (ADMIN_ONLY_CODES.has(code) || Object.prototype.hasOwnProperty.call(GIFT_CODE_CATALOG, code)) {
    return { ok: false, error: 'Diesen Code gibt es im Spiel schon.' };
  }

  const title = text(r.title, 80);
  const summary = text(r.summary, 160);
  const body = text(r.body, 1000);
  if (!title) return { ok: false, error: 'Ein Titel fehlt.' };
  if (!summary) return { ok: false, error: 'Eine Kurzbeschreibung fehlt.' };
  const sender = text(r.sender, 40) || 'Geschenkcode-System';

  const resources: Partial<Record<ResourceKey, number>> = {};
  if (r.resources !== undefined && r.resources !== null) {
    if (typeof r.resources !== 'object' || Array.isArray(r.resources)) return { ok: false, error: 'Rohstoffe sind ungültig.' };
    for (const [key, value] of Object.entries(r.resources as Record<string, unknown>)) {
      if (!(RESOURCE_KEYS as readonly string[]).includes(key)) return { ok: false, error: `Unbekannter Rohstoff „${key.slice(0, 20)}“.` };
      const n = wholeNumber(value, 1, MAX_RESOURCE);
      if (n === null) return { ok: false, error: `Die Menge für ${key} muss eine ganze Zahl von 1 bis ${MAX_RESOURCE} sein.` };
      resources[key as ResourceKey] = n;
    }
  }

  let sapphires = 0;
  if (r.sapphires !== undefined && r.sapphires !== null && Number(r.sapphires) !== 0) {
    const n = wholeNumber(r.sapphires, 1, MAX_SAPPHIRES);
    if (n === null) return { ok: false, error: `Saphire müssen eine ganze Zahl von 1 bis ${MAX_SAPPHIRES} sein.` };
    sapphires = n;
  }

  const items: { id: string; label: string; quantity: number }[] = [];
  if (r.items !== undefined && r.items !== null) {
    if (!Array.isArray(r.items) || r.items.length > MAX_ITEMS) return { ok: false, error: `Höchstens ${MAX_ITEMS} Gegenstände.` };
    for (const it of r.items) {
      const o = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
      const id = typeof o.id === 'string' ? o.id : '';
      if (!ITEM_ID_PATTERN.test(id)) return { ok: false, error: 'Eine Gegenstands-Kennung ist ungültig.' };
      const quantity = wholeNumber(o.quantity, 1, MAX_ITEM_QUANTITY);
      if (quantity === null) return { ok: false, error: `Die Anzahl muss eine ganze Zahl von 1 bis ${MAX_ITEM_QUANTITY} sein.` };
      items.push({ id, label: text(o.label, 60) || id, quantity });
    }
  }

  if (!Object.keys(resources).length && !sapphires && !items.length) {
    return { ok: false, error: 'Ein Geschenkcode braucht mindestens eine Belohnung.' };
  }

  return {
    ok: true,
    def: {
      code,
      title,
      summary,
      body: body || summary,
      sender,
      ...(Object.keys(resources).length ? { resources } : {}),
      ...(sapphires ? { sapphires } : {}),
      ...(items.length ? { items } : {}),
    },
  };
}

export type AddGiftCodeResult = { ok: true; code: StoredGiftCode } | { ok: false; reason: 'invalid' | 'exists' | 'storage'; error: string };

export class GiftCodeRegistry {
  private readonly codes = new Map<string, StoredGiftCode>();

  /** `file` = Pfad der JSON-Datei, `null` = nur im Arbeitsspeicher (Tests). */
  constructor(private readonly file: string | null) {
    this.load();
  }

  /** Nur gültige Codes, abgelaufene gibt es für Spieler und Bot nicht mehr. */
  get(code: string, nowMs = Date.now()): StoredGiftCode | undefined {
    const found = this.codes.get(normalizeGiftCode(code));
    return found && giftCodeActive(found, nowMs) ? found : undefined;
  }

  list(): StoredGiftCode[] {
    return [...this.codes.values()].sort((a, b) => a.createdAt - b.createdAt);
  }

  /** Beendet einen Code sofort. Er bleibt gespeichert, damit derselbe Name nicht noch einmal vergeben wird. */
  stop(code: string, nowMs: number): boolean {
    const found = this.get(code, nowMs);
    if (!found) return false;
    this.codes.set(found.code, { ...found, expiresAt: nowMs });
    if (this.save()) return true;
    this.codes.set(found.code, found);
    return false;
  }

  add(input: unknown, nowMs: number, expiresAt?: number): AddGiftCodeResult {
    const checked = validateGiftCodeInput(input);
    if (!checked.ok) return { ok: false, reason: 'invalid', error: checked.error };
    if (this.codes.has(checked.def.code)) return { ok: false, reason: 'exists', error: 'Diesen Code gibt es schon.' };
    const stored: StoredGiftCode = { ...checked.def, createdAt: nowMs, ...(expiresAt === undefined ? {} : { expiresAt }) };
    this.codes.set(stored.code, stored);
    if (!this.save()) {
      this.codes.delete(stored.code);
      return { ok: false, reason: 'storage', error: 'Der Code konnte nicht gespeichert werden.' };
    }
    return { ok: true, code: stored };
  }

  private load(): void {
    if (!this.file || !fs.existsSync(this.file)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8')) as { codes?: Record<string, StoredGiftCode> };
      for (const [key, def] of Object.entries(parsed.codes ?? {})) {
        const checked = validateGiftCodeInput(def);
        if (checked.ok && checked.def.code === key) {
          const expiresAt = Number(def.expiresAt);
          this.codes.set(key, { ...checked.def, createdAt: Number(def.createdAt) || 0, ...(expiresAt > 0 ? { expiresAt } : {}) });
        }
      }
    } catch (err) {
      // Kaputte Datei nicht überschreiben, sondern zur Seite legen, damit nichts verloren geht
      const aside = `${this.file}.kaputt-${Date.now()}`;
      try {
        fs.renameSync(this.file, aside);
      } catch {
        /* ignorieren */
      }
      console.error(`[GiftCodes] Datei unlesbar, zur Seite gelegt als ${aside}:`, (err as Error).message);
    }
  }

  private save(): boolean {
    if (!this.file) return true;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      const codes: Record<string, StoredGiftCode> = {};
      for (const c of this.list()) codes[c.code] = c;
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, codes }, null, 2), 'utf8');
      fs.renameSync(tmp, this.file);
      return true;
    } catch (err) {
      console.error('[GiftCodes] Speichern fehlgeschlagen:', (err as Error).message);
      return false;
    }
  }
}

/** Welche Codes darf der Bot vergeben: eigene Codes und feste Codes, aber nie die Entwickler-Codes. */
export function resolveGiftCodeForBot(registry: GiftCodeRegistry, rawCode: string): GiftCodeDefinition | undefined {
  const code = normalizeGiftCode(rawCode);
  if (!code || ADMIN_ONLY_CODES.has(code)) return undefined;
  return registry.get(code) ?? (Object.prototype.hasOwnProperty.call(GIFT_CODE_CATALOG, code) ? GIFT_CODE_CATALOG[code] : undefined);
}

export function normalizePlayerIdInput(raw: unknown): string | null {
  const id = String(raw ?? '').trim().toUpperCase();
  return PLAYER_ID_PATTERN.test(id) ? id : null;
}

export type PlayerLookup =
  | { status: 'found'; uid: string; tribeName: string }
  | { status: 'none' }
  | { status: 'ambiguous' }
  | { status: 'invalid' };

/** Sucht das Konto zu einer PlayerID in den gespeicherten Spielständen (die ID steht im Spielstand). */
export function findUidByPlayerId(
  saves: Iterable<{ uid: string; tribeName?: string; state?: Record<string, unknown> }>,
  rawPlayerId: unknown
): PlayerLookup {
  const wanted = normalizePlayerIdInput(rawPlayerId);
  if (!wanted) return { status: 'invalid' };
  let hit: { uid: string; tribeName: string } | null = null;
  for (const save of saves) {
    const id = typeof save.state?.playerId === 'string' ? save.state.playerId.trim().toUpperCase() : '';
    if (id !== wanted) continue;
    if (hit && hit.uid !== save.uid) return { status: 'ambiguous' };
    hit = { uid: save.uid, tribeName: String(save.tribeName ?? '') };
  }
  return hit ? { status: 'found', ...hit } : { status: 'none' };
}

/** Prüft ein vom Server gespeichertes Geschenk beim Laden (kaputte oder fremde Einträge fliegen raus). */
export function sanitizePendingGifts(raw: unknown): PendingGiftDTO[] {
  if (!Array.isArray(raw)) return [];
  const out: PendingGiftDTO[] = [];
  for (const g of raw.slice(-MAX_PENDING_GIFTS)) {
    if (!g || typeof g !== 'object') continue;
    const o = g as Record<string, unknown>;
    const code = normalizeGiftCode(String(o.code ?? ''));
    const title = text(o.title, 80);
    if (!code || code.length > 60 || !title) continue;
    const rewardsIn = (o.rewards && typeof o.rewards === 'object' ? o.rewards : {}) as Record<string, unknown>;
    const resources: Partial<Record<ResourceKey, number>> = {};
    for (const key of RESOURCE_KEYS) {
      const n = Math.floor(Number((rewardsIn.resources as Record<string, unknown> | undefined)?.[key]));
      if (n > 0 && n <= MAX_RESOURCE) resources[key] = n;
    }
    const items: { id: string; label: string; quantity: number }[] = [];
    for (const it of Array.isArray(rewardsIn.items) ? rewardsIn.items.slice(0, MAX_ITEMS) : []) {
      const id = typeof it?.id === 'string' && ITEM_ID_PATTERN.test(it.id) ? it.id : '';
      const quantity = Math.floor(Number(it?.quantity));
      if (id && quantity > 0 && quantity <= MAX_ITEM_QUANTITY) items.push({ id, label: text(it.label, 60) || id, quantity });
    }
    const sapphires = Math.floor(Number(rewardsIn.sapphires));
    out.push({
      code,
      title,
      summary: text(o.summary, 160),
      body: text(o.body, 1000),
      sender: text(o.sender, 40) || 'Geschenkcode-System',
      rewards: { resources, sapphires: sapphires > 0 && sapphires <= MAX_SAPPHIRES ? sapphires : 0, items },
      grantedAt: Number.isFinite(Number(o.grantedAt)) ? Number(o.grantedAt) : 0,
      ...(o.quiet === true ? { quiet: true } : {}),
    });
  }
  return out;
}

/** Alte Einträge entfernen und die Liste begrenzen. */
export function trimPendingGifts(list: PendingGiftDTO[], nowMs: number): PendingGiftDTO[] {
  return list.filter((g) => nowMs - g.grantedAt <= PENDING_GIFT_MAX_AGE_MS).slice(-MAX_PENDING_GIFTS);
}
