/**
 * Gruppenangriffe (Rallies) des Servers (Aufgabe 12a). Reine Logik ohne Netzwerk.
 * Die Liste liegt im `worldStore` und wird mit der Weltdatei gespeichert, damit ein Neustart keine laufenden Angriffe verliert.
 */
import type { RallyDTO } from '../shared/rallyEngine.ts';

export const MAX_RALLIES = 120;

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);

function isRally(r: unknown): r is RallyDTO {
  if (!r || typeof r !== 'object') return false;
  const o = r as RallyDTO;
  return isStr(o.rallyId) && isStr(o.allianceId) && isStr(o.serverId) && isStr(o.leaderId) && isNum(o.createdAt) &&
    isNum(o.gatherEndsAt) && !!o.target && typeof o.target === 'object' && Array.isArray(o.participants) &&
    o.participants.every((p) => !!p && isStr(p.playerId) && !!p.troops);
}

/**
 * Kennung für eine neue Rally. Die vergibt immer der Server: Mit einer frei gewählten ließe sich eine laufende Rally
 * überschreiben, und an der Kennung hängt, welche Verluste schon gebucht sind.
 */
export function newRallyId(map: ReadonlyMap<string, RallyDTO>, nowMs: number, rand: () => number = Math.random): string {
  let id: string;
  do id = `rally_${nowMs.toString(36)}_${rand().toString(36).slice(2, 8)}`; while (map.has(id));
  return id;
}

/** Legt eine Rally ab und entfernt bei Überschreiten der Grenze die ältesten. */
export function putRally(map: Map<string, RallyDTO>, rally: RallyDTO): void {
  map.set(rally.rallyId, rally);
  while (map.size > MAX_RALLIES) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

/** Gespeicherte Liste laden: nur vollständige Einträge, höchstens die neuesten MAX_RALLIES. */
export function loadRallies(raw: unknown): Map<string, RallyDTO> {
  const out = new Map<string, RallyDTO>();
  if (!Array.isArray(raw)) return out;
  const valid = raw.filter(isRally).sort((a, b) => a.createdAt - b.createdAt);
  for (const r of valid.slice(-MAX_RALLIES)) out.set(r.rallyId, r);
  return out;
}

/** Gast-Konto wird zu einem angemeldeten Konto: Rallies (Anführer, Teilnahme, Beute) mitnehmen. */
export function renameRallyPlayer(map: Map<string, RallyDTO>, fromUid: string, toUid: string): number {
  let changed = 0;
  for (const [id, r] of map) {
    if (r.leaderId !== fromUid && !r.participants.some((p) => p.playerId === fromUid)) continue;
    const outcomes = r.battleResult?.participantOutcomes;
    let battleResult = r.battleResult;
    if (battleResult && outcomes && outcomes[fromUid]) {
      const { [fromUid]: mine, ...rest } = outcomes;
      battleResult = { ...battleResult, participantOutcomes: { ...rest, [toUid]: mine } };
    }
    map.set(id, {
      ...r,
      leaderId: r.leaderId === fromUid ? toUid : r.leaderId,
      participants: r.participants.map((p) => (p.playerId === fromUid ? { ...p, playerId: toUid } : p)),
      battleResult,
    });
    changed++;
  }
  return changed;
}
