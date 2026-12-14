/**
 * Erkundungs-Kampagne im Server-Wirtschaftsbuch (M5 Etappe 2b). Reine Funktionen.
 * Der Server führt Stufenfortschritt, Siege, Erstbelohnungen und die Idle-Beute nach Serverzeit.
 * Grenze: Die Truppstärke meldet der Browser noch selbst (bis Aufgabe 10, Kampf auf dem Server).
 */
import type { ExplorationStateDTO } from '../shared/apiTypes.ts';
import { EXPLORATION_MAX_STAGE } from '../shared/explorationConfig.ts';

export function sanitizeExplorationState(raw: unknown, nowMs: number): ExplorationStateDTO {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const highest = Math.max(0, Math.min(EXPLORATION_MAX_STAGE, Math.floor(Number(r.highestCleared) || 0)));
  const since = Number(r.idleSince);
  const wins = Math.max(0, Math.min(1e7, Math.floor(Number(r.wins) || 0)));
  const battles = Math.max(wins, Math.min(1e7, Math.floor(Number(r.battles) || 0)));
  return {
    highestCleared: highest,
    // Zeitstempel in der Zukunft (falsche Geräteuhr) auf "jetzt" begrenzen
    idleSince: Number.isFinite(since) && since > 0 ? Math.min(Math.floor(since), nowMs) : nowMs,
    battles,
    wins,
    ...(Number(r.ashCarry) > 0 ? { ashCarry: Math.min(0.999, Number(r.ashCarry)) } : {}),
  };
}

/** Bericht des Browsers (nur für die einmalige Übernahme). */
export function extractExplorationReport(blob: unknown, nowMs: number): ExplorationStateDTO | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : null;
  if (!o || !o.exploration || typeof o.exploration !== 'object') return undefined;
  return sanitizeExplorationState(o.exploration, nowMs);
}
