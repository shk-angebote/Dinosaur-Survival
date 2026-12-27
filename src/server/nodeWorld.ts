/**
 * Gemeinsame Sammelstellen-Welt auf dem Server (Aufgabe 10, Etappe D). Reine Funktionen auf `Record<id, WorldNodeDTO>`.
 *
 * - Alle Spieler sehen dieselben Stellen mit demselben Vorrat. Nur der Server verändert Vorrat, Ort, Rohstoff und Stufe.
 * - Ein Trupp reserviert seine Menge beim Start (`takeFromNode`), damit zwei Spieler nie mehr mitnehmen als da ist.
 * - Ist der Vorrat leer, wird die Stelle zum Ende der Sammelzeit des letzten Trupps neu gesetzt (`settleNodes`),
 *   zuerst im Startgebiet, bis es seinen Anteil hat, und als der Rohstoff, der im Gebiet am seltensten ist (`pickNodeRelocation`).
 */
import type { SpawnAllowed } from '../shared/worldDinos.ts';
import { exclusionFrom, getAllBaseDinos, isNoSpawnSpot, type ExclusionPoint } from '../shared/worldDinos.ts';
import { NODE_RESOURCES, createInitialNodeWorld, nodeStatsFor, pickNodeRelocation, type WorldNodeDTO } from '../shared/worldNodes.ts';
import { GROW_BATCH, extraIds, nextExtraId } from './dinoWorld.ts';

export type NodeWorld = Record<string, WorldNodeDTO>;

const n = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Gespeicherten Stand laden. Fehlende Stellen kommen aus dem Startstand, kaputte Werte werden ersetzt. */
export function sanitizeNodeWorld(raw: unknown): NodeWorld {
  const base = createInitialNodeWorld();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Record<string, unknown>;
  // Zusätzliche Stellen, die der Server wegen vieler Spieler angelegt hat (node_49 …), bleiben erhalten
  for (const id of [...Object.keys(base), ...extraIds(src, 'node', base)]) {
    const r = src[id];
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const resource = NODE_RESOURCES.find((x) => x === o.resource);
    if (!resource) continue;
    const level = Math.floor(n(o.level, NaN));
    if (!(level >= 1 && level <= 8)) continue;
    const xPct = n(o.xPct, NaN);
    const yPct = n(o.yPct, NaN);
    if (!(xPct >= 0 && xPct <= 100 && yPct >= 0 && yPct <= 100)) continue;
    const capacity = Math.floor(n(o.capacity, NaN));
    if (!(capacity >= 1 && capacity <= 5000)) continue;
    const remaining = Math.max(0, Math.min(capacity, Math.floor(n(o.remaining, capacity))));
    const relocateAt = n(o.relocateAt, 0);
    const h = o.holder && typeof o.holder === 'object' ? (o.holder as Record<string, unknown>) : null;
    const holder = h && typeof h.uid === 'string' && typeof h.marchId === 'string' ? { uid: h.uid.slice(0, 80), marchId: h.marchId.slice(0, 64), arriveAt: n(h.arriveAt), gatherEndsAt: n(h.gatherEndsAt) } : undefined;
    const pending = Array.isArray(o.pending)
      ? o.pending
          .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object' && typeof (c as any).uid === 'string' && typeof (c as any).marchId === 'string')
          .slice(0, 50)
          .map((c) => ({ uid: String(c.uid).slice(0, 80), marchId: String(c.marchId).slice(0, 64), arriveAt: n(c.arriveAt) }))
      : [];
    base[id] = {
      id, xPct, yPct, resource, level, capacity, remaining,
      spawnVersion: Math.max(0, Math.floor(n(o.spawnVersion))),
      updatedAt: Math.max(0, n(o.updatedAt)),
      ...(remaining <= 0 && relocateAt > 0 ? { relocateAt } : {}),
      ...(holder ? { holder } : {}),
      ...(pending.length ? { pending } : {}),
    };
  }
  return base;
}

/** Lage aller Dinge, die eine neue Stelle meiden muss (Dörfer, andere Stellen, Dinos). */
export function buildNodeExclusions(
  nodes: NodeWorld,
  exceptNodeId: string,
  settlements: Array<{ tileX: number; tileY: number }>,
  dinoPoints: Array<{ xPct: number; yPct: number }> = getAllBaseDinos()
): ExclusionPoint[] {
  const out: ExclusionPoint[] = [{ gx: 240 + 3, gy: 940 + 3, minDist: 28 }];
  for (const s of settlements) out.push({ gx: s.tileX + 1, gy: s.tileY + 1, minDist: 24 });
  out.push(...exclusionFrom(Object.values(nodes).filter((x) => x.id !== exceptNodeId), 22));
  out.push(...exclusionFrom(dinoPoints, 22));
  return out;
}

