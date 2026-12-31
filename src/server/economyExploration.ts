/**
 * Erkundungs-Kampagne im Server-Wirtschaftsbuch (M5 Etappe 2b). Reine Funktionen.
 * Der Server führt Stufenfortschritt, Siege, Erstbelohnungen und die Idle-Beute nach Serverzeit.
 * Die Kraft des Trupps kommt aus dem Buch (buildExplorationSquad).
 */
import type { ExplorationStateDTO, PendingGiftDTO } from '../shared/apiTypes.ts';
import { calcExplorationIdle, EXPLORATION_MAX_STAGE, EXPLORATION_SEASON } from '../shared/explorationConfig.ts';
import { GIFT_ITEMS } from '../shared/giftItems.ts';

const isCurrent = (r: Record<string, unknown>): boolean => Number(r.season) === EXPLORATION_SEASON;

/** Ein Stand aus einem älteren Durchgang zählt nicht mehr: zurück auf Anfang. */
export function sanitizeExplorationState(raw: unknown, nowMs: number): ExplorationStateDTO {
  const given = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const r = isCurrent(given) ? given : {};
  const highest = Math.max(0, Math.min(EXPLORATION_MAX_STAGE, Math.floor(Number(r.highestCleared) || 0)));
  const since = Number(r.idleSince);
  const wins = Math.max(0, Math.min(1e7, Math.floor(Number(r.wins) || 0)));
  const battles = Math.max(wins, Math.min(1e7, Math.floor(Number(r.battles) || 0)));
  return {
    season: EXPLORATION_SEASON,
    highestCleared: highest,
    // Zeitstempel in der Zukunft (falsche Geräteuhr) auf "jetzt" begrenzen
    idleSince: Number.isFinite(since) && since > 0 ? Math.min(Math.floor(since), nowMs) : nowMs,
    battles,
    wins,
    ...(Number(r.ashCarry) > 0 ? { ashCarry: Math.min(0.999, Number(r.ashCarry)) } : {}),
  };
}

/** Kennung des Briefs zum Neustart. Der gemerkte Code verhindert ein zweites Mal. */
export const EXPLORATION_RESTART_CODE = `ERKUNDUNG-${EXPLORATION_SEASON}`;

/** Brief für Spieler, deren Erkundung neu beginnt. Er bringt die Beute mit, die im alten Durchgang noch nicht abgeholt war. */
export function explorationRestartGift(raw: unknown, nowMs: number): PendingGiftDTO | undefined {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const highest = Math.min(EXPLORATION_MAX_STAGE, Math.floor(Number(r.highestCleared) || 0));
  if (isCurrent(r) || highest <= 0) return undefined;
  const idle = calcExplorationIdle(highest, Number(r.idleSince) || nowMs, nowMs, Number(r.ashCarry) || 0);
  return {
    code: EXPLORATION_RESTART_CODE,
    title: 'Die Erkundung beginnt neu',
    summary: 'Ab jetzt kämpfen dort nur noch deine Helden.',
    body: 'In der Erkundung zählt jetzt allein die Kraft deiner Helden, Soldaten kämpfen dort nicht mehr mit. Deshalb starten alle wieder bei Stufe 1 und bekommen die Belohnungen der Stufen noch einmal. Beute, die du noch nicht abgeholt hattest, liegt diesem Brief bei.',
    sender: 'Stammeswache',
    rewards: { resources: idle.resources, sapphires: 0, items: Object.entries(idle.items).filter(([, n]) => n > 0).map(([id, quantity]) => ({ id, label: GIFT_ITEMS.find((i) => i.id === id)?.name ?? id, quantity })) },
    grantedAt: nowMs,
  };
}

/** Bericht des Browsers (nur für die einmalige Übernahme). */
export function extractExplorationReport(blob: unknown, nowMs: number): ExplorationStateDTO | undefined {
  const o = blob && typeof blob === 'object' ? (blob as Record<string, unknown>) : null;
  if (!o || !o.exploration || typeof o.exploration !== 'object') return undefined;
  return sanitizeExplorationState(o.exploration, nowMs);
}
