/**
 * Trupps zu Allianz-Bauwerken (Baustelle, Besatzung, Heimweg) als Märsche für Karte und Listen.
 * Sie stehen nicht im Spielstand, sondern in den Allianzdaten vom Server. Einzige Quelle für 3D-Figur, Linie, Minikarte, Marschleiste und Marschliste.
 */
import type { BuilderReturn, ConstructionBuilder, ConstructionDTO, ConstructionKind, GarrisonOwner } from '../shared/allianceConstruction.ts';

type Structure = GarrisonOwner & { totemId?: string };
export interface BuildAlliance {
  allianceId: string;
  construction?: ConstructionDTO | null;
  constructionReturns?: BuilderReturn[];
  hq?: Structure | null;
  hq2?: Structure | null;
  nest?: Structure | null;
  totems?: Structure[];
}

export type BuildPhase = 'out' | 'work' | 'garrison' | 'back';
export interface BuildMarch {
  id: string;
  uid: string;
  phase: BuildPhase;
  /** Name des Bauwerks (deutsch, wird beim Anzeigen übersetzt). */
  label: string;
  /** Ziel für den Rückruf ("site", "hq", "hq2", "nest" oder Totem-Kennung); auf dem Heimweg null. */
  target: string | null;
  tileX: number | null;
  tileY: number | null;
  startedAt: number;
  /** Ankunft am Ziel; bei Trupps, die schon stehen, die vergangene Ankunft. */
  endsAt: number;
  squad: ConstructionBuilder | BuilderReturn;
}

export const STRUCTURE_LABELS: Record<ConstructionKind, string> = {
  hq: 'Hauptstützpunkt',
  hq2: 'Zweites Hauptquartier',
  totem: 'Totempfahl',
  nest: 'Dodonest',
};
export const BUILD_PHASE_LABELS: Record<BuildPhase, string> = { out: 'Hinmarsch', work: 'Baut mit', garrison: 'Besatzung', back: 'Rückmarsch' };

/** Alte Einträge ohne Abmarschzeit: 30 Sekunden vor der Ankunft annehmen. */
const since = (sentAt: number | undefined, endsAt: number) => sentAt ?? endsAt - 30_000;

/** Alle Trupps einer Allianz an oder auf dem Weg zu ihren Bauwerken. */
export function buildMarches(ali: BuildAlliance, nowMs: number): BuildMarch[] {
  const out: BuildMarch[] = [];
  const add = (target: string, label: string, place: { tileX?: number; tileY?: number }, squads: ConstructionBuilder[] | undefined, standing: 'work' | 'garrison', placeId = target) => {
    for (const squad of squads ?? []) {
      out.push({
        id: `con:${ali.allianceId}:${placeId}:${squad.uid}`,
        uid: squad.uid,
        phase: squad.arriveAt > nowMs ? 'out' : standing,
        label,
        target,
        tileX: place.tileX ?? null,
        tileY: place.tileY ?? null,
        startedAt: since(squad.sentAt, squad.arriveAt),
        endsAt: squad.arriveAt,
        squad,
      });
    }
  };
  const con = ali.construction;
  if (con) add('site', STRUCTURE_LABELS[con.kind], con, con.builders, 'work', con.id);
  for (const kind of ['hq', 'hq2', 'nest'] as const) {
    const o = ali[kind];
    if (o) add(kind, STRUCTURE_LABELS[kind], o, o.garrison, 'garrison');
  }
  for (const t of ali.totems ?? []) if (t.totemId) add(t.totemId, STRUCTURE_LABELS.totem, t, t.garrison, 'garrison');
  for (const r of ali.constructionReturns ?? []) {
    if (!(r.freeAt > nowMs)) continue;
    out.push({
      id: `conback:${ali.allianceId}:${r.uid}:${r.freeAt}`,
      uid: r.uid,
      phase: 'back',
      label: 'Allianz-Bauwerk',
      target: null,
      tileX: r.tileX ?? null,
      tileY: r.tileY ?? null,
      startedAt: since(r.sentAt, r.freeAt),
      endsAt: r.freeAt,
      squad: r,
    });
  }
  return out;
}

export interface BuildRoute { march: BuildMarch; from: { wx: number; wy: number }; to: { wx: number; wy: number } }

/** Nur die Trupps, die gerade laufen, mit Start und Ziel auf der Karte. `villageOf` liefert die Mitte des Dorfs eines Spielers. */
export function buildRoutes(alliances: readonly BuildAlliance[], nowMs: number, villageOf: (uid: string) => { wx: number; wy: number } | null): BuildRoute[] {
  const out: BuildRoute[] = [];
  for (const ali of alliances) {
    for (const march of buildMarches(ali, nowMs)) {
      if ((march.phase !== 'out' && march.phase !== 'back') || march.tileX == null || march.tileY == null) continue;
      const home = villageOf(march.uid);
      if (!home) continue;
      const place = { wx: march.tileX + 0.5, wy: march.tileY + 0.5 };
      out.push(march.phase === 'out' ? { march, from: home, to: place } : { march, from: place, to: home });
    }
  }
  return out;
}