/** Legt bis zu `count` neue Sammelstellen an (nie mehr als GROW_BATCH pro Aufruf). Bestehende Stellen bleiben unberührt. */
export function growNodeWorld(
  nodes: NodeWorld,
  count: number,
  nowMs: number,
  settlements: Array<{ tileX: number; tileY: number }>,
  rand: () => number,
  dinoPoints: Array<{ xPct: number; yPct: number }>,
  allowed?: SpawnAllowed
): WorldNodeDTO[] {
  const added: WorldNodeDTO[] = [];
  for (let i = 0; i < Math.min(GROW_BATCH, Math.max(0, Math.floor(count))); i++) {
    const id = nextExtraId(nodes, 'node');
    const next = pickNodeRelocation(buildNodeExclusions(nodes, id, settlements, dinoPoints), Object.values(nodes), rand, allowed);
    const x: WorldNodeDTO = {
      id, xPct: next.xPct, yPct: next.yPct, resource: next.resource, level: next.level,
      capacity: next.capacity, remaining: next.capacity, spawnVersion: 0, updatedAt: nowMs,
    };
    nodes[id] = x;
    added.push(x);
  }
  return added;
}

export type TakeResult = { ok: true; taken: number; node: WorldNodeDTO } | { ok: false; code: 'no_node' | 'node_empty'; error: string };

/**
 * Menge für einen Trupp reservieren. Es wird höchstens der Rest genommen.
 * Wird die Stelle dadurch leer, wird sie zu `relocateAt` (Ende der Sammelzeit) neu gesetzt.
 */
export function takeFromNode(nodes: NodeWorld, nodeId: string, wanted: number, relocateAt: number): TakeResult {
  const node = nodes[nodeId];
  if (!node) return { ok: false, code: 'no_node', error: 'Unbekannte Sammelstelle.' };
  const want = Math.max(0, Math.floor(wanted));
  if (node.remaining <= 0 || want <= 0) return { ok: false, code: 'node_empty', error: 'Diese Sammelstelle ist bereits erschöpft.' };
  const taken = Math.min(node.remaining, want);
  node.remaining -= taken;
  if (node.remaining <= 0) node.relocateAt = Math.max(relocateAt, node.relocateAt || 0);
  return { ok: true, taken, node };
}

/** Reservierte Menge zurückgeben (zum Beispiel wenn der Start danach doch scheitert). */
export function giveBackToNode(nodes: NodeWorld, nodeId: string, amount: number): void {
  const node = nodes[nodeId];
  if (!node) return;
  node.remaining = Math.min(node.capacity, node.remaining + Math.max(0, Math.floor(amount)));
  if (node.remaining > 0) delete node.relocateAt;
}

/** Leere Stellen, deren Zeit abgelaufen ist, neu setzen. Gibt die geänderten Stellen zurück (für die Live-Meldung). */
export function settleNodes(
  nodes: NodeWorld,
  nowMs: number,
  settlements: Array<{ tileX: number; tileY: number }>,
  rand: () => number,
  dinoPoints?: Array<{ xPct: number; yPct: number }>,
  allowed?: SpawnAllowed
): WorldNodeDTO[] {
  const changed: WorldNodeDTO[] = [];
  const due = Object.values(nodes)
    .filter((x) =>
      (x.remaining <= 0 && nowMs >= (x.relocateAt || 0)) ||
      // Im roten Bereich oder auf einer Höhle: umsetzen, solange niemand dort ist oder hinläuft
      (!x.holder && !x.pending?.length && isNoSpawnSpot(x.xPct * 12, x.yPct * 12)))
    .sort((a, b) => (a.relocateAt || 0) - (b.relocateAt || 0));
  for (const x of due) {
    const next = pickNodeRelocation(buildNodeExclusions(nodes, x.id, settlements, dinoPoints), Object.values(nodes).filter((o) => o !== x), rand, allowed);
    x.xPct = next.xPct;
    x.yPct = next.yPct;
    x.resource = next.resource;
    x.level = next.level;
    x.capacity = nodeStatsFor(next.resource, next.level).capacity;
    x.remaining = x.capacity;
    x.spawnVersion += 1;
    x.updatedAt = nowMs;
    delete x.relocateAt;
    delete x.holder;
    changed.push(x);
  }
  return changed;
}
