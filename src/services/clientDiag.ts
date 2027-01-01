/**
 * Merkt sich die letzten Schritte auf dem Gerät. Stürzt die Seite ab, geht die Spur beim nächsten Start an den Server.
 * Gespeichert werden nur Kennzeichen von Knöpfen und technische Ereignisse, keine Texte oder Namen.
 */
import { activeViewLine } from '../perfOverlay';
import { TRAIL_MAX, reportsFromLastRun, type ClientReport, type RunRecord } from '../shared/clientReport';

/** Setzt der Build ein (vite.config.ts): neueste Version aus patchnotes/. */
declare const __GAME_VERSION__: string | undefined;

const RUN_KEY = 'ashvale_diag_run';
const PENDING_KEY = 'ashvale_diag_pending';
const PENDING_MAX = 5;
/** So oft wird das Lebenszeichen für eine spätere Absturzmeldung erneuert. */
const ALIVE_EVERY_S = 3;

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') as T | null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // voller oder gesperrter Speicher: die Meldung ist nicht spielwichtig
  }
}

const run: RunRecord = { startedAt: 0, state: 'visible', trail: [] };
let started = false;

export function queueReport(report: ClientReport): void {
  write(PENDING_KEY, [...(read<ClientReport[]>(PENDING_KEY) || []), report].slice(-PENDING_MAX));
}

export function diagStep(text: string): void {
  if (!started) return;
  run.trail = [...run.trail, `${Math.round(performance.now() / 1000)}s ${text}`.slice(0, 120)].slice(-TRAIL_MAX);
  write(RUN_KEY, run);
}

export function diagTrail(): string[] {
  return [...run.trail];
}

/** Eine 3D-Ansicht hatte ihre Grafik verloren: geht mit den letzten Schritten an den Server. */
export function reportContext(view: string, result: string, lostMs: number): void {
  diagStep(`webgl ${view} ${result}`);
  queueReport({ kind: 'gpu', note: `${view} ${result}`, durationMs: Math.round(lostMs), trail: diagTrail() });
}

let sending = false;
/** Schickt liegengebliebene Meldungen; was nicht ankommt, bleibt für den nächsten Versuch. */
export async function flushReports(send: (report: ClientReport) => Promise<boolean>): Promise<void> {
  const pending = read<ClientReport[]>(PENDING_KEY) || [];
  if (sending || !pending.length) return;
  sending = true;
  try {
    let sent = 0;
    while (sent < pending.length && (await send(pending[sent]))) sent += 1;
    if (sent) write(PENDING_KEY, (read<ClientReport[]>(PENDING_KEY) || []).slice(sent));
  } catch {
    // nächster Abgleich versucht es wieder
  } finally {
    sending = false;
  }
}

function describe(target: EventTarget | null): string {
  const el = (target as Element | null)?.closest?.('button,a,[data-action],[id]');
  if (!el) return '';
  const data = [...el.attributes]
    .filter((a) => a.name === 'data-action' || a.name === 'data-tab')
    .map((a) => `[${a.name}=${a.value}]`)
    .join('');
  const cls = el.classList[0] ? `.${el.classList[0]}` : '';
  return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : cls}${data}`;
}

export function startClientDiag(): void {
  if (started || typeof window === 'undefined') return;
  for (const report of reportsFromLastRun(read<RunRecord>(RUN_KEY))) queueReport(report);
  started = true;
  run.startedAt = performance.timeOrigin;
  run.state = document.visibilityState === 'hidden' ? 'hidden' : 'visible';
  run.trail = [];
  run.version = typeof __GAME_VERSION__ === 'string' ? __GAME_VERSION__ : undefined;
  write(RUN_KEY, run);

  const frames = new Map<string, number>();
  window.setInterval(() => {
    if (run.state !== 'visible') return;
    run.alive = `lebte bis ${Math.round(performance.now() / 1000)}s · ${activeViewLine(frames, ALIVE_EVERY_S)} · ${document.getElementsByTagName('*').length} Elemente`;
    write(RUN_KEY, run);
  }, ALIVE_EVERY_S * 1000);

  const setState = (state: RunRecord['state']) => {
    run.state = state;
    diagStep(state);
  };
  document.addEventListener('visibilitychange', () => setState(document.visibilityState === 'hidden' ? 'hidden' : 'visible'));
  window.addEventListener('pagehide', () => setState('closed'));
  window.addEventListener('pageshow', () => setState('visible'));
  document.addEventListener('click', (e) => {
    const what = describe(e.target);
    if (what) diagStep(what);
  }, true);
  window.addEventListener('error', (e) => diagStep(`Fehler: ${e.message} (${e.lineno}:${e.colno})`));
  window.addEventListener('unhandledrejection', (e) => diagStep(`Fehler: ${String((e.reason as Error)?.message ?? e.reason)}`));
  // Grafik verloren: auf dem iPhone oft die Vorstufe eines Absturzes. Das Zurückholen meldet `reportContext`.
  document.addEventListener('webglcontextlost', () => diagStep('webglcontextlost'), true);
}
