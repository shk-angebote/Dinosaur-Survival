/**
 * Verpasste Spielzeit nachrechnen (Browser UND Server).
 *
 * `advanceEconomy` rechnet die Siedlung von einem Zeitpunkt zum nächsten weiter. Der Server prüft damit jede Meldung des
 * Browsers (`projectEconomy`). Der Browser benutzt über `catchUpEconomy` dieselbe Rechnung, wenn das Spiel geschlossen
 * war oder im Hintergrund pausiert hat (Handy gesperrt, andere App, anderer Tab). Beide müssen dasselbe Ergebnis haben:
 * Meldet der Browser weniger als der Server erwartet, gilt der Unterschied als Ausgabe und die Produktion ist verloren.
 */
import {
  applyOfflineEmberAndPopulation,
  applyOfflineResources,
  applyOnlineEconomyTick,
  blendRates,
  calcPopMax,
  type EconomyRates,
  type OfflineGained,
} from './economySim.ts';
import { getWeatherAt, stormTimeBetween, type WeatherPhase, type WeatherType } from './weather.ts';

/** Kurze Zeiträume werden Sekunde für Sekunde gerechnet, längere in einem Schritt mit den mittleren Raten aus Ruhe und Stürmen. */
export const ONLINE_STEP_SEC = 1;
export const ONLINE_MAX_GAP_MS = 120_000;
/** Mehr als 7 Tage Abwesenheit bringen nicht mehr Ertrag. */
export const OFFLINE_CAP_MS = 7 * 24 * 3600 * 1000;
/** Bis zu diesem Abstand reicht der normale Spielschritt des Browsers (jede Sekunde). */
export const CATCH_UP_MIN_GAP_MS = 5000;

export interface AdvanceOptions {
  /** Kennung des Spielers, sie bestimmt das Wetter. */
  uid: string;
  fromMs: number;
  toMs: number;
  popMax: number;
  ratesFor: (state: any) => EconomyRates;
  onlineMaxGapMs?: number;
}

/** Rechnet `state` von fromMs bis toMs weiter (ohne Ausgaben und Gutschriften). Setzt dabei auch `state.weather`. */
export function advanceEconomy(
  state: any,
  { uid, fromMs, toMs, popMax, ratesFor, onlineMaxGapMs = ONLINE_MAX_GAP_MS }: AdvanceOptions
): { mode: 'online' | 'offline'; intervalMs: number } {
  const rawGap = Math.max(0, toMs - fromMs);
  const gapMs = Math.min(rawGap, OFFLINE_CAP_MS);
  const setWeather = (atMs: number) => {
    const w = getWeatherAt(uid, atMs);
    state.weather = { phase: w.phase, type: w.type, phaseEndsAt: w.phaseEndsAt };
  };

  if (rawGap <= onlineMaxGapMs) {
    let t = fromMs;
    let remainingSec = gapMs / 1000;
    while (remainingSec > 1e-9) {
      const dt = Math.min(ONLINE_STEP_SEC, remainingSec);
      t += dt * 1000;
      setWeather(t);
      applyOnlineEconomyTick(state, ratesFor(state), dt, popMax, t);
      remainingSec -= dt;
    }
    return { mode: 'online', intervalMs: gapMs };
  }

  // Jedes Wetter zählt so lange, wie es in der Zwischenzeit geherrscht hat (nicht das Wetter bei der Rückkehr)
  const storm = stormTimeBetween(uid, toMs - gapMs, toMs);
  const during = (phase: WeatherPhase, type: WeatherType, ms: number) => {
    state.weather = { phase, type, phaseEndsAt: toMs };
    return { rates: ratesFor(state), ms };
  };
  const rates = blendRates([
    during('calm', 'cold', gapMs - storm.cold - storm.ash),
    during('storm', 'cold', storm.cold),
    during('storm', 'ash', storm.ash),
  ]);
  setWeather(toMs);
  const elapsedSec = gapMs / 1000;
  applyOfflineResources(state, rates, elapsedSec);
  applyOfflineEmberAndPopulation(state, rates, elapsedSec, popMax);
  return { mode: 'offline', intervalMs: gapMs };
}

export interface CatchUpResult {
  elapsedSec: number;
  gained: OfflineGained;
  newVillagers: number;
}

/**
 * Browser: rechnet die Zeit seit `state.lastTick` nach. Gibt null zurück, wenn der normale Spielschritt reicht.
 *
 * Ausbauten und Forschungen, die in der Zwischenzeit fertig wurden, zählen ab ihrem Ende mit, genau wie auf dem Server
 * (`advanceLedger`). Eingetragen werden sie hier nicht: Stufe und Belohnung kommen weiter auf dem normalen Weg.
 */
export function catchUpEconomy(
  state: any,
  { uid, now, ratesFor }: { uid: string; now: number; ratesFor: (state: any) => EconomyRates }
): CatchUpResult | null {
  const fromMs = Number(state.lastTick);
  if (!Number.isFinite(fromMs) || now - fromMs <= CATCH_UP_MIN_GAP_MS) return null;

  const working: any = {
    ...state,
    resources: { ...state.resources },
    pop: { ...state.pop },
    buildings: structuredClone(state.buildings),
    completedTechs: [...(state.completedTechs || [])],
  };
  const jobs: { endsAt: number; finish: () => void }[] = [];
  for (const job of [state.activeBuild, state.activeBuild2]) {
    if (!job) continue;
    jobs.push({
      endsAt: job.endsAt,
      finish: () => {
        const b = working.buildings[job.buildingId] || { level: 0, workers: 0 };
        working.buildings[job.buildingId] = { ...b, level: Math.max(b.level, job.targetLevel) };
      },
    });
  }
  const research = state.activeResearch;
  if (research) jobs.push({ endsAt: research.endsAt, finish: () => void working.completedTechs.push(research.techId) });

  let t = fromMs;
  const advanceTo = (toMs: number) => {
    if (toMs <= t) return;
    advanceEconomy(working, { uid, fromMs: t, toMs, popMax: calcPopMax(working), ratesFor });
    t = toMs;
  };
  for (const job of jobs.filter((j) => j.endsAt <= now).sort((a, b) => a.endsAt - b.endsAt)) {
    advanceTo(job.endsAt);
    job.finish();
  }
  advanceTo(now);

  const gained: OfflineGained = { meat: 0, wood: 0, stone: 0, fur: 0 };
  for (const k of ['meat', 'wood', 'stone', 'fur'] as const) {
    gained[k] = Math.round(working.resources[k] - state.resources[k]);
  }
  const newVillagers = working.pop.total - state.pop.total;
  Object.assign(state.resources, working.resources);
  Object.assign(state.pop, working.pop);
  state.ember = working.ember;
  state.morale = working.morale;
  state.lastTick = now;
  return { elapsedSec: Math.floor(Math.min(now - fromMs, OFFLINE_CAP_MS) / 1000), gained, newVillagers };
}
