/**
 * Browser-Seite des Wirtschaftsbuchs (M2b-2): reine Hilfsfunktionen für die Claim-Warteschlange.
 * Keine Zugriffe auf Browser oder Server, deshalb einfach testbar.
 *
 * Ablauf: Jede Gutschrift (Kiste, Beute, ...) wird als Claim mit eindeutiger Kennung vorgemerkt und
 * bleibt im Spielstand, bis der Server sie in `acknowledgedClaimIds` bestätigt.
 */
import type { EconomyClaimDTO, ResourceKey } from './apiTypes';

export const RESOURCE_KEYS: readonly ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];
/** Gleiche Grenzen wie der Server (economyAuthority.ts). */
export const MAX_CLAIMS_PER_REQUEST = 50;
/** Obergrenze der aufbewahrten, unbestätigten Claims im Spielstand (Schutz vor endlosem Wachstum). */
export const MAX_PENDING_CLAIMS = 200;
export const CLAIM_ID_MAX_LENGTH = 64;
/** Korrekturen unterhalb dieser Größe sind Rundungsrauschen der Produktion und werden ignoriert. */
export const MIN_CORRECTION = 0.5;

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Bereinigt die Mengen eines Claims: nur bekannte Ressourcen, ganze Zahlen größer 0. */
export function cleanAmounts(raw: unknown): Partial<Record<ResourceKey, number>> {
  const out: Partial<Record<ResourceKey, number>> = {};
  if (!isObject(raw)) return out;
  for (const key of RESOURCE_KEYS) {
    const n = Math.floor(Number(raw[key]));
    if (Number.isFinite(n) && n > 0) out[key] = n;
  }
  return out;
}

/** Bereinigt Gegenstände eines Claims: gültige Kennungen, ganze Zahlen größer 0. */
export function cleanItems(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isObject(raw)) return out;
  for (const [id, v] of Object.entries(raw).slice(0, 50)) {
    if (!/^[A-Za-z0-9_-]{1,48}$/.test(id)) continue;
    const n = Math.floor(Number(v));
    if (Number.isFinite(n) && n > 0) out[id] = n;
  }
  return out;
}

/**
 * Wendet die Rucksack-Korrektur des Servers (Serverwert minus gemeldeter Wert) als Differenz an.
 * Ergebnis nie negativ. Gibt nur geänderte Einträge zurück.
 */
/** Wendet die Saphir-Korrektur als Differenz an (nie negativ). */
export function applySapphireCorrection(balance: number, correction: unknown): number | null {
  const c = Math.round(Number(correction));
  if (!Number.isFinite(c) || c === 0) return null;
  const cur = Number.isFinite(Number(balance)) ? Number(balance) : 0;
  return Math.max(0, cur + c);
}

export function applyInventoryCorrections(inventory: Record<string, number>, corrections: unknown): Record<string, number> {
  const changed: Record<string, number> = {};
  if (!isObject(corrections)) return changed;
  for (const [id, raw] of Object.entries(corrections)) {
    const c = Math.round(Number(raw));
    if (!Number.isFinite(c) || c === 0 || !/^[A-Za-z0-9_-]{1,48}$/.test(id)) continue;
    const cur = Number(inventory[id]);
    changed[id] = Math.max(0, (Number.isFinite(cur) ? cur : 0) + c);
  }
  return changed;
}

/** Liest die gespeicherte Warteschlange (z. B. aus dem Spielstand) defensiv ein. */
export function normalizePendingClaims(raw: unknown): EconomyClaimDTO[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: EconomyClaimDTO[] = [];
  for (const item of raw) {
    if (!isObject(item)) continue;
    const id = typeof item.id === 'string' ? item.id : '';
    const reason = typeof item.reason === 'string' ? item.reason.slice(0, 32) : '';
    if (!id || id.length > CLAIM_ID_MAX_LENGTH || !reason || seen.has(id)) continue;
    const amounts = cleanAmounts(item.amounts);
    const items = cleanItems(item.items);
    const sap = Math.floor(Number(item.sapphires));
    const hasSap = Number.isFinite(sap) && sap > 0;
    if (Object.keys(amounts).length === 0 && Object.keys(items).length === 0 && !hasSap) continue;
    seen.add(id);
    out.push({
      id,
      reason,
      amounts,
      ...(Object.keys(items).length > 0 ? { items } : {}),
      ...(hasSap ? { sapphires: sap } : {}),
    });
  }
  return out.slice(-MAX_PENDING_CLAIMS);
}

