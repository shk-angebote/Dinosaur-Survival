/**
 * Glutregen im Browser: welche Brocken frei sind und was Leiste und Fenster sagen.
 * Reine Funktionen ohne Zugriff auf Spielstand und Bildschirm. Regeln und Zahlen: src/shared/fireRain.ts.
 */
import { FIRE_RAIN, fireChunkStone, fireRainTally, type FireChunkDTO, type FireRainDTO } from '../shared/fireRain.ts';
import { tm } from '../shared/mailI18n.ts';
import { ASH_ITEM } from '../shared/volcanicAsh.ts';

type Rain = FireRainDTO | null | undefined;
type Spot = { xPct: number; yPct: number };
/** Name eines Gegenstands in der Sprache des Spielers. */
type NameOf = (itemId: string) => string;

/** Das Ende meldet der Server nicht, deshalb entscheidet die Uhr. */
export const isFireRaining = (rain: Rain, nowMs: number): rain is FireRainDTO =>
  Boolean(rain) && nowMs >= rain!.startsAt && nowMs < rain!.endsAt;

/** Live-Meldung zu einem Brocken einarbeiten. */
export function mergeFireChunk(rain: FireRainDTO | null, chunk: FireChunkDTO): FireRainDTO | null {
  return rain && { ...rain, chunks: [...rain.chunks.filter((c) => c.id !== chunk.id), chunk] };
}

/** Brocken, zu denen noch niemand unterwegs ist, der nächste zuerst. */
export function freeFireChunks(rain: Rain, nowMs: number, home: Spot): FireChunkDTO[] {
  if (!isFireRaining(rain, nowMs)) return [];
  const distance = (c: Spot) => Math.hypot(c.xPct - home.xPct, c.yPct - home.yPct);
  return rain.chunks.filter((c) => !c.takenUntil).sort((a, b) => distance(a) - distance(b));
}

/** Der Brocken nach dem gezeigten, reihum. Ist keiner gezeigt, der nächste. */
export const nextFireChunk = (free: FireChunkDTO[], currentId: string | null): FireChunkDTO | null =>
  free[(free.findIndex((c) => c.id === currentId) + 1) % free.length] ?? null;

/** So viele Brocken darf der Spieler in diesem Regen noch holen. */
export const fireChunksLeft = (rain: Rain, tally: unknown, nowMs: number): number =>
  rain ? Math.max(0, FIRE_RAIN.chunksPerPlayerAndRain - fireRainTally(tally, rain.startsAt, nowMs).chunks) : 0;

/** Warum zu diesem Brocken gerade kein Trupp losziehen kann, '' = es geht. `someoneFree`: Held oder Soldat ist frei. */
export function fireChunkProblem(chunk: FireChunkDTO | undefined, chunksLeft: number, freeMarches: number, someoneFree: boolean): string {
  if (!chunk) return 'Dieser Glutbrocken ist nicht mehr da.';
  if (chunk.takenUntil) return 'Zu diesem Glutbrocken ist schon ein Trupp unterwegs.';
  if (chunksLeft < 1) return `Du hast in diesem Glutregen schon ${FIRE_RAIN.chunksPerPlayerAndRain} Brocken geholt.`;
  if (freeMarches < 1) return 'Alle Marschwarteschlangen belegt';
  return someoneFree ? '' : 'Kein Held und kein Soldat ist gerade frei.';
}

/** So viel Vulkanasche darf der Spieler heute noch bekommen. */
export const fireAshLeft = (tally: unknown, nowMs: number): number =>
  Math.max(0, FIRE_RAIN.ashPerDay - fireRainTally(tally, 0, nowMs).ash);

/** Menge und Name mit festem Leerzeichen, damit „1×“ nicht allein am Zeilenende steht. */
export const fireLootList = (stone: number, items: Record<string, number>, nameOf: NameOf): string[] =>
  [`${stone.toLocaleString('de-DE')}\u00A0${tm('Stein')}`, ...Object.entries(items).map(([id, n]) => `${n}×\u00A0${nameOf(id)}`)];

export interface FireLoot {
  sure: string[];
  luck: string[];
}

/** Was in einem Brocken steckt. Ist das Tageslimit für Vulkanasche erreicht, fehlt sie. */
export function fireLoot(stonePerHour: number, ashLeft: number, nameOf: NameOf): FireLoot {
  return {
    sure: fireLootList(fireChunkStone(stonePerHour), FIRE_RAIN.items, nameOf),
    luck: Object.entries(FIRE_RAIN.chances)
      .filter(([id]) => id !== ASH_ITEM || ashLeft >= 1)
      .map(([id, chance]) => `${nameOf(id)} ${Math.round(chance * 100)} %`),
  };
}

/**
 * Vorgeschlagener Trupp: ein Soldat, ohne Soldaten der erste freie Held. Die Beute ist für jeden Trupp gleich,
 * so bleiben die anderen frei, auch für die übrigen Brocken.
 */
export function smallestSquad(troops: Record<string, number>, freeHeroIds: string[]): { heroIds: string[]; troops: Record<string, number> } {
  const soldier = Object.keys(troops).find((type) => troops[type] > 0);
  return {
    heroIds: soldier ? [] : freeHeroIds.slice(0, 1),
    troops: Object.fromEntries(Object.keys(troops).map((type) => [type, type === soldier ? 1 : 0])),
  };
}

export interface FireRainBar {
  leftSec: number;
  /** Schon geholte Brocken und wie viele man holen darf. */
  used: number;
  max: number;
  /** `go`: Es gibt noch einen freien. `limit`: schon alle erlaubten geholt. `none_free`: alle vergeben. */
  next: 'go' | 'limit' | 'none_free';
}

/** Inhalt der Leiste auf der Weltkarte, null außerhalb des Regens. */
export function fireRainBar(rain: Rain, tally: unknown, nowMs: number, home: Spot): FireRainBar | null {
  if (!isFireRaining(rain, nowMs)) return null;
  const left = fireChunksLeft(rain, tally, nowMs);
  const max = FIRE_RAIN.chunksPerPlayerAndRain;
  return {
    leftSec: Math.ceil((rain.endsAt - nowMs) / 1000),
    used: max - left,
    max,
    next: left === 0 ? 'limit' : freeFireChunks(rain, nowMs, home).length > 0 ? 'go' : 'none_free',
  };
}
