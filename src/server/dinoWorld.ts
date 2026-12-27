/**
 * Gemeinsame Dino-Welt auf dem Server (Aufgabe 10, Etappe C). Reine Funktionen auf `Record<id, WorldDinoDTO>`.
 *
 * - Alle Spieler sehen dieselben Dinos. Nur der Server setzt Ort, Art und Stufe (Zufall vom Server).
 * - Ein Dino kann nur von einem Spieler gleichzeitig angegriffen werden ("engagedBy").
 * - Zur Ankunftszeit des Trupps wird der Dino bei Sieg neu gesetzt, bei Niederlage wieder freigegeben ("settle").
 */
import { DINO_SPECIES } from '../shared/dinoRules.ts';
import {
  MAX_DINO_LEVEL, createInitialDinoWorld, exclusionFrom, getAllBaseNodePoints, pickDinoRelocation, isNoSpawnSpot, isSpeciesAllowedAt, type SpawnAllowed,
  type DinoEngagementDTO, type ExclusionPoint, type WorldDinoDTO,
} from '../shared/worldDinos.ts';

export type DinoWorld = Record<string, WorldDinoDTO>;

const n = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Neue Dinos je Auffüll-Durchgang (alle 3 Sekunden), damit ein großer Bedarf nicht auf einmal die Karte flutet. */
export const GROW_BATCH = 10;

/** Kennungen wie `dino_41` im gespeicherten Stand, die nicht zum festen Startbestand gehören. */
export function extraIds(src: Record<string, unknown>, prefix: 'dino' | 'node', base: Record<string, unknown>): string[] {
  const re = new RegExp(`^${prefix}_\\d{1,5}$`);
  return Object.keys(src).filter((id) => re.test(id) && !(id in base));
}

