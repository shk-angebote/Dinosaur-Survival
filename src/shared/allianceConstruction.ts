/**
 * Baustelle der Allianz (Hauptstützpunkt, zweites HQ, Totempfahl): Reine Regeln für Server und Anzeige.
 * Das Bauwerk steht sofort mit 1 HP da. Mitglieder schicken einen Trupp (bis zu 3 Helden und Soldaten) von ihrer Siedlung hin;
 * je mehr Soldaten arbeiten, desto schneller wachsen die HP. Ist es fertig, bleiben die Trupps als Besatzung drin, bis sie zurückgerufen werden.
 * Helden bauen nicht mit, sie vergrößern nur die Marschkapazität und bleiben im Trupp gebunden.
 * HIER ANPASSEN: Bauaufwand in Truppen-Sekunden (10.000 Soldaten schaffen ein Totem in 18 Minuten, das HQ in 1 Stunde, das zweite HQ in 3 Stunden).
 */
export type ConstructionKind = 'hq' | 'hq2' | 'totem' | 'nest';
export interface BuilderTroops { slinger: number; clubman: number; dinorider: number }

export const CONSTRUCTION_WORK: Record<ConstructionKind, number> = {
  totem: 10_800_000,
  hq: 36_000_000,
  hq2: 108_000_000,
  nest: 21_600_000,
};

/** Bauwerksart für die Platzierung auf der Karte; unbekannte Angaben ergeben null (nie stillschweigend ein Hauptstützpunkt). */
export function placementKind(raw: unknown): ConstructionKind | null {
  return typeof raw === 'string' && Object.hasOwn(CONSTRUCTION_WORK, raw) ? (raw as ConstructionKind) : null;
}