/** Erzeugt eine eindeutige Kennung. `counter` muss pro Spielstand hochgezählt werden. */
export function makeClaimId(playerKey: string, nowMs: number, counter: number): string {
  const safeKey = String(playerKey || 'p')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 24);
  return `${safeKey || 'p'}-${Math.floor(nowMs).toString(36)}-${Math.max(0, Math.floor(counter)).toString(36)}`.slice(
    0,
    CLAIM_ID_MAX_LENGTH
  );
}

/**
 * Hängt einen Claim an die Warteschlange (ohne die Eingabe zu verändern).
 * Leere Mengen werden nicht vorgemerkt. Ist die Warteschlange voll, fällt der älteste Claim weg.
 */
export function addClaim(
  pending: readonly EconomyClaimDTO[],
  claim: { id: string; reason: string; amounts: unknown; items?: unknown; sapphires?: unknown }
): EconomyClaimDTO[] {
  const amounts = cleanAmounts(claim.amounts);
  const items = cleanItems(claim.items);
  const sap = Math.floor(Number(claim.sapphires));
  const hasSap = Number.isFinite(sap) && sap > 0;
  if (Object.keys(amounts).length === 0 && Object.keys(items).length === 0 && !hasSap) return [...pending];
  if (pending.some((c) => c.id === claim.id)) return [...pending];
  return [
    ...pending,
    {
      id: claim.id,
      reason: claim.reason,
      amounts,
      ...(Object.keys(items).length > 0 ? { items } : {}),
      ...(hasSap ? { sapphires: sap } : {}),
    },
  ].slice(-MAX_PENDING_CLAIMS);
}

/** Die nächsten Claims für eine Anfrage (älteste zuerst). Die Warteschlange bleibt unverändert. */
export function selectClaimsToSend(pending: readonly EconomyClaimDTO[]): EconomyClaimDTO[] {
  return pending.slice(0, MAX_CLAIMS_PER_REQUEST);
}

/** Entfernt alle vom Server bestätigten Claims. */
export function removeAcknowledged(
  pending: readonly EconomyClaimDTO[],
  acknowledgedIds: unknown
): EconomyClaimDTO[] {
  if (!Array.isArray(acknowledgedIds) || acknowledgedIds.length === 0) return [...pending];
  const ack = new Set(acknowledgedIds.filter((x): x is string => typeof x === 'string'));
  return pending.filter((c) => !ack.has(c.id));
}

/**
 * Wendet die Server-Korrektur (Serverwert minus gemeldeter Wert) auf den aktuellen Bestand an.
 * Es wird nur die Differenz addiert, nie der Serverwert gesetzt, weil das Spiel während der
 * Antwortzeit weiterläuft. Das Ergebnis wird nie negativ. Rauschen unter MIN_CORRECTION wird ignoriert.
 * Gibt nur die Felder zurück, die sich geändert haben.
 */
export function applyCorrections(
  resources: Partial<Record<ResourceKey, number>>,
  corrections: unknown
): Partial<Record<ResourceKey, number>> {
  const changed: Partial<Record<ResourceKey, number>> = {};
  if (!isObject(corrections)) return changed;
  for (const key of RESOURCE_KEYS) {
    const c = Number(corrections[key]);
    if (!Number.isFinite(c) || Math.abs(c) < MIN_CORRECTION) continue;
    const current = Number(resources[key]);
    const base = Number.isFinite(current) ? current : 0;
    changed[key] = Math.max(0, base + c);
  }
  return changed;
}
