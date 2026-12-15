/**
 * Baustelle der Allianz (Hauptstützpunkt, zweites HQ, Totempfahl): Reine Regeln für Server und Anzeige.
 * Mitglieder schicken Soldaten hin; je mehr Soldaten arbeiten, desto schneller wird gebaut.
 * HIER ANPASSEN: Bauaufwand in Truppen-Sekunden (10.000 Soldaten schaffen ein Totem in 18 Minuten, das HQ in 1 Stunde, das zweite HQ in 3 Stunden).
 */
export type ConstructionKind = 'hq' | 'hq2' | 'totem';
export interface BuilderTroops { slinger: number; clubman: number; dinorider: number }

export const CONSTRUCTION_WORK: Record<ConstructionKind, number> = {
  totem: 10_800_000,
  hq: 36_000_000,
  hq2: 108_000_000,
};

export interface ConstructionBuilder {
  uid: string;
  name: string;
  troops: BuilderTroops;
  /** Wann die Soldaten an der Baustelle ankommen und zu arbeiten beginnen. */
  arriveAt: number;
}

export interface ConstructionDTO {
  id: string;
  kind: ConstructionKind;
  tileX: number;
  tileY: number;
  startedAt: number;
  startedByUid: string;
  /** Aufwand in Soldaten-Sekunden und was davon erledigt ist. */
  workTotal: number;
  workDone: number;
  /** Bis wohin die Arbeit schon gerechnet wurde. */
  lastTickAt: number;
  /** Höchstzahl Soldaten an der Baustelle; legt der erste Spieler fest. */
  capacity: number | null;
  builders: ConstructionBuilder[];
  /** Bautempo-Faktor (1 im Livebetrieb; im Test vom Server erhöht). */
  speed?: number;
}

/** Soldaten, die nach Abbruch oder Fertigstellung noch heimwandern und bis dahin gebunden bleiben. */
export interface BuilderReturn { uid: string; troops: BuilderTroops; freeAt: number }

export const soldierCount = (t: BuilderTroops) => t.slinger + t.clubman + t.dinorider;
const zero = (): BuilderTroops => ({ slinger: 0, clubman: 0, dinorider: 0 });
const KEYS = ['slinger', 'clubman', 'dinorider'] as const;

export function createConstruction(o: { id: string; kind: ConstructionKind; tileX: number; tileY: number; startedAt: number; startedByUid: string }): ConstructionDTO {
  return { ...o, workTotal: CONSTRUCTION_WORK[o.kind], workDone: 0, lastTickAt: o.startedAt, capacity: null, builders: [] };
}

/** Alle Soldaten (auch noch unterwegs) oder nur die schon angekommenen. */
export function buildersInside(c: ConstructionDTO, atMs: number): BuilderTroops {
  const out = zero();
  for (const b of c.builders) if (b.arriveAt <= atMs) for (const k of KEYS) out[k] += b.troops[k];
  return out;
}

export function sendBuilders(
  c: ConstructionDTO,
  add: { uid: string; name: string; troops: BuilderTroops; arriveAt: number; capacity: number },
): { ok: true } | { ok: false; error: string } {
  const n = soldierCount(add.troops);
  if (n <= 0) return { ok: false, error: 'Wähle mindestens einen Soldaten.' };
  const cap = c.capacity ?? add.capacity;
  const used = soldierCount(buildersInside(c, Infinity));
  if (used + n > cap) {
    return { ok: false, error: used >= cap ? 'Die Baustelle ist voll.' : `Es ist nur noch Platz für ${(cap - used).toLocaleString('de-DE')} Soldaten.` };
  }
  if (c.capacity == null) c.capacity = add.capacity;
  // Rückwirkend wird keine Arbeit gutgeschrieben
  c.builders.push({ uid: add.uid, name: add.name, troops: { ...add.troops }, arriveAt: Math.max(add.arriveAt, c.lastTickAt) });
  return { ok: true };
}

/** Arbeit bis `nowMs` nachrechnen. Gibt true zurück, sobald der Bau fertig ist. */
export function advanceConstruction(c: ConstructionDTO, nowMs: number, speed = 1): boolean {
  let t = c.lastTickAt;
  if (nowMs <= t) return c.workDone >= c.workTotal;
  const arrivals = [...new Set(c.builders.map((b) => b.arriveAt))].filter((a) => a > t && a < nowMs).sort((a, b) => a - b);
  for (const edge of [...arrivals, nowMs]) {
    const rate = soldierCount(buildersInside(c, t)) * speed;
    const seconds = (edge - t) / 1000;
    c.workDone = Math.min(c.workTotal, c.workDone + rate * seconds);
    t = edge;
    if (c.workDone >= c.workTotal) break;
  }
  c.lastTickAt = nowMs;
  return c.workDone >= c.workTotal;
}

/** Voraussichtliche Restzeit ab `nowMs` (Baustelle muss bis dahin nachgerechnet sein). Unendlich, solange niemand baut. */
export function remainingMs(c: ConstructionDTO, nowMs: number, speed = 1): number {
  let left = c.workTotal - c.workDone;
  if (left <= 0) return 0;
  let t = nowMs;
  const arrivals = [...new Set(c.builders.map((b) => b.arriveAt))].filter((a) => a > t).sort((a, b) => a - b);
  for (const edge of [...arrivals, Infinity]) {
    const rate = soldierCount(buildersInside(c, t)) * speed;
    if (rate > 0) {
      const need = (left / rate) * 1000;
      if (t + need <= edge) return Math.ceil(t + need - nowMs);
      left -= rate * ((edge - t) / 1000);
    }
    if (edge === Infinity) break;
    t = edge;
  }
  return Infinity;
}

export const progressPct = (c: ConstructionDTO) => Math.min(100, Math.floor((c.workDone / c.workTotal) * 100));

/** Alle Soldaten verlassen die Baustelle (Abbruch oder Fertigstellung); sie sind erst nach der Heimreise wieder frei. */
export function cancelConstruction(c: ConstructionDTO, nowMs: number, travelMs: number | ((uid: string) => number)): BuilderReturn[] {
  const byUid = new Map<string, BuilderTroops>();
  for (const b of c.builders) {
    const sum = byUid.get(b.uid) ?? zero();
    for (const k of KEYS) sum[k] += b.troops[k];
    byUid.set(b.uid, sum);
  }
  return [...byUid].map(([uid, troops]) => ({ uid, troops, freeAt: nowMs + (typeof travelMs === 'number' ? travelMs : travelMs(uid)) }));
}

export const pruneReturns = (list: BuilderReturn[] | undefined, nowMs: number): BuilderReturn[] => (list ?? []).filter((r) => r.freeAt > nowMs);

/** Soldaten eines Spielers, die an Baustellen gebunden sind (bauend, unterwegs oder auf dem Heimweg). */
export function builderReservation(
  alliances: Iterable<{ construction?: ConstructionDTO | null; constructionReturns?: BuilderReturn[] }>,
  uid: string,
  nowMs: number,
): { heroIds: string[]; troops: BuilderTroops } {
  const troops = zero();
  for (const a of alliances) {
    for (const b of a.construction?.builders ?? []) if (b.uid === uid) for (const k of KEYS) troops[k] += b.troops[k];
    for (const r of a.constructionReturns ?? []) if (r.uid === uid && r.freeAt > nowMs) for (const k of KEYS) troops[k] += r.troops[k];
  }
  return { heroIds: [], troops };
}
