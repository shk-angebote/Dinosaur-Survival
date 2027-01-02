/**
 * Die Angriffe des Servers als Märsche im Browser: Sie belegen Marschplätze, Truppen und Helden.
 * Der Server ist maßgeblich; der Browser zeigt nur an.
 */
import type { PvpOwnAttackDTO } from './apiTypes.ts';
import { villagePoint } from './marchRules.ts';

export interface PvpMarch {
  id: string;
  kind: 'pvp';
  scout?: boolean;
  /** Trupp zu einer Dino-Höhle; `back` sagt der Server. */
  cave?: { caveId: string; back: boolean };
  /** Zurückgerufen: Von hier (Prozent der Karte) läuft er heim statt vom Ziel. */
  returnFromX?: number;
  returnFromY?: number;
  targetName: string;
  targetTileX: number;
  targetTileY: number;
  targetX: number;
  targetY: number;
  heroes: string[];
  troops: { slinger: number; clubman: number; dinorider: number };
  attackStartedAt: number;
  arrivesAt: number;
  returnsAt: number;
  phase: 'marching_out' | 'marching_back';
  startedAt: number;
  phaseEndsAt: number;
  travelSec: number;
}

/** Setzt Hin- oder Rückweg nach der Uhr. Liefert false, wenn der Trupp wieder zu Hause ist. */
export function advancePvpMarch(m: PvpMarch, now: number): boolean {
  const back = m.cave ? m.cave.back : now >= m.arrivesAt;
  m.phase = back ? 'marching_back' : 'marching_out';
  m.startedAt = back ? m.arrivesAt : m.attackStartedAt;
  m.phaseEndsAt = back ? m.returnsAt : m.arrivesAt;
  return now < m.returnsAt;
}

export function pvpMarch(a: PvpOwnAttackDTO, now: number): PvpMarch {
  const target = villagePoint(a.targetTile);
  const march: PvpMarch = {
    id: a.attackId,
    kind: 'pvp',
    ...(a.scout ? { scout: true } : {}),
    ...(a.cave ? { cave: { ...a.cave } } : {}),
    ...(a.turned ? { returnFromX: a.turned.xPct, returnFromY: a.turned.yPct } : {}),
    targetName: a.defenderName,
    targetTileX: a.targetTile.tileX,
    targetTileY: a.targetTile.tileY,
    targetX: target.xPct,
    targetY: target.yPct,
    heroes: [...a.heroIds],
    troops: { ...a.troops },
    attackStartedAt: a.startedAt,
    arrivesAt: a.arrivesAt,
    returnsAt: a.returnsAt,
    phase: 'marching_out',
    startedAt: a.startedAt,
    phaseEndsAt: a.arrivesAt,
    travelSec: Math.max(1, Math.round((a.arrivesAt - a.startedAt) / 1000)),
  };
  advancePvpMarch(march, now);
  return march;
}

/** Ersetzt die Angriffs-Märsche durch die Liste des Servers; alle anderen Märsche bleiben. */
export function syncPvpMarches<T extends { id: string; kind?: string }>(marches: readonly T[], own: readonly PvpOwnAttackDTO[], now: number): (T | PvpMarch)[] {
  return [...marches.filter((m) => m.kind !== 'pvp'), ...own.filter((a) => a.returnsAt > now).map((a) => pvpMarch(a, now))];
}

/**
 * Ist seit der letzten Abfrage ein Kampf zu Ende gegangen? Dann liegt ein neuer Bericht auf dem Server.
 * Eigener Angriff: kurz nach der Ankunft (der Server rechnet im 3-Sekunden-Takt).
 * Angriff auf uns: sobald er nicht mehr als anrückend gemeldet wird.
 */
export function pvpBattleJustEnded(
  seen: Set<string>,
  own: { attackId: string; arrivesAt: number }[],
  incomingBefore: { attackId: string }[],
  incoming: { attackId: string }[],
  now: number
): boolean {
  const still = new Set(incoming.map((a) => a.attackId));
  const ended = [
    ...own.filter((a) => now >= a.arrivesAt + 4000),
    ...incomingBefore.filter((a) => !still.has(a.attackId)),
  ].filter((a) => !seen.has(a.attackId));
  for (const a of ended) seen.add(a.attackId);
  return ended.length > 0;
}
