/**
 * Heldenhöhle im Server-Wirtschaftsbuch (M5 Teil 3a). Reine Funktionen.
 * Der Server hält den Gratis-Knochen-Cooldown; Ziehungen und Beute würfelt er selbst.
 */
import { FREE_BONES_PER_DAY, FREE_BONE_COOLDOWN_MS, freeBonesToday, type HeroCaveState } from '../shared/heroCaveRules.ts';

/** Bereinigt den Zeitpunkt. Ein Cooldown kann nie weiter als der längste mögliche in der Zukunft liegen. */
export function sanitizeHeroCave(raw: unknown, nowMs: number): HeroCaveState {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const n = Math.floor(Number(o.freeAt));
  const freeAt = Number.isFinite(n) && n > 0 ? n : 0;
  const day = Math.floor(Number(o.day));
  const found = Math.floor(Number(o.found));
  const today = day > 0 && found > 0 ? { day, found: Math.min(found, FREE_BONES_PER_DAY) } : {};
  const longest = nowMs + FREE_BONE_COOLDOWN_MS;
  const done = freeBonesToday({ freeAt, ...today }, nowMs) >= FREE_BONES_PER_DAY;
  return { freeAt: Math.min(freeAt, done ? Math.max(longest, (day + 1) * 86_400_000) : longest), ...today };
}

/** Bericht des Browsers (nur für die einmalige Übernahme). */
export function extractHeroCaveReport(blob: unknown): { freeAt: number } | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : null;
  if (!o || o.heroCaveFreeAt === undefined) return undefined;
  return { freeAt: Math.floor(Number(o.heroCaveFreeAt)) || 0 };
}