export interface ConstructionBuilder {
  uid: string;
  name: string;
  troops: BuilderTroops;
  /** Helden im Trupp (bauen nicht mit, sind aber gebunden). */
  heroIds?: string[];
  /** Wann die Soldaten an der Baustelle ankommen und zu arbeiten beginnen. */
  arriveAt: number;
  /** Wann der Trupp abmarschiert ist (für die Anzeige auf der Karte). */
  sentAt?: number;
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
export interface BuilderReturn {
  uid: string;
  troops: BuilderTroops;
  heroIds?: string[];
  freeAt: number;
  /** Bauwerk, von dem der Trupp heimläuft, und Abmarschzeit (für die Anzeige auf der Karte). */
  tileX?: number;
  tileY?: number;
  sentAt?: number;
}

/** Fertiges Gebäude (HQ, zweites HQ, Totem) mit Besatzung. */
export interface GarrisonOwner { garrison?: ConstructionBuilder[]; garrisonCapacity?: number | null; tileX?: number; tileY?: number }

/** Haltbarkeit: 1 HP zu Beginn, wächst mit der Arbeit bis zum Höchstwert (1 HP je 1.000 Soldaten-Sekunden). */
export function constructionHp(c: ConstructionDTO): { hp: number; hpMax: number } {
  const hpMax = Math.round(c.workTotal / 1000);
  return { hp: Math.max(1, Math.min(hpMax, Math.floor(c.workDone / 1000))), hpMax };
}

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
  add: { uid: string; name: string; troops: BuilderTroops; heroIds?: string[]; arriveAt: number; sentAt?: number; capacity: number },
): { ok: true } | { ok: false; error: string } {
  const n = soldierCount(add.troops);
  if (n <= 0) return { ok: false, error: 'Wähle mindestens einen Soldaten.' };
  if (c.builders.some((b) => b.uid === add.uid)) return { ok: false, error: 'Du hast bereits einen Trupp hier. Ruf ihn zuerst zurück.' };
  const cap = c.capacity ?? add.capacity;
  const used = soldierCount(buildersInside(c, Infinity));
  if (used + n > cap) {
    return { ok: false, error: used >= cap ? 'Die Baustelle ist voll.' : `Es ist nur noch Platz für ${(cap - used).toLocaleString('de-DE')} Soldaten.` };
  }
  if (c.capacity == null) c.capacity = add.capacity;
  // Rückwirkend wird keine Arbeit gutgeschrieben
  c.builders.push({ uid: add.uid, name: add.name, troops: { ...add.troops }, heroIds: [...(add.heroIds ?? [])], arriveAt: Math.max(add.arriveAt, c.lastTickAt), ...(add.sentAt != null ? { sentAt: add.sentAt } : {}) });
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

/** Alle Trupps verlassen die Baustelle (Abbruch); sie sind erst nach der Heimreise wieder frei. */
export function cancelConstruction(c: ConstructionDTO, nowMs: number, travelMs: number | ((uid: string) => number)): BuilderReturn[] {
  const byUid = new Map<string, { troops: BuilderTroops; heroIds: string[] }>();
  for (const b of c.builders) {
    const sum = byUid.get(b.uid) ?? { troops: zero(), heroIds: [] };
    for (const k of KEYS) sum.troops[k] += b.troops[k];
    sum.heroIds.push(...(b.heroIds ?? []));
    byUid.set(b.uid, sum);
  }
  return [...byUid].map(([uid, v]) => ({ uid, troops: v.troops, heroIds: v.heroIds, freeAt: nowMs + (typeof travelMs === 'number' ? travelMs : travelMs(uid)), tileX: c.tileX, tileY: c.tileY, sentAt: nowMs }));
}

const toReturn = (b: ConstructionBuilder, nowMs: number, travelMs: number, at?: { tileX?: number; tileY?: number }): BuilderReturn => ({
  uid: b.uid,
  troops: { ...b.troops },
  heroIds: [...(b.heroIds ?? [])],
  freeAt: nowMs + travelMs,
  sentAt: nowMs,
  ...(at && at.tileX != null && at.tileY != null ? { tileX: at.tileX, tileY: at.tileY } : {}),
});

/** Der eigene Trupp verlässt die Baustelle, der Baufortschritt bleibt. Gibt null zurück, wenn kein Trupp da ist. */
export function recallBuilder(c: ConstructionDTO, uid: string, nowMs: number, travelMs: number): BuilderReturn | null {
  const i = c.builders.findIndex((b) => b.uid === uid);
  if (i < 0) return null;
  const [b] = c.builders.splice(i, 1);
  return toReturn(b, nowMs, travelMs, c);
}

/** Bau fertig: alle Trupps (auch noch marschierende) bleiben als Besatzung im Gebäude. */
export function finishToGarrison(c: ConstructionDTO): { squads: ConstructionBuilder[]; capacity: number | null } {
  return { squads: c.builders.map((b) => ({ ...b, troops: { ...b.troops }, heroIds: [...(b.heroIds ?? [])] })), capacity: c.capacity };
}

/** Soldaten, die schon im fertigen Gebäude angekommen sind. */
export function garrisonInside(o: GarrisonOwner, atMs: number): BuilderTroops {
  const out = zero();
  for (const b of o.garrison ?? []) if (b.arriveAt <= atMs) for (const k of KEYS) out[k] += b.troops[k];
  return out;
}

/** Ein Trupp der Besatzung wird zurückgerufen oder ausgewiesen. */
export function recallFromGarrison(o: GarrisonOwner, uid: string, nowMs: number, travelMs: number): BuilderReturn | null {
  const list = o.garrison ?? [];
  const i = list.findIndex((b) => b.uid === uid);
  if (i < 0) return null;
  const [b] = list.splice(i, 1);
  return toReturn(b, nowMs, travelMs, o);
}

export const pruneReturns = (list: BuilderReturn[] | undefined, nowMs: number): BuilderReturn[] => (list ?? []).filter((r) => r.freeAt > nowMs);

/** Helden und Soldaten eines Spielers, die an Baustellen, in Besatzungen oder auf dem Heimweg gebunden sind. Jeder Trupp zählt als ein Marsch. */
export function builderReservation(
  alliances: Iterable<{ construction?: ConstructionDTO | null; constructionReturns?: BuilderReturn[]; hq?: GarrisonOwner | null; hq2?: GarrisonOwner | null; nest?: GarrisonOwner | null; totems?: GarrisonOwner[] }>,
  uid: string,
  nowMs: number,
): { heroIds: string[]; troops: BuilderTroops; marches?: number } {
  const troops = zero();
  const heroIds: string[] = [];
  let marches = 0;
  const addSquad = (b: { uid: string; troops: BuilderTroops; heroIds?: string[] }) => {
    if (b.uid !== uid) return;
    for (const k of KEYS) troops[k] += b.troops[k];
    heroIds.push(...(b.heroIds ?? []));
    marches++;
  };
  for (const a of alliances) {
    for (const b of a.construction?.builders ?? []) addSquad(b);
    for (const owner of [a.hq, a.hq2, a.nest, ...(a.totems ?? [])]) for (const b of owner?.garrison ?? []) addSquad(b);
    for (const r of a.constructionReturns ?? []) if (r.freeAt > nowMs) addSquad(r);
  }
  return { heroIds, troops, ...(marches ? { marches } : {}) };
}

/** Prüft gespeicherte Trupps (Besatzung): nur gültige Einträge, ganze Zahlen, höchstens 3 Helden ohne Doppelte. */
export function sanitizeSquads(raw: unknown): ConstructionBuilder[] {
  if (!Array.isArray(raw)) return [];
  const out: ConstructionBuilder[] = [];
  for (const r of raw.slice(0, 200)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, any>;
    if (typeof o.uid !== 'string' || !o.uid) continue;
    const num = (v: unknown) => Math.max(0, Math.min(10_000_000, Math.floor(Number(v) || 0)));
    const heroIds = Array.isArray(o.heroIds) ? [...new Set(o.heroIds.filter((h: unknown): h is string => typeof h === 'string'))].slice(0, 3) : [];
    out.push({
      uid: o.uid,
      name: typeof o.name === 'string' ? o.name.slice(0, 40) : '',
      troops: { slinger: num(o.troops?.slinger), clubman: num(o.troops?.clubman), dinorider: num(o.troops?.dinorider) },
      heroIds,
      arriveAt: Math.max(0, Math.floor(Number(o.arriveAt) || 0)),
      ...(Number.isFinite(Number(o.sentAt)) && o.sentAt != null ? { sentAt: Math.max(0, Math.floor(Number(o.sentAt))) } : {}),
    });
  }
  return out;
}

/** Einen weiteren Trupp zu einem fertigen Gebäude schicken. Die Plätze zählen auch noch marschierende Trupps. */
export function sendToGarrison(
  owner: GarrisonOwner,
  add: { uid: string; name: string; troops: BuilderTroops; heroIds?: string[]; arriveAt: number; sentAt?: number; capacity: number },
): { ok: true } | { ok: false; error: string } {
  const n = soldierCount(add.troops);
  if (n <= 0) return { ok: false, error: 'Wähle mindestens einen Soldaten.' };
  const list = owner.garrison ?? [];
  if (list.some((b) => b.uid === add.uid)) return { ok: false, error: 'Du hast bereits einen Trupp hier. Ruf ihn zuerst zurück.' };
  const cap = owner.garrisonCapacity ?? add.capacity;
  const used = list.reduce((sum, b) => sum + soldierCount(b.troops), 0);
  if (used + n > cap) {
    return { ok: false, error: used >= cap ? 'Das Bauwerk ist voll.' : `Es ist nur noch Platz für ${(cap - used).toLocaleString('de-DE')} Soldaten.` };
  }
  if (owner.garrisonCapacity == null) owner.garrisonCapacity = add.capacity;
  owner.garrison = [...list, { uid: add.uid, name: add.name, troops: { ...add.troops }, heroIds: [...(add.heroIds ?? [])], arriveAt: add.arriveAt, ...(add.sentAt != null ? { sentAt: add.sentAt } : {}) }];
  return { ok: true };
}
