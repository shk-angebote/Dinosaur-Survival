/**
 * Heldenhöhle im Server-Wirtschaftsbuch (M5 Teil 3a). Reine Funktionen.
 * Der Server hält den Gratis-Knochen-Cooldown; Ziehungen und Beute würfelt er selbst.
 */
import { FREE_BONE_COOLDOWN_MS } from '../shared/heroCaveRules.ts';

/** Bereinigt den Zeitpunkt. Ein Cooldown kann nie weiter als der längste mögliche in der Zukunft liegen. */
export function sanitizeHeroCave(rawFreeAt: unknown, nowMs: number): { freeAt: number } {
  const n = Math.floor(Number(rawFreeAt));
  const freeAt = Number.isFinite(n) && n > 0 ? n : 0;
  return { freeAt: Math.min(freeAt, nowMs + FREE_BONE_COOLDOWN_MS) };
}

/** Bericht des Browsers (nur für die einmalige Übernahme). */
export function extractHeroCaveReport(blob: unknown): { freeAt: number } | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : null;
  if (!o || o.heroCaveFreeAt === undefined) return undefined;
  return { freeAt: Math.floor(Number(o.heroCaveFreeAt)) || 0 };
}
