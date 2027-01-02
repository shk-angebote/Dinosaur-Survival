/** Dodonest-Fenster auf der Weltkarte: Startknopf, laufende Jagd oder Wartezeit. Regeln in src/shared/dodoEvent.ts. */
import type { AllianceRank, DodoStateDTO } from '../shared/apiTypes.ts';
import { canStartDodo, dodoPhase } from '../shared/dodoEvent.ts';

const box = (label: string, clock: string) =>
  `<div class="stat-box" style="font-size:12px; color:#fbbf24;"><span>${label}</span> · <span class="mono">${clock}</span></div>`;

export function dodoNestActionHtml(
  alliance: { nest?: { level: number } | null; dodo?: DodoStateDTO | null },
  rank: AllianceRank,
  nowMs: number,
  formatMs: (ms: number) => string
): string {
  const { phase, remainingMs } = dodoPhase(alliance, nowMs);
  if (phase === 'active') return box('Dodo-Jagd läuft', formatMs(remainingMs));
  if (phase === 'cooldown') return box('Wartezeit noch', formatMs(remainingMs));
  const check = canStartDodo(alliance, rank, nowMs);
  if (!check.ok) return `<div class="stat-box" style="font-size:12px;">${check.error}</div>`;
  return '<button class="btn-primary" data-dodo-start="1">Dodo-Jagd starten</button>';
}
