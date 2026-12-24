/**
 * Glutregen: Zweimal am Tag fallen eine Stunde lang Glutbrocken auf die Weltkarte (docs/superpowers/specs/2026-12-24-glutregen-design.md).
 * Reine Regeln, einzige Quelle für Browser und Server. HIER ANPASSEN: alle Zahlen stehen in FIRE_RAIN.
 */
import { ASH_ITEM } from './volcanicAsh.ts';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const FIRE_RAIN = {
  /** Beginn in Weltzeit (UTC), also 12 und 19 Uhr deutscher Winterzeit. Der Vulkankampf (12 bis 18 Uhr Weltzeit) liegt dazwischen. */
  startHoursUtc: [11, 18],
  durationMs: HOUR_MS,
  /** Brocken je Regen: Sockel plus Zuwachs je aktivem Spieler. */
  baseChunks: 10,
  chunksPerPlayer: 2,
  maxChunks: 120,
  /** So viele Brocken darf ein Spieler je Regen holen. */
  chunksPerPlayerAndRain: 3,
  /** Aufladen am Brocken, für jeden gleich lang. */
  salvageMs: 2 * 60 * 1000,
  /** Stein: so viele Minuten der eigenen Produktion, mindestens minStone. maxStone fängt nur kaputte Werte ab. */
  stoneMinutes: 10,
  minStone: 400,
  maxStone: 100_000,
  /** Sichere Gegenstände. */
  items: { amethystSmall: 3 },
  /** Chance auf je ein Stück. */
  chances: { [ASH_ITEM]: 0.5, amethystLarge: 0.25, speedup5m: 0.2, goldenBones: 0.1 },
  /** Vulkanasche je Spieler und Tag (Weltzeit), unabhängig vom Limit der Expeditionen. */
  ashPerDay: 3,
};

export interface FireRainWindow {
  active: boolean;
  /** Beginn des laufenden oder des letzten Regens, zugleich seine Kennung. */
  startsAt: number;
  endsAt: number;
  nextStartsAt: number;
}

export function fireRainWindow(nowMs: number): FireRainWindow {
  const today = Math.floor(nowMs / DAY_MS);
  const starts = [today - 1, today, today + 1].flatMap((d) => FIRE_RAIN.startHoursUtc.map((h) => d * DAY_MS + h * HOUR_MS));
  const startsAt = Math.max(...starts.filter((t) => t <= nowMs));
  const endsAt = startsAt + FIRE_RAIN.durationMs;
  return { active: nowMs < endsAt, startsAt, endsAt, nextStartsAt: Math.min(...starts.filter((t) => t > nowMs)) };
}

/** Testschalter FIRE_RAIN=now: Regen ohne Pause ab Serverstart, jede Stunde ein neuer. */
export function testFireRainWindow(testStartedAt: number, nowMs: number): FireRainWindow {
  const passed = Math.max(0, Math.floor((nowMs - testStartedAt) / FIRE_RAIN.durationMs));
  const startsAt = testStartedAt + passed * FIRE_RAIN.durationMs;
  const endsAt = startsAt + FIRE_RAIN.durationMs;
  return { active: true, startsAt, endsAt, nextStartsAt: endsAt };
}

export function fireChunkCount(activePlayers: number): number {
  const players = Number.isFinite(activePlayers) ? Math.max(0, Math.floor(activePlayers)) : 0;
  return Math.min(FIRE_RAIN.maxChunks, FIRE_RAIN.baseChunks + players * FIRE_RAIN.chunksPerPlayer);
}

export function fireChunkStone(stonePerHour: number): number {
  const own = Number.isFinite(stonePerHour) ? Math.floor((stonePerHour * FIRE_RAIN.stoneMinutes) / 60) : 0;
  return Math.min(FIRE_RAIN.maxStone, Math.max(FIRE_RAIN.minStone, own));
}

/** Beute eines Brockens. `ashLeft`: so viel Vulkanasche darf der Spieler heute noch bekommen. */
export function rollFireChunk(stonePerHour: number, ashLeft: number, rand: () => number): { stone: number; items: Record<string, number> } {
  const items: Record<string, number> = { ...FIRE_RAIN.items };
  for (const [id, chance] of Object.entries(FIRE_RAIN.chances)) {
    if (id === ASH_ITEM && ashLeft < 1) continue;
    if (rand() < chance) items[id] = 1;
  }
  return { stone: fireChunkStone(stonePerHour), items };
}

/** Zähler im Wirtschaftsbuch: Brocken in diesem Regen und Asche an diesem Tag. */
export interface FireRainTally {
  rainAt: number;
  chunks: number;
  ashDay: number;
  ash: number;
}

/** Zähler für diesen Regen und diesen Tag. Ein neuer Regen oder Tag beginnt bei 0, kaputte Werte auch. */
export function fireRainTally(prev: unknown, rainAt: number, nowMs: number): FireRainTally {
  const p = (prev && typeof prev === 'object' ? prev : {}) as Record<string, unknown>;
  const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const ashDay = Math.floor(nowMs / DAY_MS);
  return {
    rainAt,
    chunks: p.rainAt === rainAt ? count(p.chunks) : 0,
    ashDay,
    ash: p.ashDay === ashDay ? count(p.ash) : 0,
  };
}

/** Kennungen von Brocken beginnen mit "fire_", die von Sammelstellen nie. */
export const isFireChunkId = (id: unknown): id is string => typeof id === 'string' && id.startsWith('fire_');

export interface FireChunkDTO {
  id: string;
  xPct: number;
  yPct: number;
  /** Vergeben: Bis dahin ist ein Trupp unterwegs oder lädt auf, danach ist der Brocken weg. */
  takenUntil?: number;
}

export interface FireRainDTO extends FireRainWindow {
  chunks: FireChunkDTO[];
}

/** Was noch auf der Karte liegt: freie Brocken bis zum Ende des Regens, vergebene, bis der Trupp aufgeladen hat. */
export const visibleFireChunks = (rain: FireRainDTO | null | undefined, nowMs: number): FireChunkDTO[] =>
  rain ? rain.chunks.filter((c) => nowMs < (c.takenUntil ?? rain.endsAt)) : [];