/** Nächste freie Kennung (`dino_41`, `dino_42` …): höchste vorhandene Nummer + 1. */
export function nextExtraId(world: Record<string, unknown>, prefix: 'dino' | 'node'): string {
  let max = 0;
  for (const id of Object.keys(world)) {
    const m = new RegExp(`^${prefix}_(\\d{1,5})$`).exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}_${max + 1}`;
}

function cleanEngagement(raw: unknown): DinoEngagementDTO | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.uid !== 'string' || typeof r.marchId !== 'string') return undefined;
  return { uid: r.uid.slice(0, 80), marchId: r.marchId.slice(0, 64), arriveAt: n(r.arriveAt), victory: r.victory === true };
}

/** Gespeicherten Stand laden. Fehlende Dinos kommen aus dem Startstand, kaputte Werte werden ersetzt. */
export function sanitizeDinoWorld(raw: unknown, nowMs: number): DinoWorld {
  const base = createInitialDinoWorld(nowMs);
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Record<string, unknown>;
  // Zusätzliche Dinos, die der Server wegen vieler Spieler angelegt hat (dino_41 …), bleiben erhalten
  for (const id of [...Object.keys(base), ...extraIds(src, 'dino', base)]) {
    const r = src[id];
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const species = DINO_SPECIES.find((s) => s.id === o.speciesId);
    if (!species) continue;
    const level = Math.floor(n(o.level, species.levelRange[0]));
    if (level < species.levelRange[0] || level > Math.min(MAX_DINO_LEVEL, species.levelRange[1])) continue;
    const xPct = n(o.xPct, NaN);
    const yPct = n(o.yPct, NaN);
    if (!(xPct >= 0 && xPct <= 100 && yPct >= 0 && yPct <= 100)) continue;
    const eng = cleanEngagement(o.engagedBy);
    base[id] = {
      id, xPct, yPct, speciesId: species.id, level,
      spawnVersion: Math.max(0, Math.floor(n(o.spawnVersion))),
      updatedAt: Math.max(0, n(o.updatedAt)),
      ...(eng ? { engagedBy: eng } : {}),
    };
  }
  return base;
}

/** Lage aller Dinge, die ein neuer Dino meiden muss (Dörfer, Sammelstellen, andere Dinos). */
export function buildExclusions(
  dinos: DinoWorld,
  exceptDinoId: string,
  settlements: Array<{ tileX: number; tileY: number }>,
  nodePoints: Array<{ xPct: number; yPct: number }> = getAllBaseNodePoints()
): ExclusionPoint[] {
  const out: ExclusionPoint[] = [{ gx: 240 + 3, gy: 940 + 3, minDist: 28 }];
  for (const s of settlements) out.push({ gx: s.tileX + 1, gy: s.tileY + 1, minDist: 24 });
  out.push(...exclusionFrom(nodePoints, 22));
  out.push(...exclusionFrom(Object.values(dinos).filter((d) => d.id !== exceptDinoId), 22));
  return out;
}

/**
 * Legt bis zu `count` neue Dinos an (nie mehr als GROW_BATCH pro Aufruf). Bestehende Dinos bleiben unberührt.
 * `allowed` bestimmt, wo sie erscheinen dürfen (der Aufrufer wählt das Startgebiet).
 */
export function growDinoWorld(
  dinos: DinoWorld,
  count: number,
  nowMs: number,
  settlements: Array<{ tileX: number; tileY: number }>,
  rand: () => number,
  nodePoints: Array<{ xPct: number; yPct: number }>,
  allowed?: SpawnAllowed
): WorldDinoDTO[] {
  const added: WorldDinoDTO[] = [];
  for (let i = 0; i < Math.min(GROW_BATCH, Math.max(0, Math.floor(count))); i++) {
    const id = nextExtraId(dinos, 'dino');
    const next = pickDinoRelocation(buildExclusions(dinos, id, settlements, nodePoints), Object.values(dinos), rand, allowed);
    const d: WorldDinoDTO = { id, xPct: next.xPct, yPct: next.yPct, speciesId: next.speciesId, level: next.level, spawnVersion: 0, updatedAt: nowMs };
    dinos[id] = d;
    added.push(d);
  }
  return added;
}

export type EngageResult = { ok: true; dino: WorldDinoDTO } | { ok: false; code: 'no_dino' | 'dino_busy'; error: string };

/** Dino für einen Trupp reservieren. Der Aufrufer hat vorher `settleDinos` aufgerufen. */
export function engageDino(dinos: DinoWorld, dinoId: string, claim: DinoEngagementDTO): EngageResult {
  const d = dinos[dinoId];
  if (!d) return { ok: false, code: 'no_dino', error: 'Unbekannter Saurier.' };
  if (d.engagedBy) return { ok: false, code: 'dino_busy', error: 'Auf diesen Saurier marschiert bereits ein Jagdtrupp.' };
  d.engagedBy = claim;
  return { ok: true, dino: d };
}

/** Reservierung zurücknehmen, wenn der Trupp zurückgerufen wurde. */
export function releaseDino(dinos: DinoWorld, dinoId: string, marchId: string): void {
  const d = dinos[dinoId];
  if (d?.engagedBy?.marchId === marchId) delete d.engagedBy;
}

/**
 * Alle Jagden, die inzwischen angekommen sind, abschließen: Sieg = neu setzen, Niederlage = freigeben.
 * Gibt die geänderten Dinos zurück (für die Live-Meldung).
 */
export function settleDinos(
  dinos: DinoWorld,
  nowMs: number,
  settlements: Array<{ tileX: number; tileY: number }>,
  rand: () => number,
  nodePoints?: Array<{ xPct: number; yPct: number }>,
  allowed?: SpawnAllowed
): WorldDinoDTO[] {
  const changed: WorldDinoDTO[] = [];
  const relocate = (d: WorldDinoDTO) => {
    const next = pickDinoRelocation(buildExclusions(dinos, d.id, settlements, nodePoints), Object.values(dinos).filter((o) => o !== d), rand, allowed);
    d.xPct = next.xPct;
    d.yPct = next.yPct;
    d.speciesId = next.speciesId;
    d.level = next.level;
    d.spawnVersion += 1;
    d.updatedAt = nowMs;
  };
  const due = Object.values(dinos)
    .filter((d) => d.engagedBy && nowMs >= d.engagedBy.arriveAt)
    .sort((a, b) => a.engagedBy!.arriveAt - b.engagedBy!.arriveAt);
  for (const d of due) {
    const eng = d.engagedBy!;
    delete d.engagedBy;
    if (eng.victory) relocate(d);
    changed.push(d);
  }
  // Was im roten Bereich, auf einer Höhle, im Nebel oder in einem Gebiet steht, in dem die Art nicht vorkommt, umsetzen (solange kein Trupp unterwegs ist)
  for (const d of Object.values(dinos)) {
    if (d.engagedBy) continue;
    const gx = d.xPct * 12;
    const gy = d.yPct * 12;
    const misplaced = isNoSpawnSpot(gx, gy) || (allowed ? !allowed(gx, gy) : false) || !isSpeciesAllowedAt(d.speciesId, gx, gy);
    if (!misplaced) continue;
    relocate(d);
    changed.push(d);
  }
  return changed;
}
