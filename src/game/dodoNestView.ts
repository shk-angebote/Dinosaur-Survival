/** Dodonest-Fenster auf der Weltkarte: Startknopf, laufende Jagd oder Wartezeit. Regeln in src/shared/dodoEvent.ts. */
import type { AllianceRank, DodoPlanDTO, DodoStateDTO } from '../shared/apiTypes.ts';
import { canStartDodo, dodoPhase } from '../shared/dodoEvent.ts';

/** Öffnet das Fenster des eigenen Dodonests (DodoNestModal.tsx). */
export const OPEN_DODO_NEST_EVENT = 'ashvale:dodonest';

/** Uhr wie „1d 08:26:40“, unter einem Tag „08:26:40“, unter einer Stunde „26:40“. */
export function nestClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const rest = `${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
  return `${days ? `${days}d ` : ''}${days || hours ? `${two(hours)}:` : ''}${rest}`;
}

/** Was am Nest gerade herunterzählt: laufende Jagd, geplanter Start oder Wartezeit. null = bereit. */
export function nestCountdown(
  alliance: { nest?: { level: number } | null; dodo?: DodoStateDTO | null; dodoPlan?: DodoPlanDTO | null },
  nowMs: number
): { label: string; ms: number } | null {
  const { phase, remainingMs } = dodoPhase(alliance, nowMs);
  if (phase === 'active') return { label: 'Läuft noch', ms: remainingMs };
  if (phase !== 'no_nest' && alliance.dodoPlan && alliance.dodoPlan.startAt > nowMs) return { label: 'Startet in', ms: alliance.dodoPlan.startAt - nowMs };
  return phase === 'cooldown' ? { label: 'Wartezeit noch', ms: remainingMs } : null;
}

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
