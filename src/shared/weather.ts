/**
 * Wetter der vulkanischen Nacht, als feste Rechnung aus Serverzeit und Spieler-Kennung (M2a).
 *
 * Bisher hat jeder Browser sein Wetter selbst gewürfelt. Jetzt ist das Wetter eine Funktion von
 * (Kennung, Zeit): Browser und Server berechnen für jeden Spieler jederzeit dasselbe, auch für Zeiten,
 * in denen der Spieler offline war. Jeder Spieler hat einen eigenen zeitlichen Versatz, die Stürme kommen
 * also nicht für alle gleichzeitig.
 *
 * Ablauf eines Zyklus (wie bisher, mit festem Mittelwert statt Zufallsdauer):
 *   Ruhe 187,5 s -> Vorwarnung 75 s -> Sturm 105 s  (zusammen 367,5 s)
 * Der Sturmtyp (Kälte oder Asche) ist pro Zyklus fest und wird aus Kennung und Zyklusnummer abgeleitet.
 */

export type WeatherPhase = 'calm' | 'warning' | 'storm';
export type WeatherType = 'cold' | 'ash';

export interface WeatherAt {
  phase: WeatherPhase;
  type: WeatherType;
  /** Serverzeit (ms), zu der diese Phase endet. */
  phaseEndsAt: number;
}

export const WEATHER_CALM_MS = 187_500;
export const WEATHER_WARNING_MS = 75_000;
export const WEATHER_STORM_MS = 105_000;
export const WEATHER_CYCLE_MS = WEATHER_CALM_MS + WEATHER_WARNING_MS + WEATHER_STORM_MS;

/** FNV-1a, 32 Bit: einfache, überall gleiche Textprüfsumme. */
function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mischt zwei 32-Bit-Zahlen (Murmur-Finalisierung). */
function mix(a: number, b: number): number {
  let x = (a ^ Math.imul(b | 0, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

/** Wie lange (ms) Kälte- und Aschestürme im Zeitraum geherrscht haben. Der Rest war Ruhe oder Vorwarnung, beides ohne Wirkung. */
export function stormTimeBetween(seedId: string, fromMs: number, toMs: number): Record<WeatherType, number> {
  const storm: Record<WeatherType, number> = { cold: 0, ash: 0 };
  for (let t = fromMs; t < toMs; ) {
    const w = getWeatherAt(seedId, t);
    const end = Math.min(toMs, w.phaseEndsAt);
    if (w.phase === 'storm') storm[w.type] += end - t;
    t = end;
  }
  return storm;
}

export function getWeatherAt(seedId: string, serverTimeMs: number): WeatherAt {
  const seed = hashText(String(seedId));
  const t = Math.floor(serverTimeMs) + (seed % WEATHER_CYCLE_MS);
  const cycleIndex = Math.floor(t / WEATHER_CYCLE_MS);
  const pos = t - cycleIndex * WEATHER_CYCLE_MS;
  const type: WeatherType = (mix(seed, cycleIndex) >>> 16) & 1 ? 'ash' : 'cold';

  if (pos < WEATHER_CALM_MS) {
    return { phase: 'calm', type, phaseEndsAt: serverTimeMs + (WEATHER_CALM_MS - pos) };
  }
  if (pos < WEATHER_CALM_MS + WEATHER_WARNING_MS) {
    return { phase: 'warning', type, phaseEndsAt: serverTimeMs + (WEATHER_CALM_MS + WEATHER_WARNING_MS - pos) };
  }
  return { phase: 'storm', type, phaseEndsAt: serverTimeMs + (WEATHER_CYCLE_MS - pos) };
}
